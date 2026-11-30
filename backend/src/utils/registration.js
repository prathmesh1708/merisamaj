/**
 * Has this member finished the 4 registration steps?
 *
 * (1 mobile · 2 community & city · 3 personal details · 4 verification, finishing
 * which saves the profile.) Until then a member may log in, but only to finish
 * registration: member features (matrimony, social, directory, …) are refused and
 * the app sends them back to the step they skipped.
 *
 * - Heads, Local Heads, Sub-Heads and admins are never blocked.
 * - New accounts carry `onboardingCompleted` (false at registration, true when the
 *   last step is saved).
 * - Accounts from before that flag are judged by what steps 2 and 3 require.
 */
const hasStepDetails = (user) =>
  !!(user?.communityId && user?.gender && user?.dob && user?.maritalStatus);

const isRegistrationComplete = (user) => {
  if (!user || user.role !== 'user') return true;
  if (user.onboardingCompleted === true) return true;
  if (user.onboardingCompleted === false) return false;
  return hasStepDetails(user);
};

/** The onboarding step to send an unfinished member back to */
const nextRegistrationStep = (user) => (user?.communityId ? 3 : 2);

module.exports = { isRegistrationComplete, hasStepDetails, nextRegistrationStep };
