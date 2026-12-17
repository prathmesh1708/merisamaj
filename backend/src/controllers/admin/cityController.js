const City = require('../../models/City');
const Community = require('../../models/Community');
const User = require('../../models/User');
const Campaign = require('../../models/Campaign');
const mongoose = require('mongoose');
const { canonicalState } = require('../../utils/indianStates');

const MAX_IMPORT_ROWS = 2000;
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactCI = (s) => new RegExp(`^\\s*${escapeRegex(String(s).trim())}\\s*$`, 'i');

/**
 * The city this one would duplicate: same name in the same state, and — when a district
 * is given — in that district or in an old entry without a district. Villages with the
 * same name in different districts are different places.
 */
const findDuplicateCity = async ({ name, state, district, excludeId }) => {
  const query = { name: exactCI(name), state: exactCI(state) };
  if (district) query.district = { $in: [exactCI(district), '', null] };
  if (excludeId) query._id = { $ne: excludeId };
  return City.findOne(query).select('name district').lean();
};

exports.findDuplicateCity = findDuplicateCity;

const duplicateMessage = (dup, state) => (dup.district
  ? `${dup.name} is already registered in ${dup.district} district (${state}).`
  : `${dup.name} is already registered in ${state} without a district — edit that city and set its district instead.`);


// @desc    Get all cities with usage statistics
// @route   GET /api/v1/admin/cities
// @access  Private/Admin
exports.getCities = async (req, res) => {
  try {
    const cities = await City.find().sort({ name: 1 }).lean();
    
    // For each city, calculate how many communities use it, and how many users are in it
    const enrichedCities = await Promise.all(cities.map(async (city) => {
      // Count communities mapping this city
      const communitiesCount = await Community.countDocuments({ cityIds: city._id });
      
      // Count users mapping this city (either by matching name temporarily, or by future cityId)
      // Since users currently have a String 'city', we match by string name for now.
      const membersCount = await User.countDocuments({ 
        role: 'user',
        $or: [
          { city: new RegExp(`^${city.name}$`, 'i') }, // Match by exact string for backward compatibility
          { cityId: city._id } // Future proofing
        ]
      });

      return {
        ...city,
        communitiesCount,
        membersCount
      };
    }));

    res.status(200).json({
      status: 'success',
      count: enrichedCities.length,
      data: enrichedCities
    });
  } catch (error) {
    console.error('Get Cities Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to fetch cities' });
  }
};

// @desc    Create a new city
// @route   POST /api/v1/admin/cities
// @access  Private/Admin
exports.createCity = async (req, res) => {
  try {
    const { code, country, isActive } = req.body;
    const name = String(req.body.name || '').trim();
    // "mp" / "Madhy Pradesh" → "Madhya Pradesh", so one state isn't listed several times
    const state = canonicalState(req.body.state) || 'Madhya Pradesh';
    const district = String(req.body.district || '').trim();

    if (!name) {
      return res.status(400).json({ status: 'fail', message: 'City name is required' });
    }
    if (name.length > 100 || district.length > 100) {
      return res.status(400).json({ status: 'fail', message: 'Name is too long' });
    }

    const duplicate = await findDuplicateCity({ name, state, district });
    if (duplicate) {
      return res.status(400).json({ status: 'fail', message: duplicateMessage(duplicate, state) });
    }

    const city = await City.create({
      name,
      code,
      state,
      district,
      country: country || 'India',
      isActive: isActive !== undefined ? isActive : true,
      createdBy: req.user.id
    });

    res.status(201).json({
      status: 'success',
      data: city
    });
  } catch (error) {
    console.error('Create City Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to create city' });
  }
};

// @desc    Update a city
// @route   PUT /api/v1/admin/cities/:id
// @access  Private/Admin
exports.updateCity = async (req, res) => {
  try {
    const { code, country, isActive } = req.body;
    const name = req.body.name !== undefined ? String(req.body.name || '').trim() : undefined;
    const state = req.body.state !== undefined ? canonicalState(req.body.state) : undefined;
    const district = req.body.district !== undefined ? String(req.body.district || '').trim() : undefined;

    const city = await City.findById(req.params.id);
    if (!city) {
      return res.status(404).json({ status: 'fail', message: 'City not found' });
    }
    if ((name && name.length > 100) || (district && district.length > 100)) {
      return res.status(400).json({ status: 'fail', message: 'Name is too long' });
    }

    const nextName = name || city.name;
    const nextState = state || city.state;
    const nextDistrict = district !== undefined ? district : (city.district || '');

    // Check duplicate if name / state / district changed
    if (nextName !== city.name || nextState !== city.state || nextDistrict !== (city.district || '')) {
      const duplicate = await findDuplicateCity({ name: nextName, state: nextState, district: nextDistrict, excludeId: city._id });
      if (duplicate) {
        return res.status(400).json({ status: 'fail', message: duplicateMessage(duplicate, nextState) });
      }
    }

    if (name) city.name = name;
    if (code !== undefined) city.code = code;
    if (state) city.state = state;
    if (district !== undefined) city.district = district;
    if (country) city.country = country;
    if (isActive !== undefined) city.isActive = isActive;

    await city.save();

    res.status(200).json({
      status: 'success',
      data: city
    });
  } catch (error) {
    console.error('Update City Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to update city' });
  }
};

// @desc    Import cities in bulk (rows from the admin's CSV file)
//          A row whose name + state already exists updates that city's code /
//          country / status (only the cells that are filled); other rows add new cities.
// @route   POST /api/v1/admin/cities/import   body: { rows: [{ name, code, district, state, country, status }] }
// @access  Private/Admin
const parseStatus = (value) => {
  const v = String(value ?? '').trim().toLowerCase();
  if (!v) return undefined;
  if (['active', 'enabled', 'enable', 'yes', 'true', '1', 'on'].includes(v)) return true;
  if (['disabled', 'disable', 'inactive', 'no', 'false', '0', 'off'].includes(v)) return false;
  return undefined;
};

exports.importCities = async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
    if (!rows || rows.length === 0) {
      return res.status(400).json({ status: 'fail', message: 'The file has no city rows.' });
    }
    if (rows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ status: 'fail', message: `Import at most ${MAX_IMPORT_ROWS} cities at a time.` });
    }

    const result = { created: 0, updated: 0, unchanged: 0, skipped: [] };
    const seen = new Set(); // same city twice in one file

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i] || {};
      const line = Number(row.line) || i + 2; // +2: header is line 1
      const name = String(row.name ?? '').trim();
      const state = canonicalState(row.state ?? '');
      const district = String(row.district ?? '').trim();
      const code = String(row.code ?? '').trim().toUpperCase();
      const country = String(row.country ?? '').trim();
      const isActive = parseStatus(row.status);

      if (!name) { result.skipped.push({ line, reason: 'City name is empty' }); continue; }
      if (name.length > 100 || state.length > 100 || district.length > 100 || code.length > 20 || country.length > 60) {
        result.skipped.push({ line, name, reason: 'A value is too long' });
        continue;
      }
      const key = `${name.toLowerCase()}|${district.toLowerCase()}|${state.toLowerCase()}`;
      if (seen.has(key)) { result.skipped.push({ line, name, reason: 'Repeated in this file' }); continue; }
      seen.add(key);

      // Match by name + state (+ district: that district, or an old entry without one);
      // a row without a state matches by name alone. Only a single match is updated.
      const match = { name: exactCI(name) };
      if (state) match.state = exactCI(state);
      if (district) match.district = { $in: [exactCI(district), '', null] };
      const matches = await City.find(match).limit(2);
      if (matches.length > 1) {
        result.skipped.push({ line, name, reason: state ? 'Several cities have this name in this state — add the District column' : 'Several cities have this name — add the State column' });
        continue;
      }
      const existing = matches[0] || null;

      try {
        if (existing) {
          let changed = false;
          if (code && existing.code !== code) { existing.code = code; changed = true; }
          if (district && !existing.district) { existing.district = district; changed = true; }
          if (country && existing.country !== country) { existing.country = country; changed = true; }
          if (isActive !== undefined && existing.isActive !== isActive) { existing.isActive = isActive; changed = true; }
          if (changed) { await existing.save(); result.updated += 1; } else { result.unchanged += 1; }
        } else {
          await City.create({
            name,
            code: code || undefined,
            state: state || 'Madhya Pradesh',
            district,
            country: country || 'India',
            isActive: isActive !== undefined ? isActive : true,
            createdBy: req.user.id
          });
          result.created += 1;
        }
      } catch (err) {
        result.skipped.push({
          line,
          name,
          reason: err?.code === 11000 ? 'A city with this name and state already exists' : 'Could not be saved'
        });
      }
    }

    res.status(200).json({
      status: 'success',
      message: `Import done: ${result.created} added, ${result.updated} updated, ${result.unchanged} unchanged, ${result.skipped.length} skipped.`,
      data: result
    });
  } catch (error) {
    console.error('Import Cities Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to import cities' });
  }
};

// @desc    Cities / villages known in a district, for the admin "City / Village" picker:
//          ones already registered, the district's own name, and the city / village
//          names members typed during onboarding (with how many members typed each).
// @route   GET /api/v1/admin/cities/places?state=&district=
// @access  Private/Admin
exports.getPlaces = async (req, res) => {
  try {
    const state = String(req.query.state || '').trim();
    const district = String(req.query.district || '').trim();
    if (!state || !district || state.length > 100 || district.length > 100) {
      return res.status(400).json({ status: 'fail', message: 'State and district are required' });
    }

    const places = new Map(); // lower-case name → { name, registered, active, members }
    const add = (rawName, patch) => {
      const name = String(rawName || '').trim().replace(/s+/g, ' ');
      if (!name || name.length > 60) return;
      const key = name.toLowerCase();
      const entry = places.get(key) || { name, registered: false, active: false, members: 0 };
      places.set(key, { ...entry, ...patch, members: entry.members + (patch.members || 0) });
    };

    const [registered, typedByMembers] = await Promise.all([
      City.find({ state: exactCI(state), district: exactCI(district) }).select('name isActive').lean(),
      User.aggregate([
        { $match: { state: exactCI(state), district: exactCI(district), city: { $type: 'string', $nin: [''] } } },
        { $group: { _id: { $toLower: { $trim: { input: '$city' } } }, name: { $first: { $trim: { input: '$city' } } }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 500 }
      ])
    ]);

    add(district, {}); // the district headquarters usually has the district's name
    typedByMembers.forEach(p => add(p.name, { members: p.count }));
    registered.forEach(c => add(c.name, { registered: true, active: c.isActive !== false, name: c.name }));

    const data = [...places.values()].sort((a, b) => a.name.localeCompare(b.name));
    res.status(200).json({ status: 'success', count: data.length, data });
  } catch (error) {
    console.error('Get City Places Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to load cities / villages' });
  }
};

// @desc    Toggle city status (enable/disable)
// @route   PATCH /api/v1/admin/cities/:id/status
// @access  Private/Admin
exports.toggleCityStatus = async (req, res) => {
  try {
    const city = await City.findById(req.params.id);
    if (!city) {
      return res.status(404).json({ status: 'fail', message: 'City not found' });
    }

    city.isActive = !city.isActive;
    await city.save();

    res.status(200).json({
      status: 'success',
      data: city
    });
  } catch (error) {
    console.error('Toggle City Status Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to toggle city status' });
  }
};

// @desc    Get city statistics
// @route   GET /api/v1/admin/cities/:id/statistics
// @access  Private/Admin
exports.getCityStatistics = async (req, res) => {
  try {
    const city = await City.findById(req.params.id);
    if (!city) {
      return res.status(404).json({ status: 'fail', message: 'City not found' });
    }

    // Total communities assigned this city
    const totalCommunities = await Community.countDocuments({ cityIds: city._id });

    // Since members currently use string city names, query by regex
    const cityRegex = new RegExp(`^${city.name}$`, 'i');

    const totalMembers = await User.countDocuments({ role: 'user', city: cityRegex });
    const activeMembers = await User.countDocuments({ role: 'user', city: cityRegex, verificationStatus: 'verified' });
    const professionals = await User.countDocuments({ city: cityRegex, profession: { $exists: true, $ne: '' } });
    const matrimonialProfiles = await User.countDocuments({ city: cityRegex, maritalStatus: { $exists: true, $ne: '' } });
    
    // For events (campaigns), if they have a location matching
    const events = await Campaign.countDocuments({ location: cityRegex });

    res.status(200).json({
      status: 'success',
      data: {
        city: city.name,
        totalCommunities,
        totalMembers,
        activeMembers,
        professionals,
        matrimonialProfiles,
        events
      }
    });
  } catch (error) {
    console.error('City Statistics Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to fetch city statistics' });
  }
};

// @desc    Communities and members of a city (for the admin "View" drawer)
// @route   GET /api/v1/admin/cities/:id/details
// @access  Private/Admin
exports.getCityDetails = async (req, res) => {
  try {
    const city = await City.findById(req.params.id).lean();
    if (!city) {
      return res.status(404).json({ status: 'fail', message: 'City not found' });
    }

    const escaped = city.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cityRegex = new RegExp(`^\\s*${escaped}\\s*$`, 'i');

    const [communities, members] = await Promise.all([
      Community.find({ cityIds: city._id })
        .select('name logoUrl isActive inactiveCityIds headId')
        .populate('headId', 'name phone')
        .sort({ name: 1 })
        .lean(),
      User.find({ role: 'user', city: cityRegex })
        .select('name phone avatar accountStatus verificationStatus communityId subCommunity createdAt')
        .populate('communityId', 'name')
        .sort({ name: 1 })
        .limit(1000)
        .lean()
    ]);

    // Members per community within this city
    const countByCommunity = {};
    members.forEach((m) => {
      const cid = m.communityId?._id?.toString();
      if (!cid) return;
      if (!countByCommunity[cid]) countByCommunity[cid] = { total: 0, active: 0 };
      countByCommunity[cid].total += 1;
      if (m.accountStatus === 'active') countByCommunity[cid].active += 1;
    });

    // Communities that have members living here but don't list this city in cityIds
    const mappedIds = new Set(communities.map((c) => c._id.toString()));
    const unmappedIds = Object.keys(countByCommunity).filter((id) => !mappedIds.has(id));
    const unmapped = unmappedIds.length
      ? await Community.find({ _id: { $in: unmappedIds } })
        .select('name logoUrl isActive inactiveCityIds headId')
        .populate('headId', 'name phone')
        .lean()
      : [];

    const toItem = (c, mapped) => {
      const disabledHere = (c.inactiveCityIds || []).some((id) => id.toString() === city._id.toString());
      const counts = countByCommunity[c._id.toString()] || { total: 0, active: 0 };
      return {
        _id: c._id,
        name: c.name,
        logoUrl: c.logoUrl,
        head: c.headId ? { name: c.headId.name, phone: c.headId.phone } : null,
        isActive: !!c.isActive && !disabledHere,
        mapped,
        membersCount: counts.total,
        activeMembersCount: counts.active
      };
    };

    const communityList = [
      ...communities.map((c) => toItem(c, true)),
      ...unmapped.map((c) => toItem(c, false))
    ].sort((a, b) => b.membersCount - a.membersCount || a.name.localeCompare(b.name));

    const memberList = members.map((m) => ({
      _id: m._id,
      name: m.name,
      phone: m.phone,
      avatar: m.avatar,
      accountStatus: m.accountStatus,
      verificationStatus: m.verificationStatus,
      communityId: m.communityId?._id || null,
      community: m.communityId?.name || null,
      subCommunity: m.subCommunity || null,
      joinedAt: m.createdAt,
      isActive: m.accountStatus === 'active'
    }));

    res.status(200).json({
      status: 'success',
      data: {
        communities: communityList,
        members: memberList,
        summary: {
          totalCommunities: communityList.length,
          activeCommunities: communityList.filter((c) => c.isActive).length,
          totalMembers: memberList.length,
          activeMembers: memberList.filter((m) => m.isActive).length
        }
      }
    });
  } catch (error) {
    console.error('City Details Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to fetch city details' });
  }
};
