/**
 * One-time cleanup of state names typed by hand on cities and members:
 * "mp", "Madhy Pradesh", "Madhu prdesh" → "Madhya Pradesh", "Maharastra" → "Maharashtra",
 * a district typed as the state ("KHARGONE") → its state, with the district filled in.
 * Then a city left twice in one state ("Indore" + "indore") is switched off when nothing
 * uses the extra copy (no community, no member linked to it).
 *
 *   node src/scripts/fixStateNames.js           → only shows what would change
 *   node src/scripts/fixStateNames.js --apply   → makes the changes
 */
const path = require('path');
const { pathToFileURL } = require('url');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const { resolveState, compactPlaceName } = require('../utils/indianStates');

const APPLY = process.argv.includes('--apply');
const plain = (name) => String(name || '').replace(/\s*\(.*\)\s*$/, '').trim();

// District → state from the app's district list (when the frontend folder is next to the backend)
const loadDistricts = async () => {
  const file = path.join(__dirname, '../../../frontend/src/modules/member/data/indianDistricts.js');
  const map = new Map(); // compact district → { state, district } | null (name used in two states)
  try {
    const { DISTRICTS_BY_STATE } = await import(pathToFileURL(file).href);
    Object.entries(DISTRICTS_BY_STATE).forEach(([state, districts]) => districts.forEach((d) => {
      const key = compactPlaceName(plain(d));
      map.set(key, map.has(key) && map.get(key)?.state !== state ? null : { state, district: d });
    }));
  } catch (err) {
    console.log('(District list not found — a district typed as the state will be listed, not fixed)');
  }
  return map;
};

const fixFor = (raw, districts) => {
  const state = resolveState(raw);
  if (state) return { state, district: null };
  const byDistrict = districts.get(compactPlaceName(raw));
  return byDistrict ? { state: byDistrict.state, district: byDistrict.district } : null;
};

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;
  const districts = await loadDistricts();
  console.log(APPLY ? '=== APPLYING CHANGES ===' : '=== DRY RUN (add --apply to make the changes) ===');

  // ── Cities ──
  const cities = await db.collection('cities').find({}).toArray();
  const unknown = [];
  for (const c of cities) {
    const fix = fixFor(c.state, districts);
    if (!fix) { if (c.isActive !== false) unknown.push(`${c.name} (state "${c.state}")`); continue; }
    const set = {};
    if (fix.state !== c.state) set.state = fix.state;
    if (fix.district && !c.district) set.district = fix.district;
    if (!Object.keys(set).length) continue;
    console.log(`City "${c.name}": state "${c.state}" → "${fix.state}"${set.district ? `, district → "${set.district}"` : ''}`);
    Object.assign(c, set);
    if (APPLY) await db.collection('cities').updateOne({ _id: c._id }, { $set: set });
  }

  // ── Same city twice in one state ──
  const communities = await db.collection('communities').find({}).project({ name: 1, cityIds: 1, 'subCommunities.cityIds': 1 }).toArray();
  const communityRefs = (id) => communities.filter(cm =>
    (cm.cityIds || []).some(x => String(x) === String(id)) ||
    (cm.subCommunities || []).some(s => (s.cityIds || []).some(x => String(x) === String(id)))).length;

  const groups = new Map();
  cities.filter(c => c.isActive !== false).forEach((c) => {
    const key = `${String(c.state || '').toLowerCase()}|${String(c.name || '').trim().toLowerCase()}|${String(c.district || '').toLowerCase()}`;
    groups.set(key, [...(groups.get(key) || []), c]);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const scored = await Promise.all(list.map(async c => ({
      c,
      refs: communityRefs(c._id),
      members: await db.collection('users').countDocuments({ cityId: c._id }),
      capital: /^[A-Zऀ-ॿ]/.test(String(c.name || '').trim()) ? 1 : 0
    })));
    // Keep the copy communities use, then the properly capitalised one, then the oldest
    scored.sort((a, b) => (b.refs - a.refs) || (b.capital - a.capital) || (new Date(a.c.createdAt) - new Date(b.c.createdAt)));
    const [keep, ...extra] = scored;
    for (const e of extra) {
      if (e.refs || e.members) {
        console.log(`City "${e.c.name}" (${e.c.state}) is a second copy of "${keep.c.name}" but is used by ${e.refs} communit(ies) / ${e.members} member(s) — merge it by hand in the admin panel`);
        continue;
      }
      console.log(`City "${e.c.name}" (${e.c.state}) duplicates "${keep.c.name}" and nothing uses it → switched off`);
      if (APPLY) await db.collection('cities').updateOne({ _id: e.c._id }, { $set: { isActive: false } });
    }
  }

  // ── Members ──
  const known = new Set(require('../utils/indianStates').INDIAN_STATE_NAMES);
  const users = await db.collection('users').find({ state: { $type: 'string', $nin: ['', ...known] } }).project({ name: 1, state: 1, district: 1 }).toArray();
  let usersFixed = 0;
  for (const u of users) {
    const fix = fixFor(u.state, districts);
    if (!fix) { unknown.push(`member ${u._id} (state "${u.state}")`); continue; }
    const set = { state: fix.state };
    if (fix.district && !u.district) set.district = fix.district;
    usersFixed += 1;
    console.log(`Member ${u._id}: state "${u.state}" → "${fix.state}"${set.district ? `, district → "${set.district}"` : ''}`);
    if (APPLY) await db.collection('users').updateOne({ _id: u._id }, { $set: set });
  }

  if (unknown.length) console.log(`Not recognised (left as they are): ${unknown.join('; ')}`);
  console.log(`${APPLY ? 'Done' : 'Dry run done'} — members to fix: ${usersFixed}`);
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error('fixStateNames failed:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
