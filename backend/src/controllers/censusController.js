const User = require('../models/User');
const Event = require('../models/Event');
const CensusUpdateRequest = require('../models/CensusUpdateRequest');
const Family = require('../models/Family');
const FamilyMember = require('../models/FamilyMember');
const { applyScopeFilter, inheritTenantPayload } = require('../utils/queryScopeHelper');
const { createNotification } = require('../services/notificationService');
const { sendPushNotification } = require('../services/pushNotificationService');
const cacheService = require('../utils/cacheService');

// Helper to compute age from dob or static age field
const computeAge = (dob, staticAge) => {
  if (dob) {
    const dobDate = new Date(dob);
    if (!isNaN(dobDate.getTime())) {
      const ageDiff = Date.now() - dobDate.getTime();
      const ageDate = new Date(ageDiff);
      return Math.abs(ageDate.getUTCFullYear() - 1970);
    }
  }
  if (staticAge !== undefined && staticAge !== null && staticAge !== '') {
    const parsed = parseInt(staticAge, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return 30; // sensible default fallback
};

// One spelling per city, so "khargone" and "Khargone " are counted together
const tidyCity = (city) => String(city || '').trim().replace(/\s+/g, ' ').toLowerCase()
  .replace(/(^|[\s(\-/])([a-z])/g, (m, gap, letter) => gap + letter.toUpperCase());

const isFemaleGender = (gender) => ['female', 'f'].includes(String(gender || '').trim().toLowerCase());
const normalizeGender = (gender) => {
  const normalized = String(gender || '').trim().toLowerCase();
  if (['female', 'f'].includes(normalized)) return 'Female';
  if (['male', 'm'].includes(normalized)) return 'Male';
  return gender || '';
};

// Helper to classify marital status into distinct categories
const classifyMaritalStatus = (status) => {
  if (!status || typeof status !== 'string' || !status.trim()) {
    return 'Not Specified';
  }
  const s = status.trim();
  if (/^single$|^unmarried$/i.test(s)) return 'Single';
  if (/^married$/i.test(s)) return 'Married';
  if (/^divorced$|^widowed$|^widower$|^separated$/i.test(s)) return 'Other';
  return 'Not Specified';
};

// Joint vs Nuclear classification helper
const isJointFamily = (user) => {
  const familyMembers = Array.isArray(user.familyMembers) ? user.familyMembers : [];
  const totalCount = 1 + familyMembers.length;

  if (totalCount >= 5) return true;

  const jointRelationRegex = /brother|sister-in-law|father|mother|grandfather|grandmother|uncle|aunt|daughter-in-law|paternal/i;
  const hasJointRelation = familyMembers.some(fm => fm.relation && jointRelationRegex.test(fm.relation));

  return hasJointRelation;
};

/**
 * Family Tree context for the census.
 * Users who belong to a Family are counted from approved FamilyMember records instead
 * of their own familyMembers[] array, so a relative who later registered and linked
 * their account is counted exactly once (as a registered user), and pending/declined
 * additions don't appear in the Jangana until approved.
 *
 * Returns Map<userId, { isHead, familyCode, members[] }> where members are shaped like
 * legacy familyMembers entries plus `isLinked`.
 */
// Relatives typed on the profile before Family Trees existed. An entry with a recordId is
// only a copy of a FamilyMember record: if the user's family no longer has that record
// (deleted or never approved), the leftover copy must not be counted.
const legacyRoster = (user) => (
  Array.isArray(user?.familyMembers) ? user.familyMembers.filter(fm => !fm.recordId) : []
);

// Who the census counts. Platform admin accounts run the app; they (and the relatives
// on their account) are not members of the Samaj.
const censusPeople = () => ({ accountStatus: { $ne: 'deleted' }, role: { $ne: 'admin' } });

const buildFamilyContext = async (users) => {
  const ctx = new Map();
  const familyIds = [...new Set(users.filter(u => u.familyId).map(u => u.familyId.toString()))];
  if (familyIds.length === 0) return ctx;

  const [families, records] = await Promise.all([
    Family.find({ _id: { $in: familyIds }, status: 'active' }).select('familyCode headUserId').lean(),
    FamilyMember.find({
      familyId: { $in: familyIds },
      isRemoved: false,
      approvalStatus: 'approved',
      linkStatus: { $ne: 'declined' },
      relationToHead: { $ne: 'Self' }
    }).select('familyId userId name relationToHead relationNote gender dob age phone maritalStatus').lean()
  ]);

  const recordsByFamily = new Map();
  records.forEach(r => {
    const key = r.familyId.toString();
    if (!recordsByFamily.has(key)) recordsByFamily.set(key, []);
    recordsByFamily.get(key).push({
      name: r.name,
      relation: r.relationToHead === 'Relative' && r.relationNote ? r.relationNote : r.relationToHead,
      gender: r.gender,
      dob: r.dob,
      age: r.age,
      phone: r.phone,
      maritalStatus: r.maritalStatus,
      isLinked: !!r.userId
    });
  });

  const familyById = new Map(families.map(f => [f._id.toString(), f]));
  users.forEach(u => {
    if (!u.familyId) return;
    const family = familyById.get(u.familyId.toString());
    if (!family) return;
    ctx.set(u._id.toString(), {
      isHead: family.headUserId.toString() === u._id.toString(),
      familyCode: family.familyCode,
      members: recordsByFamily.get(family._id.toString()) || []
    });
  });
  return ctx;
};

// GET /api/v1/member/census/summary (or /head/census/summary, /admin/census/summary)
exports.getCensusSummary = async (req, res) => {
  try {
    const commId = (req.communityId || req.user?.communityId?._id || req.user?.communityId || 'global').toString();
    // Optional ?city= narrows every number to that city (applyScopeFilter reads it).
    const selectedCity = (req.query.city && req.query.city !== 'all' && req.query.city !== 'All') ? String(req.query.city).trim() : '';
    const selectedSubCommunity = (req.query.subCommunity && req.query.subCommunity !== 'all' && req.query.subCommunity !== 'All') ? String(req.query.subCommunity).trim() : '';
    const selectedCommunityId = req.query.communityId && req.query.communityId !== 'all' ? String(req.query.communityId) : '';
    // In the member app every member (Local Heads too) may browse all cities of their
    // community; the app opens on their own city. Only the Head panel keeps a Local Head
    // to their city, so the two views are cached separately.
    const memberView = String(req.originalUrl || '').includes('/member/census');
    const scopeReq = memberView && !selectedCity ? { ...req, query: { ...req.query, city: 'all' } } : req;
    const viewKey = memberView ? 'member' : `panel_${req.user?._id || ''}`;
    const cacheKey = `census_summary_${viewKey}_${commId}_${selectedCommunityId || 'all'}_${selectedSubCommunity.toLowerCase() || 'all'}_${selectedCity.toLowerCase() || 'all'}`;
    const cached = cacheService.get(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const filter = applyScopeFilter(scopeReq, censusPeople(), { includeUnassignedCity: selectedCity.toLowerCase() === 'indore' });
    if (selectedSubCommunity) {
      const escapedSubCommunity = selectedSubCommunity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.subCommunity = new RegExp(`^${escapedSubCommunity}$`, 'i');
    }

    const users = await User.find(filter)
      .select('name gender dob age city maritalStatus qualification profession phone role communityId familyMembers familyId subCommunity accountStatus profileImage avatar')
      .lean();
    const familyContext = await buildFamilyContext(users);

    let totalUsers = users.length;
    let totalEmbeddedMembers = 0;
    let inactiveMembersCount = 0;
    let dummyMembersCount = 0;

    let males = [];
    let females = [];
    let kids = [];
    let jointFamilies = [];
    let nuclearFamilies = [];
    const cityMap = {};
    const ageBrackets = { '18-25': 0, '26-35': 0, '36-50': 0, '50+': 0, '0-17': 0 };

    users.forEach(u => {
      const uAge = computeAge(u.dob, u.age);
      const uCity = tidyCity(u.city) || 'Indore';
      cityMap[uCity] = (cityMap[uCity] || 0) + 1;

      const rawStatus = u.maritalStatus ? u.maritalStatus.trim() : '';
      const primaryMemberObj = {
        id: u._id,
        name: u.name,
        fatherName: `${u.name}'s Family`,
        age: uAge,
        city: uCity,
        phone: u.phone || '',
        avatar: u.profileImage || u.avatar || null,
        maritalStatus: rawStatus ? classifyMaritalStatus(rawStatus) : (uAge < 18 ? 'Single' : 'Not Specified'),
        // Registered on ApniSamaj = Active (unless deactivated/blocked)
        active: !['inactive', 'blocked'].includes(u.accountStatus),
        memberStatus: 'Active',
        relation: 'Head',
        education: u.qualification || 'Graduate',
        profession: u.profession || 'Professional'
      };

      if (uAge < 18) {
        kids.push({ ...primaryMemberObj, gender: isFemaleGender(u.gender) ? 'Girl' : 'Boy' });
        ageBrackets['0-17']++;
      } else if (isFemaleGender(u.gender)) {
        females.push(primaryMemberObj);
        if (uAge >= 18 && uAge <= 25) ageBrackets['18-25']++;
        else if (uAge >= 26 && uAge <= 35) ageBrackets['26-35']++;
        else if (uAge >= 36 && uAge <= 50) ageBrackets['36-50']++;
        else ageBrackets['50+']++;
      } else {
        males.push(primaryMemberObj);
        if (uAge >= 18 && uAge <= 25) ageBrackets['18-25']++;
        else if (uAge >= 26 && uAge <= 35) ageBrackets['26-35']++;
        else if (uAge >= 36 && uAge <= 50) ageBrackets['36-50']++;
        else ageBrackets['50+']++;
      }

      // Process family members — from Family Tree records when the user has a family,
      // otherwise from the legacy embedded array.
      const famCtx = familyContext.get(u._id.toString());
      // Non-head members of a Family are covered by their head's family unit
      if (famCtx && !famCtx.isHead) return;
      const famMembers = famCtx ? famCtx.members : legacyRoster(u);
      // Linked relatives are registered users, already counted above as primary members
      const countableFamilyMembers = famMembers.filter(fm => !fm.isLinked).length;
      totalEmbeddedMembers += countableFamilyMembers;
      cityMap[uCity] = (cityMap[uCity] || 0) + countableFamilyMembers;

      const famMales = [];
      const famFemales = [];
      const famKids = [];

      famMembers.forEach((fm, idx) => {
        const fmAge = computeAge(fm.dob, fm.age);
        const isChild = fmAge < 18 || /son|daughter|grandson|granddaughter|child/i.test(fm.relation || '');
        const isFemale = isFemaleGender(fm.gender) || /wife|mother|daughter|sister|grandmother|aunt/i.test(fm.relation || '');
        const fmRawStatus = fm.maritalStatus ? fm.maritalStatus.trim() : (isChild ? 'Single' : '');

        const fmObj = {
          id: `fm_${u._id}_${idx}`,
          name: fm.name,
          fatherName: u.name,
          age: fmAge,
          city: uCity,
          phone: fm.phone || fm.mobile || u.phone || '',
          maritalStatus: fmRawStatus ? classifyMaritalStatus(fmRawStatus) : 'Not Specified',
          // Family-added relatives without a ApniSamaj account are inactive (dummy = no mobile)
          active: false,
          memberStatus: (fm.phone || fm.mobile) ? 'Inactive' : 'Dummy',
          isFamilyRecord: true,
          relation: fm.relation || 'Family Member',
          education: 'Graduate',
          profession: 'Family Member'
        };

        // Linked relatives are registered users, already counted as primary members —
        // list them in the family unit only
        const countGlobally = !fm.isLinked;
        if (countGlobally) {
          if (fm.phone || fm.mobile) inactiveMembersCount++;
          else dummyMembersCount++;
        }
        const bumpAgeBracket = () => {
          if (!countGlobally) return;
          if (fmAge >= 18 && fmAge <= 25) ageBrackets['18-25']++;
          else if (fmAge >= 26 && fmAge <= 35) ageBrackets['26-35']++;
          else if (fmAge >= 36 && fmAge <= 50) ageBrackets['36-50']++;
          else ageBrackets['50+']++;
        };

        if (isChild && fmAge < 18) {
          if (countGlobally) {
            kids.push({ ...fmObj, gender: isFemale ? 'Girl' : 'Boy' });
            ageBrackets['0-17']++;
          }
          famKids.push({ name: fm.name, age: fmAge, gender: isFemale ? 'Girl' : 'Boy', relation: fm.relation });
        } else if (isFemale) {
          if (countGlobally) females.push(fmObj);
          famFemales.push({ name: fm.name, age: fmAge, relation: fm.relation });
          bumpAgeBracket();
        } else {
          if (countGlobally) males.push(fmObj);
          famMales.push({ name: fm.name, age: fmAge, relation: fm.relation });
          bumpAgeBracket();
        }
      });

      // Classify Family Unit
      const joint = isJointFamily({ familyMembers: famMembers });
      const familyUnit = {
        id: `fam_${u._id}`,
        familyCode: famCtx ? famCtx.familyCode : null,
        name: `${u.name} परिवार`,
        headId: u._id,
        headName: u.name,
        city: uCity,
        type: joint ? 'Joint' : 'Nuclear',
        membersCount: 1 + famMembers.length,
        malesCount: 1 + famMales.length,
        femalesCount: famFemales.length,
        kidsCount: famKids.length,
        phone: u.phone || '',
        members: {
          males: [{ name: u.name, age: uAge, relation: 'Self (मुखिया)' }, ...famMales],
          females: famFemales,
          kids: famKids
        }
      };

      if (joint) {
        jointFamilies.push(familyUnit);
      } else {
        nuclearFamilies.push(familyUnit);
      }
    });

    const totalMembers = totalUsers + totalEmbeddedMembers;

    // Active Cities Breakdown list
    let citiesBreakdown = Object.keys(cityMap).map(cityName => ({
      name: cityName,
      count: cityMap[cityName]
    })).sort((a, b) => b.count - a.count);

    // When one city is selected, still return every city of the community so the
    // member can switch to another one.
    if (selectedCity) {
      const reqAllCities = { ...req, query: { ...req.query, city: memberView ? 'all' : undefined } };
      const allFilter = applyScopeFilter(reqAllCities, censusPeople());
      if (selectedSubCommunity) {
        const escapedSubCommunity = selectedSubCommunity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        allFilter.subCommunity = new RegExp(`^${escapedSubCommunity}$`, 'i');
      }
      const cityUsers = await User.find(allFilter)
        .select('name city familyId familyMembers')
        .lean();
      const cityFamilyContext = await buildFamilyContext(cityUsers);
      const countsByCity = {};
      cityUsers.forEach(cityUser => {
        const cityName = tidyCity(cityUser.city) || 'Indore';
        const familyCtx = cityFamilyContext.get(cityUser._id.toString());
        const familyRecords = familyCtx
          ? (familyCtx.isHead ? familyCtx.members : [])
          : legacyRoster(cityUser);
        countsByCity[cityName] = (countsByCity[cityName] || 0) + 1 + familyRecords.filter(member => !member.isLinked).length;
      });
      citiesBreakdown = Object.entries(countsByCity)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
    }

    // Active Events Count from Event model
    const eventFilter = applyScopeFilter(req, { isDeleted: { $ne: true } });
    const eventsCount = await Event.countDocuments(eventFilter).catch(() => 0);

    // Aggregate Marital Status Breakdown across all members
    const maritalStatusBreakdown = {
      single: 0,
      married: 0,
      other: 0,
      notSpecified: 0
    };

    [...males, ...females, ...kids].forEach(m => {
      const cat = classifyMaritalStatus(m.maritalStatus);
      if (cat === 'Single') maritalStatusBreakdown.single++;
      else if (cat === 'Married') maritalStatusBreakdown.married++;
      else if (cat === 'Other') maritalStatusBreakdown.other++;
      else maritalStatusBreakdown.notSpecified++;
    });

    const payload = {
      success: true,
      status: 'success',
      data: {
        summary: {
          totalMembers,
          totalUsers,
          totalEmbeddedMembers,
          // Active = registered on ApniSamaj; Inactive/Dummy = added by family, not registered
          activeMembersCount: totalUsers,
          inactiveMembersCount,
          dummyMembersCount,
          malesCount: males.length,
          femalesCount: females.length,
          kidsCount: kids.length,
          totalFamiliesCount: jointFamilies.length + nuclearFamilies.length,
          jointFamiliesCount: jointFamilies.length,
          nuclearFamiliesCount: nuclearFamilies.length,
          activeCitiesCount: citiesBreakdown.length,
          eventsCount,
          maritalStatusBreakdown
        },
        males,
        females,
        kids,
        families: [...jointFamilies, ...nuclearFamilies],
        citiesBreakdown,
        selectedCity,
        ageBrackets
      }
    };

    cacheService.set(cacheKey, payload, 120);
    res.status(200).json(payload);
  } catch (error) {
    console.error('Census Summary Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/v1/member/census/members — Get filtered member list for Census sub-views
exports.getCensusMembers = async (req, res) => {
  try {
    const { gender, city, ageGroup, maritalStatus, search } = req.query;
    const selectedSubCommunity = req.query.subCommunity && req.query.subCommunity !== 'all' && req.query.subCommunity !== 'All'
      ? String(req.query.subCommunity).trim()
      : '';
    // status: all | active (registered) | inactive (approved family-added members without an account)
    const status = (req.query.status || 'all').toLowerCase();

    const baseFilter = censusPeople();
    if (gender && gender !== 'all') {
      baseFilter.gender = { $in: gender.toLowerCase() === 'male' ? ['Male', 'male', 'M', 'm'] : ['Female', 'female', 'F', 'f'] };
    }
    if (city && city !== 'all') {
      baseFilter.city = city;
    }
    if (maritalStatus && maritalStatus !== 'all') {
      baseFilter.maritalStatus = maritalStatus;
    }

    const filter = applyScopeFilter(req, baseFilter, { includeUnassignedCity: String(city || '').toLowerCase() === 'indore' });
    if (selectedSubCommunity) {
      const escapedSubCommunity = selectedSubCommunity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.subCommunity = new RegExp(`^${escapedSubCommunity}$`, 'i');
    }

    const searchRegex = search && search.trim()
      ? new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
      : null;
    if (searchRegex) {
      // AND with the community scope ($or) instead of overwriting it
      filter.$and = [...(filter.$and || []), { $or: [
        { name: searchRegex },
        { phone: searchRegex },
        { city: searchRegex },
        { profession: searchRegex }
      ] }];
    }

    const users = status === 'inactive' ? [] : await User.find(filter)
      .select('name gender dob age city maritalStatus qualification profession phone role communityId familyId subCommunity familyMembers accountStatus')
      .lean();
    const memberFamilyContext = await buildFamilyContext(users);

    const familyScopeFilter = applyScopeFilter(req, censusPeople(), {
      includeUnassignedCity: String(city || '').toLowerCase() === 'indore'
    });
    if (selectedSubCommunity) {
      const escapedSubCommunity = selectedSubCommunity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      familyScopeFilter.subCommunity = new RegExp(`^${escapedSubCommunity}$`, 'i');
    }
    const scopedHeadUserIds = await User.distinct('_id', familyScopeFilter);
    const scopedFamilyIds = await Family.distinct('_id', {
      headUserId: { $in: scopedHeadUserIds },
      status: 'active'
    });

    const members = [];
    users.forEach(u => {
      const uAge = computeAge(u.dob, u.age);
      members.push({
        id: u._id,
        name: u.name,
        fatherName: `${u.name}'s Family`,
        gender: normalizeGender(u.gender) || 'Male',
        age: uAge,
        city: tidyCity(u.city) || 'Indore',
        phone: u.phone || '',
        maritalStatus: u.maritalStatus || 'Married',
        subCommunity: u.subCommunity || '',
        active: !['inactive', 'blocked'].includes(u.accountStatus),
        memberStatus: 'Active',
        relation: 'Head',
        education: u.qualification || 'Graduate',
        profession: u.profession || 'Professional'
      });

      // Keep the legacy embedded family roster visible until it is migrated to
      // approved FamilyMember records. Family-backed users are listed below.
      if (!memberFamilyContext.has(u._id.toString())) {
        legacyRoster(u).forEach((fm, index) => {
          const age = computeAge(fm.dob, fm.age);
          const memberGender = fm.gender || '';
          const memberCity = tidyCity(u.city) || 'Indore';
          if (gender && gender !== 'all' && normalizeGender(memberGender).toLowerCase() !== String(gender).toLowerCase()) return;
          if (city && city !== 'all' && memberCity !== tidyCity(city)) return;
          if (maritalStatus && maritalStatus !== 'all' && fm.maritalStatus !== maritalStatus) return;
          if (searchRegex && !searchRegex.test(`${fm.name || ''} ${fm.phone || fm.mobile || ''} ${memberCity}`)) return;
          members.push({
            id: `legacy_${u._id}_${index}`,
            name: fm.name || 'Family Member',
            fatherName: `${u.name}'s Family`,
            gender: normalizeGender(memberGender),
            age,
            city: memberCity,
            phone: fm.phone || fm.mobile || '',
            maritalStatus: fm.maritalStatus || '',
            subCommunity: u.subCommunity || '',
            active: false,
            memberStatus: (fm.phone || fm.mobile) ? 'Inactive' : 'Dummy',
            isFamilyRecord: true,
            relation: fm.relation || 'Family Member',
            education: fm.qualification || '',
            profession: fm.profession || 'Family Member'
          });
        });
      }
    });

    // Approved family-added members without an account: listed as Inactive (Dummy = no mobile),
    // counted in the Jangana like everyone else
    if (status !== 'active') {
      const recordBase = {
        isRemoved: false,
        userId: null,
        approvalStatus: 'approved',
        linkStatus: { $ne: 'declined' },
        relationToHead: { $ne: 'Self' }
      };
      recordBase.familyId = { $in: scopedFamilyIds };
      if (gender && gender !== 'all') recordBase.gender = { $in: gender.toLowerCase() === 'male' ? ['Male', 'male', 'M', 'm'] : ['Female', 'female', 'F', 'f'] };
      if (maritalStatus && maritalStatus !== 'all') recordBase.maritalStatus = maritalStatus;
      const recordReq = { ...req, query: { ...req.query, city: 'all' } };
      const recordFilter = applyScopeFilter(recordReq, recordBase, { includeUnassignedCity: String(city || '').toLowerCase() === 'indore' });
      if (searchRegex) {
        recordFilter.$and = [...(recordFilter.$and || []), { $or: [{ name: searchRegex }, { phone: searchRegex }, { city: searchRegex }] }];
      }

      const records = await FamilyMember.find(recordFilter)
        .populate({ path: 'familyId', select: 'familyCode headUserId', populate: { path: 'headUserId', select: 'name city subCommunity' } })
        .populate('addedBy', 'name')
        .lean();
      records.forEach(r => {
        const familyHead = r.familyId?.headUserId && typeof r.familyId.headUserId === 'object' ? r.familyId.headUserId : null;
        members.push({
          id: r._id,
          name: r.name,
          fatherName: familyHead?.name ? `${familyHead.name}'s Family` : (r.addedBy?.name ? `${r.addedBy.name}'s Family` : 'Family Member'),
          gender: normalizeGender(r.gender),
          age: computeAge(r.dob, r.age),
          city: tidyCity(familyHead?.city || r.city) || 'Indore',
          phone: r.phone || '',
          maritalStatus: r.maritalStatus || '',
          subCommunity: familyHead?.subCommunity || '',
          active: false,
          memberStatus: r.phone ? 'Inactive' : 'Dummy',
          isFamilyRecord: true,
          relation: r.relationToHead === 'Relative' && r.relationNote ? r.relationNote : r.relationToHead,
          familyCode: r.familyId?.familyCode || '',
          memberCode: r.memberCode,
          education: '',
          profession: r.occupation || 'Family Member'
        });
      });
    }

    res.status(200).json({
      success: true,
      count: members.length,
      data: members
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/v1/member/census/update-request — Submit Census Data Update Request
exports.createUpdateRequest = async (req, res) => {
  try {
    const { memberName, relation, phone, fieldToUpdate, newValue, reason } = req.body;

    if (!memberName || !newValue || !reason) {
      return res.status(400).json({ success: false, message: 'Member name, new value, and reason are required.' });
    }

    const payload = inheritTenantPayload(req, {
      applicantId: req.user._id,
      memberName,
      relation: relation || 'Self',
      phone: phone || req.user.phone || '',
      fieldToUpdate: fieldToUpdate || 'Name',
      newValue,
      reason,
      status: 'Pending'
    });

    const updateReq = new CensusUpdateRequest(payload);
    await updateReq.save();

    // Notify Community Head of pending census update request
    if (payload.communityId) {
      const headUser = await User.findOne({ communityId: payload.communityId, role: 'head', isBlocked: { $ne: true } }).select('_id').lean();
      if (headUser) {
        await createNotification({
          userId: headUser._id,
          communityId: payload.communityId,
          module: 'census',
          type: 'census_update_submitted',
          title: 'Census Update Request 📋',
          message: `${req.user?.name || 'A member'} submitted a census update request for "${memberName}".`,
          icon: '📋',
          priority: 'high',
          actionUrl: '/head/census',
          referenceId: updateReq._id,
          referenceType: 'CensusUpdateRequest'
        });
      }
    }

    res.status(201).json({
      success: true,
      message: 'Census data update request submitted successfully for review.',
      data: updateReq
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// GET /api/v1/head/census/update-requests (or /admin/census/update-requests)
exports.getUpdateRequests = async (req, res) => {
  try {
    const { status, subCommunity, city } = req.query;
    const baseFilter = {};
    if (status && status !== 'all') {
      baseFilter.status = status;
    }

    const filter = applyScopeFilter({ ...req, query: { ...req.query, city: 'all' } }, baseFilter);
    if ((subCommunity && subCommunity !== 'all') || (city && city !== 'all')) {
      const applicantFilter = applyScopeFilter(req, { accountStatus: { $ne: 'deleted' } }, { includeUnassignedCity: String(city || '').toLowerCase() === 'indore' });
      if (subCommunity && subCommunity !== 'all') {
        const escapedSubCommunity = String(subCommunity).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        applicantFilter.subCommunity = new RegExp(`^${escapedSubCommunity}$`, 'i');
      }
      const applicantIds = await User.distinct('_id', applicantFilter);
      filter.applicantId = { $in: applicantIds };
    }

    const requests = await CensusUpdateRequest.find(filter)
      .populate('applicantId', 'name phone avatar role')
      .populate('communityId', 'name code')
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// PATCH /api/v1/head/census/update-requests/:id — Review/Moderate request status
exports.updateRequestStatus = async (req, res) => {
  try {
    const { status, reviewNote } = req.body;
    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be Approved or Rejected.' });
    }

    const updateReq = await CensusUpdateRequest.findById(req.params.id);
    if (!updateReq) {
      return res.status(404).json({ success: false, message: 'Update request not found.' });
    }

    updateReq.status = status;
    updateReq.reviewedBy = req.user._id;
    if (reviewNote) updateReq.reviewNote = reviewNote;

    await updateReq.save();

    // Trigger In-App Notification + Push Notification to Member
    const notifType = status === 'Approved' ? 'census_request_approved' : 'census_request_rejected';
    const notifTitle = status === 'Approved' ? 'Census Request Approved ✅' : 'Census Request Declined ❌';
    const notifMessage = status === 'Approved'
      ? `Your census update request for "${updateReq.memberName}" has been approved.`
      : `Your census update request for "${updateReq.memberName}" was declined. Reason: ${reviewNote || 'Contact Head'}`;

    const notification = await createNotification({
      userId: updateReq.applicantId,
      communityId: updateReq.communityId,
      module: 'census',
      type: notifType,
      title: notifTitle,
      message: notifMessage,
      icon: status === 'Approved' ? '✅' : '❌',
      priority: 'high',
      actionUrl: '/member/census',
      referenceId: updateReq._id,
      referenceType: 'CensusUpdateRequest'
    });

    // Send FCM Push Notification (Push-Eligible Event)
    if (notification) {
      sendPushNotification({
        userId: updateReq.applicantId,
        notificationId: notification._id,
        type: notifType,
        title: notifTitle,
        message: notifMessage,
        icon: status === 'Approved' ? '✅' : '❌',
        actionUrl: '/member/census'
      }).catch(err => console.error('[CensusPushError]', err.message));
    }

    res.status(200).json({
      success: true,
      message: `Census update request ${status.toLowerCase()} successfully.`,
      data: updateReq
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/v1/member/census/family-link-request — Send family link request
exports.requestFamilyLink = async (req, res) => {
  try {
    const { targetUserId, relation } = req.body;
    if (!targetUserId) {
      return res.status(400).json({ success: false, message: 'Target user ID is required.' });
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Target user not found.' });
    }

    const notification = await createNotification({
      userId: targetUserId,
      communityId: targetUser.communityId || req.communityId,
      module: 'census',
      type: 'family_link_request',
      title: 'Family Link Request 👨‍👩‍👧',
      message: `${req.user?.name || 'A member'} sent a request to link as your ${relation || 'Family Member'}.`,
      icon: '👨‍👩‍👧',
      priority: 'high',
      actionUrl: '/member/census/family',
      referenceId: req.user._id,
      referenceType: 'User'
    });

    if (notification) {
      sendPushNotification({
        userId: targetUserId,
        notificationId: notification._id,
        type: 'family_link_request',
        title: 'Family Link Request 👨‍👩‍👧',
        message: `${req.user?.name || 'A member'} sent a request to link as your ${relation || 'Family Member'}.`,
        icon: '👨‍👩‍👧',
        actionUrl: '/member/census/family'
      }).catch(err => console.error('[FamilyLinkPushError]', err.message));
    }

    res.status(200).json({
      success: true,
      message: 'Family link request sent successfully.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
