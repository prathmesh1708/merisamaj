const User = require('../models/User');
const AadhaarKycRecord = require('../models/AadhaarKycRecord');
const aadhaarCrypto = require('../utils/aadhaarCrypto');
const { matchAadhaar } = require('../utils/aadhaarSerializer');

/**
 * "Aadhaar Verified Details" for a matrimonial profile owner, for a viewer whose
 * interest with them was ACCEPTED (the caller must check that). Returns null when the
 * owner has not verified Aadhaar. Only name, gender and district + state leave here
 * (utils/aadhaarSerializer.matchAadhaar); the decrypted record is not passed on.
 */
const aadhaarDetailsForMatch = async (ownerUserId) => {
  if (!ownerUserId) return null;
  const user = await User.findById(ownerUserId).select('isAadharVerified aadhaarVerifiedName').lean();
  if (!user?.isAadharVerified) return null;
  const record = await AadhaarKycRecord.findOne({ userId: ownerUserId })
    .select('+encryptedDetails verifiedName verifiedAt').lean();
  let details = null;
  if (record?.encryptedDetails && aadhaarCrypto.isConfigured()) {
    try {
      details = aadhaarCrypto.decryptJson(record.encryptedDetails);
    } catch (err) {
      console.warn('[AadhaarMatch] could not read KYC details:', err.message);
    }
  }
  return matchAadhaar(user, record, details);
};

module.exports = { aadhaarDetailsForMatch };
