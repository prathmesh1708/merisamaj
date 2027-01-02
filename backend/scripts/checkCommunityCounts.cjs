/** Read-only integration check. Run from backend with node scripts/checkCommunityCounts.cjs */
require('dotenv').config();
const mongoose = require('mongoose');
const assert = require('node:assert/strict');
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);
require('../src/models/City');
const User = require('../src/models/User');
const api = require('../src/controllers/admin/communityController');
const { listMembers } = require('../src/controllers/admin/memberLocationController');

async function read(handler, params = {}, query = {}) {
  let result;
  await handler({ params, query }, {
    status() { return this; },
    json(body) { result = body.data; }
  });
  assert.ok(result, handler.name || 'Missing controller response');
  return result;
}

async function audit() {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  const communities = await read(api.getCommunities);
  for (const c of communities) {
    const id = String(c._id);
    const detail = await read(api.getSubCommunityStats, { id });
    const members = await User.find({ communityId: c._id, role: 'user', accountStatus: { $ne: 'deleted' } })
      .select('subCommunity city').lean();
    assert.equal(c.memberCount, members.length);
    assert.equal(detail.community.totalUsersCount, members.length);
    assert.equal(detail.community.activeLocationsCount, c.activeLocationsCount);
    for (const [type, field] of Object.entries({ users: 'memberCount', community_heads: 'communityHeadsCount', local_heads: 'localHeadsCount', sub_heads: 'subLocalHeadsCount' })) {
      const list = await read(api.getCommunityPeople, { id }, { type });
      assert.equal(list.total, c[field]);
      if (type !== 'users') assert.equal(detail.community[field], list.total);
    }
    const key = value => String(value || '').trim().toLowerCase();
    let assigned = 0, locations = 0;
    for (const sub of detail.subCommunities) {
      const params = { id, subName: sub.name };
      const expected = members.filter(m => key(m.subCommunity) === key(sub.name));
      assert.equal(sub.memberCount, expected.length);
      assigned += expected.length;
      const view = await read(api.getSubCommunityLocationBreakdown, params);
      assert.equal(view.stats.totalUsersCount, expected.length);
      let listed = 0;
      for (const loc of view.locations) {
        locations++;
        assert.equal(loc.userCount, expected.filter(m => key(m.city) === key(loc.name)).length);
        listed += loc.userCount;
        if (loc.userCount) assert.equal((await read(listMembers, params, { city: loc.name })).total, loc.userCount);
      }
      const outside = view.unlistedCities.reduce((n, city) => n + city.users, view.noAddressCount);
      assert.equal(listed + outside, expected.length);
      assert.equal((await read(listMembers, params)).total, outside);
    }
    console.log({ community: c.name, members: members.length, assigned, unmatched: members.length - assigned, subs: detail.subCommunities.length, locations });
  }
}
audit().then(() => process.exit(0)).catch(error => {
  console.error(error.name, error.code, error.stack?.split('\n').find(line => line.includes('checkCommunityCounts.cjs')));
  process.exit(1);
});
