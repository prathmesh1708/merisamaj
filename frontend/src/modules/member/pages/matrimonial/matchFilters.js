/**
 * The member's match filters (Filters sheet + the quick pills), remembered on this
 * device per member, so a refresh or opening a profile doesn't lose them. Cleared on
 * logout with the rest of the member's data (keys starting with "merisamaj_").
 */
const DEFAULTS = {
  pills: [],
  seeOwnSub: true,
  seeSiblings: true,
  siblingMode: 'all', // 'all' | 'selected'
  siblingPick: [],
  seeOther: true,
  otherMode: 'all', // 'all' | 'selected'
  otherPick: [],
  ageMin: 18,
  ageMax: 60,
  maritalStatus: 'All',
  diet: 'All',
  disability: 'Any', // 'Any' | 'No' | 'Yes'
  verifiedOnly: false,
  withPhotoOnly: false,
  aadhaarOnly: false
};

const keyFor = (userId) => `merisamaj_matri_filters_${userId}`;
const kindOf = (value) => (Array.isArray(value) ? 'array' : typeof value);

export const loadMatchFilters = (userId) => {
  let saved = null;
  try { saved = userId ? JSON.parse(localStorage.getItem(keyFor(userId))) : null; } catch { /* unreadable: use the defaults */ }
  return Object.fromEntries(Object.entries(DEFAULTS).map(([key, initial]) =>
    [key, kindOf(saved?.[key]) === kindOf(initial) ? saved[key] : initial]));
};

export const saveMatchFilters = (userId, filters) => {
  if (!userId) return;
  try { localStorage.setItem(keyFor(userId), JSON.stringify(filters)); } catch { /* storage full or unavailable */ }
};
