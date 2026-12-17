import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, AlertTriangle, Building2, MapPin, ChevronDown, Search, Landmark, Plus } from 'lucide-react';
import { DISTRICTS_BY_STATE, INDIAN_STATES } from '../../../member/data/indianDistricts';
import { cityService } from '../../services/cityService';

// "Narmadapuram (Hoshangabad)" → "Narmadapuram": the bracket is only an old name
// kept for searching; members' city text is matched against the plain name.
const plainName = (name) => String(name || '').replace(/\s*\(.*\)\s*$/, '').trim();

/**
 * Dropdown with a search box. `allowCustom` adds a "Use “typed text”" choice so
 * places that aren't in the list (towns, villages) can still be entered.
 * `optionHint(option)` shows a small note beside an option; `otherLabel` + `onOther`
 * add a last "Other" choice (e.g. to type a village name that isn't listed).
 */
export const SearchableSelect = ({ value, onChange, options, placeholder, icon: Icon, disabled, disabledText, allowCustom, emptyText, optionHint, otherLabel, onOther }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const q = query.trim().toLowerCase();
  const filtered = q ? options.filter(o => o.toLowerCase().includes(q)) : options;
  const exactMatch = options.some(o => plainName(o).toLowerCase() === q || o.toLowerCase() === q);
  const showCustom = allowCustom && q && !exactMatch;

  const choose = (v) => { onChange(v); setOpen(false); setQuery(''); };
  const chooseOther = () => { setOpen(false); setQuery(''); onOther(); };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center gap-2 px-3 py-2.5 bg-white border rounded-xl text-sm text-left transition-all ${open ? 'border-brand-primary ring-2 ring-brand-primary/20' : 'border-slate-300'} ${disabled ? 'bg-slate-50 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        {Icon && <Icon size={16} className="text-slate-400 shrink-0" />}
        <span className={`flex-1 truncate ${value && !disabled ? 'text-slate-800' : 'text-slate-400'}`}>
          {disabled ? disabledText : (value || placeholder)}
        </span>
        <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[220px] bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 flex items-center gap-2">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filtered.length) choose(filtered[0]);
                  else if (showCustom) choose(query.trim());
                }
              }}
              placeholder="Search..."
              className="w-full text-sm text-slate-800 placeholder-slate-400 outline-none bg-transparent"
            />
          </div>
          <ul className="max-h-56 overflow-y-auto py-1">
            {filtered.map(o => {
              const hint = optionHint ? optionHint(o) : null;
              return (
                <li key={o}>
                  <button
                    type="button"
                    onClick={() => choose(o)}
                    className={`w-full flex items-center justify-between gap-2 text-left px-3 py-2 text-sm hover:bg-purple-50 ${plainName(o) === value || o === value ? 'bg-purple-50 text-brand-primary font-bold' : 'text-slate-700'}`}
                  >
                    <span className="truncate">{o}</span>
                    {hint && <span className="shrink-0 text-[10px] font-semibold text-slate-400">{hint}</span>}
                  </button>
                </li>
              );
            })}
            {showCustom && (
              <li>
                <button type="button" onClick={() => choose(query.trim())} className="w-full text-left px-3 py-2 text-sm font-bold text-brand-primary hover:bg-purple-50">
                  + Use “{query.trim()}”
                </button>
              </li>
            )}
            {!filtered.length && !showCustom && (
              <li className="px-3 py-3 text-sm text-slate-400 text-center">{emptyText || 'No match found'}</li>
            )}
          </ul>
          {otherLabel && onOther && (
            <button
              type="button"
              onClick={chooseOther}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-bold text-brand-primary border-t border-slate-100 bg-slate-50 hover:bg-purple-50"
            >
              <Plus size={14} /> {otherLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// Reusable Modal Wrapper
const ModalWrapper = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        />
        <motion.div 
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 20 }}
          className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50 shrink-0">
            <h3 className="text-lg font-black text-slate-800">{title}</h3>
            <button onClick={onClose} className="p-1.5 rounded-full bg-white border border-slate-200 hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition-colors">
              <X size={16} />
            </button>
          </div>
          {/* Body */}
          <div className="p-6 overflow-y-auto overflow-x-hidden no-scrollbar">
            {children}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

const EMPTY_CITY_FORM = { name: '', district: '', code: '', state: '', country: 'India', description: '', status: 'Active' };
const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

/**
 * Register / edit a city. State → District → City / Village: the last list shows the
 * places already known in that district (registered cities and the city / village
 * names members entered); "Other" lets the admin type a village that isn't listed.
 */
export const AddEditCityModal = ({ isOpen, onClose, city, onSave }) => {
  const isEditing = !!city;
  const [formData, setFormData] = useState(EMPTY_CITY_FORM);
  const [formError, setFormError] = useState('');
  // Places of the district last loaded: { key: 'state|district', list: [{ name, registered, active, members }] }
  const [loadedPlaces, setLoadedPlaces] = useState({ key: '', list: [] });
  const [otherMode, setOtherMode] = useState(false);  // typing a name that isn't in the list
  const otherInputRef = useRef(null);

  useEffect(() => {
    setFormError('');
    setOtherMode(false);
    if (city) {
      setFormData({
        name: city.name || '',
        district: city.district || '',
        code: city.code || '',
        state: city.state || '',
        country: city.country || 'India',
        description: city.description || '',
        status: city.status || 'Active'
      });
    } else {
      setFormData(EMPTY_CITY_FORM);
    }
  }, [city, isOpen]);

  // Cities / villages of the chosen district
  const placesKey = isOpen && formData.state && formData.district ? `${formData.state}|${formData.district}` : '';
  useEffect(() => {
    if (!placesKey) return undefined;
    let cancelled = false;
    const [state, district] = placesKey.split('|');
    cityService.fetchPlaces(state, district)
      .then(list => { if (!cancelled) setLoadedPlaces({ key: placesKey, list }); })
      .catch(() => { if (!cancelled) setLoadedPlaces({ key: placesKey, list: [{ name: district, registered: false, members: 0 }] }); });
    return () => { cancelled = true; };
  }, [placesKey]);
  const places = placesKey && loadedPlaces.key === placesKey ? loadedPlaces.list : [];
  const placesLoading = !!placesKey && loadedPlaces.key !== placesKey;

  useEffect(() => {
    if (otherMode) otherInputRef.current?.focus();
  }, [otherMode]);

  // State list: all states/UTs, plus an old free-text value (e.g. "mp") so editing shows it
  const stateOptions = formData.state && !INDIAN_STATES.includes(formData.state)
    ? [...INDIAN_STATES, formData.state]
    : INDIAN_STATES;
  const districtOptions = DISTRICTS_BY_STATE[formData.state] || [];
  const placeOptions = places.map(p => p.name);
  const placeByName = (name) => places.find(p => sameName(p.name, name));
  const originalName = city?.name || '';

  // A place already registered as another city can't be added twice
  const alreadyRegistered = (name) => {
    const p = placeByName(name);
    return !!(p?.registered && !(isEditing && sameName(name, originalName) && sameName(formData.district, city?.district)));
  };

  const placeHint = (name) => {
    const p = placeByName(name);
    if (!p) return null;
    if (p.registered) return isEditing && sameName(name, originalName) ? 'This city' : (p.active ? 'Already added' : 'Added · disabled');
    if (p.members) return `${p.members} member${p.members === 1 ? '' : 's'}`;
    return null;
  };

  const handleStateChange = (newState) => {
    if (newState === formData.state) return;
    // The old state's district (and a place picked in it) doesn't belong to the new state
    setFormData({ ...formData, state: newState, district: '', name: isEditing ? formData.name : '' });
    setOtherMode(false);
    setFormError('');
  };

  const handleDistrictChange = (v) => {
    const district = plainName(v);
    if (district === formData.district) return;
    setFormData({ ...formData, district, name: isEditing ? formData.name : '' });
    setOtherMode(false);
    setFormError('');
  };

  const handlePlaceChange = (v) => {
    const name = plainName(v);
    setFormData({ ...formData, name });
    setOtherMode(false);
    setFormError(alreadyRegistered(name) ? `${name} is already added in ${formData.district}. Edit it from the city list instead.` : '');
  };

  const startOther = () => {
    setOtherMode(true);
    // Keep a name the admin typed before; a name picked from the list starts empty
    if (placeByName(formData.name) && !isEditing) setFormData({ ...formData, name: '' });
    setFormError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const name = formData.name.trim().replace(/\s+/g, ' ');
    const district = formData.district.trim();
    if (!formData.state.trim()) { setFormError('Please select a State.'); return; }
    // Old cities saved before districts existed can still be edited without one
    if (!district && !(isEditing && !city?.district)) { setFormError('Please select a District.'); return; }
    if (!name) { setFormError(otherMode ? 'Please type the city / village name.' : 'Please select a City / Village, or choose “Other” to type it.'); return; }
    if (alreadyRegistered(name)) { setFormError(`${name} is already added in ${district}. Edit it from the city list instead.`); return; }
    onSave({ ...formData, name, district, state: formData.state.trim() });
  };

  const placeDisabled = !formData.state || (!formData.district && !isEditing);

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} title={isEditing ? 'Edit City' : 'Register New City'}>
      <form onSubmit={handleSubmit} className="space-y-4">

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">State <span className="text-rose-500">*</span></label>
            <SearchableSelect
              value={formData.state}
              onChange={handleStateChange}
              options={stateOptions}
              placeholder="Select state"
              icon={MapPin}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">District <span className="text-rose-500">*</span></label>
            <SearchableSelect
              value={formData.district}
              onChange={handleDistrictChange}
              options={districtOptions}
              placeholder="Select district"
              icon={Landmark}
              disabled={!formData.state}
              disabledText="Select a state first"
              allowCustom
              emptyText="No district list for this state — type the district name"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">City / Village <span className="text-rose-500">*</span></label>
          <SearchableSelect
            value={otherMode ? '' : formData.name}
            onChange={handlePlaceChange}
            options={placeOptions}
            optionHint={placeHint}
            placeholder={otherMode ? 'Other — type the name below' : (placesLoading ? 'Loading cities / villages…' : 'Select city / village')}
            icon={Building2}
            disabled={placeDisabled}
            disabledText={formData.state ? 'Select a district first' : 'Select a state and district first'}
            allowCustom
            emptyText={placesLoading ? 'Loading…' : (formData.district ? 'No city / village found — choose “Other” below' : 'Choose the district to see its cities and villages')}
            otherLabel="Other — village not in the list"
            onOther={startOther}
          />
          {otherMode ? (
            <div className="flex items-center gap-2">
              <input
                ref={otherInputRef}
                value={formData.name}
                onChange={e => { setFormData({ ...formData, name: e.target.value }); setFormError(''); }}
                type="text"
                maxLength={60}
                placeholder="Type the city / village name"
                className="flex-1 px-3 py-2.5 bg-white border border-brand-primary/50 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 transition-all"
              />
              <button
                type="button"
                onClick={() => { setOtherMode(false); setFormData({ ...formData, name: isEditing ? originalName : '' }); setFormError(''); }}
                className="px-3 py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100"
              >
                Back to list
              </button>
            </div>
          ) : (
            <p className="text-[10px] text-slate-400">
              {formData.district
                ? 'Shows the cities / villages members of this district entered. Not in the list? Choose “Other” and type the village name.'
                : 'Pick the state and district first.'}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">City Code / Pin Code <span className="text-rose-500">*</span></label>
            <input
              required
              value={formData.code}
              onChange={e => setFormData({...formData, code: e.target.value.toUpperCase()})}
              type="text"
              maxLength={6}
              placeholder="e.g. MUM or 400001"
              className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 transition-all uppercase"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Country</label>
            <input 
              value={formData.country}
              onChange={e => setFormData({...formData, country: e.target.value})}
              type="text" 
              placeholder="e.g. India"
              className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 transition-all"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Status</label>
          <div className="relative">
            <select
              value={formData.status}
              onChange={e => setFormData({...formData, status: e.target.value})}
              className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 transition-all appearance-none cursor-pointer"
            >
              <option value="Active">Active</option>
              <option value="Disabled">Disabled</option>
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Description</label>
          <textarea 
            rows="3"
            value={formData.description}
            onChange={e => setFormData({...formData, description: e.target.value})}
            placeholder="Brief details about this city branch..."
            className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 transition-all resize-none"
          ></textarea>
        </div>

        {formError && (
          <p className="text-sm font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">{formError}</p>
        )}

        <div className="pt-4 border-t border-slate-100 flex justify-end gap-3 mt-6">
          <button 
            type="button" 
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl font-bold text-sm text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button 
            type="submit"
            className="px-6 py-2.5 rounded-xl font-bold text-sm text-white bg-brand-primary hover:bg-purple-600 transition-colors shadow-lg shadow-brand-primary/25 flex items-center gap-2"
          >
            <Check size={16} />
            {isEditing ? 'Update City' : 'Save City'}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
};

/**
 * Import cities from a CSV file. `onImport(rows)` sends them to the server and
 * resolves to { created, updated, unchanged, skipped[] }.
 */
export const ImportCitiesModal = ({ isOpen, onClose, onImport, parseFile, onDownloadSample }) => {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [fileName, setFileName] = useState('');

  const close = () => {
    if (busy) return;
    setError(''); setResult(null); setFileName('');
    onClose();
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow choosing the same file again
    if (!file) return;
    setError(''); setResult(null); setFileName(file.name);
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setError('Please choose a .csv file. In Excel: File → Save As → "CSV (Comma delimited)".');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('The file is too large (max 2 MB).');
      return;
    }
    const { rows, error: parseError } = parseFile(await file.text());
    if (parseError) { setError(parseError); return; }
    setBusy(true);
    try {
      setResult(await onImport(rows));
    } catch (err) {
      setError(err.message || 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalWrapper isOpen={isOpen} onClose={close} title="Import Cities">
      <div className="space-y-4 text-sm text-slate-700">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
          <p className="font-bold text-slate-800">File format (.csv)</p>
          <p>First row = column names: <b>City / Village</b>, <b>City Code / Pin Code</b>, <b>District</b>, <b>State</b>, <b>Country</b>, <b>Status</b> (Active / Disabled). Only City / Village is required.</p>
          <p className="text-xs text-slate-500">A city that already exists (same name + state) gets its code, country and status updated from the filled cells. Other rows are added as new cities. An exported file can be edited and imported back.</p>
          <button type="button" onClick={onDownloadSample} className="text-brand-primary font-bold underline underline-offset-2">
            Download sample file
          </button>
        </div>

        <input ref={fileRef} type="file" accept=".csv,text/csv,.txt" className="hidden" onChange={handleFile} />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="w-full py-3 rounded-xl border-2 border-dashed border-purple-300 bg-purple-50 hover:bg-purple-100 text-brand-primary font-bold transition-colors disabled:opacity-60 disabled:cursor-wait"
        >
          {busy ? `Importing ${fileName}...` : (fileName ? `Choose another file (last: ${fileName})` : 'Choose CSV file')}
        </button>

        {error && <p className="font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">{error}</p>}

        {result && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
            <p className="font-bold text-emerald-800">Import finished</p>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                ['Added', result.created, 'text-emerald-700'],
                ['Updated', result.updated, 'text-blue-700'],
                ['Unchanged', result.unchanged, 'text-slate-600'],
                ['Skipped', result.skipped?.length || 0, 'text-amber-700']
              ].map(([label, n, cls]) => (
                <div key={label} className="bg-white rounded-lg border border-emerald-100 py-2">
                  <div className={`text-lg font-black ${cls}`}>{n}</div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">{label}</div>
                </div>
              ))}
            </div>
            {result.skipped?.length > 0 && (
              <div className="max-h-40 overflow-y-auto bg-white rounded-lg border border-amber-100 p-2 text-xs space-y-1">
                {result.skipped.map((s, i) => (
                  <p key={i} className="text-amber-800">Row {s.line}{s.name ? ` (${s.name})` : ''}: {s.reason}</p>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button type="button" onClick={close} disabled={busy} className="px-5 py-2.5 rounded-xl font-bold text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-50">
            {result ? 'Done' : 'Cancel'}
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
};

export const ConfirmationModal = ({ isOpen, onClose, title, message, onConfirm, type = 'warning' }) => {
  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} title={title}>
      <div className="flex items-start gap-4">
        <div className={`p-3 rounded-full shrink-0 ${
          type === 'danger' ? 'bg-rose-500/10 text-rose-400' : 'bg-amber-500/10 text-amber-400'
        }`}>
          <AlertTriangle size={24} />
        </div>
        <div className="space-y-2">
          <p className="text-sm text-gray-300">{message}</p>
          <p className="text-xs text-text-muted">This action will be logged in the system audit trail.</p>
        </div>
      </div>
      
      <div className="pt-6 mt-6 border-t border-white/10 flex justify-end gap-3">
        <button 
          onClick={onClose}
          className="px-5 py-2.5 rounded-xl font-bold text-sm text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          Cancel
        </button>
        <button 
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`px-6 py-2.5 rounded-xl font-bold text-sm text-white transition-colors shadow-lg ${
            type === 'danger' 
              ? 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/25' 
              : 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/25'
          }`}
        >
          Proceed
        </button>
      </div>
    </ModalWrapper>
  );
};
