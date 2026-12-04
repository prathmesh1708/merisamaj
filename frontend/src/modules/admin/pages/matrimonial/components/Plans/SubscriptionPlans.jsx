import React, { useState } from 'react';
import { Plus, Edit3, Trash2, Crown, Check, Loader2, X, Gift } from 'lucide-react';
import { matrimonialService } from '../../services/matrimonialService';

const EMPTY_PLAN = {
  name: '', price: 0, originalPrice: 0, durationInDays: 30, rewardPoints: 0, displayOrder: 10,
  description: '', isActive: true, isFeatured: false,
  badge: '', themeColor: '#f43f5e',
  showExcludedFeatures: false,
  features: {
    profileViewsPerDay: 10,
    interestLimit: 5,
    messageLimit: -1,
    profileBoosts: 0,
    advancedFilters: false,
    visitorHistory: false,
    chat: false,
    highlightProfile: false,
    priorityListing: false,
    contactDetailsAccess: false,
    unlimitedShortlist: false,
    readReceipts: false,
    profileBadge: false,
    crossCommunityVisibility: false,
    communityFilter: false,
    allSubCommunitiesAccess: false,
    superInterestsPerMonth: 0,
    viewProfilePhotos: true,
    // Does each limit reset every day or every month? (same defaults as the backend)
    profileViewsPeriod: 'day',
    interestPeriod: 'month',
    messagePeriod: 'month',
    superInterestPeriod: 'month'
  },
  // App plans only: perks in the Social feed and what the member may create
  appFeatures: {
    proBadge: true,
    pinPostsPerMonth: 0,
    socialPosts: true,
    socialStories: true,
    professionalListing: true
  },
  customFeatures: []
};

const PLAN_TYPES = {
  matrimonial: { label: 'Matrimonial Plans', hint: 'Matchmaking limits: profile views, interests, chat and filters.' },
  app:         { label: 'App Plans',         hint: 'App-wide membership for every member (married too): PRO badge, pinned posts, creating posts / stories / professional listings and any extra benefit you add.' }
};

// What members get from the App plan's "create" switches
const APP_PERMISSIONS = [
  { key: 'socialPosts', label: 'Create social posts' },
  { key: 'socialStories', label: 'Create social stories' },
  { key: 'professionalListing', label: 'Add professional info (business & services)' }
];

// A plan limit with its own "Per day / Per month" switch
const LimitField = ({ label, hint, value, onValue, period, onPeriod }) => (
  <div className="min-w-0">
    <label className="text-[10px] text-slate-500 font-bold block mb-1">{label} <span className="font-semibold text-slate-400">({hint})</span></label>
    <div className="flex items-stretch gap-1.5">
      <input type="number" value={value}
        onChange={e => onValue(Number(e.target.value))}
        className="w-full min-w-0 bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none" />
      <div className="flex shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label={`${label} resets`}>
        {[['day', 'Day'], ['month', 'Month']].map(([key, text]) => (
          <button key={key} type="button" onClick={() => onPeriod(key)} aria-pressed={period === key}
            className={`px-2.5 rounded-lg text-[11px] font-bold transition-colors ${period === key ? 'bg-rose-500 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  </div>
);

// "10 profile views/day", "Unlimited interests/month" for the plan cards
const limitText = (value, period, what) =>
  `${value === -1 ? 'Unlimited' : value} ${what}/${period === 'day' ? 'day' : 'month'}`;

// Plans saved before "View Profile Photos" existed: on for paid plans, off for the Free plan
// (backend services/planFeatureDefaults.js applies the same rule)
const photoAccessOf = (plan) => plan?.features?.viewProfilePhotos ?? (plan ? plan.price > 0 : true);

const PlanModal = ({ plan, planType, onClose, onSaved }) => {
  const [form, setForm]       = useState(() => ({
    ...EMPTY_PLAN,
    planType,
    ...plan,
    features: { ...EMPTY_PLAN.features, ...(plan?.features || {}), viewProfilePhotos: photoAccessOf(plan) },
    appFeatures: { ...EMPTY_PLAN.appFeatures, ...(plan?.appFeatures || {}) },
    customFeatures: plan?.customFeatures || []
  }));
  const isApp = form.planType === 'app';
  const [saving, setSaving]   = useState(false);
  const [err, setErr]         = useState('');
  const [newFeature, setNewFeature] = useState('');

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));
  const setFeature = (key, val) => setForm(f => ({ ...f, features: { ...f.features, [key]: val } }));
  const setAppFeature = (key, val) => setForm(f => ({ ...f, appFeatures: { ...f.appFeatures, [key]: val } }));

  const addCustomFeature = () => {
    const label = newFeature.trim();
    if (!label) return;
    if (label.length > 80) { setErr('A custom feature cannot exceed 80 characters.'); return; }
    if (form.customFeatures.some(f => f.toLowerCase() === label.toLowerCase())) { setErr('This feature is already added.'); return; }
    setErr('');
    set('customFeatures', [...form.customFeatures, label]);
    setNewFeature('');
  };
  const removeCustomFeature = (idx) => set('customFeatures', form.customFeatures.filter((_, i) => i !== idx));

  const handleSave = async () => {
    if (!form.name || !form.name.trim()) { setErr('Plan name is required.'); return; }
    if (form.price < 0) { setErr('Price cannot be negative.'); return; }
    if (form.price > 0 && !(form.durationInDays > 0)) { setErr('A paid plan needs a duration in days.'); return; }
    setSaving(true);
    try {
      if (plan?._id) await matrimonialService.updatePlan(plan._id, form);
      else            await matrimonialService.createPlan(form);
      onSaved();
      onClose();
    } catch (e) {
      setErr(e?.response?.data?.message || e?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="bg-white border border-slate-200 rounded-2xl p-6 z-10 w-full max-w-lg shadow-2xl max-h-[85vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-base font-black text-slate-900">
            {plan?._id ? 'Edit' : 'New'} {isApp ? 'App' : 'Matrimonial'} Plan
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
        </div>
        {err && <p className="text-red-600 text-xs font-bold bg-red-50 p-3 rounded-xl">{err}</p>}

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Plan Name *</label>
            <input value={form.name} onChange={e => set('name', e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Price (₹) *</label>
            <input type="number" value={form.price} onChange={e => set('price', Number(e.target.value))}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Original Price (₹)</label>
            <input type="number" value={form.originalPrice} onChange={e => set('originalPrice', Number(e.target.value))}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Duration (days)</label>
            <input type="number" value={form.durationInDays} onChange={e => set('durationInDays', Number(e.target.value))}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Reward points on verified purchase</label>
            <input type="number" min="0" value={form.rewardPoints ?? 0} onChange={e => set('rewardPoints', Math.max(0, Number(e.target.value) || 0))}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Display Order</label>
            <input type="number" value={form.displayOrder ?? 0} onChange={e => set('displayOrder', Number(e.target.value))}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
          </div>
          <div className="col-span-2">
            <p className="text-[10.5px] text-gray-500 font-semibold">
              {isApp
                ? <>Price ₹0 makes this the <span className="text-emerald-600">Free App plan</span>: it is not sold, it only decides what members without an App plan may create (posts, stories, professional info). Without one, everything stays allowed.</>
                : <>Price ₹0 makes this the <span className="text-emerald-600">Free plan</span>: it applies to every member who has not bought a plan. Anything you switch on here is free for everyone.</>}
            </p>
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Badge</label>
            <input type="text" placeholder="e.g. Most Popular" value={form.badge || ''} onChange={e => set('badge', e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Theme Color</label>
            <div className="flex gap-2">
              <input type="color" value={form.themeColor || '#f43f5e'} onChange={e => set('themeColor', e.target.value)}
                className="w-10 h-10 rounded-xl cursor-pointer bg-transparent border-0 p-0" />
              <input type="text" value={form.themeColor || '#f43f5e'} onChange={e => set('themeColor', e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50" />
            </div>
          </div>
          <div className="col-span-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Description</label>
            <textarea value={form.description} rows={2} onChange={e => set('description', e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50 resize-none" />
          </div>
          <label className="col-span-2 flex items-start gap-3 rounded-xl border border-slate-200 p-3 cursor-pointer">
            <input type="checkbox" checked={Boolean(form.showExcludedFeatures)} onChange={e => set('showExcludedFeatures', e.target.checked)} className="mt-0.5 accent-rose-600" />
            <span><span className="block text-xs font-bold text-slate-700">Show unavailable features to members</span><span className="block mt-0.5 text-[10px] text-slate-500">Off by default. When enabled, excluded features appear with a grey cross in this plan’s details.</span></span>
          </label>
        </div>

        {isApp && (
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <p className="text-[10px] text-gray-500 font-black uppercase tracking-wider">App Features</p>
            <label className="flex items-center gap-2 cursor-pointer">
              <div onClick={() => setAppFeature('proBadge', !form.appFeatures.proBadge)}
                className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${form.appFeatures.proBadge ? 'bg-rose-500' : 'bg-slate-200'}`}>
                <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${form.appFeatures.proBadge ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-xs text-slate-500 font-semibold">✓ PRO badge next to the name (profile & posts)</span>
            </label>
            <div className="max-w-[220px]">
              <label className="text-[10px] text-slate-500 font-bold block mb-1">Pinned posts / month (-1 = ∞)</label>
              <input type="number" value={form.appFeatures.pinPostsPerMonth}
                onChange={e => setAppFeature('pinPostsPerMonth', Number(e.target.value))}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-800 focus:outline-none" />
              <p className="text-[10px] text-gray-400 mt-1">A pinned post stays at the top of the feed for 24 hours.</p>
            </div>
            <p className="text-[10px] text-gray-500 font-black uppercase tracking-wider pt-1">Members with this plan can</p>
            <div className="flex flex-wrap gap-4">
              {APP_PERMISSIONS.map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <div onClick={() => setAppFeature(key, !form.appFeatures[key])}
                    className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${form.appFeatures[key] ? 'bg-rose-500' : 'bg-slate-200'}`}>
                    <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${form.appFeatures[key] ? 'translate-x-4' : 'translate-x-0.5'}`} />
                  </div>
                  <span className="text-xs text-slate-500 font-semibold">{label}</span>
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <div onClick={() => set('isFeatured', !form.isFeatured)}
                  className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${form.isFeatured ? 'bg-amber-500' : 'bg-slate-200'}`}>
                  <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${form.isFeatured ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </div>
                <span className="text-xs text-slate-500 font-semibold">Most Popular Badge</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <div onClick={() => set('isActive', !form.isActive)}
                  className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${form.isActive ? 'bg-emerald-500' : 'bg-slate-200'}`}>
                  <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${form.isActive ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </div>
                <span className="text-xs text-slate-500 font-semibold">Active</span>
              </label>
            </div>
          </div>
        )}

        {!isApp && (
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <p className="text-[10px] text-gray-500 font-black uppercase tracking-wider">Features</p>
          <p className="text-[11px] text-slate-500 font-semibold -mt-1">
            Choose for each limit whether it resets every <b>day</b> (at midnight) or every <b>month</b> (on the 1st).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LimitField label="Profile Views" hint="-1 = ∞"
              value={form.features.profileViewsPerDay} onValue={v => setFeature('profileViewsPerDay', v)}
              period={form.features.profileViewsPeriod} onPeriod={p => setFeature('profileViewsPeriod', p)} />
            <LimitField label="Interests" hint="-1 = ∞"
              value={form.features.interestLimit} onValue={v => setFeature('interestLimit', v)}
              period={form.features.interestPeriod} onPeriod={p => setFeature('interestPeriod', p)} />
            <LimitField label="Messages" hint="-1 = ∞"
              value={form.features.messageLimit} onValue={v => setFeature('messageLimit', v)}
              period={form.features.messagePeriod} onPeriod={p => setFeature('messagePeriod', p)} />
            <LimitField label="Super Interests" hint="0 = off, -1 = ∞"
              value={form.features.superInterestsPerMonth} onValue={v => setFeature('superInterestsPerMonth', v)}
              period={form.features.superInterestPeriod} onPeriod={p => setFeature('superInterestPeriod', p)} />
          </div>
          <div className="flex flex-wrap gap-4">
            {[
              { key: 'chat', label: 'Chat Enabled' },
              { key: 'advancedFilters', label: 'Advanced Filters' },
              { key: 'visitorHistory', label: 'Visitor History' },
              { key: 'contactDetailsAccess', label: 'Contact Details Access' },
              { key: 'crossCommunityVisibility', label: 'See Other-Community Profiles' },
              { key: 'communityFilter', label: 'Community & Sub-community Filter' },
              { key: 'allSubCommunitiesAccess', label: 'All Sub-Communities Access' },
              { key: 'viewProfilePhotos', label: 'View Profile Photos' },
              { key: 'readReceipts', label: 'Read Receipts (blue ticks in chat)' },
            ].map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer">
                <div onClick={() => setFeature(key, !form.features[key])}
                  className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${form.features[key] ? 'bg-rose-500' : 'bg-slate-200'}`}>
                  <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${form.features[key] ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </div>
                <span className="text-xs text-slate-500 font-semibold">{label}</span>
              </label>
            ))}
            <label className="flex items-center gap-2 cursor-pointer">
              <div onClick={() => set('isFeatured', !form.isFeatured)}
                className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${form.isFeatured ? 'bg-amber-500' : 'bg-slate-200'}`}>
                <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${form.isFeatured ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-xs text-slate-500 font-semibold">Most Popular Badge</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <div onClick={() => set('isActive', !form.isActive)}
                className={`w-9 h-5 rounded-full relative transition-all cursor-pointer ${form.isActive ? 'bg-emerald-500' : 'bg-slate-200'}`}>
                <div className={`w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform ${form.isActive ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-xs text-slate-500 font-semibold">Active</span>
            </label>
          </div>
        </div>
        )}

        {/* Extra features the admin types in, e.g. "Dedicated relationship manager" */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div>
            <p className="text-[10px] text-gray-500 font-black uppercase tracking-wider">Extra Features</p>
            <p className="text-[10.5px] text-gray-500 font-semibold mt-0.5">
              Add any other benefit of this plan. It is shown to members on the plan card; it does not switch anything on in the app by itself.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              value={newFeature}
              onChange={e => setNewFeature(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomFeature(); } }}
              placeholder={isApp ? 'e.g. Early access to Samaj events' : 'e.g. Dedicated relationship manager'}
              maxLength={80}
              className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-rose-500/50"
            />
            <button type="button" onClick={addCustomFeature} disabled={!newFeature.trim()}
              className="flex items-center gap-1 px-3.5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold disabled:opacity-40 hover:bg-slate-800 transition-colors shrink-0">
              <Plus size={13} /> Add
            </button>
          </div>
          {form.customFeatures.length > 0 && (
            <ul className="space-y-1.5">
              {form.customFeatures.map((label, idx) => (
                <li key={`${label}-${idx}`} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  <span className="flex items-center gap-2 text-xs text-slate-700 font-semibold min-w-0">
                    <Check size={13} className="text-emerald-600 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  <button type="button" onClick={() => removeCustomFeature(idx)} aria-label={`Remove ${label}`}
                    className="text-slate-400 hover:text-red-600 p-0.5 shrink-0">
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button onClick={handleSave} disabled={saving}
          className="w-full py-3 bg-rose-500 text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50 hover:bg-rose-600 transition-colors">
          {saving && <Loader2 size={15} className="animate-spin" />}
          {plan?._id ? 'Save Changes' : 'Create Plan'}
        </button>
      </div>
    </div>
  );
};

// Grant subscription modal
const GrantModal = ({ plans, onClose }) => {
  const [userId,   setUserId]  = useState('');
  const [planId,   setPlanId]  = useState(plans.find(p => p.price > 0)?._id || '');
  const [saving,   setSaving]  = useState(false);
  const [msg,      setMsg]     = useState('');

  const handleGrant = async () => {
    if (!userId || !planId) return;
    setSaving(true);
    try {
      await matrimonialService.grantSubscription({ userId, planId });
      setMsg('Subscription granted ✅');
      setTimeout(onClose, 1500);
    } catch (e) {
      setMsg(e?.response?.data?.message || e?.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="bg-white border border-slate-200 rounded-2xl p-6 z-10 w-full max-w-md shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2"><Gift size={16} className="text-amber-600" /> Grant Subscription</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
        </div>
        {msg && <p className="text-emerald-600 text-sm font-bold">{msg}</p>}
        <div className="space-y-3">
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">User ID, email or phone</label>
            <input value={userId} onChange={e => setUserId(e.target.value)} placeholder="e.g. 9876543210"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Plan</label>
            <select value={planId} onChange={e => setPlanId(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 focus:outline-none">
              {['app', 'matrimonial'].map(type => {
                const list = plans.filter(p => p.price > 0 && (p.planType || 'matrimonial') === type);
                if (!list.length) return null;
                return (
                  <optgroup key={type} label={PLAN_TYPES[type].label}>
                    {list.map(p => <option key={p._id} value={p._id}>{p.name} — ₹{p.price}</option>)}
                  </optgroup>
                );
              })}
            </select>
          </div>
        </div>
        <button onClick={handleGrant} disabled={saving || !userId}
          className="w-full py-3 bg-amber-500 text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50">
          {saving && <Loader2 size={14} className="animate-spin" />}
          Grant Free Subscription
        </button>
      </div>
    </div>
  );
};

export const SubscriptionPlans = ({ data }) => {
  const { plans: allPlans = [], refreshPlans } = data;
  const [tab, setTab]         = useState('matrimonial'); // 'matrimonial' | 'app'
  const plans = allPlans.filter(p => (p.planType || 'matrimonial') === tab);
  const [modal, setModal]     = useState(null); // null | 'new' | plan_obj
  const [grantModal, setGrantModal] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [toast, setToast]     = useState('');

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this plan permanently? Members will no longer see it. Anyone who already bought it keeps it until it ends. (To hide it temporarily, edit it and switch off Active instead.)')) return;
    setDeleting(id);
    try {
      await matrimonialService.deletePlan(id);
      showToast('Plan deleted.');
      refreshPlans?.();
    } catch (e) { showToast(e?.response?.data?.message || 'Delete failed.'); }
    finally { setDeleting(null); }
  };

  return (
    <div className="space-y-4">
      {toast && <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-sm font-bold px-4 py-2.5 rounded-xl shadow-lg">{toast}</div>}
      {modal !== null && <PlanModal plan={modal === 'new' ? null : modal} planType={tab} onClose={() => setModal(null)} onSaved={refreshPlans} />}
      {grantModal && <GrantModal plans={allPlans} onClose={() => setGrantModal(false)} />}

      <div className="flex gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {Object.entries(PLAN_TYPES).map(([key, { label }]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            {label} <span className="text-slate-400">({allPlans.filter(p => (p.planType || 'matrimonial') === key).length})</span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900">{PLAN_TYPES[tab].label}</h3>
          <p className="text-xs text-gray-500 mt-0.5">{PLAN_TYPES[tab].hint}</p>
          <p className="text-xs text-gray-500 mt-0.5">{plans.filter(p => p.isActive).length} active of {plans.length} plans · changes show to members immediately</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setGrantModal(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-amber-50 text-amber-700 rounded-xl text-xs font-bold hover:bg-amber-100 border border-amber-200 transition-colors">
            <Gift size={13} /> Grant Free
          </button>
          <button onClick={() => setModal('new')}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-rose-500 text-white rounded-xl text-xs font-bold hover:bg-rose-600 transition-colors">
            <Plus size={13} /> New Plan
          </button>
        </div>
      </div>

      {plans.length === 0 && (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-sm text-slate-500">
          No {tab === 'app' ? 'App' : 'Matrimonial'} plans yet. Tap <span className="font-bold">New Plan</span> to add one.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {plans.map(plan => (
          <div key={plan._id} className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 space-y-3 relative overflow-hidden">
            {plan.isFeatured && (
              <div className="absolute top-0 right-0 bg-amber-500 text-white text-[8px] font-black px-3 py-1 rounded-bl-xl uppercase">
                Popular
              </div>
            )}
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h4 className="font-black text-slate-900 text-sm [overflow-wrap:anywhere]">{plan.name}</h4>
                <p className="text-[10px] text-gray-500 mt-0.5">{plan.price === 0 && tab !== 'app' ? 'Free plan · applies to everyone' : `${plan.durationInDays} days`}</p>
              </div>
              <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${plan.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                {plan.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-rose-600">₹{plan.price}</span>
              {plan.originalPrice > plan.price && (
                <span className="text-sm text-slate-400 line-through">₹{plan.originalPrice}</span>
              )}
            </div>

            {tab === 'app' ? (
              <div className="min-w-0 space-y-1.5 text-[11px] text-slate-500 [&>p]:[overflow-wrap:anywhere]">
                {plan.appFeatures?.proBadge !== false && <p>• ✓ PRO badge on profile & posts</p>}
                {plan.appFeatures?.pinPostsPerMonth === -1 && <p>• Unlimited pinned posts</p>}
                {plan.appFeatures?.pinPostsPerMonth > 0 && <p>• {plan.appFeatures.pinPostsPerMonth} pinned posts/month</p>}
                {APP_PERMISSIONS.map(({ key, label }) => (
                  <p key={key} className={plan.appFeatures?.[key] === false ? 'line-through text-slate-300' : ''}>• {label}</p>
                ))}
                {(plan.customFeatures || []).map((label, i) => <p key={i}>• {label}</p>)}
              </div>
            ) : (
            <div className="min-w-0 space-y-1.5 text-[11px] text-slate-500 [&>p]:[overflow-wrap:anywhere]">
              <p>• {limitText(plan.features?.profileViewsPerDay, plan.features?.profileViewsPeriod || 'day', 'profile views')}</p>
              <p>• {limitText(plan.features?.interestLimit, plan.features?.interestPeriod || 'month', 'interests')}</p>
              <p>• {limitText(plan.features?.messageLimit, plan.features?.messagePeriod || 'month', 'messages')}</p>
              {plan.features?.chat && <p>• Chat enabled</p>}
              {plan.features?.advancedFilters && <p>• Advanced filters</p>}
              {plan.features?.visitorHistory && <p>• Visitor history</p>}
              {plan.features?.contactDetailsAccess && <p>• Contact details access</p>}
              {plan.features?.crossCommunityVisibility && <p>• Sees other-community profiles</p>}
              {plan.features?.communityFilter && <p>• Community & sub-community filter</p>}
              {plan.features?.allSubCommunitiesAccess && <p>• All sub-communities access</p>}
              {plan.features?.readReceipts && <p>• Read receipts (blue ticks)</p>}
              {(plan.features?.superInterestsPerMonth === -1 || plan.features?.superInterestsPerMonth > 0) && (
                <p>• {limitText(plan.features.superInterestsPerMonth, plan.features?.superInterestPeriod || 'month', 'Super Interests')}</p>
              )}
              <p className={photoAccessOf(plan) ? '' : 'line-through text-slate-300'}>• View profile photos</p>
              {(plan.customFeatures || []).map((label, i) => <p key={i}>• {label}</p>)}
            </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button onClick={() => setModal(plan)}
                className="flex-1 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 transition-colors">
                <Edit3 size={12} /> Edit
              </button>
              <button onClick={() => handleDelete(plan._id)} disabled={deleting === plan._id}
                className="py-2 px-3 bg-red-50 text-red-600 rounded-xl text-xs font-bold flex items-center justify-center hover:bg-red-100 disabled:opacity-40 transition-colors">
                {deleting === plan._id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SubscriptionPlans;
