const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const Community = require('../models/Community');
const User = require('../models/User');
const City = require('../models/City');
const ctrl = require('../controllers/admin/memberLocationController');

const id = () => new mongoose.Types.ObjectId();
const INDORE = { _id: id(), name: 'Indore', state: 'mp', district: 'Indore', isActive: true };
const DHAR = { _id: id(), name: 'Dhar', state: 'Madhya Pradesh', isActive: true }; // old entry, no district
let community, users, cities, saved;
const originals = {};

const q = (value) => {
  const p = { populate: () => p, select: () => p, sort: () => p, lean: () => Promise.resolve(value()), then: (a, b) => Promise.resolve(value()).then(a, b) };
  return p;
};
const call = async (fn, req) => {
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await fn({ query: {}, body: {}, user: { _id: id() }, ...req }, res);
  return res;
};

beforeEach(() => {
  saved = 0;
  cities = [INDORE, DHAR];
  community = {
    _id: id(), name: 'Mali', cityIds: [INDORE, DHAR],
    subCommunities: [
      { name: 'Rathore', cityIds: [INDORE._id, DHAR._id], inactiveCityIds: [] },
      { name: 'Gehlot', cityIds: [INDORE._id], inactiveCityIds: [] }
    ],
    markModified() {}, save: async () => { saved += 1; }
  };
  users = [
    { _id: id(), name: 'Asha', city: 'Aurangabad maharashtra', subCommunity: 'Rathore', role: 'user' },
    { _id: id(), name: 'Bina', city: ' indore ', subCommunity: 'Rathore', role: 'user' },
    { _id: id(), name: 'Chetan', city: '', subCommunity: 'Rathore', role: 'user' },
    { _id: id(), name: 'Head', city: '', subCommunity: 'Rathore', role: 'head' },
    { _id: id(), name: 'Dev', city: 'Dewas', subCommunity: 'Gehlot', role: 'user' }
  ];
  Object.assign(originals, {
    cFind: Community.findById, uFind: User.find, uOne: User.findOne, uUpd: User.updateOne,
    cityOne: City.findOne, cityCreate: City.create, cityExists: City.exists, cityUpd: City.updateOne
  });
  Community.findById = () => q(() => community);
  User.find = () => q(() => users);
  User.findOne = (f) => q(() => users.find(u => String(u._id) === String(f._id)) || null);
  User.updateOne = async (f, u) => Object.assign(users.find(x => String(x._id) === String(f._id)), u.$set);
  City.findOne = (f) => q(() => cities.find(c => f.name.test(c.name) && f.state.test(c.state)) || null);
  City.create = async (d) => { const c = { _id: id(), ...d }; cities.push(c); return c; };
  City.exists = async (f) => cities.some(c => String(c._id) === String(f._id) && c.isActive);
  City.updateOne = async (f, u) => {
    const c = cities.find(x => String(x._id) === String(f._id));
    if (c && !c.code && u?.$set?.code) c.code = u.$set.code;
  };
});
afterEach(() => {
  Community.findById = originals.cFind; User.find = originals.uFind; User.findOne = originals.uOne;
  User.updateOne = originals.uUpd; City.findOne = originals.cityOne; City.create = originals.cityCreate; City.exists = originals.cityExists;
  City.updateOne = originals.cityUpd;
});

const list = async (subName, query = {}) =>
  (await call(ctrl.listMembers, { params: { id: String(community._id), subName }, query })).body.data.people.map(p => p.name);
const assign = (user, body) =>
  call(ctrl.setMemberLocation, { params: { id: String(community._id), userId: String(user._id) }, body: { subName: 'Rathore', ...body } });

test('lists people outside every location, including those without a city, but not Heads', async () => {
  assert.deepStrictEqual(await list('Rathore'), ['Asha', 'Chetan']);
  assert.deepStrictEqual(await list('Rathore', { city: 'Indore' }), ['Bina']);
  assert.deepStrictEqual(await list('Gehlot'), ['Dev']);
});

test('assigning to an existing location puts the member in it', async () => {
  const res = await assign(users[0], { location: 'indore', areaAddress: 'Malviya Nagar', pincode: '452010' });
  assert.strictEqual(res.code, 200);
  assert.strictEqual(users[0].city, 'Indore');
  assert.strictEqual(users[0].district, 'Indore');
  assert.strictEqual(users[0].state, 'Madhya Pradesh');
  assert.strictEqual(users[0].areaAddress, 'Malviya Nagar');
  assert.strictEqual(users[0].pincode, '452010');
  assert.deepStrictEqual(await list('Rathore', { city: 'Indore' }), ['Asha', 'Bina']);
  assert.strictEqual(saved, 0); // the community itself did not change
});

test('a location saved without a district takes the one the Admin chose', async () => {
  await assign(users[0], { location: 'Dhar', district: 'Dhar' });
  assert.strictEqual(users[0].district, 'Dhar');
});

test('another city can be added as a location of this sub-community only', async () => {
  const res = await assign(users[0], { state: 'Maharashtra', district: 'Aurangabad', city: 'Aurangabad', addLocation: true });
  assert.strictEqual(res.body.data.locationAdded, true);
  const added = cities.find(c => c.name === 'Aurangabad');
  assert.ok(added);
  const has = (sub) => sub.cityIds.some(c => String(c) === String(added._id));
  assert.strictEqual(has(community.subCommunities[0]), true);
  assert.strictEqual(has(community.subCommunities[1]), false);
  assert.strictEqual(users[0].city, 'Aurangabad');
});

test('without addLocation only the address changes', async () => {
  const res = await assign(users[0], { state: 'Rajasthan', district: 'Jhunjhunu', city: 'Dundlod' });
  assert.strictEqual(res.body.data.inLocation, false);
  assert.strictEqual(cities.length, 2);
  assert.deepStrictEqual(await list('Rathore'), ['Asha', 'Chetan']);
});

test('a disabled city is not added, and nothing is saved', async () => {
  cities.push({ _id: id(), name: 'Satara', state: 'Maharashtra', isActive: false });
  const res = await assign(users[0], { state: 'Maharashtra', district: 'Satara', city: 'Satara', addLocation: true });
  assert.strictEqual(res.code, 409);
  assert.strictEqual(users[0].city, 'Aurangabad maharashtra');
});

test('a same-named city of another state is not mixed up with a location', async () => {
  const res = await assign(users[0], { state: 'Bihar', district: 'Patna', city: 'Indore', addLocation: true });
  assert.strictEqual(res.code, 409);
  assert.strictEqual(users[0].city, 'Aurangabad maharashtra');
});

test('bad input is refused', async () => {
  assert.strictEqual((await assign(users[0], { location: 'Nowhere' })).code, 400);
  assert.strictEqual((await assign(users[0], { city: 'Dundlod' })).code, 400);
  assert.strictEqual((await assign(users[0], { location: 'Indore', pincode: '12' })).code, 400);
  assert.strictEqual((await assign({ _id: id() }, { location: 'Indore' })).code, 404);
  assert.strictEqual(users[0].city, 'Aurangabad maharashtra');
});
