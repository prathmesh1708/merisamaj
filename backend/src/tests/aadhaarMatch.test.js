const { test } = require('node:test');
const assert = require('node:assert');
const { matchAadhaar, publicAadhaar } = require('../utils/aadhaarSerializer');

const user = { isAadharVerified: true, aadhaarVerifiedName: 'Vishu Malakar', aadhaarLast4: '1234' };
const details = { dob: '01-01-2000', gender: 'F', address: ' House 12, Main Road, Sanawad, Khargone, Madhya Pradesh, 451111 ' };

test('an accepted match sees name, gender and the full address; never DOB or number', () => {
  const out = matchAadhaar(user, { verifiedName: 'Vishu Malakar', verifiedAt: new Date('2026-11-20') }, details);
  assert.strictEqual(out.verifiedName, 'Vishu Malakar');
  assert.strictEqual(out.gender, 'Female');
  assert.strictEqual(out.address, 'House 12, Main Road, Sanawad, Khargone, Madhya Pradesh, 451111');
  const json = JSON.stringify(out);
  for (const secret of ['01-01-2000', '1234']) assert.ok(!json.includes(secret), `must not include ${secret}`);
});

test('no stored details gives no address', () => {
  assert.strictEqual(matchAadhaar(user, null, null).address, null);
});

test('everyone else gets the badge and name only', () => {
  assert.deepStrictEqual(Object.keys(publicAadhaar(user)), ['isAadhaarVerified', 'aadhaarVerifiedName']);
});

test('nothing for members who have not verified Aadhaar', () => {
  assert.strictEqual(matchAadhaar({ isAadharVerified: false, aadhaarVerifiedName: 'X' }, null, null), null);
});
