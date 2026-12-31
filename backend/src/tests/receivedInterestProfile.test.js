const { test } = require('node:test');
const assert = require('node:assert');
const { buildReceivedInterestProfile, buildRestrictedProfile } = require('../middleware/matrimonialPrivacy');

const makeProfile = (privatePhoto) => ({
  _id: 'p1',
  status: 'active',
  userId: { _id: 'u1', name: 'Vishu', phone: '9999999999', email: 'v@x.com', subCommunity: 'Bagwan Mali', verificationStatus: 'verified', isAadharVerified: true },
  personal: { fullName: 'Vishu malakar', gender: 'female', dateOfBirth: new Date('2000-01-01'), gotra: 'Kashyap', height: 160 },
  education: { highestQualification: 'M.com', occupation: 'Teacher', annualIncome: '5 LPA' },
  family: { fatherName: 'Ram' },
  about: { bio: 'Hello' },
  location: { city: 'Sanawad', state: 'MP', address: 'House 12, Main Road' },
  contactSharing: { phone: true, email: true },
  visibilitySettings: { visibleOnlyAfterAccept: privatePhoto },
  photos: [{ _id: 'ph1', url: 'https://img/clear.jpg', blurredUrl: 'https://img/blur.jpg', isPrimary: true }]
});

test('a sender of a pending interest shows full details to the receiver', () => {
  const out = buildReceivedInterestProfile(makeProfile(true));
  assert.strictEqual(out.isRestricted, false);
  assert.strictEqual(out.personal.gotra, 'Kashyap');
  assert.strictEqual(out.family.fatherName, 'Ram');
  assert.strictEqual(out.about.bio, 'Hello');
  assert.strictEqual(out.location.city, 'Sanawad');
  assert.strictEqual(out.userId.subCommunity, 'Bagwan Mali');
  assert.strictEqual(out.detailsUnlockedByInterest, true);
});

test('contact details, address and date of birth stay hidden; the age is shown', () => {
  const out = buildReceivedInterestProfile(makeProfile(true));
  assert.strictEqual(out.userId.phone, undefined);
  assert.strictEqual(out.userId.email, undefined);
  assert.strictEqual(out.location.address, undefined);
  assert.deepStrictEqual(out.contactSharing, { phone: false, email: false });
  assert.strictEqual(out.age, require('../utils/age').ageOn(new Date('2000-01-01')));
  assert.strictEqual(out.personal.dateOfBirth, undefined);
});

test('pending recipients see only the clear primary photo on the card and profile', () => {
  for (const privatePhoto of [true, false]) {
    const profile = makeProfile(privatePhoto);
    profile.photos.push({ url: 'extra.jpg', isPrimary: false });
    const card = buildRestrictedProfile(profile, { receivedPendingInterest: true, canViewPhotos: false });
    for (const out of [card, buildReceivedInterestProfile(profile)]) {
      assert.strictEqual(out.photoBlurred, false);
      assert.strictEqual(out.photoLockedByPlan, false);
      assert.deepStrictEqual(out.photos.map(p => p.url), ['https://img/clear.jpg']);
    }
    const ordinary = buildRestrictedProfile(profile, { canViewPhotos: false });
    assert.deepStrictEqual(ordinary.photos.map(p => p.url), ['https://img/blur.jpg']);
  }
});
