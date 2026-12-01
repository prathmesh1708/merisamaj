const City = require('../../models/City');
const Community = require('../../models/Community');
const User = require('../../models/User');
const Campaign = require('../../models/Campaign');
const mongoose = require('mongoose');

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
    const { name, code, state, country, isActive } = req.body;

    if (!name) {
      return res.status(400).json({ status: 'fail', message: 'City name is required' });
    }

    // Check for duplicates (case insensitive name + state)
    const existingCity = await City.findOne({ 
      name: new RegExp(`^${name}$`, 'i'),
      state: new RegExp(`^${state || 'Madhya Pradesh'}$`, 'i')
    });

    if (existingCity) {
      return res.status(400).json({ status: 'fail', message: 'This city already exists for this state.' });
    }

    const city = await City.create({
      name,
      code,
      state: state || 'Madhya Pradesh',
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
    const { name, code, state, country, isActive } = req.body;

    const city = await City.findById(req.params.id);
    if (!city) {
      return res.status(404).json({ status: 'fail', message: 'City not found' });
    }

    // Check duplicate if name/state changed
    if (name && (name !== city.name || state !== city.state)) {
       const existingCity = await City.findOne({ 
        name: new RegExp(`^${name}$`, 'i'),
        state: new RegExp(`^${state || city.state}$`, 'i'),
        _id: { $ne: city._id }
      });
      if (existingCity) {
        return res.status(400).json({ status: 'fail', message: 'Another city with this name already exists in this state.' });
      }
    }

    if (name) city.name = name;
    if (code !== undefined) city.code = code;
    if (state) city.state = state;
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
// @route   POST /api/v1/admin/cities/import   body: { rows: [{ name, code, state, country, status }] }
// @access  Private/Admin
const MAX_IMPORT_ROWS = 2000;
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactCI = (s) => new RegExp(`^\\s*${escapeRegex(String(s).trim())}\\s*$`, 'i');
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
      const state = String(row.state ?? '').trim();
      const code = String(row.code ?? '').trim().toUpperCase();
      const country = String(row.country ?? '').trim();
      const isActive = parseStatus(row.status);

      if (!name) { result.skipped.push({ line, reason: 'City name is empty' }); continue; }
      if (name.length > 100 || state.length > 100 || code.length > 20 || country.length > 60) {
        result.skipped.push({ line, name, reason: 'A value is too long' });
        continue;
      }
      const key = `${name.toLowerCase()}|${state.toLowerCase()}`;
      if (seen.has(key)) { result.skipped.push({ line, name, reason: 'Repeated in this file' }); continue; }
      seen.add(key);

      // Match by name + state; a row without a state matches by name alone (only if unique)
      let existing = null;
      if (state) {
        existing = await City.findOne({ name: exactCI(name), state: exactCI(state) });
      } else {
        const byName = await City.find({ name: exactCI(name) }).limit(2);
        if (byName.length > 1) {
          result.skipped.push({ line, name, reason: 'Several cities have this name — add the State column' });
          continue;
        }
        existing = byName[0] || null;
      }

      try {
        if (existing) {
          let changed = false;
          if (code && existing.code !== code) { existing.code = code; changed = true; }
          if (country && existing.country !== country) { existing.country = country; changed = true; }
          if (isActive !== undefined && existing.isActive !== isActive) { existing.isActive = isActive; changed = true; }
          if (changed) { await existing.save(); result.updated += 1; } else { result.unchanged += 1; }
        } else {
          await City.create({
            name,
            code: code || undefined,
            state: state || 'Madhya Pradesh',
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
