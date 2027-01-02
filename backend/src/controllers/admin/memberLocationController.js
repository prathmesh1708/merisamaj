/**
 * The Admin places members into a sub-community's locations.
 *
 * A member is counted in a location when their city text is exactly that location's name.
 * During onboarding people typed things like "Aurangabad maharashtra", so they were in no
 * location and nobody could manage them there. Here the Admin corrects the address.
 */
const mongoose = require('mongoose');
const Community = require('../../models/Community');
const User = require('../../models/User');
const City = require('../../models/City');
const cacheService = require('../../utils/cacheService');
const { canonicalState } = require('../../utils/indianStates');
const { findDuplicateCity } = require('./cityController');
const { locationCityMap, membersOfSub, hasNoAddress, attachCityAsLocation } = require('./communityController');

const LIST_LIMIT = 500;
const clean = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const keyOf = (v) => String(v || '').trim().toLowerCase();

const inCommunity = (communityId) => ({
  $or: [{ communityId }, { assignedCommunityId: communityId }, { assignedCommunityIds: communityId }],
  accountStatus: { $ne: 'deleted' }
});

const loadCommunity = (id) => (mongoose.Types.ObjectId.isValid(id)
  ? Community.findById(id).populate('cityIds', 'name state district isActive').lean()
  : null);

// @desc    Members of one location (?city=), or — without it — everyone outside all
//          locations: an unknown city, or no city at all
// @route   GET /api/v1/admin/communities/:id/sub-communities/:subName/members
// @access  Admin
exports.listMembers = async (req, res) => {
  try {
    const community = await loadCommunity(req.params.id);
    if (!community) return res.status(404).json({ status: 'error', message: 'Community not found' });

    const subName = String(req.params.subName || '').trim();
    const all = await User.find({ communityId: community._id, role: 'user', accountStatus: { $ne: 'deleted' } })
      .select('communityId name phone avatar role accountType city district state pincode areaAddress subCommunity')
      .sort({ name: 1 })
      .lean();
    const members = membersOfSub(all, subName, community._id);
    const locations = locationCityMap(community, subName);

    const city = keyOf(req.query.city);
    const people = city
      ? members.filter(u => keyOf(u.city) === city)
      : members.filter(u => (keyOf(u.city) ? !locations.has(keyOf(u.city)) : hasNoAddress(u)));

    res.json({ success: true, data: { total: people.length, people: people.slice(0, LIST_LIMIT) } });
  } catch (error) {
    console.error('listMembers error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to load the members' });
  }
};

// @desc    Change a member's address and so the location they belong to
// @route   PATCH /api/v1/admin/communities/:id/members/:userId/location
//          { subName, location }                               → one of the existing locations
//          { subName, state, district, city, addLocation }     → another city / village;
//                                     addLocation also makes it a location of the sub-community
//          plus, in both cases: district (when the location has none), areaAddress, pincode
// @access  Admin
exports.setMemberLocation = async (req, res) => {
  const fail = (status, message) => res.status(status).json({ status: 'error', message });
  try {
    const community = await loadCommunity(req.params.id);
    if (!community) return fail(404, 'Community not found');
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) return fail(404, 'Member not found');
    const member = await User.findOne({ _id: req.params.userId, ...inCommunity(community._id) }).select('name').lean();
    if (!member) return fail(404, 'This member is not in this community.');

    const body = req.body || {};
    const subName = clean(body.subName, 100);
    const locations = locationCityMap(community, subName);
    const updates = {};

    if (body.pincode !== undefined) {
      const pincode = clean(body.pincode, 10);
      if (pincode && !/^[1-9]\d{5}$/.test(pincode)) return fail(400, 'Pincode must be 6 digits.');
      updates.pincode = pincode;
    }
    if (body.areaAddress !== undefined) updates.areaAddress = clean(body.areaAddress, 200);

    const typedCity = clean(body.city, 60);
    const place = locations.get(keyOf(body.location || typedCity));
    let locationAdded = false;

    // Locations are told apart by name only, so a same-named city of another state can't be one too
    if (place && !body.location && place.state && canonicalState(place.state) !== canonicalState(clean(body.state, 100))) {
      return fail(409, `There is already a location called ${place.name} in ${canonicalState(place.state)}. Add the state to this name, for example "${place.name} (${canonicalState(clean(body.state, 100)) || 'other state'})".`);
    }

    let targetCityId = null;

    if (place) {
      updates.city = place.name;
      const state = canonicalState(place.state) || canonicalState(clean(body.state, 100));
      if (state) updates.state = state; // unknown: keep what the member has
      updates.district = place.district || clean(body.district, 100);
      targetCityId = place.cityId || place._id || null;
    } else if (body.location) {
      return fail(400, `${clean(body.location, 60)} is not a location here any more. Reload the page and try again.`);
    } else {
      const state = canonicalState(clean(body.state, 100));
      const district = clean(body.district, 100);
      if (!state || !district || !typedCity) return fail(400, 'Please fill in the state, district and city / village.');
      Object.assign(updates, { city: typedCity, state, district });

      if (body.addLocation) {
        let city = await findDuplicateCity({ name: typedCity, state, district });
        if (city) {
          const active = await City.exists({ _id: city._id, isActive: true });
          if (!active) return fail(409, `${city.name} is disabled in Admin → Cities. Enable it there first.`);
        } else {
          city = await City.create({
            name: typedCity,
            state,
            district,
            country: 'India',
            isActive: true,
            createdBy: req.user._id,
            ...(updates.pincode ? { code: updates.pincode } : {})
          });
        }
        targetCityId = city._id;
        updates.city = city.name.trim(); // same spelling as the location, or they wouldn't match
        const target = await Community.findById(community._id); // a full document, so it can be saved
        locationAdded = await attachCityAsLocation(target, subName, city._id);
      }
    }

    await User.updateOne({ _id: member._id }, { $set: updates });
    if (updates.pincode && targetCityId) {
      // Auto-fill the City's code (pincode) only when it has none yet (never overwrite an existing city code)
      await City.updateOne(
        { _id: targetCityId, $or: [{ code: { $exists: false } }, { code: null }, { code: '' }] },
        { $set: { code: updates.pincode } }
      );
    }
    cacheService.del(`auth_user_${member._id}`);
    console.log(`[setMemberLocation] ${member._id} → "${updates.city}" by ${req.user?._id}`);

    const inLocation = !!place || !!body.addLocation;
    res.json({
      success: true,
      message: inLocation
        ? `${member.name || 'Member'} is now in ${updates.city}.${locationAdded ? ` ${updates.city} was added as a location.` : ''}`
        : `Address saved. ${updates.city} is not a location yet, so ${member.name || 'the member'} is still listed as not shown.`,
      data: { userId: member._id, ...updates, inLocation, locationAdded }
    });
  } catch (error) {
    console.error('setMemberLocation error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to save the address' });
  }
};
