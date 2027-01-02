const test = require('node:test');
const assert = require('node:assert/strict');
const Settings = require('../models/MatrimonialSettings');
const Profile = require('../models/MatrimonialProfile');
const controller = require('../controllers/matrimonial/matrimonialProfileController');

for (const flag of [false, true, undefined]) {
  test(`profile hiding policy and member request agree when setting is ${flag}`, async t => {
    t.mock.method(Settings, 'findOne', () => ({
      select: () => ({ lean: async () => ({ allowProfileHiding: flag }) })
    }));
    const profile = { status: 'active', save: t.mock.fn() };
    t.mock.method(Profile, 'findOne', async () => profile);
    const req = { user: { _id: 'member' }, body: { status: 'hidden' } };
    const res = {
      set() {}, status(code) { this.code = code; return this; },
      json(body) { this.body = body; }
    };
    await controller.getAccountStatusPolicy(req, res, err => { throw err; });
    assert.equal(res.body.data.allowProfileHiding, flag !== false);
    await controller.setAccountStatus(req, res);
    if (flag === false) {
      assert.equal(res.code, 403);
      assert.equal(res.body.code, 'PROFILE_HIDING_DISABLED');
      assert.equal(profile.status, 'active');
      assert.equal(profile.save.mock.callCount(), 0);
    } else {
      assert.equal(profile.status, 'hidden');
      assert.equal(profile.save.mock.callCount(), 1);
    }
  });
}
