/**
 * Is the referral program ON? (Admin → Referral → "Program ON/OFF")
 *
 * When the Admin turns it OFF, members must not see Refer & Earn anywhere (Home card,
 * menus, My Profile). Asked once per app session and shared by every caller.
 * Returns true / false, or null while loading.
 */
import { useEffect, useState } from 'react';
import { axiosPrivate } from '../../../core/api/axiosPrivate';

let cached = null;
let pending = null;

const load = () => {
  if (!pending) {
    pending = axiosPrivate.get('/member/referral/status')
      .then(res => { cached = res.data?.data?.active !== false; })
      // 403 = the community switched the referral module off; other errors: keep showing
      .catch(err => { cached = err?.response?.status === 403 ? false : true; })
      .then(() => cached);
  }
  return pending;
};

export const useReferralProgramActive = () => {
  const [active, setActive] = useState(cached);
  useEffect(() => {
    if (cached !== null) return undefined;
    let alive = true;
    load().then(value => { if (alive) setActive(value); });
    return () => { alive = false; };
  }, []);
  return active;
};
