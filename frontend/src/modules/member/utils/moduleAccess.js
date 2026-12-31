/**
 * Which member pages a community's module switches allow
 * (Admin → Communities → ⚙️ Modules, resolved per sub-community into
 * user.communityModuleSettings).
 *
 * Used by MemberLayout to send the member Home when they reach a switched-off
 * module's page some other way than the menus (Back button, an old link, a shared
 * post link…), and by the Home page to hide its shortcuts.
 */

const off = (settings, key) => settings?.[key] === false;

/**
 * @param {string} path      location.pathname, e.g. "/member/social/123"
 * @param {object} settings  user.communityModuleSettings (missing key = enabled)
 * @param {boolean|null|undefined} referralProgramActive  admin's referral program switch (null while loading)
 * @returns {string|null}    the module's name when the page is switched off, else null
 */
export const blockedModuleForPath = (path, settings = {}, referralProgramActive) => {
  const p = String(path || '').replace(/\/+$/, '');
  const under = (base) => p === base || p.startsWith(`${base}/`);

  if (under('/member/social') || under('/member/groups')) return off(settings, 'socialFeedEnabled') ? 'Social Feed' : null;
  if (under('/member/events')) return off(settings, 'eventEnabled') ? 'Events' : null;
  if (under('/member/invitations')) return off(settings, 'invitationEnabled') ? 'Invitations' : null;
  if (under('/member/donation')) return off(settings, 'donationEnabled') ? 'Donations' : null;
  if (under('/member/obituaries') || under('/member/shradhanjali')) return off(settings, 'obituaryEnabled') ? 'Shradhanjali' : null;
  if (under('/member/dharmashala')) return off(settings, 'dharmashalaEnabled') ? 'Dharmashala' : null;
  if (under('/member/fund')) return off(settings, 'fundEnabled') ? 'Samaj Funds' : null;
  if (under('/member/voting')) return off(settings, 'votingEnabled') ? 'Voting' : null;
  if (under('/member/census')) return off(settings, 'censusEnabled') ? 'Census' : null;
  if (under('/member/professional')) return off(settings, 'directoryEnabled') ? 'Professional Network' : null;
  // Only the Directory LIST: /member/directory/:id is also the general "view member profile"
  // page (opened from leaders, donors, groups…), which must keep working.
  if (p === '/member/directory') {
    return off(settings, 'directoryEnabled') || off(settings, 'memberDirectoryEnabled') ? 'Member Directory' : null;
  }
  if (under('/member/leadership')) return off(settings, 'leadershipEnabled') ? 'Leadership' : null;
  if (under('/member/profile/family') || under('/member/profile/requests/family')) return off(settings, 'familyEnabled') ? 'Family Tree' : null;
  if (under('/member/referral')) {
    return off(settings, 'referralEnabled') || referralProgramActive === false ? 'Refer & Earn' : null;
  }
  if (under('/member/matrimonial')) {
    if (off(settings, 'matrimonialEnabled')) return 'Matrimony';
    if (p.includes('/success-stories') || p === '/member/matrimonial/stories') {
      return off(settings, 'successStoriesEnabled') ? 'Success Stories' : null;
    }
    return null;
  }
  if (under('/member/chat')) return off(settings, 'chatEnabled') ? 'Chat' : null;
  return null;
};
