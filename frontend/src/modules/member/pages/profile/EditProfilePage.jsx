import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { axiosPublic } from '../../../../core/api/axiosConfig';
import { ArrowLeft, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, Calendar as CalendarIcon, Users, Building2, Sparkles, Lock, Search, X } from 'lucide-react';
import { useData } from '../../context/DataProvider';
import { Avatar } from '../../components/common/Avatar';
import { cropImageFile } from '../../../../core/components/ImageCropper';
import { toDateOnly, formatDateDDMMYYYY } from '../../../../core/utils/dateOnly';
import { INDIAN_STATES, DISTRICTS_BY_STATE, canonicalStateName, groupCitiesByState } from '../../data/indianDistricts';

const sameText = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

const EditProfilePage = () => {
  const navigate = useNavigate();
  const { currentUser, updateProfile } = useData();
  const [formData, setFormData] = useState({
    name: currentUser?.name || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    gender: currentUser?.gender || '',
    dob: toDateOnly(currentUser?.dob),
    communityId: currentUser?.communityId?._id || currentUser?.communityId || '',
    community: currentUser?.communityId?.name || currentUser?.community || '',
    subCommunity: currentUser?.subCommunity || '',
    profession: currentUser?.profession || '',
    company: currentUser?.company || '',
    // Old profiles may have "mp" / a misspelling / a district as the state — show the real state
    state: canonicalStateName(currentUser?.state),
    district: currentUser?.district || '',
    city: currentUser?.city || '',
    address: currentUser?.detailedAddress || currentUser?.address || ''
  });

  const [showGenderDropdown, setShowGenderDropdown] = useState(false);
  // Gender is chosen once at registration; after that only an admin can change it (server enforces it too)
  const genderLocked = !!currentUser?.gender;
  const [showDatePicker, setShowDatePicker] = useState(false);
  // Registered cities under their real state, each name once: { 'Madhya Pradesh': ['Indore', …] }
  const [dynamicStatesAndCities, setDynamicStatesAndCities] = useState({});
  const [communities, setCommunities] = useState([]);
  const [subCommunitySuggestions, setSubCommunitySuggestions] = useState([]);

  useEffect(() => {
    const loadCities = async () => {
      try {
        const res = await axiosPublic.get('/auth/cities');
        if (res.data?.success && Array.isArray(res.data.data)) {
          // Cities saved with "mp", "Madhy Pradesh", … go under "Madhya Pradesh", and a
          // city saved twice ("Indore" / "indore") is listed once
          setDynamicStatesAndCities(groupCitiesByState(res.data.data));
        }
      } catch (err) {
        console.error('Failed to load cities:', err);
      }
    };

    const loadCommunities = async () => {
      try {
        const res = await axiosPublic.get('/auth/communities');
        if (res.data?.success && Array.isArray(res.data?.data)) {
          setCommunities(res.data.data);
          const currentComm = res.data.data.find(c => 
            (c._id || c.id) === (currentUser?.communityId?._id || currentUser?.communityId) || 
            c.name?.toLowerCase() === currentUser?.community?.toLowerCase()
          );
          if (currentComm && Array.isArray(currentComm.subCommunities)) {
            setSubCommunitySuggestions(currentComm.subCommunities);
          }
        }
      } catch (err) {
        console.error('Failed to load communities:', err);
      }
    };

    loadCities();
    loadCommunities();
  }, [currentUser]);

  // Parse date string 'YYYY-MM-DD'
  const [pickerDate, setPickerDate] = useState(() => {
    const parts = (formData.dob || '1995-08-15').split('-');
    const y = parts[0] ? Number(parts[0]) : 1995;
    const m = parts[1] ? Number(parts[1]) - 1 : 7;
    const d = parts[2] ? Number(parts[2]) : 15;
    return { year: y, month: m, day: d };
  });

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Accounts are 18+: the newest selectable birthday is exactly 18 years ago
  const maxDob = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setFullYear(d.getFullYear() - 18); return d; })();
  const maxYear = maxDob.getFullYear();
  const years = Array.from({ length: maxYear - 1940 + 1 }, (_, i) => maxYear - i);

  const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay();

  const daysInMonth = getDaysInMonth(pickerDate.year, pickerDate.month);
  const firstDay = getFirstDayOfMonth(pickerDate.year, pickerDate.month);
  const calendarDays = [];

  for (let i = 0; i < firstDay; i++) {
    calendarDays.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    calendarDays.push(i);
  }

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  // State → District → City / Village (same as registration)
  const selectState = (value) => {
    const state = canonicalStateName(value);
    setFormData((prev) => {
      if (state === prev.state) return prev;
      const districts = DISTRICTS_BY_STATE[state] || [];
      const cities = dynamicStatesAndCities[state] || [];
      return {
        ...prev,
        state,
        // A district / city of the old state doesn't belong to the new one
        district: districts.includes(prev.district) ? prev.district : '',
        city: cities.some(c => sameText(c, prev.city)) ? prev.city : ''
      };
    });
  };
  const handleStateChange = (e) => selectState(e.target.value);

  const selectDistrict = (value) => setFormData(prev => ({ ...prev, district: String(value || '').trim() }));
  const handleDistrictChange = (e) => selectDistrict(e.target.value);

  const selectCity = (value) => {
    const city = String(value || '').trim();
    setFormData((prev) => {
      // No state chosen yet: take the state the picked city is registered in
      if (prev.state) return { ...prev, city };
      const state = Object.keys(dynamicStatesAndCities).find(st => dynamicStatesAndCities[st].some(c => sameText(c, city)));
      return { ...prev, city, state: state || prev.state };
    });
  };
  const handleCityChange = (e) => selectCity(e.target.value);

  // Every registered city once (for when no state is chosen)
  const allCityNames = useMemo(() => {
    const seen = new Set();
    return Object.values(dynamicStatesAndCities).flat().filter((c) => {
      const key = c.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => a.localeCompare(b));
  }, [dynamicStatesAndCities]);

  const handleSelectCommunity = (comm) => {
    setFormData(prev => ({
      ...prev,
      communityId: comm._id || comm.id,
      community: comm.name,
      subCommunity: ''
    }));
    setSubCommunitySuggestions(Array.isArray(comm.subCommunities) ? comm.subCommunities : []);
  };

  const handleCustomCommunityChange = (e) => {
    const val = e.target.value;
    const matched = communities.find(c => c.name.toLowerCase() === val.toLowerCase());
    setFormData(prev => ({
      ...prev,
      community: val,
      communityId: matched ? (matched._id || matched.id) : prev.communityId
    }));
    if (matched && Array.isArray(matched.subCommunities)) {
      setSubCommunitySuggestions(matched.subCommunities);
    }
  };

  const handleSave = () => {
    // Basic validation
    if (!formData.name || !formData.phone) return;
    
    // update the central store & backend
    updateProfile(formData);
    
    // Navigate back to profile
    navigate(-1);
  };

  const formatDateDisplay = formatDateDDMMYYYY;

  return (
    <div className="min-h-screen bg-surface flex flex-col pb-6">
      {/* Header */}
      <div className="bg-card border-b border-gray-100 flex items-center justify-between px-4 h-14 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-1 -ml-1 press-scale">
            <ArrowLeft size={22} className="text-text-primary" />
          </button>
          <h1 className="text-base font-semibold text-text-primary">Edit Profile</h1>
        </div>
        <button onClick={handleSave} className="text-brand-primary text-sm font-semibold flex items-center gap-1 press-scale">
          <Check size={16} /> Save
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pt-6 pb-20">
        {/* Photo */}
        <div className="flex justify-center mb-8">
          <div className="relative">
            <Avatar initials={currentUser.initials} src={currentUser.avatar} size="xl" color="bg-brand-primary/10 text-brand-primary border-2 border-brand-primary/20 text-3xl" />
            <label className="absolute bottom-0 right-0 w-8 h-8 bg-brand-primary text-white rounded-full flex items-center justify-center shadow-md press-scale border-2 border-white cursor-pointer">
              <Camera size={14} />
              <input 
                type="file" 
                accept="image/*" 
                className="hidden" 
                onChange={async (e) => {
                  const file = await cropImageFile(e.target.files[0], { title: 'Adjust profile photo' });
                  e.target.value = ''; // allow picking the same file again
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      updateProfile({ avatar: event.target.result });
                    };
                    reader.readAsDataURL(file);
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="space-y-4">
          <InputField label="Full Name" name="name" value={formData.name} onChange={handleChange} />

          {/* Samaj / Community Selection */}
          <div className="p-4 bg-gradient-to-r from-purple-50/70 to-indigo-50/70 rounded-2xl border border-purple-100 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 size={16} className="text-brand-primary" />
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Samaj / Community (समाज चयन)
                </h3>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-purple-700 border border-purple-200">
                {formData.community || 'Not Selected'}
              </span>
            </div>
            
            <AutocompleteField
              label="Select or Change Samaj (समाज)"
              name="community"
              value={formData.community}
              onChange={handleCustomCommunityChange}
              suggestions={communities.map(c => c.name)}
              placeholder="Search or enter your Samaj (e.g. Ahirwar Samaj, Agrawal Samaj)"
              onSelect={(name) => {
                const comm = communities.find(c => c.name.toLowerCase() === name.toLowerCase());
                if (comm) {
                  handleSelectCommunity(comm);
                } else {
                  setFormData(prev => ({ ...prev, community: name }));
                }
              }}
            />

            <AutocompleteField
              label="Sub-Samaj / Gotra (उप-समाज / शाखा - ऐच्छिक)"
              name="subCommunity"
              value={formData.subCommunity}
              onChange={handleChange}
              suggestions={subCommunitySuggestions}
              placeholder={subCommunitySuggestions.length > 0 ? "Select or enter sub-community" : "Enter your sub-samaj / branch"}
              onSelect={(sub) => setFormData(prev => ({ ...prev, subCommunity: sub }))}
            />
          </div>
          
          <div className="grid grid-cols-2 gap-3">
            {/* Custom Gender Select */}
            <div className="relative">
              <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Gender</label>
              {genderLocked ? (
                <>
                  {/* Set at registration — only an admin can change it */}
                  <div
                    className="w-full mt-1.5 flex items-center justify-between bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-text-secondary cursor-not-allowed"
                    aria-disabled="true"
                    title="Gender can only be changed by the admin"
                  >
                    <span>{formData.gender}</span>
                    <Lock size={14} className="shrink-0" />
                  </div>
                  <p className="mt-1 text-[10px] text-text-secondary leading-tight">Contact the admin to change gender.</p>
                </>
              ) : (
              <button
                type="button"
                onClick={() => {
                  setShowGenderDropdown(!showGenderDropdown);
                  setShowDatePicker(false);
                }}
                className="w-full mt-1.5 flex items-center justify-between bg-card border border-gray-200 rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-primary transition-all text-left"
              >
                <span>{formData.gender || 'Select'}</span>
                <ChevronDown size={16} className="text-text-secondary shrink-0" />
              </button>
              )}

              {!genderLocked && showGenderDropdown && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowGenderDropdown(false)} />
                  <div className="absolute top-[72px] left-0 right-0 bg-card border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden py-1 animate-slide-up">
                    {['Male', 'Female'].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({ ...prev, gender: g }));
                          setShowGenderDropdown(false);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-gray-50 text-xs font-semibold text-text-primary flex items-center justify-between border-b border-gray-50 last:border-0"
                      >
                        <span className={formData.gender === g ? 'text-brand-primary' : ''}>{g}</span>
                        {formData.gender === g && <Check size={14} className="text-brand-primary" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Custom Date Picker */}
            <div className="relative">
              <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Date of Birth</label>
              <button
                type="button"
                onClick={() => {
                  setShowDatePicker(!showDatePicker);
                  setShowGenderDropdown(false);
                }}
                className="w-full mt-1.5 flex items-center justify-between bg-card border border-gray-200 rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-primary transition-all text-left"
              >
                <span>{formatDateDisplay(formData.dob)}</span>
                <CalendarIcon size={16} className="text-text-secondary shrink-0" />
              </button>
              
              {showDatePicker && (
                <>
                  <div className="fixed inset-0 z-45" onClick={() => setShowDatePicker(false)} />
                  <div className="absolute top-[72px] right-0 bg-card border border-gray-200 rounded-2xl shadow-2xl p-4 z-50 w-[270px] animate-slide-up">
                    {/* Header: Month & Year Selector */}
                    <div className="flex items-center justify-between mb-3 border-b border-gray-100 pb-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPickerDate(prev => {
                            let newMonth = prev.month - 1;
                            let newYear = prev.year;
                            if (newMonth < 0) {
                              newMonth = 11;
                              newYear -= 1;
                            }
                            return { ...prev, month: newMonth, year: newYear };
                          });
                        }}
                        className="p-1 rounded-lg hover:bg-gray-100 transition-colors"
                      >
                        <ChevronLeft size={16} className="text-text-primary" />
                      </button>
                      
                      <div className="flex gap-1">
                        <select
                          value={pickerDate.month}
                          onChange={(e) => setPickerDate(prev => ({ ...prev, month: Number(e.target.value) }))}
                          className="text-xs font-bold bg-transparent outline-none cursor-pointer text-brand-primary"
                        >
                          {months.map((m, idx) => (
                            <option key={idx} value={idx}>{m.slice(0, 3)}</option>
                          ))}
                        </select>
                        <select
                          value={pickerDate.year}
                          onChange={(e) => setPickerDate(prev => ({ ...prev, year: Number(e.target.value) }))}
                          className="text-xs font-bold bg-transparent outline-none cursor-pointer text-brand-primary"
                        >
                          {years.map(y => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPickerDate(prev => {
                            let newMonth = prev.month + 1;
                            let newYear = prev.year;
                            if (newMonth > 11) {
                              newMonth = 0;
                              newYear += 1;
                            }
                            return { ...prev, month: newMonth, year: newYear };
                          });
                        }}
                        className="p-1 rounded-lg hover:bg-gray-100 transition-colors"
                      >
                        <ChevronRight size={16} className="text-text-primary" />
                      </button>
                    </div>

                    {/* Days Grid */}
                    <div className="grid grid-cols-7 gap-1 text-center text-[11px] mb-2">
                      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                        <div key={d} className="font-bold text-text-secondary py-0.5">{d}</div>
                      ))}
                      {calendarDays.map((day, idx) => (
                        <div key={idx} className="flex justify-center items-center">
                          {day ? (
                            <button
                              type="button"
                              disabled={new Date(pickerDate.year, pickerDate.month, day) > maxDob}
                              onClick={() => {
                                const formattedDob = `${pickerDate.year}-${String(pickerDate.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                setFormData(prev => ({ ...prev, dob: formattedDob }));
                                setPickerDate(prev => ({ ...prev, day }));
                                setShowDatePicker(false);
                              }}
                              className={`w-7 h-7 rounded-full flex items-center justify-center font-bold transition-all disabled:opacity-25 disabled:cursor-not-allowed ${
                                pickerDate.day === day
                                  ? 'bg-brand-primary text-white shadow-md'
                                  : 'hover:bg-purple-50 text-text-primary'
                              }`}
                            >
                              {day}
                            </button>
                          ) : (
                            <div className="w-7 h-7" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <InputField label="Mobile Number" name="phone" value={formData.phone} onChange={handleChange} disabled />
          
          <InputField label="Email Address" name="email" type="email" placeholder="Enter your email" value={formData.email} onChange={handleChange} />
          
          <InputField label="Profession" name="profession" value={formData.profession} onChange={handleChange} />
          
          <InputField label="Company / Business Name" name="company" value={formData.company} onChange={handleChange} />
          
          <div className="grid grid-cols-2 gap-3">
            <AutocompleteField
              label="State"
              name="state"
              value={formData.state}
              onChange={handleStateChange}
              suggestions={INDIAN_STATES}
              placeholder="Search / select state"
              onSelect={selectState}
            />
            <AutocompleteField
              label="District"
              name="district"
              value={formData.district}
              onChange={handleDistrictChange}
              suggestions={DISTRICTS_BY_STATE[formData.state] || []}
              placeholder={formData.state ? 'Search / select district' : 'Select state first'}
              onSelect={selectDistrict}
            />
          </div>

          <AutocompleteField
            label="City / Village"
            name="city"
            value={formData.city}
            onChange={handleCityChange}
            suggestions={formData.state ? dynamicStatesAndCities[formData.state] || [] : allCityNames}
            placeholder="Search a city, or type your village name"
            onSelect={selectCity}
          />
          
          <InputField label="Detailed Address" name="address" value={formData.address} placeholder="Enter your home address" onChange={handleChange} />
        </div>
      </div>
    </div>
  );
};

// State / City picker. Tapping the field opens a full-screen search with the search
// box at the top: a dropdown under a field near the bottom of the page was hidden
// behind the phone keyboard, so members couldn't see what they were typing.
const AutocompleteField = ({ label, name, value, onChange, suggestions, placeholder, onSelect }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? suggestions.filter((item) => item.toLowerCase().includes(q)) : suggestions;
  }, [query, suggestions]);

  // Keep the page behind the search from scrolling while it is open
  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [isOpen]);

  const open = () => { setQuery(''); setIsOpen(true); };
  const close = () => setIsOpen(false);
  const choose = (item) => { onSelect(item); close(); };
  // A name typed that isn't in the list is still kept (same as before)
  const keepTyped = () => {
    const typed = query.trim();
    if (typed) onChange({ target: { name, value: typed } });
    close();
  };

  return (
    <div className="relative">
      <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
        {label}
      </label>
      <button
        type="button"
        onClick={open}
        className="w-full mt-1.5 bg-card border border-gray-200 rounded-xl px-4 py-3 text-sm text-left outline-none transition-all focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10 flex items-center justify-between gap-2 min-w-0"
      >
        <span className={`truncate ${value ? 'text-text-primary' : 'text-gray-400'}`}>{value || placeholder}</span>
        <ChevronDown size={16} className="text-text-secondary shrink-0" />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-[60] bg-card flex flex-col" role="dialog" aria-label={`Select ${label}`}>
          {/* Search box at the top so it stays above the keyboard */}
          <div className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 border-b border-gray-100 shrink-0">
            <div className="flex items-center gap-2 mb-3">
              <button type="button" onClick={close} className="p-1 -ml-1 press-scale" aria-label="Close">
                <ArrowLeft size={22} className="text-text-primary" />
              </button>
              <h2 className="text-base font-semibold text-text-primary">Select {label}</h2>
            </div>
            <div className="flex items-center gap-2 bg-surface border border-gray-200 rounded-xl px-3 focus-within:border-brand-primary">
              <Search size={16} className="text-text-secondary shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); filteredSuggestions.length === 1 ? choose(filteredSuggestions[0]) : keepTyped(); } }}
                placeholder={`Search ${label.toLowerCase()}`}
                enterKeyHint="search"
                className="flex-1 min-w-0 bg-transparent py-3 text-base text-text-primary outline-none placeholder-gray-400"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="p-1 text-text-secondary" aria-label="Clear search">
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-gray-100">
            {filteredSuggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => choose(item)}
                className="w-full text-left px-4 py-3.5 active:bg-purple-50/50 text-sm font-semibold text-text-primary flex items-center justify-between gap-2"
              >
                <span className={value === item ? 'text-brand-primary font-bold' : ''}>{item}</span>
                {value === item && <Check size={16} className="text-brand-primary shrink-0" />}
              </button>
            ))}
            {query.trim() && !filteredSuggestions.some(item => item.toLowerCase() === query.trim().toLowerCase()) && (
              <button
                type="button"
                onClick={keepTyped}
                className="w-full text-left px-4 py-3.5 text-sm font-semibold text-brand-primary"
              >
                Use “{query.trim()}”
              </button>
            )}
            {!query.trim() && filteredSuggestions.length === 0 && (
              <div className="px-4 py-6 text-sm text-text-secondary text-center">
                {placeholder}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const InputField = ({ label, disabled, ...props }) => (
  <div>
    <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">{label}</label>
    <input
      className={`w-full mt-1.5 bg-card border border-gray-200 rounded-xl px-4 py-3 text-sm text-text-primary outline-none transition-all placeholder-gray-400 ${
        disabled ? 'opacity-60 bg-gray-50 cursor-not-allowed' : 'focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10'
      }`}
      disabled={disabled}
      {...props}
    />
  </div>
);

export default EditProfilePage;
