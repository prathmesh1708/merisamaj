/**
 * matrimonialPrivacy.js
 * Server-side field stripper for MatrimonialProfile privacy enforcement.
 * NEVER sends hidden fields to the client — privacy is enforced here, not on the frontend.
 *
 * What a member sees of someone they are NOT connected with (no accepted interest),
 * decided by the owner's "Visible Only After Request Accept" setting
 * (visibilitySettings.visibleOnlyAfterAccept, on by default = private):
 *
 *   Public profile  (setting off): clear photo · education · occupation
 *                                  (no name, no address/location)
 *   Private profile (setting on):  BLURRED photo · name · education · occupation · income
 *
 * Nothing else is sent (no account id either: it would lead to the member's social
 * profile, i.e. their name and clear avatar). Once an interest is accepted, both see
 * the full profile. The AGE (from the member's own date of birth, never Aadhaar) is shown
 * to every viewer since 2026-12-04; the date of birth itself only to the owner.
 *
 * Viewers whose plan lacks `viewProfilePhotos` get the blurred photo for public
 * profiles too (callers pass canViewPhotos: false).
 */

const { publicAadhaar } = require('../utils/aadhaarSerializer');
const { ageOn } = require('../utils/age');

const idOf = (v) => (v ? String(v._id || v) : null);

/** Private = photo blurred until the owner accepts an interest. On unless switched off. */
const isPhotoPrivate = (profile) => profile?.visibilitySettings?.visibleOnlyAfterAccept !== false;

const activePhotos = (profile) => (profile?.photos || []).filter(p => !p.isDeleted);

/** The photo shown on cards: the primary one, else the first. */
const primaryPhotoOf = (profile) => {
  const photos = activePhotos(profile);
  return photos.find(p => p.isPrimary) || photos[0] || null;
};

// Age in years from the date of birth the MEMBER entered: the matrimonial profile's
// date of birth, else the one given at registration (account `dob`, when populated).
// Never from Aadhaar — the Aadhaar date of birth stays only in the encrypted admin
// KYC record. Since 2026-12-04 (user's choice) every viewer sees this age; the date
// of birth itself is still sent only to the owner.
const ageOf = (profile) => {
  const owner = profile?.userId && typeof profile.userId === 'object' ? profile.userId : null;
  const age = ageOn(profile?.personal?.dateOfBirth || owner?.dob);
  return age !== null && age >= 0 && age < 130 ? age : null;
};

/** The name a not-yet-connected member may see (null for public profiles). */
const visibleNameOf = (profile) =>
  (profile && isPhotoPrivate(profile) && profile.personal?.fullName) || null;

/**
 * buildRestrictedProfile
 * What a member who is NOT connected to the owner may receive (see the rules above).
 * A blurred photo needs photo.blurredUrl (services/matrimonialPhotoBlur.ensureBlurredPhotos);
 * without it no photo is sent rather than the clear one.
 * @param {Object} profile - Full MatrimonialProfile object (lean or toObject)
 * @param {Object} [options]
 * @param {boolean} [options.canViewPhotos=true] - viewer's plan includes viewProfilePhotos
 * @returns {Object} - Restricted profile safe to send to client
 */
const buildRestrictedProfile = (profile, { canViewPhotos = true, receivedPendingInterest = false } = {}) => {
  const isPrivate = isPhotoPrivate(profile);
  const blurPhoto = !receivedPendingInterest && (isPrivate || !canViewPhotos);
  const photo = primaryPhotoOf(profile);
  const owner = profile.userId && typeof profile.userId === 'object' ? profile.userId : null;

  let photos = [];
  if (photo && !blurPhoto) photos = [{ _id: photo._id, url: photo.url, isPrimary: true }];
  if (photo && blurPhoto && photo.blurredUrl) photos = [{ _id: photo._id, url: photo.blurredUrl, isPrimary: true, isBlurred: true }];

  return {
    _id:      profile._id,
    status:   profile.status,
    verificationStatus: profile.verificationStatus,
    photoPrivate: isPrivate,
    photoBlurred: blurPhoto,
    // true = the photo is blurred only because the viewer's plan has no photo access
    photoLockedByPlan: blurPhoto && !isPrivate,
    photos,
    photoCount: activePhotos(profile).length,
    // Owner's "Screenshot Protection" (watermark + no saving on viewers' screens)
    photoProtection: profile.privacy?.protectPhotosScreenshot !== false,
    // Manglik status is an explicit matchmaking detail; make it available on cards
    // even when the rest of the profile is privacy-restricted.
    personal: {
      managedBy: profile.personal?.managedBy,
      ...(isPrivate ? { fullName: profile.personal?.fullName } : {})
    },
    horoscope: { manglik: profile.horoscope?.manglik || "Don't Know" },
    // Age (years) is shown to everyone; the date of birth itself never leaves the server
    age: ageOf(profile),
    education: {
      highestQualification: profile.education?.highestQualification,
      profession:           profile.education?.profession,
      occupation:           profile.education?.occupation,
      ...(isPrivate ? { annualIncome: profile.education?.annualIncome } : {})
    },
    // Trust badges (not personal details)
    headVerified:    owner ? owner.verificationStatus === 'verified' : undefined,
    aadhaarVerified: owner ? !!owner.isAadharVerified : undefined,
    // The Aadhaar name only where this viewer may already see a name (private
    // profiles); public profiles stay anonymous until an interest is accepted.
    aadhaarVerifiedName: owner && visibleNameOf(profile) ? publicAadhaar(owner).aadhaarVerifiedName : null,
    lastActiveAt: profile.lastActiveAt,
    createdAt:    profile.createdAt,
    // matchPercentage will be injected by the controller
    isRestricted: true
  };
};

/**
 * buildFullProfile
 * Returns the complete profile for the owner or a connected (accepted interest) member.
 * @param {Object} profile - Full MatrimonialProfile object
 * @param {Object} features - User's subscription features (for contact access)
 * @param {boolean} [options.isOwner] - the owner also gets age / date of birth
 * @returns {Object}
 */
const buildFullProfile = (profile, features = {}, { isOwner = false } = {}) => {
  const full = profile.toObject ? profile.toObject() : { ...profile };

  // Filter photos to active non-deleted ones; the blurred copies are internal
  if (full.photos) {
    full.photos = full.photos
      .filter(p => !p.isDeleted)
      .map(({ blurredUrl, blurredPublicId, blurLevel, ...p }) => p);
  }

  // Populated account: only what the profile screens use
  if (full.userId && typeof full.userId === 'object' && full.userId._id) {
    const u = full.userId;
    const aadhaar = publicAadhaar(u); // status + verified name only, never other Aadhaar data
    full.userId = {
      _id: u._id, name: u.name, avatar: u.avatar, phone: u.phone, email: u.email,
      subCommunity: u.subCommunity, verificationStatus: u.verificationStatus, isAadharVerified: u.isAadharVerified,
      ...aadhaar
    };
    full.aadhaarVerified = aadhaar.isAadhaarVerified;
    full.aadhaarVerifiedName = aadhaar.aadhaarVerifiedName;
  }

  // Contact info: only expose if user has contactDetailsAccess in their plan
  if (!features.contactDetailsAccess) {
    if (full.contactSharing) {
      full.contactSharing = {
        phone: false,
        email: false
      };
    }
  }

  // Age (years, from the member's own date of birth) for everyone; the date of birth
  // itself only for the owner
  full.age = ageOf(profile);
  // never pass the account's registration dob along with the populated account
  if (full.userId && typeof full.userId === 'object') delete full.userId.dob;
  if (!isOwner) {
    // copy first: for lean profiles `personal` is shared with the caller's object
    if (full.personal) {
      const { dateOfBirth, ...personal } = full.personal;
      full.personal = personal;
    }
  }
  full.photoPrivate = isPhotoPrivate(profile);
  full.photoProtection = profile.privacy?.protectPhotosScreenshot !== false;
  full.photoBlurred = false;
  full.isRestricted = false;
  return full;
};

/**
 * buildReceivedInterestProfile
 * The owner sent THIS viewer an interest that is still pending (user's choice,
 * 2026-11-28): the viewer may check the sender is genuine before accepting, so they
 * get the full details, but
 *   - only the primary photo is shared, even for private profiles and free viewers;
 *   - contact details (account phone/email, street address) stay hidden until accepted;
 *   - the date of birth stays hidden (the age is shown, as for every viewer).
 */
const buildReceivedInterestProfile = (profile) => {
  const full = buildFullProfile(profile, { contactDetailsAccess: false });
  const restricted = buildRestrictedProfile(profile, { receivedPendingInterest: true });
  full.photos = restricted.photos;
  full.photoBlurred = restricted.photoBlurred;
  full.photoLockedByPlan = restricted.photoLockedByPlan;
  full.photoCount = restricted.photoCount;
  if (full.userId && typeof full.userId === 'object') {
    const { phone, email, ...account } = full.userId;
    full.userId = account;
  }
  full.contactSharing = { phone: false, email: false };
  if (full.location) {
    const { address, ...location } = full.location;
    full.location = location;
  }
  full.detailsUnlockedByInterest = true;
  return full;
};

/** Full profile for the owner or a connected member, restricted otherwise. */
const buildProfileForViewer = (profile, { isOwner = false, isConnected = false, features = {}, canViewPhotos = true } = {}) =>
  (isOwner || isConnected) ? { ...buildFullProfile(profile, features, { isOwner }), isConnected } : buildRestrictedProfile(profile, { canViewPhotos });

/**
 * Of `userIds`, the ones the viewer has an accepted interest with (either direction).
 * @returns {Promise<Set<string>>}
 */
const connectedUserIds = async (viewerId, userIds) => {
  const ids = (userIds || []).filter(Boolean);
  if (!viewerId || ids.length === 0) return new Set();
  const InterestRequest = require('../models/InterestRequest');
  const accepted = await InterestRequest.find({
    status: 'accepted',
    $or: [
      { senderId: viewerId, receiverId: { $in: ids } },
      { senderId: { $in: ids }, receiverId: viewerId }
    ]
  }).select('senderId receiverId').lean();
  return new Set(accepted.map(i => (idOf(i.senderId) === idOf(viewerId) ? idOf(i.receiverId) : idOf(i.senderId))));
};

module.exports = {
  isPhotoPrivate, primaryPhotoOf, visibleNameOf,
  buildRestrictedProfile, buildFullProfile, buildProfileForViewer, buildReceivedInterestProfile, connectedUserIds
};
