const { test } = require('node:test');
const assert = require('node:assert');
const { districtStateOf, matchAadhaar } = require('../utils/aadhaarSerializer');

test('only district and state are taken from the Aadhaar address', () => {
  assert.strictEqual(
    districtStateOf('House 12, Main Road, Near Temple, Bhikangaon, Khargone, Madhya Pradesh, 451331, India'),
    'Khargone, Madhya Pradesh'
  );
  // PIN glued to the state
  assert.strictEqual(districtStateOf('12, MG Road, Indore, Madhya Pradesh - 452001'), 'Indore, Madhya Pradesh');
});

test('an address that cannot be split safely gives nothing', () => {
  assert.strictEqual(districtStateOf('House 12 Main Road Indore Madhya Pradesh 452001'), null);
  assert.strictEqual(districtStateOf('Indore, Madhya Pradesh'), null);
  assert.strictEqual(districtStateOf(''), null);
  assert.strictEqual(districtStateOf(null), null);
});

test('a match sees name, gender and district + state; never DOB, full address or number', () => {
  const user = { isAadharVerified: true, aadhaarVerifiedName: 'Vishu Malakar', aadhaarLast4: '1234' };
  const details = { dob: '01-01-2000', gender: 'F', address: 'House 12, Main Road, Sanawad, Khargone, Madhya Pradesh, 451111' };
  const out = matchAadhaar(user, { verifiedName: 'Vishu Malakar', verifiedAt: new Date('2026-11-20') }, details);
  assert.strictEqual(out.verifiedName, 'Vishu Malakar');
  assert.strictEqual(out.gender, 'Female');
  assert.strictEqual(out.location, 'Khargone, Madhya Pradesh');
  const json = JSON.stringify(out);
  for (const secret of ['2000', 'House 12', 'Main Road', '451111', '1234']) {
    assert.ok(!json.includes(secret), `must not include ${secret}`);
  }
});

test('nothing for members who have not verified Aadhaar', () => {
  assert.strictEqual(matchAadhaar({ isAadharVerified: false, aadhaarVerifiedName: 'X' }, null, null), null);
});
