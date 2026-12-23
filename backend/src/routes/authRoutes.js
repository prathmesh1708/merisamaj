const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  getMe,
  logoutUser,
  logoutAdmin,
  logoutHead,
  refreshAuth,
  refreshAdmin,
  refreshHead,
  updateProfile,
  changePassword,
  changeEmail,
  updateAdminPhone,
  adminLoginStep1,
  adminLoginResendOtp,
  adminLoginVerifyOtp,
  sendOtp,
  verifyOtp,
  sendChangePhoneOtp,
  changePhone,
  resetPassword,
  getPublicCommunities,
  getPublicCities,
  sendAadhaarOtp,
  verifyAadhaarOtp
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const notifCtrl = require('../controllers/notificationController');
const upload = require('../middleware/uploadMiddleware');
const {
  validateRegister,
  validateLogin,
  validateUpdateProfile,
  validateForgotPassword,
  validateResetPassword,
} = require('../validators/authValidator');
const { loginLimiter, otpLimiter, forgotLimiter } = require('../middleware/rateLimiter');

// Public routes
router.get('/communities', getPublicCommunities);
router.get('/cities', getPublicCities);
router.post('/register', validateRegister, registerUser);
// Referral code check on the register screen (user isn't logged in yet)
router.post('/referral/validate', require('../controllers/member/referralController').validateReferralCode);
router.post('/login', loginLimiter, validateLogin, loginUser);
// Admin two-step login (password -> SMS OTP to the phone saved in Admin Profile)
router.post('/admin/login', loginLimiter, adminLoginStep1);
router.post('/admin/login/resend-otp', otpLimiter, adminLoginResendOtp);
router.post('/admin/login/verify-otp', loginLimiter, adminLoginVerifyOtp);
router.post('/logout', logoutUser);
router.post('/logout/admin', logoutAdmin);
router.post('/logout/head', logoutHead);
router.post('/send-otp', otpLimiter, sendOtp);
router.post('/verify-otp', verifyOtp);
// Change my mobile number (OTP to the new number), e.g. during onboarding
router.post('/change-phone/send-otp', protect, otpLimiter, sendChangePhoneOtp);
router.post('/change-phone', protect, changePhone);
router.post('/reset-password', validateResetPassword, resetPassword);
router.post('/refresh', refreshAuth);
router.post('/refresh/admin', refreshAdmin);
router.post('/refresh/head', refreshHead);

// Aadhaar verification (logged-in member; OTP is sent by UIDAI to the Aadhaar-linked mobile)
router.post('/aadhaar/send-otp', protect, otpLimiter, sendAadhaarOtp);
router.post('/aadhaar/verify-otp', protect, verifyAadhaarOtp); // per-member attempt limit in controller

// Private routes
router.get('/me', protect, getMe);

// FCM push token for the logged-in user's device (web / android / ios)
router.get('/fcm-token', notifCtrl.getPushTokenEndpointStatus);  // status check, opens in a browser
router.post('/fcm-token', protect, notifCtrl.registerPushToken);
router.delete('/fcm-token', protect, notifCtrl.unregisterPushToken);

// Profile update handles avatar & cover upload via Cloudinary / memory fallback
// Logged-in user changes their own password / login e-mail (current password required)
router.put('/change-password', protect, changePassword);
router.put('/change-email', protect, changeEmail);
router.put('/admin/phone', protect, updateAdminPhone);
router.put('/update-profile', protect, upload.uploadProfileMedia, validateUpdateProfile, updateProfile);

module.exports = router;
