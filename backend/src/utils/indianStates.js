/**
 * Indian state names as people type them ("mp", "Madhy Pradesh", "Maharastra") → the
 * real name. Same rules as the app's canonicalStateName (frontend
 * modules/member/data/indianDistricts.js), without the district list.
 */

const INDIAN_STATE_NAMES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh',
  'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal'
];

const STATE_ALIASES = {
  mp: 'Madhya Pradesh', up: 'Uttar Pradesh', mh: 'Maharashtra', rj: 'Rajasthan', gj: 'Gujarat',
  cg: 'Chhattisgarh', hp: 'Himachal Pradesh', ap: 'Andhra Pradesh', tn: 'Tamil Nadu', ka: 'Karnataka',
  wb: 'West Bengal', jk: 'Jammu and Kashmir', uk: 'Uttarakhand', dl: 'Delhi', br: 'Bihar',
  hr: 'Haryana', pb: 'Punjab', od: 'Odisha', orissa: 'Odisha', ts: 'Telangana', tg: 'Telangana',
  kl: 'Kerala', jh: 'Jharkhand', ga: 'Goa', newdelhi: 'Delhi', nctofdelhi: 'Delhi', uttaranchal: 'Uttarakhand'
};

const compact = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '');

const editDistance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
};

/**
 * The real state name, or null when the text isn't recognisable as a state.
 * `districtToState` (optional Map compact-district → state) also resolves a district
 * typed in the state field.
 */
const resolveState = (raw, districtToState) => {
  const key = compact(raw);
  if (!key) return null;
  const exact = INDIAN_STATE_NAMES.find(s => compact(s) === key);
  if (exact) return exact;
  if (STATE_ALIASES[key]) return STATE_ALIASES[key];
  if (districtToState && districtToState.get(key)) return districtToState.get(key);
  if (key.length >= 4) {
    const scored = INDIAN_STATE_NAMES.map(s => ({ s, d: editDistance(key, compact(s)) })).sort((a, b) => a.d - b.d);
    const limit = Math.max(1, Math.round(compact(scored[0].s).length * 0.25));
    if (scored[0].d <= limit && scored[1].d > scored[0].d) return scored[0].s;
  }
  return null;
};

/** The real state name; text that isn't recognisable comes back trimmed, unchanged. */
const canonicalState = (raw) => resolveState(raw) || String(raw || '').trim();

module.exports = { INDIAN_STATE_NAMES, resolveState, canonicalState, compactPlaceName: compact };
