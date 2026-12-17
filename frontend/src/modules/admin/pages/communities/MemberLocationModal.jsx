/**
 * Admin: correct members' addresses and put them into a location of the sub-community.
 * With `city`: the members of that location. Without: everyone outside all locations.
 * Data: GET /admin/communities/:id/sub-communities/:subName/members
 *       PATCH /admin/communities/:id/members/:userId/location
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { X, User, Phone, MapPin, Landmark, Check } from 'lucide-react';
import { axiosPrivate } from '../../../../core/api/axiosPrivate';
import { DISTRICTS_BY_STATE, INDIAN_STATES, canonicalStateName } from '../../../member/data/indianDistricts';
import { SearchableSelect } from '../../components/cities/CityModals';
import { cityService } from '../../services/cityService';

const ROLE_LABELS = {
  community_head: 'Community Head',
  local_head: 'Local Head',
  community_sub_head: 'Sub-Community Head',
  local_sub_head: 'Local Sub-Head'
};
const roleLabel = (p) => (p.role === 'head' ? 'Community Head' : ROLE_LABELS[p.accountType] || '');
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
// "Narmadapuram (Hoshangabad)" → "Narmadapuram": the bracket is only an old name for searching
const plainName = (name) => String(name || '').replace(/\s*\(.*\)\s*$/, '').trim();
const OTHER = '__other__';
const FIELD = 'w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';
const LABEL = 'block mb-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider';

// "Aurangabad maharashtra" or district "Indore" → the location with that name, if there is one
const suggestLocation = (person, locations) => {
  const words = ` ${String(person.city || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')} `;
  return locations.find(l => words.includes(` ${l.name.toLowerCase()} `)) || locations.find(l => same(l.name, person.district));
};

// "Aurangabad maharashtra" → "Aurangabad", "Dundlod (Jhunjhunu)" → "Dundlod": a first guess the
// admin can change. Long free text ("… तहसील मऊ जिला इंदौर") isn't a city name → ''.
const guessCity = (person) => {
  const words = plainName(person.city).split(/[\s,]+/).filter(Boolean);
  const isState = (text) => INDIAN_STATES.some(s => same(s, text));
  for (let n = 3; n >= 1; n -= 1) {
    if (words.length > n && isState(words.slice(-n).join(' '))) { words.splice(-n); break; }
  }
  return words.length <= 2 ? words.join(' ') : '';
};

const AddressForm = ({ person, communityId, subName, locations, currentLocation, onSaved, onCancel }) => {
  const [suggested] = useState(() => (currentLocation ? null : suggestLocation(person, locations)));
  const [choice, setChoice] = useState(currentLocation || suggested?.name || (locations.length ? '' : OTHER));
  const [state, setState] = useState(() => {
    const known = canonicalStateName(person.state);
    return INDIAN_STATES.includes(known) ? known : '';
  });
  const [district, setDistrict] = useState(plainName(person.district));
  const [city, setCity] = useState(() => guessCity(person));
  const [addLocation, setAddLocation] = useState(true);
  // Their own words ("मालवीय नगर …") are kept as the area when the city changes
  const [area, setArea] = useState(person.areaAddress || (currentLocation ? '' : person.city || ''));
  const [pincode, setPincode] = useState(person.pincode || '');
  const [places, setPlaces] = useState([]);
  const cityRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isOther = choice === OTHER;
  const location = locations.find(l => l.name === choice);
  const districts = DISTRICTS_BY_STATE[location ? canonicalStateName(location.state) : state] || [];
  // A location saved without a district: most are named after their own district
  const ownDistrict = location && (location.district || plainName(districts.find(d => same(plainName(d), location.name))));
  const role = roleLabel(person);
  const typed = city.trim().toLowerCase();
  const suggestions = places.filter(p => p.toLowerCase().includes(typed) && !same(p, city)).slice(0, 8);

  // "Another city / village" chosen: ready to type its name straight away
  useEffect(() => { if (isOther) cityRef.current?.focus(); }, [isOther]);

  useEffect(() => {
    if (!isOther || !state || !district) return undefined;
    let cancelled = false;
    cityService.fetchPlaces(state, district)
      .then(list => { if (!cancelled) setPlaces(list.map(p => p.name)); })
      .catch(() => { if (!cancelled) setPlaces([district]); });
    return () => { cancelled = true; };
  }, [isOther, state, district]);

  const submit = async (e) => {
    e.preventDefault();
    if (!choice) { setError('Please choose a location.'); return; }
    if (isOther && (!state || !district || !city.trim())) { setError('Please choose the state and district, and type the city / village.'); return; }
    if (pincode && !/^[1-9]\d{5}$/.test(pincode)) { setError('Pincode must be 6 digits.'); return; }
    setSaving(true);
    setError('');
    try {
      const res = await axiosPrivate.patch(`/admin/communities/${communityId}/members/${person._id}/location`, {
        subName,
        areaAddress: area,
        pincode,
        ...(isOther
          ? { state, district, city: city.trim(), addLocation }
          : { location: choice, district: ownDistrict || (same(person.city, choice) ? person.district || '' : '') })
      });
      onSaved(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save the address');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 pt-3 border-t border-slate-100 space-y-3.5">
      <div>
        <label className={LABEL} htmlFor={`loc-${person._id}`}>Location in {subName} <span className="text-rose-500">*</span></label>
        <select id={`loc-${person._id}`} value={choice} onChange={e => { setChoice(e.target.value); setError(''); }} className={FIELD}>
          <option value="">Choose a location</option>
          {locations.map(l => (
            <option key={l.name} value={l.name}>{l.name}{l.state ? `, ${canonicalStateName(l.state)}` : ''}{l.name === suggested?.name ? ' (suggested)' : ''}</option>
          ))}
          <option value={OTHER}>+ Another city / village…</option>
        </select>
      </div>

      {isOther && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className={LABEL}>State <span className="text-rose-500">*</span></span>
              <SearchableSelect value={state} options={INDIAN_STATES} placeholder="Select state" icon={MapPin}
                onChange={v => { if (v !== state) { setState(v); setDistrict(''); setPlaces([]); } }} />
            </div>
            <div>
              <span className={LABEL}>District <span className="text-rose-500">*</span></span>
              <SearchableSelect value={district} options={districts} placeholder="Select district" icon={Landmark}
                disabled={!state} disabledText="Select a state first" allowCustom
                onChange={v => setDistrict(plainName(v))} />
            </div>
          </div>
          <div>
            <label className={LABEL} htmlFor={`city-${person._id}`}>City / Village <span className="text-rose-500">*</span></label>
            <input id={`city-${person._id}`} ref={cityRef} value={city} maxLength={60} autoComplete="off"
              onChange={e => { setCity(e.target.value); setError(''); }}
              placeholder="Type the city / village name" className={FIELD} />
            {suggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500">Places in this district:</span>
                {suggestions.map(p => (
                  <button key={p} type="button" onClick={() => setCity(plainName(p))}
                    className="px-2.5 py-1 rounded-full border border-purple-200 bg-purple-50 text-xs font-semibold text-purple-700 hover:bg-purple-100">
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
          <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={addLocation} onChange={e => setAddLocation(e.target.checked)} className="mt-0.5 w-4 h-4 accent-purple-600" />
            <span>Also add it as a location of {subName}
              {!addLocation && <span className="block text-xs text-amber-700">Without this, the member stays in the “Not shown” list.</span>}
            </span>
          </label>
        </>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-3">
        <div>
          <label className={LABEL} htmlFor={`area-${person._id}`}>Area / street (optional)</label>
          <input id={`area-${person._id}`} value={area} onChange={e => setArea(e.target.value)} maxLength={200} placeholder="House, street, area" className={FIELD} />
        </div>
        <div>
          <label className={LABEL} htmlFor={`pin-${person._id}`}>Pincode</label>
          <input id={`pin-${person._id}`} value={pincode} onChange={e => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="452001" className={FIELD} />
        </div>
      </div>

      {(person.accountType === 'local_head' || person.accountType === 'local_sub_head') && (
        <p className="text-xs font-semibold text-amber-700 m-0">This person is a {role}: the area they manage changes to the new location too.</p>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-rose-600 m-0">{error}</p>}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100">Cancel</button>
        <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-60">
          {saving ? 'Saving…' : 'Save address'}
        </button>
      </div>
    </form>
  );
};

const MemberLocationModal = ({ communityId, subName, city, locations, onChanged, onClose }) => {
  const [people, setPeople] = useState(null); // null = loading
  const [total, setTotal] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const activeLocations = locations.filter(l => l.isActive !== false || l.name === city);

  const load = useCallback(async () => {
    try {
      const res = await axiosPrivate.get(
        `/admin/communities/${communityId}/sub-communities/${encodeURIComponent(subName)}/members`,
        { params: city ? { city } : {} }
      );
      setPeople(res.data?.data?.people || []);
      setTotal(res.data?.data?.total || 0);
      setError('');
    } catch (err) {
      setPeople([]);
      setError(err.response?.data?.message || 'Failed to load the members');
    }
  }, [communityId, subName, city]);

  useEffect(() => { load(); }, [load]);

  const handleSaved = (result) => {
    setOpenId(null);
    setNotice(result?.message || 'Address saved.');
    load();
    onChanged();
  };

  return (
    <div className="community-modal-overlay" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-label="Member addresses"
        className="community-modal"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '640px', width: '95%', maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', borderRadius: '20px' }}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="m-0 text-lg font-black text-slate-900">{city ? `Members in ${city}` : 'Members not in any location'}</h3>
            <p className="m-0 mt-0.5 text-[13px] text-slate-500">
              {subName} • {people === null ? 'Loading…' : `${total.toLocaleString()} ${total === 1 ? 'person' : 'people'}`}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 shrink-0 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-500 flex items-center justify-center">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 bg-slate-50/60" style={{ minHeight: openId ? '460px' : undefined }}>
          {notice && (
            <p role="status" className="m-0 mb-3 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-sm font-semibold text-emerald-800">
              <Check size={16} className="shrink-0" /> {notice}
            </p>
          )}
          {error && <p className="m-0 py-6 text-center text-sm font-bold text-rose-600">{error}</p>}
          {!error && people === null && <p className="m-0 py-6 text-center text-sm text-slate-400">Loading…</p>}
          {!error && people?.length === 0 && (
            <p className="m-0 py-6 text-center text-sm text-slate-500">{city ? `No members in ${city}.` : 'Everyone is in a location now.'}</p>
          )}
          <div className="space-y-2.5">
            {(people || []).map(p => (
              <div key={p._id} className="bg-white border border-slate-200 rounded-2xl p-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 shrink-0 rounded-xl overflow-hidden bg-slate-100 text-slate-400 flex items-center justify-center">
                    {p.avatar ? <img src={p.avatar} alt="" className="w-full h-full object-cover" /> : <User size={18} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-800">{p.name || 'Unnamed'}</span>
                      {roleLabel(p) && <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 rounded-full px-2 py-0.5">{roleLabel(p)}</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                      {p.phone && <span className="inline-flex items-center gap-1"><Phone size={12} /> {p.phone}</span>}
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} className="shrink-0" /> {[p.areaAddress, p.city, p.district, p.state, p.pincode].filter(Boolean).join(', ') || 'No address saved'}
                      </span>
                    </div>
                  </div>
                  {openId !== p._id && (
                    <button type="button" onClick={() => { setOpenId(p._id); setNotice(''); }}
                      className="shrink-0 px-3.5 py-2 rounded-xl text-[13px] font-bold text-purple-700 bg-purple-50 border border-purple-200 hover:bg-purple-100">
                      {city ? 'Edit' : 'Assign'}
                    </button>
                  )}
                </div>
                {openId === p._id && (
                  <AddressForm
                    person={p} communityId={communityId} subName={subName}
                    locations={activeLocations} currentLocation={city}
                    onSaved={handleSaved} onCancel={() => setOpenId(null)}
                  />
                )}
              </div>
            ))}
          </div>
          {people && total > people.length && (
            <p className="m-0 mt-3 text-center text-xs text-slate-400">Showing the first {people.length} of {total.toLocaleString()}.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default MemberLocationModal;
