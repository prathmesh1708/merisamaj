const test = require('node:test');
const assert = require('node:assert/strict');
const Profile = require('../models/MatrimonialProfile');
const { buildProfileForViewer } = require('../middleware/matrimonialPrivacy');

test('manager relationship is visible on match cards and connected profiles', () => {
  for (const managedBy of ['Self', 'Father', 'Mother', 'Brother', 'Sister', 'Other', null, undefined]) {
    const profile = new Profile({ personal: { managedBy, dateOfBirth: new Date('1999-01-01') } });
    assert.equal(profile.validateSync()?.errors['personal.managedBy'], undefined);
    for (const isConnected of [false, true]) {
      const view = buildProfileForViewer(profile.toObject(), { isConnected });
      assert.equal(view.personal.managedBy, managedBy);
      assert.equal(view.personal.dateOfBirth, undefined);
    }
  }
});

test('manager field rejects arbitrary text', () => {
  const profile = new Profile({ personal: { managedBy: 'Some name' } });
  assert.equal(profile.validateSync().errors['personal.managedBy'].kind, 'enum');
});
