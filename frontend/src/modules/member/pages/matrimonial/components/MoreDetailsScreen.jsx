import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { matrimonialProfileService } from '../../../../../core/api/matrimonialService';

/**
 * Edit Profile → "Add More Details": ONLY the fields that Edit Profile, Partner
 * Preferences and Profile Photos don't have. (It used to open the whole first-time
 * setup form, so name, date of birth, height, job… were asked twice.)
 * When a field is added to Edit Profile, remove it here.
 */
const SECTIONS = [
  {
    title: 'Religion & Horoscope',
    fields: [
      { section: 'personal', key: 'religion', label: 'Religion', options: ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Jain', 'Buddhist', 'Other'] },
      { section: 'personal', key: 'motherTongue', label: 'Mother Tongue', placeholder: 'e.g. Hindi' },
      { section: 'horoscope', key: 'rashi', label: 'Rashi', placeholder: 'e.g. Kanya' },
      { section: 'horoscope', key: 'star', label: 'Nakshatra / Star', placeholder: 'e.g. Chitra' }
    ]
  },
  {
    title: 'College & Work',
    fields: [
      { section: 'education', key: 'college', label: 'College / University', placeholder: 'e.g. Devi Ahilya University', wide: true },
      { section: 'education', key: 'occupation', label: 'Designation', placeholder: 'e.g. Senior Engineer' },
      { section: 'education', key: 'company', label: 'Company Name', placeholder: 'e.g. Infosys' }
    ]
  },
  {
    title: 'Family',
    fields: [
      { section: 'family', key: 'fatherOccupation', label: "Father's Occupation", placeholder: 'e.g. Business' },
      { section: 'family', key: 'motherOccupation', label: "Mother's Occupation", placeholder: 'e.g. Homemaker' },
      { section: 'family', key: 'brothers', label: 'Brothers', number: true },
      { section: 'family', key: 'sisters', label: 'Sisters', number: true },
      { section: 'family', key: 'familyType', label: 'Family Type', options: ['Nuclear', 'Joint', 'Extended'] },
      { section: 'family', key: 'familyValues', label: 'Family Values', options: ['Traditional', 'Moderate', 'Liberal'] }
    ]
  },
  {
    title: 'Habits',
    fields: [
      { section: 'lifestyle', key: 'smoking', label: 'Smoking', options: ['Never', 'Occasionally', 'Regularly'] },
      { section: 'lifestyle', key: 'drinking', label: 'Drinking', options: ['Never', 'Occasionally', 'Regularly'] }
    ]
  },
  {
    title: 'Partner Expectations',
    fields: [
      { section: 'about', key: 'partnerExpectations', label: "What you're looking for", placeholder: 'Describe the partner you are looking for...', long: true, wide: true }
    ]
  }
];
const FIELDS = SECTIONS.flatMap(s => s.fields);

// Not filled yet: use what the member already gave on their account
const fromAccount = (user) => {
  const family = Array.isArray(user?.familyMembers) ? user.familyMembers : [];
  const jobOf = (relation) => family.find(m => String(m.relation || '').toLowerCase() === relation)?.occupation;
  return {
    college: user?.school,
    company: user?.company,
    familyType: user?.familyType,
    fatherOccupation: jobOf('father'),
    motherOccupation: jobOf('mother')
  };
};

const initialValues = (profile, user) => {
  const account = fromAccount(user);
  return Object.fromEntries(FIELDS.map(({ section, key }) => {
    const saved = profile?.[section]?.[key];
    return [key, String((saved === undefined || saved === null || saved === '') ? (account[key] ?? '') : saved)];
  }));
};

const INPUT = 'w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-rose-500';

const MoreDetailsScreen = ({ profile, user, onBack, onSaved, showToast }) => {
  const [values, setValues] = useState(() => initialValues(profile, user));
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {};
    FIELDS.forEach(({ section, key, number }) => {
      const value = values[key].trim();
      (payload[section] = payload[section] || {})[key] = number ? Math.max(0, Number(value) || 0) : value;
    });
    setSaving(true);
    try {
      const res = await matrimonialProfileService.updateProfile(payload);
      onSaved(res.data?.data?.profile);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not save the details. Please try again.');
      setSaving(false);
    }
  };

  const renderField = (field) => {
    const { key, label, placeholder, options, number, long, wide } = field;
    const id = `more-${key}`;
    const props = {
      id,
      value: values[key],
      onChange: e => setValues(v => ({ ...v, [key]: e.target.value })),
      className: INPUT
    };
    return (
      <div key={key} className={wide ? 'col-span-2' : ''}>
        <label htmlFor={id} className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">{label}</label>
        {options ? (
          <select {...props}>
            <option value="">Select</option>
            {options.map(o => <option key={o} value={o}>{o}</option>)}
            {values[key] && !options.includes(values[key]) && <option value={values[key]}>{values[key]}</option>}
          </select>
        ) : long ? (
          <textarea {...props} rows={3} placeholder={placeholder} />
        ) : (
          <input {...props} type={number ? 'number' : 'text'} min={number ? 0 : undefined} placeholder={placeholder || (number ? '0' : undefined)} />
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-full font-sans pb-36 overflow-y-auto">
      <div className="bg-white px-4 py-3.5 border-b border-slate-100 flex items-center gap-3 sticky top-0 z-30">
        <button type="button" onClick={onBack} aria-label="Back" className="p-1.5 rounded-full hover:bg-slate-100 text-slate-700 active:scale-95">
          <ArrowLeft size={20} />
        </button>
        <h2 className="text-[16px] font-black text-slate-800">Add More Details</h2>
      </div>

      <form onSubmit={handleSave} className="p-4 space-y-4 max-w-lg mx-auto w-full">
        {SECTIONS.map(section => (
          <div key={section.title} className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs space-y-3.5">
            <h3 className="text-xs font-black text-rose-600 uppercase tracking-wider">{section.title}</h3>
            <div className="grid grid-cols-2 gap-3">{section.fields.map(renderField)}</div>
          </div>
        ))}
        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 bg-gradient-to-r from-rose-500 to-pink-600 text-white rounded-2xl font-black text-[14px] shadow-lg shadow-rose-500/20 active:scale-98 transition-all disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Details'}
        </button>
      </form>
    </div>
  );
};

export default MoreDetailsScreen;
