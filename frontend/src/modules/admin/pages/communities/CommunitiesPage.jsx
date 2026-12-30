import React, { useState, useEffect, useRef } from 'react';
import { 
  X, CheckCircle, ChevronRight, ChevronLeft, Shield, Building2, User, Key,
  LayoutDashboard, Wallet, Vote, Send, Users, Calendar, Briefcase, Heart, HeartHandshake, Home, Mail, Share2, Award, LayoutTemplate, Eye, EyeOff, Upload, MapPin
} from 'lucide-react';
import { cityService } from '../../services/cityService';
import { communityHeadService } from '../../services/communityHeadService';
import {
  getAllCommunities,
  createCommunity,
  updateCommunity,
  deleteCommunity,
  toggleCommunityStatus,
  assignHeadToCommunity,
  removeHeadFromCommunity,
  updateCommunitySettings,
  updateSubCommunityModules,
  getSubCommunityStats,
  addSubCommunity,
  renameSubCommunity,
  toggleSubCommunityStatus,
  deleteSubCommunity,
  confirmCommunityDeletion,
  confirmSubCommunityDeletion,
  getSubCommunityLocationBreakdown,
  assignLocalHeadToLocationGroup,
  searchMantriMandalCandidates,
  addMantriMandalMember,
  removeMantriMandalMember,
} from '../../services/communityService';
import { axiosPrivate } from '../../../../core/api/axiosPrivate';
import { cropImageFile } from '../../../../core/components/ImageCropper';
import ModuleAccessPicker, { saveModuleAccess } from '../../../../core/permissions/ModuleAccessPicker';
import CommunityRequestsPanel from './CommunityRequestsPanel';
import CommunityPeopleModal from './CommunityPeopleModal';
import MemberLocationModal from './MemberLocationModal';

// ─────────────────────────────────────────────
// Head module permission controls (matching CommunityHeadForm)
// ─────────────────────────────────────────────
const FULL_HEAD_MODULES = [
  {
    id: 'dashboard',
    title: 'President Dashboard',
    description: 'Overview dashboard, analytics & samaj activity reports',
    icon: LayoutDashboard,
    keys: ['canViewDashboard', 'canViewReports']
  },
  {
    id: 'members',
    title: 'Members Management',
    description: 'Member directory, verifications, profiles, add/edit & export',
    icon: Users,
    keys: ['canViewMembers', 'canAddMembers', 'canEditMembers', 'canRemoveMembers', 'canExportMembers']
  },
  {
    id: 'matrimonial',
    title: 'Matrimonial Management',
    description: 'Matrimonial profiles, interest request approvals & editing',
    icon: Heart,
    keys: ['canViewProfiles', 'canApproveProfiles', 'canEditProfiles']
  },
  {
    id: 'events',
    title: 'Event Management',
    description: 'Community events, activity logs & ticket bookings',
    icon: Calendar,
    keys: ['canViewEvents', 'canCreateEvents', 'canEditEvents', 'canDeleteEvents', 'canManageBookings']
  },
  {
    id: 'dharmashala',
    title: 'Dharmashala Management',
    description: 'Dharmashalas, room inventory & guest bookings',
    icon: Home,
    keys: ['canViewDharmashala', 'canManageDharmashala']
  },
  {
    id: 'invitations',
    title: 'Digital Invitations',
    description: 'Event digital invitation cards & broadcast tools',
    icon: Mail,
    keys: ['canViewInvitations', 'canCreateInvitations', 'canManageInvitations']
  },
  {
    id: 'donations',
    title: 'Donation Campaigns',
    description: 'Fundraising campaigns, donor tracking & expense management',
    icon: HeartHandshake,
    keys: ['canViewDonations', 'canCreateDonationCampaigns', 'canManageExpenses']
  },
  {
    id: 'funds',
    title: 'Fund Governance',
    description: 'Community treasury funds, ledger transactions & expenses',
    icon: Wallet,
    keys: ['canViewFunds', 'canManageFunds']
  },
  {
    id: 'social',
    title: 'Social & Group Hub',
    description: 'Community feed, post moderation, groups & notifications',
    icon: Share2,
    keys: ['canViewSocial', 'canManageSocial', 'canSendNotifications']
  },
  {
    id: 'professionals',
    title: 'Professional Directory',
    description: 'Business directory listings & category management',
    icon: Briefcase,
    keys: ['canViewDirectory', 'canManageDirectory']
  },
  {
    id: 'leadership',
    title: 'Leadership & Team',
    description: 'Executive committee, sub-heads & leadership team',
    icon: Shield,
    keys: ['canViewLeadership', 'canManageLeadership']
  },
  {
    id: 'localCommunity',
    title: 'Local Community Management',
    description: 'Manage local heads, locations and groups',
    icon: MapPin,
    keys: ['canManageLocalCommunity']
  },
  {
    id: 'obituary',
    title: 'Obituaries (Shradhanjali)',
    description: 'Shradhanjali posts, condolences & remembrance notices',
    icon: Award,
    keys: ['canViewObituary', 'canManageObituary']
  },
  {
    id: 'elections',
    title: 'Election Commission',
    description: 'Community voting polls, elections & result verification',
    icon: Vote,
    keys: ['canViewElections', 'canManageElections']
  },
  {
    id: 'homeContent',
    title: 'Home Banners & Content',
    description: 'Homepage banners, CMS announcements & app content',
    icon: LayoutTemplate,
    keys: ['canViewHomeContent', 'canManageHomeContent']
  }
];

// Auto-assigned designation labels — when a leader's designation matches one of
// these, the edit form leaves the field blank (shows the placeholder) instead of
// pre-filling it, so the admin can tell a real custom title from the generic default.
const GENERIC_DESIGNATIONS = new Set(['Community Head', 'Sub-Community Head', 'Local Head', 'Local Sub-Head', 'Member']);

const DEFAULT_HEAD_PERMISSIONS = {
  canViewDashboard: true,
  canViewReports: true,
  canViewMembers: true, canAddMembers: true, canEditMembers: true, canRemoveMembers: false, canExportMembers: true,
  canViewProfiles: true, canApproveProfiles: true, canEditProfiles: true,
  canViewEvents: true, canCreateEvents: true, canEditEvents: true, canDeleteEvents: false, canManageBookings: true,
  canViewDharmashala: true, canManageDharmashala: true,
  canViewInvitations: true, canCreateInvitations: true, canManageInvitations: true,
  canViewDonations: true, canCreateDonationCampaigns: true, canManageExpenses: true, canCollectCashDonations: false,
  canViewFunds: true, canManageFunds: true,
  canViewSocial: true, canManageSocial: true, canSendNotifications: true,
  canViewDirectory: true, canManageDirectory: true,
  canViewLeadership: true, canManageLeadership: true,
  canViewObituary: true, canManageObituary: true,
  canViewElections: true, canManageElections: true,
  canViewHomeContent: true, canManageHomeContent: true,
  canManageLocalCommunity: true
};

// ─────────────────────────────────────────────
// MODULE SETTINGS CONFIG — Admin-configurable feature flags
// ─────────────────────────────────────────────
// Member home page sections the admin can show/hide per community
const HOME_SECTION_FLAGS = [
  { key: 'homeTodayUpdatesEnabled',   label: "Home: Today's Updates",  icon: '🔔' },
  { key: 'homeUpcomingEventsEnabled', label: 'Home: Upcoming Events',  icon: '📅' },
  { key: 'homeCommunityFeedEnabled',  label: 'Home: Community Feed',   icon: '🗞️' },
];

const MODULE_FLAGS = [
  { key: 'fundEnabled', label: 'Samaj Funds', icon: '💳' },
  { key: 'votingEnabled', label: 'Voting & Elections', icon: '🗳️' },
  { key: 'censusEnabled', label: 'Community Census', icon: '📊' },
  { key: 'successStoriesEnabled', label: 'Success Stories', icon: '🌟' },
  { key: 'leadershipEnabled', label: 'Leadership', icon: '👥' },
  { key: 'familyEnabled', label: 'Family Tree', icon: '🌳' },
  { key: 'referralEnabled', label: 'Referral & Rewards', icon: '🎁' },
  { key: 'memberDirectoryEnabled', label: 'Member Directory', icon: '🪪' },
  { key: 'matrimonialEnabled', label: 'Matrimony', icon: '❤️' },
  { key: 'chatEnabled', label: 'Chat & Groups', icon: '💬' },
  { key: 'socialFeedEnabled',   label: 'Social Feed',    icon: '📰' },
  { key: 'eventEnabled',        label: 'Events',          icon: '🎉' },
  { key: 'donationEnabled',     label: 'Donations',       icon: '💰' },
  { key: 'invitationEnabled',   label: 'Invitations',     icon: '💌' },
  { key: 'directoryEnabled',    label: 'Directory',       icon: '📂' },
  { key: 'obituaryEnabled',     label: 'Obituary',        icon: '🕯️' },
  { key: 'dharmashalaEnabled',  label: 'Dharmashala',     icon: '🏛️' },
  ...HOME_SECTION_FLAGS,
];

// ─────────────────────────────────────────────
// Gotra / Sub-Community Presets Dictionary
// ─────────────────────────────────────────────
const SUB_COMMUNITY_PRESETS = {
  brahmin: ['Sharma', 'Dwivedi', 'Trivedi', 'Shukla', 'Mishra', 'Joshi', 'Pandey', 'Choubey', 'Kanyakubja', 'Gaur'],
  braham: ['Sharma', 'Dwivedi', 'Trivedi', 'Shukla', 'Mishra', 'Joshi', 'Pandey', 'Choubey'],
  rajput: ['Rathore', 'Chauhan', 'Parmar', 'Singh', 'Solanki', 'Sisodia', 'Tomar', 'Bhati'],
  agrawal: ['Bisa Agrawal', 'Dasa Agrawal', 'Goyal', 'Bansal', 'Garg', 'Singhal', 'Kansal', 'Jindal'],
  jain: ['Digambar', 'Shwetambar', 'Sthanakvasi', 'Terapanthi', 'Oswal', 'Porwal'],
  gupta: ['Vaishya Gupta', 'Kayastha Gupta', 'Kshatriya Gupta'],
  verma: ['Kayastha Verma', 'Kshatriya Verma', 'Kurmi Verma'],
  patel: ['Kadava Patel', 'Leuva Patel', 'Anjana Patel', 'Bhavssar Patel'],
  mali: ['Phul Mali', 'Kachhi Mali', 'Dhakad Mali', 'Teli Mali']
};

const getSuggestedSubCommunities = (name) => {
  if (!name || typeof name !== 'string') return [];
  const lower = name.toLowerCase();
  for (const [key, list] of Object.entries(SUB_COMMUNITY_PRESETS)) {
    if (lower.includes(key)) return list;
  }
  return [];
};

// ─────────────────────────────────────────────
// CreateCommunityModal
// ─────────────────────────────────────────────
const CreateCommunityModal = ({ onClose, onCreated }) => {
  const [availableCities, setAvailableCities] = useState([]);
  const [availableHeads, setAvailableHeads] = useState([]);

  useEffect(() => {
    // Fetch available cities & heads when modal opens
    const fetchModalData = async () => {
      try {
        const [cities, heads] = await Promise.all([
          cityService.fetchCities().catch(() => []),
          communityHeadService.getHeads().catch(() => [])
        ]);
        setAvailableCities(cities.filter(c => c.status === 'Active'));
        setAvailableHeads(heads);
      } catch (err) {
        console.error('Failed to load cities/heads for community creation', err);
      }
    };
    fetchModalData();
  }, []);

  const [form, setForm] = useState({
    name: '',
    description: '',
    cityIds: [],
    subCommunities: [],
    logoUrl: '',
    bannerUrl: '',
    status: 'Active',
    headId: '',
    settings: Object.fromEntries(HOME_SECTION_FLAGS.map(({ key }) => [key, true]))
  });
  const [newSubCommunity, setNewSubCommunity] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const suggestedSubs = getSuggestedSubCommunities(form.name);
  const unaddedSuggestions = suggestedSubs.filter(
    s => !form.subCommunities.some(existing => existing.toLowerCase() === s.toLowerCase())
  );

  const handleAddAllSuggestions = () => {
    if (unaddedSuggestions.length === 0) return;
    setForm(f => ({
      ...f,
      subCommunities: [...f.subCommunities, ...unaddedSuggestions]
    }));
  };

  const handleAddSubCommunity = () => {
    const trimmed = newSubCommunity.trim();
    if (!trimmed) return;
    if (form.subCommunities.some(s => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewSubCommunity('');
      return;
    }
    setForm(f => ({ ...f, subCommunities: [...f.subCommunities, trimmed] }));
    setNewSubCommunity('');
  };

  const handleRemoveSubCommunity = (indexToRemove) => {
    setForm(f => ({
      ...f,
      subCommunities: f.subCommunities.filter((_, idx) => idx !== indexToRemove)
    }));
  };

  const toggleCity = (cityId) => {
    setForm(f => ({
      ...f,
      cityIds: f.cityIds.includes(cityId) 
        ? f.cityIds.filter(id => id !== cityId)
        : [...f.cityIds, cityId]
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Community name is required'); return; }
    if (form.cityIds.length === 0) { setError('At least one City is required'); return; }

    setLoading(true);
    setError('');
    try {
      await createCommunity(form);
      onCreated();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create community');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="community-modal-overlay" onClick={onClose}>
      <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()}>
        <div className="community-modal-header">
          <div>
            <h3>🏛️ Create New Community</h3>
            <p className="text-xs text-slate-500 mt-0.5">Set up a new community on the platform</p>
          </div>
          <button type="button" className="community-modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="community-modal-body">
            <div className="community-form-grid-2">
              {/* Left Column: Basic Details & Location */}
              <div>
                <div className="community-form-group">
                  <label>Community Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Namdev Samaj, Rajput Samaj"
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    className="community-input"
                  />
                </div>

                <div className="community-form-group">
                  <label>Status</label>
                  <select
                    value={form.status}
                    onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                    className="community-input"
                    style={{ height: '42px' }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div className="community-form-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <label style={{ margin: 0 }}>Assigned Cities *</label>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#6366f1', background: '#eef2ff', padding: '2px 8px', borderRadius: '12px' }}>
                      {form.cityIds.length} Selected
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '130px', overflowY: 'auto', padding: '8px', background: '#f8fafc', borderRadius: '10px', border: '1.5px solid #e2e8f0' }}>
                    {availableCities.length > 0 ? (
                      availableCities.map(city => (
                        <button
                          key={city.id}
                          type="button"
                          onClick={() => toggleCity(city.id)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${
                            form.cityIds.includes(city.id)
                              ? 'bg-purple-100 border-purple-500 text-purple-700 shadow-sm'
                              : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                          }`}
                        >
                          {form.cityIds.includes(city.id) && '✓ '}
                          {city.name}
                        </button>
                      ))
                    ) : (
                      <div className="text-xs text-gray-500 py-1">
                        No active cities available. Please create cities in City Management first.
                      </div>
                    )}
                  </div>
                  <small className="community-hint">Select one or more cities where this community operates.</small>
                </div>

                <div className="community-form-group">
                  <label>Assigned Community Head</label>
                  <select
                    value={form.headId}
                    onChange={e => setForm(f => ({ ...f, headId: e.target.value }))}
                    className="community-input"
                    style={{ height: '42px' }}
                  >
                    <option value="">-- No Head Assigned --</option>
                    {availableHeads.map(head => (
                      <option key={head.id || head._id} value={head.id || head._id}>
                        {head.name} ({head.phone || head.email || head.loginId || 'Head'})
                      </option>
                    ))}
                  </select>
                  <small className="community-hint">Select an eligible user to assign as the Community Head.</small>
                </div>
              </div>

              {/* Right Column: Media & Description */}
              <div>
                <div className="community-form-group">
                  <label>Community Logo</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '48px', height: '48px', borderRadius: '12px', border: '1.5px dashed #cbd5e1',
                      background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      overflow: 'hidden', flexShrink: 0
                    }}>
                      {form.logoUrl ? (
                        <img src={form.logoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ fontSize: '1.2rem', fontWeight: 700, color: '#94a3b8' }}>
                          {form.name?.charAt(0) || '🏛️'}
                        </span>
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={e => {
                          const file = e.target.files[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setForm(f => ({ ...f, logoUrl: reader.result }));
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="community-input"
                        style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                      />
                    </div>
                  </div>
                </div>

                <div className="community-form-group">
                  <label>Community Banner (URL)</label>
                  <input
                    type="text"
                    placeholder="https://images.unsplash.com/..."
                    value={form.bannerUrl}
                    onChange={e => setForm(f => ({ ...f, bannerUrl: e.target.value }))}
                    className="community-input"
                  />
                  {form.bannerUrl && (
                    <div style={{ marginTop: '8px', borderRadius: '10px', overflow: 'hidden', border: '1.5px solid #e2e8f0', height: '60px', background: '#f8fafc' }}>
                      <img src={form.bannerUrl} alt="Banner Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => e.target.style.display = 'none'} />
                    </div>
                  )}
                </div>

                <div className="community-form-group">
                  <label>Description</label>
                  <textarea
                    placeholder="Write a brief overview about this community..."
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    className="community-textarea"
                    rows={3}
                  />
                </div>
              </div>
            </div>

            {/* Sub-Communities / Categories Section */}
            <div className="community-form-group" style={{ marginTop: '16px', padding: '14px', background: '#f8fafc', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div>
                  <label style={{ margin: 0, fontWeight: 700, color: '#1e293b' }}>Sub-Communities / Gotras / Categories</label>
                  <p className="text-xs text-slate-500 mt-0.5">Users will see and select from these sub-communities during registration</p>
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#6d28d9', background: '#f3e8ff', padding: '2px 8px', borderRadius: '12px' }}>
                  {form.subCommunities.length} Sub-Communities
                </span>
              </div>
              {suggestedSubs.length > 0 && (
                <div style={{ marginBottom: '12px', padding: '10px 12px', background: '#eef2ff', borderRadius: '10px', border: '1px solid #c7d2fe' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#3730a3' }}>
                      💡 Suggested Gotras / Sub-Communities ({unaddedSuggestions.length} available):
                    </span>
                    {unaddedSuggestions.length > 0 && (
                      <button
                        type="button"
                        onClick={handleAddAllSuggestions}
                        style={{ fontSize: '0.72rem', fontWeight: 700, background: '#4f46e5', color: '#ffffff', border: 'none', padding: '3px 10px', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        + Add All Suggested
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {suggestedSubs.map((s, i) => {
                      const added = form.subCommunities.some(existing => existing.toLowerCase() === s.toLowerCase());
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            if (!added) {
                              setForm(f => ({ ...f, subCommunities: [...f.subCommunities, s] }));
                            }
                          }}
                          disabled={added}
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '3px 9px',
                            borderRadius: '12px',
                            border: added ? '1px solid #cbd5e1' : '1px solid #818cf8',
                            background: added ? '#f1f5f9' : '#ffffff',
                            color: added ? '#94a3b8' : '#4338ca',
                            cursor: added ? 'default' : 'pointer'
                          }}
                        >
                          {added ? `✓ ${s}` : `+ ${s}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                <input
                  type="text"
                  placeholder="e.g. Sharma, Dwivedi, Rathore, Chauhan... (Press Enter or + Add)"
                  value={newSubCommunity}
                  onChange={e => setNewSubCommunity(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSubCommunity();
                    }
                  }}
                  className="community-input"
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={handleAddSubCommunity}
                  className="community-btn-secondary"
                  style={{ padding: '0 16px', fontWeight: 600, color: '#6d28d9', borderColor: '#c4b5fd', background: '#faf5ff' }}
                >
                  + Add
                </button>
              </div>
              {form.subCommunities.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '110px', overflowY: 'auto' }}>
                  {form.subCommunities.map((sub, idx) => (
                    <span
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: '#ede9fe',
                        color: '#6d28d9',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: '16px',
                        border: '1px solid #ddd6fe'
                      }}
                    >
                      {sub}
                      <button
                        type="button"
                        onClick={() => handleRemoveSubCommunity(idx)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#6d28d9',
                          cursor: 'pointer',
                          fontWeight: 700,
                          fontSize: '1rem',
                          lineHeight: 1,
                          padding: 0
                        }}
                        title="Remove"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <small className="community-hint">No sub-communities added yet. Type a name above and press Enter or click "+ Add".</small>
              )}
            </div>

            {/* Member Home Page Sections */}
            <div className="community-form-group" style={{ marginTop: '16px', padding: '14px', background: '#f8fafc', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
              <label style={{ margin: 0, fontWeight: 700, color: '#1e293b' }}>Member Home Page Sections</label>
              <p className="text-xs text-slate-500 mt-0.5" style={{ marginBottom: '10px' }}>Choose which sections members of this community see on their home page. You can change this later in Module Settings.</p>
              <div className="community-module-grid">
                {HOME_SECTION_FLAGS.map(({ key, label, icon }) => {
                  const on = form.settings[key] !== false;
                  return (
                    <button
                      type="button"
                      key={key}
                      className={`community-module-toggle ${on ? 'active' : 'inactive'}`}
                      onClick={() => setForm(f => ({ ...f, settings: { ...f.settings, [key]: !on } }))}
                      aria-pressed={on}
                    >
                      <span className="community-module-icon">{icon}</span>
                      <span className="community-module-label">{label}</span>
                      <div className={`community-toggle-switch ${on ? 'on' : 'off'}`}>
                        <div className="community-toggle-knob" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="community-modal-actions">
            {error ? (
              <p className="community-form-error">⚠️ {error}</p>
            ) : (
              <span className="community-hint" style={{ margin: 0 }}>* Required fields</span>
            )}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="community-btn-secondary" onClick={onClose}>Cancel</button>
              <button type="submit" className="community-btn-primary" disabled={loading}>
                {loading ? 'Creating...' : '✓ Create Community'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// EditCommunityModal
// ─────────────────────────────────────────────
const EditCommunityModal = ({ community, onClose, onUpdated }) => {
  const [availableCities, setAvailableCities] = useState([]);
  const [availableHeads, setAvailableHeads] = useState([]);

  useEffect(() => {
    // Fetch available cities & heads when modal opens
    const fetchModalData = async () => {
      try {
        const [cities, heads] = await Promise.all([
          cityService.fetchCities().catch(() => []),
          communityHeadService.getHeads().catch(() => [])
        ]);
        setAvailableCities(cities.filter(c => c.status === 'Active'));
        setAvailableHeads(heads);
      } catch (err) {
        console.error('Failed to load cities/heads for community assignment', err);
      }
    };
    fetchModalData();
  }, []);

  const [form, setForm] = useState({
    name: community.name || '',
    description: community.description || '',
    city: community.city || '',
    cityIds: community.cityIds || [],
    // subCommunities are stored as {name, isActive, ...} on the backend now;
    // this tag editor only edits names — active/inactive is managed from the
    // Sub-Communities drill-down view, and the backend preserves each entry's
    // isActive flag by matching name when this list is saved.
    subCommunities: (community.subCommunities || []).map(s => (typeof s === 'string' ? s : s.name)),
    // Same order as subCommunities: the existing sub-community's id, or null for new ones.
    // Sent on save so a renamed entry stays the same sub-community (locations, plan,
    // modules) and its members move to the new name.
    subIds: (community.subCommunities || []).map(s => (typeof s === 'string' ? null : s._id || null)),
    logoUrl: community.logoUrl || '',
    bannerUrl: community.bannerUrl || '',
    isActive: community.isActive !== undefined ? community.isActive : true,
    headId: community.headId?._id || community.headId || ''
  });
  const [newSubCommunity, setNewSubCommunity] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const suggestedSubs = getSuggestedSubCommunities(form.name);
  const unaddedSuggestions = suggestedSubs.filter(
    s => !form.subCommunities.some(existing => existing.toLowerCase() === s.toLowerCase())
  );

  const handleAddAllSuggestions = () => {
    if (unaddedSuggestions.length === 0) return;
    setForm(f => ({
      ...f,
      subCommunities: [...f.subCommunities, ...unaddedSuggestions],
      subIds: [...f.subIds, ...unaddedSuggestions.map(() => null)]
    }));
  };

  const handleAddSubCommunity = () => {
    const trimmed = newSubCommunity.trim();
    if (!trimmed) return;
    if (form.subCommunities.some(s => s.toLowerCase() === trimmed.toLowerCase())) {
      setNewSubCommunity('');
      return;
    }
    setForm(f => ({ ...f, subCommunities: [...f.subCommunities, trimmed], subIds: [...f.subIds, null] }));
    setNewSubCommunity('');
  };

  const handleRemoveSubCommunity = (indexToRemove) => {
    // Existing sub-communities are deleted from their own card (that moves/logs out
    // their members). Removing one here only dropped it from the list and left its
    // members behind — and "remove + add a new name" created a new, empty one.
    if (form.subIds[indexToRemove]) {
      alert('To change this name, use ✏️ next to it.\nTo delete this sub-community, use Delete on its card in the Sub-Communities view.');
      return;
    }
    setForm(f => ({
      ...f,
      subCommunities: f.subCommunities.filter((_, idx) => idx !== indexToRemove),
      subIds: f.subIds.filter((_, idx) => idx !== indexToRemove)
    }));
  };

  const handleRenameSubCommunity = (index) => {
    const current = form.subCommunities[index];
    const next = (window.prompt('New name for this sub-community (its members and leaders move with it):', current) || '').trim();
    if (!next || next === current) return;
    if (form.subCommunities.some((s, i) => i !== index && s.toLowerCase() === next.toLowerCase())) {
      alert('A sub-community with this name already exists.');
      return;
    }
    setForm(f => ({ ...f, subCommunities: f.subCommunities.map((s, i) => (i === index ? next : s)) }));
  };

  const toggleCity = (cityId) => {
    setForm(f => ({
      ...f,
      cityIds: f.cityIds.includes(cityId) 
        ? f.cityIds.filter(id => id !== cityId)
        : [...f.cityIds, cityId]
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Community name is required'); return; }
    if (form.cityIds.length === 0) { setError('At least one City is required'); return; }
    
    setLoading(true);
    setError('');
    try {
      const { subIds, ...rest } = form;
      await updateCommunity(community._id, {
        ...rest,
        subCommunities: form.subCommunities.map((name, i) => (subIds[i] ? { _id: subIds[i], name } : name))
      });
      onUpdated();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update community');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="community-modal-overlay" onClick={onClose}>
      <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()}>
        <div className="community-modal-header">
          <div>
            <h3>✏️ Edit Community Details</h3>
            <p className="text-xs text-slate-500 mt-0.5">{community.name} • Master Management</p>
          </div>
          <button type="button" className="community-modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="community-modal-body">
            <div className="community-form-grid-2">
              {/* Left Column: Essential Community Info & Head */}
              <div>
                <div className="community-form-group">
                  <label>Community Name *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    className="community-input"
                  />
                </div>

                <div className="community-form-group">
                  <label>Status</label>
                  <select
                    value={form.isActive ? 'Active' : 'Inactive'}
                    onChange={e => setForm(f => ({ ...f, isActive: e.target.value === 'Active' }))}
                    className="community-input"
                    style={{ height: '42px' }}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div className="community-form-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <label style={{ margin: 0 }}>Assigned Cities *</label>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#6366f1', background: '#eef2ff', padding: '2px 8px', borderRadius: '12px' }}>
                      {form.cityIds.length} Selected
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '130px', overflowY: 'auto', padding: '8px', background: '#f8fafc', borderRadius: '10px', border: '1.5px solid #e2e8f0' }}>
                    {availableCities.length > 0 ? (
                      availableCities.map(city => (
                        <button
                          key={city.id}
                          type="button"
                          onClick={() => toggleCity(city.id)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all ${
                            form.cityIds.includes(city.id)
                              ? 'bg-purple-100 border-purple-500 text-purple-700 shadow-sm'
                              : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                          }`}
                        >
                          {form.cityIds.includes(city.id) && '✓ '}
                          {city.name}
                        </button>
                      ))
                    ) : (
                      <div className="text-xs text-gray-500 py-1">
                        No active cities available. Please create cities in City Management first.
                      </div>
                    )}
                  </div>
                  <small className="community-hint">Select one or more cities where this community operates.</small>
                </div>

                <div className="community-form-group">
                  <label>Assigned Community Head</label>
                  <select
                    value={form.headId}
                    onChange={e => setForm(f => ({ ...f, headId: e.target.value }))}
                    className="community-input"
                    style={{ height: '42px' }}
                  >
                    <option value="">-- No Head Assigned --</option>
                    {availableHeads.map(head => (
                      <option key={head.id || head._id} value={head.id || head._id}>
                        {head.name} ({head.phone || head.email || head.loginId || 'Head'})
                      </option>
                    ))}
                  </select>
                  <small className="community-hint">
                    ℹ️ Select an eligible user to assign as the Community Head.
                  </small>
                </div>
              </div>

              {/* Right Column: Media, Banner & Description */}
              <div>
                <div className="community-form-group">
                  <label>Community Logo</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '48px', height: '48px', borderRadius: '12px', border: '1.5px dashed #cbd5e1',
                      background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      overflow: 'hidden', flexShrink: 0
                    }}>
                      {form.logoUrl ? (
                        <img src={form.logoUrl} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ fontSize: '1.2rem', fontWeight: 700, color: '#94a3b8' }}>
                          {form.name?.charAt(0) || '🏛️'}
                        </span>
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={e => {
                          const file = e.target.files[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setForm(f => ({ ...f, logoUrl: reader.result }));
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="community-input"
                        style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                      />
                    </div>
                  </div>
                  {form.logoUrl && (
                    <div style={{ marginTop: '4px', fontSize: '0.75rem', color: '#6366f1' }} className="truncate">
                      {form.logoUrl.startsWith('data:image') ? '✓ New logo selected' : 'Current: ' + form.logoUrl}
                    </div>
                  )}
                </div>

                <div className="community-form-group">
                  <label>Community Banner (URL)</label>
                  <input
                    type="text"
                    placeholder="https://images.unsplash.com/..."
                    value={form.bannerUrl}
                    onChange={e => setForm(f => ({ ...f, bannerUrl: e.target.value }))}
                    className="community-input"
                  />
                  {form.bannerUrl && (
                    <div style={{ marginTop: '8px', borderRadius: '10px', overflow: 'hidden', border: '1.5px solid #e2e8f0', height: '60px', background: '#f8fafc' }}>
                      <img src={form.bannerUrl} alt="Banner Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => e.target.style.display = 'none'} />
                    </div>
                  )}
                </div>

                <div className="community-form-group">
                  <label>Description</label>
                  <textarea
                    placeholder="Write a brief overview about this community..."
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    className="community-textarea"
                    rows={3}
                  />
                </div>
              </div>
            </div>

            {/* Sub-Communities / Categories Section */}
            <div className="community-form-group" style={{ marginTop: '16px', padding: '14px', background: '#f8fafc', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <div>
                  <label style={{ margin: 0, fontWeight: 700, color: '#1e293b' }}>Sub-Communities / Gotras / Categories</label>
                  <p className="text-xs text-slate-500 mt-0.5">Users will see and select from these sub-communities during registration</p>
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#6d28d9', background: '#f3e8ff', padding: '2px 8px', borderRadius: '12px' }}>
                  {form.subCommunities.length} Sub-Communities
                </span>
              </div>
              {suggestedSubs.length > 0 && (
                <div style={{ marginBottom: '12px', padding: '10px 12px', background: '#eef2ff', borderRadius: '10px', border: '1px solid #c7d2fe' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#3730a3' }}>
                      💡 Suggested Gotras / Sub-Communities ({unaddedSuggestions.length} available):
                    </span>
                    {unaddedSuggestions.length > 0 && (
                      <button
                        type="button"
                        onClick={handleAddAllSuggestions}
                        style={{ fontSize: '0.72rem', fontWeight: 700, background: '#4f46e5', color: '#ffffff', border: 'none', padding: '3px 10px', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        + Add All Suggested
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {suggestedSubs.map((s, i) => {
                      const added = form.subCommunities.some(existing => existing.toLowerCase() === s.toLowerCase());
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            if (!added) {
                              setForm(f => ({ ...f, subCommunities: [...f.subCommunities, s], subIds: [...f.subIds, null] }));
                            }
                          }}
                          disabled={added}
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '3px 9px',
                            borderRadius: '12px',
                            border: added ? '1px solid #cbd5e1' : '1px solid #818cf8',
                            background: added ? '#f1f5f9' : '#ffffff',
                            color: added ? '#94a3b8' : '#4338ca',
                            cursor: added ? 'default' : 'pointer'
                          }}
                        >
                          {added ? `✓ ${s}` : `+ ${s}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                <input
                  type="text"
                  placeholder="e.g. Sharma, Dwivedi, Rathore, Chauhan... (Press Enter or + Add)"
                  value={newSubCommunity}
                  onChange={e => setNewSubCommunity(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSubCommunity();
                    }
                  }}
                  className="community-input"
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={handleAddSubCommunity}
                  className="community-btn-secondary"
                  style={{ padding: '0 16px', fontWeight: 600, color: '#6d28d9', borderColor: '#c4b5fd', background: '#faf5ff' }}
                >
                  + Add
                </button>
              </div>
              {form.subCommunities.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '110px', overflowY: 'auto' }}>
                  {form.subCommunities.map((sub, idx) => (
                    <span
                      key={idx}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: '#ede9fe',
                        color: '#6d28d9',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: '16px',
                        border: '1px solid #ddd6fe'
                      }}
                    >
                      {sub}
                      {form.subIds[idx] && (
                        <button
                          type="button"
                          onClick={() => handleRenameSubCommunity(idx)}
                          title="Rename"
                          aria-label={`Rename ${sub}`}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontSize: '0.75rem', lineHeight: 1 }}
                        >
                          ✏️
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveSubCommunity(idx)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#6d28d9',
                          cursor: 'pointer',
                          fontWeight: 700,
                          fontSize: '1rem',
                          lineHeight: 1,
                          padding: 0
                        }}
                        title="Remove"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <small className="community-hint">No sub-communities added yet. Type a name above and press Enter or click "+ Add".</small>
              )}
            </div>
          </div>

          <div className="community-modal-actions">
            <div>
              <button 
                type="button" 
                className="community-btn-danger-sm" 
                onClick={async () => {
                  const id = community._id || community.id;
                  if (!(await confirmCommunityDeletion(id, community.name))) return;
                  deleteCommunity(id)
                    .then((res) => {
                      if (res?.message) alert(res.message);
                      onUpdated();
                      onClose();
                    })
                    .catch(err => alert(err.response?.data?.message || 'Delete failed'));
                }}
              >
                🗑️ Delete Community
              </button>
            </div>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <button type="button" className="community-btn-secondary" onClick={onClose}>Cancel</button>
              <button type="submit" className="community-btn-primary" disabled={loading}>
                {loading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// ModuleSettingsPanel
// ─────────────────────────────────────────────
const ModuleSettingsPanel = ({ community, onClose, onUpdated }) => {
  const [settings, setSettings] = useState(() => Object.fromEntries(MODULE_FLAGS.map(({ key }) => [
    key,
    typeof community.settings?.[key] === 'boolean' ? community.settings[key] : true,
  ])));
  const [aadharVerificationEnabled, setAadharVerificationEnabled] = useState(
    community.settings?.aadharVerificationEnabled !== false
  );
  const [faceVerificationEnabled, setFaceVerificationEnabled] = useState(
    community.settings?.faceVerificationEnabled !== false
  );
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const handleToggle = (key) => {
    setSettings(s => ({ ...s, [key]: !s[key] }));
    setSaved(false);
    setError('');
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      await updateCommunitySettings(community._id, {
        ...settings,
        aadharVerificationEnabled,
        faceVerificationEnabled,
      });
      setSaved(true);
      setError('');
      await onUpdated();
    } catch (err) {
      console.error('Settings update failed:', err);
      setSaved(false);
      setError(err.response?.data?.message || 'Could not save module settings. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="community-modal-overlay" onClick={onClose}>
      <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()}>
        <div className="community-modal-header">
          <div>
            <h3>⚙️ Module Settings</h3>
            <p className="text-xs text-slate-500 mt-0.5">{community.name} • Feature toggles</p>
          </div>
          <button type="button" className="community-modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="community-modal-body">
          <p className="community-settings-subtitle">
            Control which modules and features are enabled for this community.
          </p>
          <div className="community-module-grid">
            {MODULE_FLAGS.map(({ key, label, icon }) => (
              <button
                type="button"
                key={key}
                className={`community-module-toggle ${settings[key] ? 'active' : 'inactive'}`}
                onClick={() => handleToggle(key)}
                aria-pressed={!!settings[key]}
                disabled={loading}
              >
                <span className="community-module-icon">{icon}</span>
                <span className="community-module-label">{label}</span>
                <div className={`community-toggle-switch ${settings[key] ? 'on' : 'off'}`}>
                  <div className="community-toggle-knob" />
                </div>
              </button>
            ))}
          </div>
          <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #e5e7eb' }}>
            <p className="community-settings-subtitle" style={{ marginBottom: 10 }}>
              Identity verification for members of this community.
            </p>
            <div className="community-module-grid">
              <button
                type="button"
                className={`community-module-toggle ${aadharVerificationEnabled ? 'active' : 'inactive'}`}
                onClick={() => { setAadharVerificationEnabled(value => !value); setSaved(false); setError(''); }}
                aria-pressed={aadharVerificationEnabled}
                disabled={loading}
              >
                <span className="community-module-icon">🪪</span>
                <span className="community-module-label">
                  Aadhaar Verification {aadharVerificationEnabled ? 'Enabled' : 'Disabled'}
                </span>
                <div className={`community-toggle-switch ${aadharVerificationEnabled ? 'on' : 'off'}`}>
                  <div className="community-toggle-knob" />
                </div>
              </button>
              <button
                type="button"
                className={`community-module-toggle ${faceVerificationEnabled ? 'active' : 'inactive'}`}
                onClick={() => { setFaceVerificationEnabled(value => !value); setSaved(false); setError(''); }}
                aria-pressed={faceVerificationEnabled}
                disabled={loading}
              >
                <span className="community-module-icon">🤳</span>
                <span className="community-module-label">
                  Face Verification {faceVerificationEnabled ? 'Enabled' : 'Disabled'}
                </span>
                <div className={`community-toggle-switch ${faceVerificationEnabled ? 'on' : 'off'}`}>
                  <div className="community-toggle-knob" />
                </div>
              </button>
            </div>
          </div>
        </div>
        <div className="community-modal-actions">
          {error && <span role="alert" style={{ fontSize: '0.82rem', color: '#dc2626', fontWeight: 600 }}>{error}</span>}
          {saved && <span style={{ fontSize: '0.85rem', color: '#16a34a', fontWeight: 600 }}>✓ Changes saved successfully!</span>}
          <div style={{ display: 'flex', gap: '10px', marginLeft: 'auto' }}>
            <button className="community-btn-secondary" onClick={onClose}>Close</button>
            <button className="community-btn-primary" onClick={handleSave} disabled={loading}>
              {loading ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SubCommunityModuleSettingsPanel = ({ community, subCommunity, onClose, onUpdated }) => {
  const [settings, setSettings] = useState(() => ({ ...(subCommunity.settings || {}) }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const parentSettings = community.settings || {};
  const enabled = (key) => parentSettings[key] !== false && (typeof settings[key] === 'boolean' ? settings[key] : true);
  const toggle = (key, label) => {
    // Off for the whole community: a sub-community can't turn it on by itself
    if (parentSettings[key] === false) {
      setError(`"${label}" is off for all of ${community.name}. Turn it on first in Communities → ${community.name} → ⚙️ Modules, then you can choose it here.`);
      return;
    }
    setError('');
    setSettings(current => ({ ...current, [key]: !enabled(key) }));
  };
  const save = async () => {
    setLoading(true);
    setError('');
    try {
      await updateSubCommunityModules(community._id || community.id, subCommunity._id, settings);
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save module settings. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  const inheritDefaults = () => setSettings(Object.fromEntries(MODULE_FLAGS.map(({ key }) => [key, null])));
  return (
    <div className="community-modal-overlay" onClick={onClose}>
      <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()}>
        <div className="community-modal-header">
          <div><h3>⚙️ {subCommunity.name} Modules</h3><p className="text-xs text-slate-500 mt-0.5">Choose what members of this sub-community can access.</p></div>
          <button type="button" className="community-modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="community-modal-body">
          <div className="community-module-grid">
            {MODULE_FLAGS.map(({ key, label, icon }) => {
              const isEnabled = enabled(key);
              const locked = parentSettings[key] === false;
              // Locked toggles stay clickable (to explain why) — only saving disables them,
              // so the "loading" cursor no longer shows on them all the time
              return <button type="button" key={key} className={`community-module-toggle ${isEnabled ? 'active' : 'inactive'}${locked ? ' locked' : ''}`} onClick={() => toggle(key, label)} aria-pressed={isEnabled} aria-disabled={locked} disabled={loading} title={locked ? `Off for the whole ${community.name} community — turn it on there first` : ''}>
                <span className="community-module-icon">{icon}</span><span className="community-module-label">{label}{locked ? ' · Community off' : ''}</span>
                <div className={`community-toggle-switch ${isEnabled ? 'on' : 'off'}`}><div className="community-toggle-knob" /></div>
              </button>;
            })}
          </div>
        </div>
        <div className="community-modal-actions">
          {error && <span role="alert" style={{ fontSize: '.82rem', color: '#dc2626', fontWeight: 600 }}>{error}</span>}
          <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
            <button type="button" className="community-btn-secondary" onClick={inheritDefaults} disabled={loading}>Use community defaults</button>
            <button type="button" className="community-btn-secondary" onClick={onClose}>Cancel</button>
            <button type="button" className="community-btn-primary" onClick={save} disabled={loading}>{loading ? 'Saving...' : 'Save modules'}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// CommunityCard — Matches Image 1 Exactly
// ─────────────────────────────────────────────
const CommunityCard = ({ community, onEdit, onModules, onToggleStatus, onDelete, onViewSubCommunities }) => {
  const isActive = community.isActive !== false && community.status !== 'Inactive';
  
  // Real or Computed Stats
  const totalSubCommunities = community.totalSubCommunities ?? (community.subCommunities?.length || 0);
  const totalCommunityHeads = community.totalCommunityHeads ?? (community.communityHeadsCount || (community.headId ? 1 : 0));
  const activeLocations = community.activeLocationsCount ?? ((community.cityIds && community.cityIds.length) || (community.city ? 1 : 0));
  const localHeads = community.localHeadsCount || 0;
  const subLocalHeads = community.subLocalHeadsCount || 0;
  const totalUsers = community.totalUsers ?? community.memberCount ?? 0;

  const enabledModules = MODULE_FLAGS.filter(m => community.settings?.[m.key]);

  const createdFormatted = community.createdAt 
    ? new Date(community.createdAt).toLocaleDateString('en-GB')
    : '20/9/2026';

  return (
    <div className={`comm-main-card ${!isActive ? 'comm-card-inactive' : ''}`}>
      {/* Active / Inactive Badge in Top-Right */}
      <div className={`comm-status-pill ${isActive ? 'comm-pill-active' : 'comm-pill-inactive'}`}>
        <span className="comm-pill-bullet">●</span> {isActive ? 'ACTIVE' : 'INACTIVE'}
      </div>

      {/* Community Header: Avatar, Name, Slug, Created */}
      <div
        className="comm-header-clickable"
        onClick={() => onViewSubCommunities(community)}
        title="Click to view sub-communities and locations"
      >
        <div className="comm-avatar-box">
          {community.logoUrl ? (
            <img src={community.logoUrl} alt={community.name} />
          ) : (
            <span>{(community.name || 'C').charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="comm-header-text">
          <h3 className="comm-title-name">{community.name}</h3>
          <p className="comm-title-slug">/{community.slug || community.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-')}</p>
          <p className="comm-created-date">
            <span className="comm-cal-emoji">📅</span> Created: {createdFormatted}
          </p>
        </div>
      </div>

      {/* 6-box Stats Grid (2 rows x 3 columns) — All Clickable */}
      <div className="comm-six-grid">
        {/* Box 1: Total Sub-Communities (Lavender/Purple) */}
        <div
          className="comm-stat-cell bg-lavender comm-stat-clickable"
          onClick={() => onViewSubCommunities(community)}
          title="Click to view all sub-communities"
        >
          <div className="comm-stat-icon text-indigo">👥</div>
          <div className="comm-stat-num">{totalSubCommunities}</div>
          <div className="comm-stat-desc">Total Sub-Communities</div>
        </div>

        {/* Box 2: Total Community Heads (Amber/Warm Yellow) */}
        <div
          className="comm-stat-cell bg-amber comm-stat-clickable"
          onClick={() => onViewSubCommunities(community)}
          title="Click to view community heads"
        >
          <div className="comm-stat-icon text-amber">👥</div>
          <div className="comm-stat-num">{totalCommunityHeads}</div>
          <div className="comm-stat-desc">Total Community Heads</div>
        </div>

        {/* Box 3: Locations (Active) (Mint Green) */}
        <div
          className="comm-stat-cell bg-mint comm-stat-clickable"
          onClick={() => onViewSubCommunities(community)}
          title="Click to view active locations"
        >
          <div className="comm-stat-icon text-emerald">📍</div>
          <div className="comm-stat-num">{activeLocations}</div>
          <div className="comm-stat-desc">Locations (Active)</div>
        </div>

        {/* Box 4: Local Heads (Sky Blue) */}
        <div
          className="comm-stat-cell bg-sky comm-stat-clickable"
          onClick={() => onViewSubCommunities(community)}
          title="Click to view local heads"
        >
          <div className="comm-stat-icon text-sky">👤</div>
          <div className="comm-stat-num">{localHeads}</div>
          <div className="comm-stat-desc">Local Heads</div>
        </div>

        {/* Box 5: Sub Local Heads (Soft Red/Pink) */}
        <div
          className="comm-stat-cell bg-rose comm-stat-clickable"
          onClick={() => onViewSubCommunities(community)}
          title="Click to view sub local heads"
        >
          <div className="comm-stat-icon text-rose">👥</div>
          <div className="comm-stat-num">{subLocalHeads}</div>
          <div className="comm-stat-desc">Sub Local Heads</div>
        </div>

        {/* Box 6: Total Users (Purple/Violet) */}
        <div
          className="comm-stat-cell bg-violet comm-stat-clickable"
          onClick={() => onViewSubCommunities(community)}
          title="Click to view total users"
        >
          <div className="comm-stat-icon text-violet">👥</div>
          <div className="comm-stat-num">{totalUsers}</div>
          <div className="comm-stat-desc">Total Users</div>
        </div>
      </div>

      {/* Modules Section */}
      <div className="comm-modules-divider">
        <span className="comm-modules-tag">⚙️ MODULES ({enabledModules.length})</span>
      </div>
      <div className="comm-modules-chips">
        {enabledModules.slice(0, 5).map(m => (
          <span key={m.key} className="comm-mod-chip">
            <span className="comm-mod-icon">{m.icon}</span>
            <span className="comm-mod-name">{m.label}</span>
          </span>
        ))}
        {enabledModules.length > 5 && (
          <span className="comm-mod-chip comm-mod-more">+{enabledModules.length - 5}</span>
        )}
      </div>

      {/* Action Buttons */}
      <div className="comm-card-action-grid">
        <div className="comm-btn-pair">
          <button type="button" className="comm-btn-card" onClick={() => onEdit(community)}>
            <span className="comm-icon-orange">✏️</span> Edit Details
          </button>
          <button type="button" className="comm-btn-card" onClick={() => onModules(community)}>
            <span className="comm-icon-slate">⚙️</span> Modules
          </button>
        </div>
        <div className="comm-btn-pair">
          <button
            type="button"
            className="comm-btn-card"
            onClick={() => onToggleStatus(community)}
          >
            <span className="comm-icon-blue">{isActive ? '⏸️' : '▶️'}</span> {isActive ? 'Deactivate' : 'Activate'}
          </button>
          <button
            type="button"
            className="comm-btn-card comm-btn-delete"
            onClick={() => onDelete(community)}
          >
            <span className="comm-icon-red">🗑️</span> Delete
          </button>
        </div>
        <button
          type="button"
          className="comm-btn-card comm-btn-view-subs"
          onClick={() => onViewSubCommunities(community)}
        >
          <span className="comm-icon-tag">🏷️</span> View Sub-Communities ({totalSubCommunities})
        </button>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// MonumentIllustration — SVG Heritage Badges matching Image 2
// ─────────────────────────────────────────────
const MonumentIllustration = ({ type = 'temple', city = '' }) => {
  const cLower = (city || '').toLowerCase();
  
  if (type === 'temple_orange' || cLower.includes('ujjain')) {
    return (
      <div className="location-monument-badge bg-orange-monument">
        <svg viewBox="0 0 64 64" className="monument-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M32 6L30 18H34L32 6Z" fill="#EA580C" />
          <path d="M32 6L40 10L32 14" fill="#F97316" />
          <path d="M22 22L32 12L42 22H22Z" fill="#FB923C" />
          <path d="M18 32L32 20L46 32H18Z" fill="#F97316" />
          <path d="M14 42L32 28L50 42H14Z" fill="#EA580C" />
          <rect x="12" y="42" width="40" height="16" rx="2" fill="#C2410C" />
          <path d="M26 58V46C26 43.8 28.7 42 32 42C35.3 42 38 43.8 38 46V58H26Z" fill="#7C2D12" />
          <circle cx="32" cy="36" r="3" fill="#FEF08A" />
        </svg>
      </div>
    );
  }
  if (type === 'palace' || cLower.includes('bhopal')) {
    return (
      <div className="location-monument-badge bg-amber-monument">
        <svg viewBox="0 0 64 64" className="monument-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M32 10C24 10 20 18 20 26H44C44 18 40 10 32 10Z" fill="#D97706" />
          <path d="M32 4V10" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="4" r="2" fill="#FDE68A" />
          <rect x="14" y="26" width="36" height="30" rx="3" fill="#B45309" />
          <rect x="8" y="18" width="8" height="38" rx="2" fill="#D97706" />
          <rect x="48" y="18" width="8" height="38" rx="2" fill="#D97706" />
          <path d="M26 56V40C26 36.7 28.7 34 32 34C35.3 34 38 36.7 38 40V56H26Z" fill="#78350F" />
        </svg>
      </div>
    );
  }
  if (type === 'fort' || cLower.includes('khandwa')) {
    return (
      <div className="location-monument-badge bg-terracotta-monument">
        <svg viewBox="0 0 64 64" className="monument-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="10" y="22" width="44" height="34" rx="2" fill="#B45309" />
          <path d="M10 22L14 16H20L22 22H26L28 16H34L36 22H40L42 16H48L52 22V26H10V22Z" fill="#D97706" />
          <rect x="24" y="36" width="16" height="20" rx="8" fill="#78350F" />
          <circle cx="18" cy="34" r="2.5" fill="#FEF3C7" />
          <circle cx="46" cy="34" r="2.5" fill="#FEF3C7" />
        </svg>
      </div>
    );
  }
  // Default: Indore Rajwada Heritage Palace
  return (
    <div className="location-monument-badge bg-gold-monument">
      <svg viewBox="0 0 64 64" className="monument-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M18 16L32 6L46 16V22H18V16Z" fill="#D97706" />
        <rect x="14" y="22" width="36" height="34" rx="2" fill="#B45309" />
        <path d="M24 56V38C24 33.6 27.6 30 32 30C36.4 30 40 33.6 40 38V56H24Z" fill="#78350F" />
        <rect x="18" y="26" width="6" height="8" rx="1" fill="#FEF3C7" />
        <rect x="40" y="26" width="6" height="8" rx="1" fill="#FEF3C7" />
      </svg>
    </div>
  );
};

// ─────────────────────────────────────────────
// SubLocalHeadLocationWiseView — Matches Image 2 Exactly with REAL Data & Local Head Management
// ─────────────────────────────────────────────
const AVAILABLE_POWERS_LOCAL = [
  { key: 'canViewMembers', label: 'View & Search Members', category: 'Members' },
  { key: 'canAddMembers', label: 'Add & Register Members', category: 'Members' },
  { key: 'canEditMembers', label: 'Edit Member Profiles', category: 'Members' },
  { key: 'canApproveProfiles', label: 'Approve Member Verifications', category: 'Members' },
  { key: 'canViewProfiles', label: 'View & Manage Matrimonial', category: 'Matrimonial' },
  { key: 'canViewEvents', label: 'View & Manage Events', category: 'Events' },
  { key: 'canCreateEvents', label: 'Create New Events', category: 'Events' },
  { key: 'canViewFunds', label: 'View Samaj Funds & Ledger', category: 'Finance' },
  { key: 'canManageFunds', label: 'Manage Fund Governance', category: 'Finance' },
  { key: 'canViewDonations', label: 'Manage Donation Campaigns', category: 'Finance' },
  { key: 'canCollectCashDonations', label: 'Collect Cash Donations', category: 'Finance' },
  { key: 'canViewSocial', label: 'Moderate Social & City Feeds', category: 'Social' },
  { key: 'canViewDharmashala', label: 'Manage Dharmashala Bookings', category: 'Facilities' },
  { key: 'canSendNotifications', label: 'Send Announcements & Notifications', category: 'Broadcast' },
  { key: 'canViewCensus', label: 'View Community Census & Analytics', category: 'Census' }
];

const SubLocalHeadLocationWiseView = ({
  community,
  subCommunity,
  onBack,
  onRefreshCommunities
}) => {
  const commId = community?._id || community?.id;
  const commName = community?.name || 'Rajput';
  const subName = typeof subCommunity === 'string' ? subCommunity : (subCommunity?.name || 'Rathore');
  const subAvatarLetter = (subName || 'R').charAt(0).toUpperCase();

  // Loading & Data States
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [locations, setLocations] = useState([]);
  const [citySearch, setCitySearch] = useState('');
  const [stats, setStats] = useState({
    activeLocationsCount: 0,
    totalCommunityHeadsCount: 0,
    totalLocalCommunityHeadsCount: 0,
    totalLocalSubCommunityHeadsCount: 0,
    totalUsersCount: 0
  });
  const [allLocalHeads, setAllLocalHeads] = useState([]);

  // Community members eligible for promotion
  const [communityUsers, setCommunityUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Modals & UI Actions
  const [showAddLocationModal, setShowAddLocationModal] = useState(false);
  const [newLocationCity, setNewLocationCity] = useState(''); // selected City _id
  const [availableCities, setAvailableCities] = useState([]);
  const [loadingAvailableCities, setLoadingAvailableCities] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);
  const [unlistedCities, setUnlistedCities] = useState([]);
  const [noAddressCount, setNoAddressCount] = useState(0);
  // Members popup: { city } = people of one location, {} = people outside every location
  const [memberLocationModal, setMemberLocationModal] = useState(null);
  const [unplacedLeaders, setUnplacedLeaders] = useState([]);
  const [showAddGroupModal, setShowAddGroupModal] = useState(null); // holds location object
  const [newGroupName, setNewGroupName] = useState('');
  const [editingLoc, setEditingLoc] = useState(null); // { id, name }

  // Assign / Create Head Modal
  const [assignHeadModal, setAssignHeadModal] = useState(null); // { loc, grp, accountType: 'local_head' | 'local_sub_head' }
  const [assignForm, setAssignForm] = useState({
    userId: null,
    name: '',
    phone: '',
    email: '',
    password: '',
    city: '',
    group: 'Group 1',
    accountType: 'local_head',
    avatar: '',
    headPermissions: {
      canViewDashboard: true,
      canViewMembers: true,
      canApproveProfiles: true,
      canViewEvents: true,
      canCreateEvents: true,
      canViewFunds: true,
      canViewDonations: true,
      canViewSocial: true,
      canSendNotifications: true
    }
  });
  const [assignAvatarFile, setAssignAvatarFile] = useState(null);
  // Module access chosen in the Local Head form (hierarchical module permissions)
  const [moduleSelection, setModuleSelection] = useState(null);
  const handleAssignAvatarSelect = async (e) => {
    const file = await cropImageFile(e.target.files?.[0], { title: 'Adjust profile photo' });
    e.target.value = ''; // allow picking the same file again
    if (file) {
      setAssignAvatarFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAssignForm(prev => ({ ...prev, avatar: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };
  const [submittingHead, setSubmittingHead] = useState(false);

  // View Heads Detail List Modal & Edit Powers Modal
  const [viewHeadsModal, setViewHeadsModal] = useState(null); // { title, heads: [] }
  const [groupDetailModal, setGroupDetailModal] = useState(null); // { loc, grp }
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [editingGroupName, setEditingGroupName] = useState(false);
  const [savingGroupMeta, setSavingGroupMeta] = useState(false);
  const [editPowersModal, setEditPowersModal] = useState(null);
  const [updatingPowers, setUpdatingPowers] = useState(false);

  // Mantri Mandal picker — search existing members to add to a Local Head's committee
  const [mantriMandalPicker, setMantriMandalPicker] = useState(null); // { headId, headName }
  const [mantriMandalSearch, setMantriMandalSearch] = useState('');
  const [mantriMandalResults, setMantriMandalResults] = useState([]);
  const [mantriMandalSearching, setMantriMandalSearching] = useState(false);
  const [mantriMandalBusyId, setMantriMandalBusyId] = useState(null);

  const openMantriMandalPicker = (headId, headName) => {
    setMantriMandalPicker({ headId, headName });
    setMantriMandalSearch('');
    setMantriMandalResults([]);
  };

  const runMantriMandalSearch = async (query) => {
    setMantriMandalSearching(true);
    try {
      const res = await searchMantriMandalCandidates(commId, query);
      setMantriMandalResults(res.data || []);
    } catch (err) {
      console.error('Mantri Mandal search failed:', err);
    } finally {
      setMantriMandalSearching(false);
    }
  };

  const handleAddMantriMandal = async (user) => {
    if (!mantriMandalPicker) return;
    setMantriMandalBusyId(user._id);
    try {
      await addMantriMandalMember(mantriMandalPicker.headId, user._id, '');
      setMantriMandalPicker(null);
      fetchLocationData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add to Mantri Mandal');
    } finally {
      setMantriMandalBusyId(null);
    }
  };

  const handleRemoveMantriMandal = async (headId, userId) => {
    if (!window.confirm('Remove this member from the Mantri Mandal?')) return;
    setMantriMandalBusyId(userId);
    try {
      await removeMantriMandalMember(headId, userId);
      fetchLocationData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove');
    } finally {
      setMantriMandalBusyId(null);
    }
  };

  // Fetch real data from backend
  const fetchLocationData = async () => {
    if (!commId) return;
    setLoading(true);
    setError('');
    try {
      const res = await getSubCommunityLocationBreakdown(commId, subName);
      if (res.success && res.data) {
        setLocations(res.data.locations || []);
        setStats(res.data.stats || {});
        setAllLocalHeads(res.data.allLocalHeads || []);
        setUnlistedCities(res.data.unlistedCities || []);
        setNoAddressCount(res.data.noAddressCount || 0);
        setUnplacedLeaders(res.data.unplacedLocalLeaders || []);
      }
    } catch (err) {
      console.error('Failed to load location breakdown:', err);
      setError(err.response?.data?.message || 'Failed to fetch location data');
    } finally {
      setLoading(false);
    }
  };

  const fetchCommunityUsers = async () => {
    setLoadingUsers(true);
    try {
      const res = await axiosPrivate.get(`/head/local-community/community-users?communityId=${commId}`);
      if (res.data?.status === 'success') {
        setCommunityUsers(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load community users:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    fetchLocationData();
  }, [commId, subName]);

  // Locations belong to the sub-community being viewed — adding Bhopal here must not
  // add it to the other sub-communities of the same community.
  const subScopeParams = subName ? { subName } : {};

  const handleToggleLocStatus = async (loc) => {
    if (!loc.cityId) return;
    try {
      const res = await axiosPrivate.patch(`/admin/communities/${commId}/locations/${loc.cityId}/toggle`, null, { params: subScopeParams });
      alert(res.data?.message || 'Location updated');
      fetchLocationData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update location');
    }
  };

  const handleDeleteLoc = async (loc) => {
    if (!loc.cityId) return;
    if (!window.confirm(`Remove "${loc.fullName || loc.name}" from "${subName}"?`)) return;
    try {
      const res = await axiosPrivate.delete(`/admin/communities/${commId}/locations/${loc.cityId}`, { params: subScopeParams });
      alert(res.data?.message || 'Location removed');
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove location');
    }
  };

  const handleRenameLoc = () => {
    // City names are shared master data — rename them from Admin → Cities.
    setEditingLoc(null);
  };

  const openAddLocationModal = async () => {
    setNewLocationCity('');
    setShowAddLocationModal(true);
    setLoadingAvailableCities(true);
    try {
      const res = await axiosPrivate.get(`/admin/communities/${commId}/locations/available`, { params: subScopeParams });
      setAvailableCities(res.data?.data || []);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load cities');
    } finally {
      setLoadingAvailableCities(false);
    }
  };

  const handleAddLocationSubmit = async (e) => {
    e.preventDefault();
    if (!newLocationCity) return;
    setSavingLocation(true);
    try {
      const res = await axiosPrivate.post(`/admin/communities/${commId}/locations`, { cityId: newLocationCity, ...subScopeParams });
      alert(res.data?.message || 'Location added');
      setShowAddLocationModal(false);
      setNewLocationCity('');
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add location');
    } finally {
      setSavingLocation(false);
    }
  };

  const handleAddGroupSubmit = (e) => {
    e.preventDefault();
    if (!newGroupName.trim() || !showAddGroupModal) return;
    // A group only really exists once it has a real Local Head, so "Add Group" goes
    // straight into appointing that group's first Local Head — this used to just add
    // a fake, unsaved card that vanished on refresh.
    const loc = showAddGroupModal;
    const groupName = newGroupName.trim();
    setNewGroupName('');
    setShowAddGroupModal(null);
    openAssignHeadModal(loc, { id: `new-${Date.now()}`, name: groupName }, 'local_head');
  };

  // Open Assign/Create Head modal prefilled
  const openAssignHeadModal = (loc, grp, accountType = 'local_head') => {
    fetchCommunityUsers();
    setAssignForm({
      userId: null,
      name: '',
      phone: '',
      email: '',
      password: '',
      designation: '',
      city: loc.name,
      group: grp.name,
      accountType,
      avatar: '',
      headPermissions: {
        canViewDashboard: true,
        canViewMembers: true,
        canApproveProfiles: true,
        canViewEvents: true,
        canCreateEvents: true,
        canViewFunds: true,
        canViewDonations: true,
        canViewSocial: true,
        canSendNotifications: true
      }
    });
    setAssignAvatarFile(null);
    setModuleSelection(null);
    setAssignHeadModal({ loc, grp, accountType });
  };

  const handleSelectUser = (uId) => {
    if (!uId) {
      setAssignForm(prev => ({ ...prev, userId: null, name: '', phone: '', email: '' }));
      return;
    }
    const foundUser = communityUsers.find(u => u._id === uId);
    if (foundUser) {
      setAssignForm(prev => ({
        ...prev,
        userId: foundUser._id,
        name: foundUser.name || '',
        phone: foundUser.phone || '',
        email: foundUser.email || '',
        city: foundUser.city || prev.city
      }));
    }
  };

  const handleAssignHeadSubmit = async (e) => {
    e.preventDefault();
    if (!assignForm.name.trim() || !assignForm.phone.trim()) {
      alert('Please provide Name and Phone number');
      return;
    }
    // Password is only required when creating a brand-new account — editing an
    // existing leader can leave it blank to keep the current one. Never silently
    // fall back to a default password.
    if (!assignForm.userId && (!assignForm.password || assignForm.password.length < 6)) {
      alert('Please set a login password of at least 6 characters');
      return;
    }
    setSubmittingHead(true);
    try {
      const { avatar, headPermissions, ...restAssignForm } = assignForm;
      let submitPayload;

      if (assignAvatarFile) {
        // A new photo was attached — send as multipart/form-data so the file
        // reaches the backend; the permissions object must travel as a JSON string.
        submitPayload = new FormData();
        Object.entries(restAssignForm).forEach(([key, value]) => {
          submitPayload.append(key, value ?? '');
        });
        submitPayload.append('headPermissions', JSON.stringify(headPermissions));
        submitPayload.append('avatarFile', assignAvatarFile);
      } else {
        submitPayload = assignForm;
      }

      const res = await assignLocalHeadToLocationGroup(commId, subName, submitPayload);
      // Then apply the chosen module access to the saved leader
      let moduleNote = '';
      try {
        const savedId = res.data?._id || res.data?.user?._id || assignForm.userId;
        const moduleRes = await saveModuleAccess(savedId, moduleSelection);
        if (moduleRes?.message) moduleNote = `
${moduleRes.message}`;
      } catch (moduleErr) {
        moduleNote = `
Module access was not saved: ${moduleErr.response?.data?.message || moduleErr.message}`;
      }
      alert((res.message || (assignForm.userId ? 'Leader updated successfully!' : 'Leader assigned successfully!')) + moduleNote);
      setAssignHeadModal(null);
      setViewHeadsModal(null);
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to assign leader:', err);
      alert(err.response?.data?.message || 'Failed to assign leader');
    } finally {
      setSubmittingHead(false);
    }
  };

  // Open Assign modal pre-filled to EDIT an existing Local Head / Local Sub Head
  const openEditLocalHeadModal = (head, loc, grp, accountType) => {
    fetchCommunityUsers();
    setAssignForm({
      userId: head._id || head.id,
      name: head.name || '',
      phone: head.phone || '',
      email: head.email || '',
      password: '',
      designation: GENERIC_DESIGNATIONS.has(head.designation) ? '' : (head.designation || ''),
      city: head.city || loc?.name || '',
      group: head.group || grp?.name || 'Group 1',
      accountType,
      avatar: head.avatar || '',
      headPermissions: { ...(head.headPermissions || {}) }
    });
    setAssignAvatarFile(null);
    setModuleSelection(null);
    setAssignHeadModal({ loc: loc || { name: head.city }, grp: grp || { name: head.group || 'Group 1' }, accountType, isEdit: true });
  };

  // Demote a Local Head / Local Sub Head back to a regular member (keeps account)
  const handleDemoteLocalLeader = async (head, accountType) => {
    const headId = head._id || head.id;
    const roleLabel = accountType === 'local_head' ? 'Local Head' : 'Local Sub-Head';
    if (!window.confirm(`Remove ${head.name} from ${roleLabel}? Their member account will be kept.`)) return;
    try {
      await axiosPrivate.patch(`/admin/users/${headId}/remove-head-role`);
      alert(`${head.name} removed from ${roleLabel} (now a regular member).`);
      setViewHeadsModal(null);
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to remove head role:', err);
      alert(err.response?.data?.message || 'Failed to remove head role');
    }
  };

  // Delete a Local Head / Local Sub Head
  const handleDeleteLocalLeader = async (head, accountType) => {
    const headId = head._id || head.id;
    const roleLabel = accountType === 'local_head' ? 'Local Head' : 'Local Sub-Head';
    if (!window.confirm(`Remove ${head.name} as ${roleLabel}? This cannot be undone.`)) return;
    try {
      if (accountType === 'local_head') {
        await axiosPrivate.delete(`/head/local-community/local-heads/${headId}`);
      } else {
        await axiosPrivate.delete(`/head/sub-heads/${headId}`);
      }
      alert(`${head.name} removed successfully.`);
      setViewHeadsModal(null);
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to delete leader:', err);
      alert(err.response?.data?.message || 'Failed to remove leader');
    }
  };

  // Old Local Head accounts with no sub-community: "Delete" removes the account itself
  // (same as Admin → Users → Delete), not just deactivates it — most are already
  // inactive, so deactivating again left them on the list.
  const handleDeleteUnplacedLeader = async (head) => {
    const roleLabel = head.accountType === 'local_head' ? 'Local Head' : 'Local Sub-Head';
    if (!window.confirm(`Delete the ${roleLabel} account "${head.name}"${head.phone ? ` (${head.phone})` : ''}?

The account is removed and can no longer log in. This cannot be undone from here.`)) return;
    try {
      await axiosPrivate.delete(`/admin/users/${head.id || head._id}`);
      setUnplacedLeaders(list => list.filter(h => String(h.id) !== String(head.id || head._id)));
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to delete account:', err);
      alert(err.response?.data?.message || 'Could not delete this account.');
    }
  };

  // ── Open the full Group Detail view (rename, visibility, and every leader in it) ──
  const openGroupDetailModal = (loc, grp) => {
    setGroupDetailModal({ loc, grp });
    setGroupNameDraft(grp.name);
    setEditingGroupName(false);
  };

  const handleSaveGroupRename = async () => {
    if (!groupDetailModal) return;
    const trimmed = groupNameDraft.trim();
    if (!trimmed || trimmed === groupDetailModal.grp.name) {
      setEditingGroupName(false);
      return;
    }
    setSavingGroupMeta(true);
    try {
      await axiosPrivate.patch(
        `/admin/communities/${commId}/groups/${encodeURIComponent(groupDetailModal.grp.name)}`,
        { scope: 'local_head', subCommunity: subName, city: groupDetailModal.loc.name, newName: trimmed }
      );
      alert(`Group renamed to "${trimmed}" successfully.`);
      setGroupDetailModal(null);
      setEditingGroupName(false);
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to rename group:', err);
      alert(err.response?.data?.message || 'Failed to rename group');
    } finally {
      setSavingGroupMeta(false);
    }
  };

  const handleToggleGroupVisibility = async (nextVisible) => {
    if (!groupDetailModal) return;
    setSavingGroupMeta(true);
    try {
      await axiosPrivate.patch(
        `/admin/communities/${commId}/groups/${encodeURIComponent(groupDetailModal.grp.name)}`,
        { scope: 'local_head', subCommunity: subName, city: groupDetailModal.loc.name, isVisibleOnHome: nextVisible }
      );
      setGroupDetailModal(prev => prev ? { ...prev, grp: { ...prev.grp, isVisibleOnHome: nextVisible } } : prev);
      fetchLocationData();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to update group visibility:', err);
      alert(err.response?.data?.message || 'Failed to update group visibility');
    } finally {
      setSavingGroupMeta(false);
    }
  };

  // Open Power Editor for an existing Sub-Head or Local Head
  const openEditPowersModal = (subHead) => {
    setEditPowersModal({
      ...subHead,
      headPermissions: subHead.headPermissions || {}
    });
  };

  const handleSavePowers = async () => {
    if (!editPowersModal) return;
    setUpdatingPowers(true);
    try {
      await axiosPrivate.put(`/head/sub-heads/${editPowersModal.id || editPowersModal._id}`, {
        headPermissions: editPowersModal.headPermissions
      });
      alert('Powers & Permissions updated successfully!');
      setEditPowersModal(null);
      fetchLocationData();
    } catch (err) {
      console.error('Failed to update powers:', err);
      alert(err.response?.data?.message || 'Failed to update powers');
    } finally {
      setUpdatingPowers(false);
    }
  };

  // View Heads for a whole location
  const handleViewLocationHeads = (loc) => {
    const list = loc.localHeadsList || [];
    setViewHeadsModal({
      title: `Created Local Heads in ${loc.name}`,
      locationName: loc.name,
      loc,
      type: 'local_head',
      heads: list
    });
  };

  // View Heads for a specific group
  const handleViewGroupHeads = (loc, grp, type = 'local_head') => {
    const list = type === 'local_head' ? (grp.localHeadsList || []) : (grp.subHeadsList || []);
    setViewHeadsModal({
      title: `${type === 'local_head' ? 'Local Community Heads' : 'Local Sub Heads'} • ${loc.name} (${grp.name})`,
      locationName: loc.name,
      loc,
      grp,
      type,
      heads: list
    });
  };

  const activeLocationsCount = stats.activeLocationsCount || locations.filter(l => l.isActive).length;
  const totalCommunityHeadsCount = stats.totalCommunityHeadsCount || 0;
  const totalLocalCommunityHeadsCount = stats.totalLocalCommunityHeadsCount || 0;
  const totalLocalSubCommunityHeadsCount = stats.totalLocalSubCommunityHeadsCount || 0;
  const totalUsersCount = stats.totalUsersCount || 0;

  return (
    <div className="subcomm-view-container">
      {/* Top Breadcrumb & Header matching Image 2 */}
      <div className="subcomm-top-nav">
        <div className="subcomm-left-header">
          <button type="button" className="subcomm-back-btn" onClick={onBack} title="Back to Sub-Communities">
            ←
          </button>
          <div className="subcomm-avatar-square">
            <span>{subAvatarLetter}</span>
          </div>
          <div>
            <h2 className="subcomm-main-title">{commName} / {subName}</h2>
            <p className="subcomm-breadcrumb">
              Communities &gt; {commName} &gt; {subName} (Location Wise)
            </p>
          </div>
        </div>

        <div className="subcomm-right-meta">
          <div className="comm-status-pill comm-pill-active">
            <span className="pill-dot">●</span> ACTIVE
          </div>
          <span className="subcomm-created-badge">
            📅 Created: {community?.createdAt ? new Date(community.createdAt).toLocaleDateString('en-GB') : '22/9/2026'}
          </span>
        </div>
      </div>

      {/* Top Stats Summary Strip (5 boxes + + Add New Location Button) matching Image 2 */}
      <div className="subcomm-stats-strip">
        {/* Stat 1: Active Locations (Purple) */}
        <div className="strip-stat-box bg-lavender-strip" title="Total active regional units">
          <div className="strip-stat-icon text-indigo">📍</div>
          <div className="strip-stat-num">{activeLocationsCount}</div>
          <div className="strip-stat-label">Active Locations</div>
        </div>

        {/* Stat 2: Total Community Heads (Warm Amber) */}
        <div className="strip-stat-box bg-amber-strip" title="Main Community Heads">
          <div className="strip-stat-icon text-amber">👥</div>
          <div className="strip-stat-num">{totalCommunityHeadsCount}</div>
          <div className="strip-stat-label">Total Community Heads</div>
        </div>

        {/* Stat 3: Total Local Community Heads (Sky Blue) */}
        <div
          className="strip-stat-box bg-sky-strip comm-stat-clickable"
          onClick={() => setViewHeadsModal({ title: `All Created Local Heads • ${commName} / ${subName}`, type: 'local_head', heads: allLocalHeads })}
          title="Click to view all created Local Heads"
          style={{ cursor: 'pointer' }}
        >
          <div className="strip-stat-icon text-sky">👤</div>
          <div className="strip-stat-num">{totalLocalCommunityHeadsCount}</div>
          <div className="strip-stat-label">Total Local Community Heads</div>
        </div>

        {/* Stat 4: Total Local Sub Community Heads (Rose / Red) */}
        <div className="strip-stat-box bg-rose-strip" title="Sub-heads assigned under local heads">
          <div className="strip-stat-icon text-rose">👥</div>
          <div className="strip-stat-num">{totalLocalSubCommunityHeadsCount}</div>
          <div className="strip-stat-label">Total Local Sub Community Heads</div>
        </div>

        {/* Stat 5: Total Users (Mint Green) */}
        <div className="strip-stat-box bg-mint-strip" title="Live member count registered under this sub-community">
          <div className="strip-stat-icon text-emerald">👥</div>
          <div className="strip-stat-num">{totalUsersCount.toLocaleString()}</div>
          <div className="strip-stat-label">Total Users</div>
        </div>

        {/* Action Button: + Add New Location */}
        <div className="strip-action-box">
          <button
            type="button"
            className="subcomm-btn-add-primary"
            onClick={openAddLocationModal}
          >
            + Add New Location
          </button>
        </div>
      </div>

      {/* City Search Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '14px 0 16px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
          <input
            type="text"
            value={citySearch}
            onChange={(e) => setCitySearch(e.target.value)}
            placeholder="Search city / location name..."
            aria-label="Search city"
            style={{
              width: '100%',
              padding: '10px 36px 10px 14px',
              borderRadius: '12px',
              border: '1.5px solid #e2e8f0',
              background: '#ffffff',
              fontSize: '0.88rem',
              fontWeight: 600,
              color: '#1e293b',
              outline: 'none'
            }}
          />
          {citySearch && (
            <button
              type="button"
              onClick={() => setCitySearch('')}
              aria-label="Clear city search"
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                border: 'none',
                background: '#f1f5f9',
                color: '#64748b',
                borderRadius: '999px',
                width: '22px',
                height: '22px',
                fontSize: '0.75rem',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              ✕
            </button>
          )}
        </div>
        {citySearch.trim() && (
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b' }}>
            {locations.filter(l => String(l.name || '').toLowerCase().includes(citySearch.trim().toLowerCase())).length} of {locations.length} locations
          </span>
        )}
      </div>

      {/* Loading & Error States */}
      {loading ? (
        <div className="communities-loading" style={{ padding: '60px 0' }}>
          <div className="communities-spinner" />
          <p>Loading real location units and assigned local heads...</p>
        </div>
      ) : error ? (
        <div className="communities-error" style={{ margin: '20px 0' }}>
          <p>⚠️ {error}</p>
          <button className="community-btn-secondary" onClick={fetchLocationData}>Retry</button>
        </div>
      ) : (() => {
        const q = citySearch.trim().toLowerCase();
        const filteredLocations = q
          ? locations.filter(loc => String(loc.name || '').toLowerCase().includes(q))
          : locations;
        if (q && filteredLocations.length === 0) {
          return (
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '36px 20px', textAlign: 'center', margin: '12px 0' }}>
              <p style={{ margin: '0 0 10px', fontSize: '0.95rem', fontWeight: 700, color: '#475569' }}>
                No city found matching "{citySearch.trim()}".
              </p>
              <button type="button" className="community-btn-secondary" onClick={() => setCitySearch('')}>
                Clear Search
              </button>
            </div>
          );
        }
        return (
        /* Main 2x2 Grid of Location Cards matching Image 2 */
        <div className="subcomm-cards-grid">
          {filteredLocations.map(loc => {
            const isLocActive = loc.isActive !== false;
            const isEditing = editingLoc?.id === loc.id;
            const locHeadCount = (loc.localHeadsList && loc.localHeadsList.length) || loc.localHeadsCount || 0;

            return (
              <div key={loc.id} className={`subcomm-item-card ${!isLocActive ? 'subcomm-card-inactive' : ''}`}>
                {/* Card Header: Monument Icon + Location Name + Status Pill + Add Group */}
                <div className="subcomm-card-header">
                  <div className="location-header-left">
                    <MonumentIllustration type={loc.illustrationType} city={loc.name} />
                    <div>
                      {isEditing ? (
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <input
                            autoFocus
                            value={editingLoc.name}
                            onChange={e => setEditingLoc({ ...editingLoc, name: e.target.value })}
                            onKeyDown={e => {
                              if (e.key === 'Enter') handleRenameLoc(loc.id, editingLoc.name);
                              if (e.key === 'Escape') setEditingLoc(null);
                            }}
                            className="community-input"
                            style={{ padding: '3px 8px', fontSize: '1rem', width: '150px' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameLoc(loc.id, editingLoc.name)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#16a34a', fontWeight: 700 }}
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLoc(null)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontWeight: 700 }}
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <h3 className="subcomm-card-title">{loc.fullName || `${loc.name} Location`}</h3>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <p className="subcomm-card-subtitle" style={{ margin: 0 }}>Total Groups: {loc.groups?.length || 0}</p>
                        {locHeadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleViewLocationHeads(loc)}
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              background: '#eff6ff',
                              color: '#2563eb',
                              border: '1px solid #bfdbfe',
                              padding: '1px 8px',
                              borderRadius: '10px',
                              cursor: 'pointer'
                            }}
                          >
                            👤 {locHeadCount} Local Head{locHeadCount > 1 ? 's' : ''}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="subcomm-card-header-actions">
                    <div className={`comm-status-pill ${isLocActive ? 'comm-pill-active' : 'comm-pill-inactive'}`}>
                      <span className="pill-dot">●</span> {isLocActive ? 'ACTIVE' : 'INACTIVE'}
                    </div>
                    <button
                      type="button"
                      className="subcomm-btn-add-group"
                      onClick={() => {
                        // Suggest the next free "Group N" name for this location
                        const used = new Set((loc.groups || []).map(g => (g.name || '').trim().toLowerCase()));
                        let n = 1;
                        while (used.has(`group ${n}`)) n++;
                        setNewGroupName(`Group ${n}`);
                        setShowAddGroupModal(loc);
                      }}
                    >
                      + Add Group
                    </button>
                  </div>
                </div>

                {/* No leaders yet → no groups (groups appear once someone is appointed) */}
                {(loc.groups || []).length === 0 && (
                  <div style={{ margin: '4px 0 12px', padding: '14px 16px', background: '#f8fafc', border: '1.5px dashed #cbd5e1', borderRadius: '14px', fontSize: '0.8rem', color: '#64748b', textAlign: 'center' }}>
                    No groups yet. Click <strong>+ Add Group</strong> to create one and appoint its Local Head.
                  </div>
                )}

                {/* Group columns: one per group that has leaders */}
                <div className="subcomm-groups-columns">
                  {(loc.groups || []).map((grp, idx) => {
                    const grpHeadCount = grp.heads ?? 0;
                    const grpSubHeadCount = grp.subHeads ?? 0;

                    return (
                      <div key={grp.id || idx} className="subcomm-group-col">
                        <div
                          className={`grp-col-header ${grp.colorClass || 'grp-header-blue'}`}
                          onClick={() => openGroupDetailModal(loc, grp)}
                          title="Click to view, edit, rename or set Home page visibility"
                          style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}
                        >
                          <span>{grp.name}</span>
                          {grp.isVisibleOnHome === false && (
                            <span style={{ fontSize: '0.62rem', fontWeight: 800, background: 'rgba(0,0,0,0.12)', padding: '1px 6px', borderRadius: '8px' }} title="Hidden from Home page">
                              🙈 Hidden
                            </span>
                          )}
                        </div>

                        {/* Local Community Heads Row */}
                        <div className="grp-row">
                          <div className="grp-count-line">
                            <span className="grp-icon-blue">👤</span>
                            <span
                              className="grp-number"
                              style={{ cursor: grpHeadCount > 0 ? 'pointer' : 'default' }}
                              onClick={() => grpHeadCount > 0 && handleViewGroupHeads(loc, grp, 'local_head')}
                              title={grpHeadCount > 0 ? 'Click to view heads in this group' : ''}
                            >
                              {grpHeadCount}
                            </span>
                            <button
                              type="button"
                              className="grp-plus-btn"
                              title="Assign/Create Local Community Head"
                              onClick={() => openAssignHeadModal(loc, grp, 'local_head')}
                            >
                              +
                            </button>
                          </div>
                          <div className="grp-label-small">Local Community Heads</div>
                        </div>

                        {/* Local Sub Community Heads Row */}
                        <div className="grp-row">
                          <div className="grp-count-line">
                            <span className="grp-icon-red">👥</span>
                            <span
                              className="grp-number"
                              style={{ cursor: grpSubHeadCount > 0 ? 'pointer' : 'default' }}
                              onClick={() => grpSubHeadCount > 0 && handleViewGroupHeads(loc, grp, 'local_sub_head')}
                              title={grpSubHeadCount > 0 ? 'Click to view sub-heads in this group' : ''}
                            >
                              {grpSubHeadCount}
                            </span>
                            <button
                              type="button"
                              className="grp-plus-btn"
                              title="Assign/Create Local Sub Community Head"
                              onClick={() => openAssignHeadModal(loc, grp, 'local_sub_head')}
                            >
                              +
                            </button>
                          </div>
                          <div className="grp-label-small">Local Sub Community Heads</div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Mint Green User Strip matching Image 2 */}
                <button
                  type="button"
                  className="subcomm-users-strip"
                  style={{ width: '100%', cursor: loc.userCount ? 'pointer' : 'default' }}
                  disabled={!loc.userCount}
                  title={loc.userCount ? `See the members of ${loc.name} and change their address or location` : undefined}
                  onClick={() => setMemberLocationModal({ city: loc.name })}
                >
                  <span className="users-icon">👥</span>
                  <span className="users-count-bold">{(loc.userCount || 0).toLocaleString()}</span>
                  <span className="users-label">Total Users ({loc.name})</span>
                  {loc.userCount > 0 && <span style={{ textDecoration: 'underline' }}>Edit</span>}
                </button>

                {/* Action Buttons: Edit, Deactivate, Delete */}
                <div className="subcomm-card-action-bar">
                  <button
                    type="button"
                    className="subcomm-act-btn"
                    disabled={!loc.cityId}
                    onClick={() => handleToggleLocStatus(loc)}
                  >
                    <span className="comm-icon-blue">{isLocActive ? '⏸️' : '▶️'}</span> {isLocActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="subcomm-act-btn subcomm-act-delete"
                    disabled={!loc.cityId}
                    onClick={() => handleDeleteLoc(loc)}
                  >
                    <span className="comm-icon-red">🗑️</span> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        );
      })()}

      {/* People in cities that are not a location of this community yet */}
      {!loading && (unlistedCities.length > 0 || noAddressCount > 0) && (
        <div style={{ margin: '16px 0 0', padding: '12px 16px', background: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: '14px', fontSize: '0.8rem', color: '#92400e', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px' }}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <strong>Not shown above:</strong>{' '}
          {unlistedCities.map(c => {
            const parts = [];
            if (c.users) parts.push(`${c.users} member${c.users === 1 ? '' : 's'}`);
            if (c.localHeads) parts.push(`${c.localHeads} Local Head${c.localHeads === 1 ? '' : 's'}`);
            if (c.localSubHeads) parts.push(`${c.localSubHeads} Sub-Head${c.localSubHeads === 1 ? '' : 's'}`);
            return `${c.name} (${parts.join(', ')})`;
          }).concat(noAddressCount > 0 ? [`No address saved (${noAddressCount} member${noAddressCount === 1 ? '' : 's'})`] : []).join(' • ')}
          {' '}— their city is not one of the locations above.
          </div>
          <button
            type="button"
            onClick={() => setMemberLocationModal({})}
            style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#d97706', color: '#fff', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
          >
            📍 Edit address / Assign location
          </button>
        </div>
      )}

      {/* Old Local Heads saved with no sub-community: no longer shown inside every
          sub-community's groups. The admin moves each one here (Edit → Save stores this
          sub-community) or deletes it. */}
      {!loading && unplacedLeaders.length > 0 && (
        <div style={{ margin: '16px 0 0', padding: '12px 16px', background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: '14px', fontSize: '0.8rem', color: '#9a3412' }}>
          <strong>{unplacedLeaders.length} old Local Head account{unplacedLeaders.length === 1 ? '' : 's'} in {commName} {unplacedLeaders.length === 1 ? 'has' : 'have'} no sub-community.</strong>{' '}
          They are not shown in any group. Move the ones that belong to {subName} here, or delete the ones nobody uses.
          <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {unplacedLeaders.map(h => (
              <div key={h.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', background: '#fff', border: '1px solid #fed7aa', borderRadius: '10px', padding: '8px 10px' }}>
                <span style={{ fontWeight: 800, color: '#1e293b' }}>{h.name}</span>
                <span style={{ color: '#64748b' }}>
                  {h.accountType === 'local_head' ? 'Local Head' : 'Local Sub-Head'} · {h.city || 'no city'} · {h.group}
                  {h.accountStatus !== 'active' ? ` · ${h.accountStatus}` : ''}
                </span>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: '6px' }}>
                  <button type="button"
                    onClick={() => openEditLocalHeadModal(h, { name: h.city }, { name: h.group }, h.accountType)}
                    style={{ padding: '4px 10px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4338ca', fontWeight: 700, cursor: 'pointer' }}>
                    Move to {subName}
                  </button>
                  <button type="button"
                    onClick={() => handleDeleteUnplacedLeader(h)}
                    style={{ padding: '4px 10px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#b91c1c', fontWeight: 700, cursor: 'pointer' }}>
                    Delete
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {memberLocationModal && (
        <MemberLocationModal
          communityId={commId}
          subName={subName}
          city={memberLocationModal.city}
          locations={locations}
          onChanged={() => { fetchLocationData(); if (onRefreshCommunities) onRefreshCommunities(); }}
          onClose={() => setMemberLocationModal(null)}
        />
      )}

      {/* Bottom Large "+ Add New Location" Button matching Image 2 */}
      <div className="subcomm-bottom-add-bar">
        <button
          type="button"
          className="subcomm-btn-bottom-add"
          onClick={openAddLocationModal}
        >
          <span className="plus-symbol">+</span> Add New Location
        </button>
      </div>

      {/* ─────────────────────────────────────────────
          MODAL: Group Detail — everyone in it, rename, and Home page visibility
      ───────────────────────────────────────────── */}
      {groupDetailModal && (() => {
        const gdHeads = groupDetailModal.grp.localHeadsList || [];
        const gdSubHeads = groupDetailModal.grp.subHeadsList || [];
        const isVisible = groupDetailModal.grp.isVisibleOnHome !== false;
        return (
          <div className="community-modal-overlay" onClick={() => setGroupDetailModal(null)}>
            <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px' }}>
              <div className="community-modal-header">
                <div style={{ flex: 1 }}>
                  {editingGroupName ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        autoFocus
                        type="text"
                        value={groupNameDraft}
                        onChange={e => setGroupNameDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleSaveGroupRename(); if (e.key === 'Escape') setEditingGroupName(false); }}
                        className="community-input"
                        style={{ padding: '4px 10px', fontSize: '1.05rem', fontWeight: 800, width: '220px' }}
                      />
                      <button type="button" disabled={savingGroupMeta} onClick={handleSaveGroupRename} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#16a34a', fontWeight: 800 }}>✓</button>
                      <button type="button" onClick={() => setEditingGroupName(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontWeight: 800 }}>✕</button>
                    </div>
                  ) : (
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      👥 {groupDetailModal.grp.name}
                      <button
                        type="button"
                        title="Rename Group"
                        onClick={() => { setGroupNameDraft(groupDetailModal.grp.name); setEditingGroupName(true); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem', color: '#4f46e5' }}
                      >
                        ✏️
                      </button>
                    </h3>
                  )}
                  <p className="text-xs text-slate-500 mt-0.5">{groupDetailModal.loc.name} • {gdHeads.length} Local Head(s) • {gdSubHeads.length} Local Sub-Head(s)</p>
                </div>
                <button type="button" className="community-modal-close" onClick={() => setGroupDetailModal(null)}>✕</button>
              </div>

              <div className="community-modal-body" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
                {/* Home Page Visibility Toggle */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '14px', padding: '14px 16px', marginBottom: '16px'
                }}>
                  <div>
                    <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, color: '#1e293b' }}>Show this group on the Home page?</p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#64748b' }}>Members in {groupDetailModal.loc.name} will {isVisible ? '' : 'not '}see this Local Head and their team on the leadership directory.</p>
                  </div>
                  <div style={{ display: 'flex', background: '#e2e8f0', padding: '3px', borderRadius: '10px', gap: '2px', flexShrink: 0 }}>
                    <button
                      type="button"
                      disabled={savingGroupMeta}
                      onClick={() => handleToggleGroupVisibility(true)}
                      style={{
                        padding: '6px 14px', borderRadius: '8px', border: 'none', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer',
                        background: isVisible ? '#16a34a' : 'transparent', color: isVisible ? '#fff' : '#475569'
                      }}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      disabled={savingGroupMeta}
                      onClick={() => handleToggleGroupVisibility(false)}
                      style={{
                        padding: '6px 14px', borderRadius: '8px', border: 'none', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer',
                        background: !isVisible ? '#dc2626' : 'transparent', color: !isVisible ? '#fff' : '#475569'
                      }}
                    >
                      No
                    </button>
                  </div>
                </div>

                {/* Local Head(s) */}
                <p style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 8px' }}>Local Head</p>
                {gdHeads.length === 0 ? (
                  <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: '0 0 16px' }}>No Local Head appointed in this group yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                    {gdHeads.map((leader, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#eef2ff', border: '1.5px solid #c7d2fe', borderRadius: '12px' }}>
                        <div>
                          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem', color: '#1e293b' }}>{leader.name}</p>
                          <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>📞 {leader.phone}</p>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" title="Edit" onClick={() => { setGroupDetailModal(null); openEditLocalHeadModal(leader, groupDetailModal.loc, groupDetailModal.grp, 'local_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#fff', color: '#4f46e5', cursor: 'pointer' }}>✏️</button>
                          <button type="button" title="Remove Role (Keep Member)" onClick={() => { setGroupDetailModal(null); handleDemoteLocalLeader(leader, 'local_head'); }} style={{ padding: '0 8px', height: '30px', borderRadius: '8px', border: '1px solid #fde68a', background: '#fffbeb', color: '#b45309', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>Remove Role</button>
                          <button type="button" title="Delete Account" onClick={() => { setGroupDetailModal(null); handleDeleteLocalLeader(leader, 'local_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fff1f2', color: '#dc2626', cursor: 'pointer' }}>🗑️</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Local Sub-Head(s) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 0 8px' }}>
                  <p style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', margin: 0 }}>Local Sub-Heads</p>
                  <button
                    type="button"
                    onClick={() => { setGroupDetailModal(null); openAssignHeadModal(groupDetailModal.loc, groupDetailModal.grp, 'local_sub_head'); }}
                    style={{ fontSize: '0.72rem', fontWeight: 800, color: '#4f46e5', background: '#eef2ff', border: '1px solid #c7d2fe', padding: '3px 10px', borderRadius: '8px', cursor: 'pointer' }}
                  >
                    + Add
                  </button>
                </div>
                {gdSubHeads.length === 0 ? (
                  <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>No Local Sub-Heads in this group yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {gdSubHeads.map((leader, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '12px' }}>
                        <div>
                          <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#1e293b' }}>{leader.name}</p>
                          <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>📞 {leader.phone}</p>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" title="Edit" onClick={() => { setGroupDetailModal(null); openEditLocalHeadModal(leader, groupDetailModal.loc, groupDetailModal.grp, 'local_sub_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#fff', color: '#4f46e5', cursor: 'pointer' }}>✏️</button>
                          <button type="button" title="Remove Role (Keep Member)" onClick={() => { setGroupDetailModal(null); handleDemoteLocalLeader(leader, 'local_sub_head'); }} style={{ padding: '0 8px', height: '30px', borderRadius: '8px', border: '1px solid #fde68a', background: '#fffbeb', color: '#b45309', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>Remove Role</button>
                          <button type="button" title="Delete Account" onClick={() => { setGroupDetailModal(null); handleDeleteLocalLeader(leader, 'local_sub_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fff1f2', color: '#dc2626', cursor: 'pointer' }}>🗑️</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Mantri Mandal (मंत्री मंडल) — existing members displayed under this
                    Local Head's team, with no role/permission change of their own. */}
                {gdHeads.length > 0 && (() => {
                  const primaryHead = gdHeads[0];
                  const mandal = primaryHead.mantriMandal || [];
                  return (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '20px 0 8px' }}>
                        <p style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', margin: 0 }}>मंत्री मंडल (Mantri Mandal)</p>
                        <button
                          type="button"
                          onClick={() => openMantriMandalPicker(primaryHead.id, primaryHead.name)}
                          style={{ fontSize: '0.72rem', fontWeight: 800, color: '#7e22ce', background: '#f3e8ff', border: '1px solid #e9d5ff', padding: '3px 10px', borderRadius: '8px', cursor: 'pointer' }}
                        >
                          + Add
                        </button>
                      </div>
                      {mandal.length === 0 ? (
                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>No Mantri Mandal members yet — pick existing users to display here.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {mandal.map((m, idx) => (
                            <div key={m.userId || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#faf5ff', border: '1.5px solid #e9d5ff', borderRadius: '12px' }}>
                              <div>
                                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#1e293b' }}>{m.name}</p>
                                <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>📞 {m.phone || '—'}{m.designation ? ` • ${m.designation}` : ''}</p>
                              </div>
                              <button
                                type="button"
                                title="Remove"
                                disabled={mantriMandalBusyId === m.userId}
                                onClick={() => handleRemoveMantriMandal(primaryHead.id, m.userId)}
                                style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fff1f2', color: '#dc2626', cursor: 'pointer' }}
                              >
                                🗑️
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="community-modal-actions">
                <button type="button" className="community-btn-primary" onClick={() => setGroupDetailModal(null)}>Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mantri Mandal picker — search existing members and add them */}
      {mantriMandalPicker && (
        <div className="community-modal-overlay" onClick={() => setMantriMandalPicker(null)}>
          <div className="community-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="community-modal-header">
              <div>
                <h3>➕ Add to Mantri Mandal</h3>
                <p className="text-xs text-slate-500 mt-0.5">Under {mantriMandalPicker.headName}'s team</p>
              </div>
              <button type="button" className="community-modal-close" onClick={() => setMantriMandalPicker(null)}>✕</button>
            </div>
            <div className="community-modal-body" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
              <input
                autoFocus
                type="text"
                placeholder="Search by name or phone..."
                value={mantriMandalSearch}
                onChange={e => {
                  const val = e.target.value;
                  setMantriMandalSearch(val);
                  runMantriMandalSearch(val);
                }}
                className="community-input"
                style={{ marginBottom: '14px' }}
              />
              {mantriMandalSearching ? (
                <p style={{ fontSize: '0.82rem', color: '#94a3b8', textAlign: 'center', padding: '16px 0' }}>Searching...</p>
              ) : mantriMandalResults.length === 0 ? (
                <p style={{ fontSize: '0.82rem', color: '#94a3b8', textAlign: 'center', padding: '16px 0' }}>
                  {mantriMandalSearch ? 'No matching members found.' : 'Type a name or phone number to search existing members.'}
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {mantriMandalResults.map(user => (
                    <div key={user._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '12px' }}>
                      <div>
                        <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#1e293b' }}>{user.name}</p>
                        <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>📞 {user.phone}{user.city ? ` • ${user.city}` : ''}</p>
                      </div>
                      <button
                        type="button"
                        disabled={mantriMandalBusyId === user._id}
                        onClick={() => handleAddMantriMandal(user)}
                        style={{ fontSize: '0.74rem', fontWeight: 800, color: '#fff', background: '#7e22ce', border: 'none', padding: '6px 14px', borderRadius: '8px', cursor: 'pointer' }}
                      >
                        {mantriMandalBusyId === user._id ? 'Adding...' : 'Add'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* View Created Local Heads Modal */}
      {viewHeadsModal && (
        <div className="community-modal-overlay" onClick={() => setViewHeadsModal(null)}>
          <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '680px' }}>
            <div className="community-modal-header">
              <div>
                <h3>👥 {viewHeadsModal.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing {viewHeadsModal.heads?.length || 0} created leader profile(s)
                </p>
              </div>
              <button type="button" className="community-modal-close" onClick={() => setViewHeadsModal(null)}>✕</button>
            </div>
            <div className="community-modal-body" style={{ maxHeight: '420px', overflowY: 'auto' }}>
              {(!viewHeadsModal.heads || viewHeadsModal.heads.length === 0) ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>👤</div>
                  <h4 style={{ margin: '0 0 6px', color: '#1e293b' }}>No Leaders Assigned Yet</h4>
                  <p style={{ fontSize: '0.85rem', margin: 0 }}>
                    Click the <strong>+</strong> button on any group to create or appoint Local Heads or Sub Heads.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {viewHeadsModal.heads.map((head, idx) => (
                    <div
                      key={head.id || head._id || idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        background: '#f8fafc',
                        border: '1.5px solid #e2e8f0',
                        borderRadius: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                          style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '10px',
                            background: '#e0e7ff',
                            color: '#4338ca',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '1.1rem'
                          }}
                        >
                          {(head.name || 'H').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#1e293b' }}>
                              {head.name}
                            </h4>
                            {head.group && (
                              <span style={{ fontSize: '0.7rem', fontWeight: 700, background: '#f3e8ff', color: '#7e22ce', padding: '2px 8px', borderRadius: '10px' }}>
                                {head.group}
                              </span>
                            )}
                          </div>
                          <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                            📞 {head.phone} {head.email ? `• ✉️ ${head.email}` : ''}
                          </p>
                          {head.plainPassword && (
                            <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#4f46e5', fontWeight: 600 }}>
                              🔑 Login Password: <span style={{ fontFamily: 'monospace', background: '#eef2ff', padding: '1px 6px', borderRadius: '4px' }}>{head.plainPassword}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '3px 10px',
                            borderRadius: '12px',
                            background: head.accountStatus === 'active' ? '#dcfce7' : '#fee2e2',
                            color: head.accountStatus === 'active' ? '#15803d' : '#b91c1c'
                          }}
                        >
                          ● {head.accountStatus?.toUpperCase() || 'ACTIVE'}
                        </span>
                        
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => openEditLocalHeadModal(head, viewHeadsModal.loc, viewHeadsModal.grp, viewHeadsModal.type || 'local_head')}
                            title="Edit"
                            style={{
                              fontSize: '0.75rem', fontWeight: 700, color: '#4f46e5', background: '#eef2ff',
                              border: '1px solid #c7d2fe', padding: '3px 10px', borderRadius: '8px', cursor: 'pointer'
                            }}
                          >
                            ✏️ Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPowersModal(head)}
                            title="Edit Powers"
                            style={{
                              fontSize: '0.75rem', fontWeight: 700, color: '#4f46e5', background: '#eef2ff',
                              border: '1px solid #c7d2fe', padding: '3px 10px', borderRadius: '8px', cursor: 'pointer'
                            }}
                          >
                            🛡️ Powers
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDemoteLocalLeader(head, viewHeadsModal.type || 'local_head')}
                            title="Remove Role (Keep Member)"
                            style={{
                              fontSize: '0.75rem', fontWeight: 700, color: '#b45309', background: '#fffbeb',
                              border: '1px solid #fde68a', padding: '3px 10px', borderRadius: '8px', cursor: 'pointer'
                            }}
                          >
                            Remove Role
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLocalLeader(head, viewHeadsModal.type || 'local_head')}
                            title="Delete"
                            style={{
                              fontSize: '0.75rem', fontWeight: 700, color: '#dc2626', background: '#fff1f2',
                              border: '1px solid #fecaca', padding: '3px 10px', borderRadius: '8px', cursor: 'pointer'
                            }}
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="community-modal-actions">
              <button type="button" className="community-btn-primary" onClick={() => setViewHeadsModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign / Create Local Head & Sub Head Modal with Powers */}
      {assignHeadModal && (
        <div className="community-modal-overlay" onClick={() => setAssignHeadModal(null)}>
          <div className="community-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '560px' }}>
            <div className="community-modal-header">
              <div>
                <h3>
                  {assignForm.userId ? '✏️ Edit' : '👤 Appoint'} {assignForm.accountType === 'local_sub_head' ? 'Local Sub Head' : 'Local Community Head'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Assign to: <strong>{assignHeadModal.loc.name}</strong> • <strong>{assignHeadModal.grp.name}</strong>
                </p>
              </div>
              <button type="button" className="community-modal-close" onClick={() => setAssignHeadModal(null)}>✕</button>
            </div>
            <form onSubmit={handleAssignHeadSubmit}>
              <div className="community-modal-body" style={{ maxHeight: '68vh', overflowY: 'auto' }}>
                {/* Role Switcher in Modal */}
                <div style={{ display: 'flex', background: '#f1f5f9', padding: '4px', borderRadius: '10px', marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setAssignForm(prev => ({ ...prev, accountType: 'local_head' }))}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      border: 'none',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      background: assignForm.accountType === 'local_head' ? '#ffffff' : 'transparent',
                      color: assignForm.accountType === 'local_head' ? '#4338ca' : '#64748b',
                      boxShadow: assignForm.accountType === 'local_head' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                    }}
                  >
                    👤 Local Community Head
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignForm(prev => ({ ...prev, accountType: 'local_sub_head' }))}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      border: 'none',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      background: assignForm.accountType === 'local_sub_head' ? '#ffffff' : 'transparent',
                      color: assignForm.accountType === 'local_sub_head' ? '#be123c' : '#64748b',
                      boxShadow: assignForm.accountType === 'local_sub_head' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                    }}
                  >
                    👥 Local Sub Head (With Powers)
                  </button>
                </div>

                {/* Option A: Select Registered Community Member */}
                <div className="community-form-group">
                  <label>Option A: Select Registered Community Member</label>
                  <select
                    value={assignForm.userId || ''}
                    onChange={e => handleSelectUser(e.target.value)}
                    className="community-input"
                  >
                    <option value="">-- Choose existing member (or create new below) --</option>
                    {communityUsers.map(u => (
                      <option key={u._id} value={u._id}>
                        {u.name} ({u.phone}) - {u.city || 'No City'}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ textAlign: 'center', margin: '8px 0', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
                  ── Or Create / Edit Account Details ──
                </div>

                {/* Profile Photo */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', margin: '4px 0 12px' }}>
                  <div style={{ position: 'relative', width: '56px', height: '56px', borderRadius: '14px', overflow: 'hidden', background: '#f1f5f9', border: '1px solid #e2e8f0', flexShrink: 0 }}>
                    {assignForm.avatar ? (
                      <img src={assignForm.avatar} alt="Profile preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                        <User size={22} />
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', background: '#eef2ff', color: '#4338ca', fontSize: '0.74rem', fontWeight: 800, borderRadius: '10px', cursor: 'pointer' }}>
                      <Upload size={12} />
                      {assignForm.avatar ? 'Change Photo' : 'Upload Photo'}
                      <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" style={{ display: 'none' }} onChange={handleAssignAvatarSelect} />
                    </label>
                    {assignForm.avatar && (
                      <button
                        type="button"
                        onClick={() => { setAssignForm(prev => ({ ...prev, avatar: '' })); setAssignAvatarFile(null); }}
                        style={{ marginLeft: '8px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 800, color: '#94a3b8' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {/* Account Details */}
                <div className="community-form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Vikram Rathore"
                    value={assignForm.name}
                    onChange={e => setAssignForm(f => ({ ...f, name: e.target.value }))}
                    className="community-input"
                    autoFocus
                    required
                  />
                </div>

                <div className="community-form-group">
                  <label>Mobile / Phone Number (Login ID) *</label>
                  <input
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={assignForm.phone}
                    onChange={e => setAssignForm(f => ({ ...f, phone: e.target.value }))}
                    className="community-input"
                    required
                  />
                </div>

                <div className="community-form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    placeholder="e.g. vikram@merisamaj.com"
                    value={assignForm.email}
                    onChange={e => setAssignForm(f => ({ ...f, email: e.target.value }))}
                    className="community-input"
                  />
                </div>

                <div className="community-form-group">
                  <label>Designation (Optional)</label>
                  <input
                    type="text"
                    placeholder={`e.g. Adhyaksh, President — leave blank for default`}
                    value={assignForm.designation || ''}
                    onChange={e => setAssignForm(f => ({ ...f, designation: e.target.value }))}
                    className="community-input"
                  />
                  <p style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px', margin: 0 }}>Shown as their title across the app instead of the default role name.</p>
                </div>

                <div className="community-form-group">
                  <label>Login Password {assignForm.userId ? '(leave blank to keep current)' : '*'}</label>
                  <input
                    type="text"
                    required={!assignForm.userId}
                    placeholder="Min 6 characters (e.g. 123456)"
                    value={assignForm.password}
                    onChange={e => setAssignForm(f => ({ ...f, password: e.target.value }))}
                    className="community-input"
                  />
                  <small className="community-hint">Leader will use their phone number &amp; this password to sign in.</small>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div className="community-form-group">
                    <label>Assigned Location</label>
                    <input
                      type="text"
                      value={assignForm.city}
                      readOnly
                      className="community-input"
                      style={{ background: '#f1f5f9', cursor: 'not-allowed' }}
                    />
                  </div>
                  <div className="community-form-group">
                    <label>Assigned Group</label>
                    <input
                      type="text"
                      value={assignForm.group}
                      onChange={e => setAssignForm(f => ({ ...f, group: e.target.value }))}
                      placeholder="e.g. Group 2"
                      className="community-input"
                    />
                    <small className="community-hint">Type a new name to start a new group.</small>
                  </div>
                </div>

                {/* Module access — limited to the modules this community's Head received */}
                <ModuleAccessPicker
                  key={`${assignHeadModal.isEdit ? assignForm.userId : 'new'}-${assignForm.accountType}`}
                  targetUserId={assignHeadModal.isEdit ? assignForm.userId : undefined}
                  communityId={assignHeadModal.isEdit ? undefined : commId}
                  subCommunity={subName}
                  group={(assignForm.group || '').trim() || 'Group 1'}
                  onChange={setModuleSelection}
                />

                {/* Sub-Head Powers & Permissions Checklist */}
                {assignForm.accountType === 'local_sub_head' && (
                  <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1.5px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <label style={{ fontSize: '0.8rem', fontWeight: 800, color: '#312e81' }}>
                        🛡️ Grant Powers &amp; Permissions to Sub-Head
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const allTrue = {};
                          AVAILABLE_POWERS_LOCAL.forEach(p => { allTrue[p.key] = true; });
                          setAssignForm(prev => ({ ...prev, headPermissions: allTrue }));
                        }}
                        style={{ fontSize: '0.72rem', fontWeight: 700, color: '#4f46e5', background: 'none', border: 'none', cursor: 'pointer' }}
                      >
                        Grant All Powers
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', background: '#f8fafc', padding: '10px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      {AVAILABLE_POWERS_LOCAL.map(power => {
                        const isChecked = assignForm.headPermissions?.[power.key] === true;
                        return (
                          <label
                            key={power.key}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '6px 8px',
                              borderRadius: '8px',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              background: isChecked ? '#ffffff' : 'transparent',
                              border: isChecked ? '1px solid #c7d2fe' : '1px solid transparent',
                              color: isChecked ? '#1e1b4b' : '#64748b'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={e => {
                                setAssignForm(prev => ({
                                  ...prev,
                                  headPermissions: {
                                    ...(prev.headPermissions || {}),
                                    [power.key]: e.target.checked
                                  }
                                }));
                              }}
                              style={{ width: '14px', height: '14px', accentColor: '#4f46e5' }}
                            />
                            <span>{power.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="community-modal-actions">
                <button type="button" className="community-btn-secondary" onClick={() => setAssignHeadModal(null)}>Cancel</button>
                <button type="submit" className="community-btn-primary" disabled={submittingHead || !assignForm.name.trim() || !assignForm.phone.trim()}>
                  {submittingHead ? (assignForm.userId ? 'Saving...' : 'Assigning...') : (assignForm.userId ? '✓ Save Changes' : '✓ Appoint Leader & Grant Access')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Powers & Permissions Modal */}
      {editPowersModal && (
        <div className="community-modal-overlay" onClick={() => setEditPowersModal(null)}>
          <div className="community-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <div className="community-modal-header">
              <div>
                <h3>🛡️ Edit Powers &amp; Permissions</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Leader: <strong>{editPowersModal.name}</strong> ({editPowersModal.phone})
                </p>
              </div>
              <button type="button" className="community-modal-close" onClick={() => setEditPowersModal(null)}>✕</button>
            </div>
            <div className="community-modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 10px' }}>
                Toggle administrative capabilities and module access for this leader:
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', background: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                {AVAILABLE_POWERS_LOCAL.map(power => {
                  const isChecked = editPowersModal.headPermissions?.[power.key] === true;
                  return (
                    <label
                      key={power.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        background: isChecked ? '#ffffff' : 'transparent',
                        border: isChecked ? '1px solid #818cf8' : '1px solid transparent',
                        color: isChecked ? '#1e1b4b' : '#64748b'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={e => {
                          setEditPowersModal(prev => ({
                            ...prev,
                            headPermissions: {
                              ...(prev.headPermissions || {}),
                              [power.key]: e.target.checked
                            }
                          }));
                        }}
                        style={{ width: '14px', height: '14px', accentColor: '#4f46e5' }}
                      />
                      <span>{power.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="community-modal-actions">
              <button type="button" className="community-btn-secondary" onClick={() => setEditPowersModal(null)}>Cancel</button>
              <button type="button" className="community-btn-primary" onClick={handleSavePowers} disabled={updatingPowers}>
                {updatingPowers ? 'Saving Powers...' : '✓ Save Powers & Permissions'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New Location Modal */}
      {showAddLocationModal && (
        <div className="community-modal-overlay" onClick={() => setShowAddLocationModal(false)}>
          <div className="community-modal" onClick={e => e.stopPropagation()}>
            <div className="community-modal-header">
              <h3>📍 Add New Location for {subName}</h3>
              <button type="button" className="community-modal-close" onClick={() => setShowAddLocationModal(false)}>✕</button>
            </div>
            <form onSubmit={handleAddLocationSubmit}>
              <div className="community-modal-body">
                <div className="community-form-group">
                  <label>City *</label>
                  <select
                    value={newLocationCity}
                    onChange={e => setNewLocationCity(e.target.value)}
                    className="community-input"
                    disabled={loadingAvailableCities}
                    autoFocus
                  >
                    <option value="">{loadingAvailableCities ? 'Loading cities…' : (availableCities.length ? 'Select a city' : 'No more cities available')}</option>
                    {availableCities.map(c => (
                      <option key={c.id} value={c.id}>{c.name}{c.state ? ` (${c.state})` : ''}</option>
                    ))}
                  </select>
                  <small className="community-hint">Only cities created in Admin → Cities can be added. The location is saved for {commName}.</small>
                </div>
              </div>
              <div className="community-modal-actions">
                <button type="button" className="community-btn-secondary" onClick={() => setShowAddLocationModal(false)}>Cancel</button>
                <button type="submit" className="community-btn-primary" disabled={!newLocationCity || savingLocation}>
                  {savingLocation ? 'Saving…' : '✓ Add Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Group Modal */}
      {showAddGroupModal && (
        <div className="community-modal-overlay" onClick={() => setShowAddGroupModal(null)}>
          <div className="community-modal" onClick={e => e.stopPropagation()}>
            <div className="community-modal-header">
              <h3>👥 Add Group to {showAddGroupModal.fullName || showAddGroupModal.name}</h3>
              <button type="button" className="community-modal-close" onClick={() => setShowAddGroupModal(null)}>✕</button>
            </div>
            <form onSubmit={handleAddGroupSubmit}>
              <div className="community-modal-body">
                <div className="community-form-group">
                  <label>Group Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Group 5, Ward 12 Team, Youth Wing..."
                    value={newGroupName}
                    onChange={e => setNewGroupName(e.target.value)}
                    className="community-input"
                    autoFocus
                  />
                </div>
              </div>
              <div className="community-modal-actions">
                <button type="button" className="community-btn-secondary" onClick={() => setShowAddGroupModal(null)}>Cancel</button>
                <button type="submit" className="community-btn-primary" disabled={!newGroupName.trim()}>
                  ✓ Create Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};


const AVAILABLE_ADMIN_POWERS = [
  { key: 'canViewMembers', label: 'View & Search Members', category: 'Members' },
  { key: 'canAddMembers', label: 'Add & Register Members', category: 'Members' },
  { key: 'canEditMembers', label: 'Edit Member Profiles', category: 'Members' },
  { key: 'canApproveProfiles', label: 'Approve Member Verifications', category: 'Members' },
  { key: 'canViewProfiles', label: 'View & Manage Matrimonial', category: 'Matrimonial' },
  { key: 'canViewEvents', label: 'View & Manage Events', category: 'Events' },
  { key: 'canCreateEvents', label: 'Create New Events', category: 'Events' },
  { key: 'canViewFunds', label: 'View Samaj Funds & Ledger', category: 'Finance' },
  { key: 'canManageFunds', label: 'Manage Fund Governance', category: 'Finance' },
  { key: 'canViewDonations', label: 'Manage Donation Campaigns', category: 'Finance' },
  { key: 'canCollectCashDonations', label: 'Collect Cash Donations', category: 'Finance' },
  { key: 'canViewSocial', label: 'Moderate Social & City Feeds', category: 'Social' },
  { key: 'canViewDharmashala', label: 'Manage Dharmashala Bookings', category: 'Facilities' },
  { key: 'canSendNotifications', label: 'Send Announcements & Notifications', category: 'Broadcast' },
  { key: 'canViewCensus', label: 'View Community Census & Analytics', category: 'Census' }
];

// ─────────────────────────────────────────────
// SubCommunityLocationView — Level 2 Sub-Communities View
// ─────────────────────────────────────────────
const SubCommunityLocationView = ({
  community,
  onBack,
  onEditCommunity,
  onRefreshCommunities
}) => {
  const [data, setData] = useState({
    community: community,
    subCommunities: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddLocationModal, setShowAddLocationModal] = useState(false);
  const [showAddGroupModal, setShowAddGroupModal] = useState(null); // holds subId
  const [newLocationName, setNewLocationName] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [addingLocation, setAddingLocation] = useState(false);
  const [editingSub, setEditingSub] = useState(null); // { id, name }
  const [moduleSubTarget, setModuleSubTarget] = useState(null);
  const [selectedSubCommunity, setSelectedSubCommunity] = useState(null); // Active Sub-Community for Image 2 view (e.g. Rathore)
  const [peopleModal, setPeopleModal] = useState(null); // { type, title } — list behind a stat box
  const subGridRef = useRef(null);

  // Direct Leader Creation & Permissions State (4-Step Wizard matching CommunityHeadForm)
  const [assignLeaderModal, setAssignLeaderModal] = useState(null); // { sub, grp, accountType }
  const [leaderStep, setLeaderStep] = useState(1);
  const [submittingLeader, setSubmittingLeader] = useState(false);
  const [viewLeadersModal, setViewLeadersModal] = useState(null); // { title, leaders }
  const [groupDetailModal, setGroupDetailModal] = useState(null); // { sub, grp }
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [editingGroupName, setEditingGroupName] = useState(false);
  const [savingGroupMeta, setSavingGroupMeta] = useState(false);
  const [customGroupsData, setCustomGroupsData] = useState({});
  const [showLeaderPassword, setShowLeaderPassword] = useState(false);

  const [assignLeaderForm, setAssignLeaderForm] = useState({
    userId: null,
    name: '',
    phone: '',
    email: '',
    loginId: '',
    password: '',
    city: 'Indore',
    state: 'Madhya Pradesh',
    group: 'Group 1',
    accountType: 'community_head',
    assignedSubCommunityIds: [],
    headPermissions: { ...DEFAULT_HEAD_PERMISSIONS },
    avatar: ''
  });
  const [leaderAvatarFile, setLeaderAvatarFile] = useState(null);
  // Appoint an EXISTING member instead of creating a new account:
  // 'new' = type the person's details, 'existing' = search this community's members.
  const [leaderSource, setLeaderSource] = useState('new');
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState([]);
  const [memberSearching, setMemberSearching] = useState(false);
  const memberSearchSeq = useRef(0);
  // Editing a leader who already holds the post (not a member being promoted now)
  const isEditingLeader = Boolean(assignLeaderForm.userId && !assignLeaderForm.promoteMember);

  const runMemberSearch = async (query) => {
    const seq = ++memberSearchSeq.current;
    setMemberSearching(true);
    try {
      const res = await searchMantriMandalCandidates(communityId, query);
      if (seq === memberSearchSeq.current) setMemberResults(res.data || []);
    } catch (err) {
      console.error('Member search failed:', err);
      if (seq === memberSearchSeq.current) setMemberResults([]);
    } finally {
      if (seq === memberSearchSeq.current) setMemberSearching(false);
    }
  };

  const switchLeaderSource = (source) => {
    setLeaderSource(source);
    setLeaderAvatarFile(null);
    // Start from a clean identity either way, keeping role / group / permissions
    setAssignLeaderForm(prev => ({
      ...prev, userId: null, promoteMember: false, name: '', phone: '', email: '', loginId: '', password: '', avatar: ''
    }));
    if (source === 'existing') {
      setMemberQuery('');
      runMemberSearch('');
    }
  };

  const pickMemberAsLeader = (member) => {
    setLeaderAvatarFile(null);
    setAssignLeaderForm(prev => ({
      ...prev,
      userId: member._id,
      promoteMember: true,
      name: member.name || '',
      phone: member.phone || '',
      email: member.email || '',
      loginId: member.loginId || member.phone || '',
      password: '',
      avatar: member.avatar || '',
      city: member.city || prev.city,
      state: member.state || prev.state
    }));
  };

  const handleLeaderAvatarSelect = async (e) => {
    const file = await cropImageFile(e.target.files?.[0], { title: 'Adjust profile photo' });
    e.target.value = ''; // allow picking the same file again
    if (file) {
      setLeaderAvatarFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAssignLeaderForm(prev => ({ ...prev, avatar: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const communityId = community._id || community.id;

  const fetchDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getSubCommunityStats(communityId);
      setData({
        community: { ...community, ...res.data?.community },
        subCommunities: res.data?.subCommunities || []
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load sub-communities');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [communityId]);

  const handleAddLocationOrSub = async (e) => {
    if (e) e.preventDefault();
    const trimmed = newLocationName.trim();
    if (!trimmed) return;
    setAddingLocation(true);
    try {
      await addSubCommunity(communityId, trimmed);
      setNewLocationName('');
      setShowAddLocationModal(false);
      fetchDetails();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add');
    } finally {
      setAddingLocation(false);
    }
  };

  const handleToggleSubStatus = async (sub) => {
    try {
      await toggleSubCommunityStatus(communityId, sub._id);
      setData(prev => ({
        ...prev,
        subCommunities: prev.subCommunities.map(s =>
          s._id === sub._id ? { ...s, isActive: !s.isActive } : s
        )
      }));
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      alert(err.response?.data?.message || 'Status update failed');
    }
  };

  const handleDeleteSub = async (sub) => {
    if (!(await confirmSubCommunityDeletion(communityId, sub.name))) return;
    try {
      const res = await deleteSubCommunity(communityId, sub._id);
      if (res?.message) alert(res.message);
      setData(prev => ({
        ...prev,
        subCommunities: prev.subCommunities.filter(s => s._id !== sub._id)
      }));
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      alert(err.response?.data?.message || 'Delete failed');
    }
  };

  const handleRenameSub = async (subId, newName) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      await renameSubCommunity(communityId, subId, trimmed);
      setData(prev => ({
        ...prev,
        subCommunities: prev.subCommunities.map(s =>
          s._id === subId ? { ...s, name: trimmed } : s
        )
      }));
      setEditingSub(null);
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      alert(err.response?.data?.message || 'Rename failed');
    }
  };

  // ── Open Assign Leader Modal (4-Step Wizard) ──
  const openLeaderModal = (sub, grp, accountType = 'community_head') => {
    setLeaderStep(1);
    setShowLeaderPassword(false);
    setAssignLeaderForm({
      userId: null,
      name: '',
      phone: '',
      email: '',
      loginId: '',
      password: '',
      designation: '',
      city: comm.city || 'Indore',
      state: comm.state || 'Madhya Pradesh',
      group: grp.name,
      accountType,
      assignedSubCommunityIds: [sub._id || sub.name],
      headPermissions: { ...DEFAULT_HEAD_PERMISSIONS },
      avatar: '',
      promoteMember: false
    });
    setLeaderAvatarFile(null);
    setLeaderSource('new');
    setMemberQuery('');
    setMemberResults([]);
    setAssignLeaderModal({ sub, grp, accountType });
  };

  // ── Open modal pre-filled to EDIT an existing Community Head / Sub-Community Head ──
  const openEditLeaderModal = (leader, sub, accountType) => {
    setLeaderStep(1);
    setShowLeaderPassword(false);
    setAssignLeaderForm({
      userId: leader._id || leader.id,
      name: leader.name || '',
      phone: leader.phone || '',
      email: leader.email || '',
      loginId: leader.loginId || '',
      password: '',
      designation: GENERIC_DESIGNATIONS.has(leader.designation) ? '' : (leader.designation || ''),
      city: leader.city || comm.city || 'Indore',
      state: leader.state || comm.state || 'Madhya Pradesh',
      group: leader.group || 'Group 1',
      accountType,
      assignedSubCommunityIds: [sub._id || sub.name],
      headPermissions: { ...DEFAULT_HEAD_PERMISSIONS, ...(leader.headPermissions || {}) },
      avatar: leader.avatar || '',
      promoteMember: false
    });
    setLeaderAvatarFile(null);
    setLeaderSource('new');
    setAssignLeaderModal({ sub, grp: { name: leader.group || 'Group 1' }, accountType, isEdit: true });
  };

  // ── Submit Leader & Assign Powers ──
  const handleAssignLeaderSubmit = async (e) => {
    if (e) e.preventDefault();
    if (leaderSource === 'existing' && !assignLeaderForm.userId) {
      alert('Please choose a member to appoint');
      setLeaderStep(1);
      return;
    }
    if (!assignLeaderForm.name.trim()) {
      alert('Please provide Full Name');
      setLeaderStep(1);
      return;
    }
    if (!assignLeaderForm.phone.trim()) {
      alert('Please provide Mobile / Phone number');
      setLeaderStep(1);
      return;
    }
    // Password is only required when creating a brand-new account — editing an
    // existing leader should be able to leave it blank to keep the current one.
    if (!assignLeaderForm.userId && !assignLeaderForm.password.trim()) {
      alert('Please set a Login Password');
      setLeaderStep(1);
      return;
    }
    setSubmittingLeader(true);
    try {
      const subName = assignLeaderModal.sub.name;
      // eslint-disable-next-line no-unused-vars
      const { avatar, assignedSubCommunityIds, headPermissions, promoteMember, ...restLeaderForm } = assignLeaderForm;
      const resolvedLoginId = assignLeaderForm.loginId.trim() || assignLeaderForm.phone.trim();
      let payload;

      if (leaderAvatarFile) {
        // A new photo was attached — send as multipart/form-data so the file
        // reaches the backend; the permissions object must travel as a JSON string.
        payload = new FormData();
        Object.entries({ ...restLeaderForm, loginId: resolvedLoginId }).forEach(([key, value]) => {
          payload.append(key, value ?? '');
        });
        payload.append('headPermissions', JSON.stringify(headPermissions));
        payload.append('avatarFile', leaderAvatarFile);
      } else {
        payload = { ...restLeaderForm, headPermissions, loginId: resolvedLoginId };
      }

      const res = await assignLocalHeadToLocationGroup(communityId, subName, payload);
      alert(res.message || (isEditingLeader ? 'Leader updated successfully!' : 'Leader appointed and powers granted successfully!'));

      // Optimistic local count bump — only for a new appointment (new account or a
      // promoted member). Editing an existing leader doesn't change any counts. Either
      // way, fetchDetails() below replaces this with the real counts moments later.
      if (!isEditingLeader) {
        const grpKey = `${subName}_${assignLeaderModal.grp.id || assignLeaderModal.grp.name}`;
        setCustomGroupsData(prev => {
          const curr = prev[grpKey] || { heads: assignLeaderModal.grp.heads || 0, subHeads: assignLeaderModal.grp.subHeads || 0, leaderList: [] };
          return {
            ...prev,
            [grpKey]: {
              ...curr,
              heads: assignLeaderForm.accountType === 'community_head' ? curr.heads + 1 : curr.heads,
              subHeads: assignLeaderForm.accountType !== 'community_head' ? curr.subHeads + 1 : curr.subHeads,
              leaderList: [
                ...(curr.leaderList || []),
                {
                  name: assignLeaderForm.name,
                  phone: assignLeaderForm.phone,
                  email: assignLeaderForm.email,
                  loginId: payload.loginId,
                  plainPassword: assignLeaderForm.password || '123456',
                  accountType: assignLeaderForm.accountType,
                  headPermissions: assignLeaderForm.headPermissions
                }
              ]
            }
          };
        });
      }

      setAssignLeaderModal(null);
      setViewLeadersModal(null);
      fetchDetails();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to assign leader:', err);
      alert(err.response?.data?.message || 'Failed to appoint leader');
    } finally {
      setSubmittingLeader(false);
    }
  };

  // ── Delete a Community Head / Sub-Community Head ──
  const handleDeleteLeader = async (leader, accountType) => {
    const leaderId = leader._id || leader.id;
    const roleLabel = accountType === 'community_head' ? 'Community Head' : 'Sub-Community Head';
    if (!window.confirm(`Remove ${leader.name} as ${roleLabel}? This cannot be undone.`)) return;
    try {
      if (accountType === 'community_head') {
        await axiosPrivate.delete(`/admin/community-heads/${leaderId}`);
      } else {
        await axiosPrivate.delete(`/head/sub-heads/${leaderId}`);
      }
      alert(`${leader.name} removed successfully.`);
      setViewLeadersModal(null);
      fetchDetails();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to delete leader:', err);
      alert(err.response?.data?.message || 'Failed to remove leader');
    }
  };

  // ── Open the full Group Detail view (rename, visibility, and every leader in it) ──
  const openGroupDetailModal = (sub, grp) => {
    setGroupDetailModal({ sub, grp });
    setGroupNameDraft(grp.name);
    setEditingGroupName(false);
  };

  const handleSaveGroupRename = async () => {
    if (!groupDetailModal) return;
    const trimmed = groupNameDraft.trim();
    if (!trimmed || trimmed === groupDetailModal.grp.name) {
      setEditingGroupName(false);
      return;
    }
    setSavingGroupMeta(true);
    try {
      await axiosPrivate.patch(
        `/admin/communities/${communityId}/groups/${encodeURIComponent(groupDetailModal.grp.name)}`,
        { scope: 'community_head', subCommunity: groupDetailModal.sub.name, newName: trimmed }
      );
      alert(`Group renamed to "${trimmed}" successfully.`);
      setGroupDetailModal(null);
      setEditingGroupName(false);
      fetchDetails();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to rename group:', err);
      alert(err.response?.data?.message || 'Failed to rename group');
    } finally {
      setSavingGroupMeta(false);
    }
  };

  const handleToggleGroupVisibility = async (nextVisible) => {
    if (!groupDetailModal) return;
    setSavingGroupMeta(true);
    try {
      await axiosPrivate.patch(
        `/admin/communities/${communityId}/groups/${encodeURIComponent(groupDetailModal.grp.name)}`,
        { scope: 'community_head', subCommunity: groupDetailModal.sub.name, isVisibleOnHome: nextVisible }
      );
      setGroupDetailModal(prev => prev ? { ...prev, grp: { ...prev.grp, isVisibleOnHome: nextVisible } } : prev);
      fetchDetails();
      if (onRefreshCommunities) onRefreshCommunities();
    } catch (err) {
      console.error('Failed to update group visibility:', err);
      alert(err.response?.data?.message || 'Failed to update group visibility');
    } finally {
      setSavingGroupMeta(false);
    }
  };

  const comm = data.community || community;
  const isActive = comm.isActive !== false && comm.status !== 'Inactive';
  const createdFormatted = comm.createdAt
    ? new Date(comm.createdAt).toLocaleDateString('en-GB')
    : '22/9/2026';

  // Overall top stats
  const activeLocationsCount = comm.activeLocationsCount ?? Math.max(1, (comm.cityIds?.length || (comm.city ? 1 : 0)));
  const totalCommunityHeadsCount = comm.communityHeadsCount ?? (comm.headId ? 1 : 0);
  const totalLocalHeadsCount = comm.localHeadsCount ?? 0;
  const totalSubCommunityHeadsCount = comm.subLocalHeadsCount ?? 0;
  const totalUsersCount = comm.totalUsersCount ?? comm.memberCount ?? 0;

  // Only the sub-communities that really exist: from the backend details, or the
  // community record while those load. A community without any shows the empty state.
  const displaySubCommunities = React.useMemo(() => {
    if (data.subCommunities && data.subCommunities.length > 0) {
      return data.subCommunities;
    }
    return (comm.subCommunities || []).map(s => ({
      _id: s._id || s.id || s.name || s,
      name: typeof s === 'string' ? s : s.name,
      isActive: typeof s === 'object' ? s.isActive !== false : true,
      memberCount: s.memberCount || 0,
    }));
  }, [data.subCommunities, comm.subCommunities]);

  // Render default/preset groups for visual representation if dynamic groups not stored yet
  const getSubGroups = (sub) => {
    // Real groups come from the backend (aggregated from actual Community Head /
    // Sub-Community Head users tagged to this sub-community). When none have been
    // appointed yet, show a single empty "Group 1" placeholder — real zero counts,
    // not fabricated ones — so the "+" buttons still offer a place to appoint the first one.
    const baseGroups = (sub.groups && Array.isArray(sub.groups) && sub.groups.length > 0)
      ? sub.groups
      : [
          { id: 'g1', name: 'Group 1', colorClass: 'grp-header-blue', heads: 0, subHeads: 0 },
        ];

    return baseGroups.map(grp => {
      const grpKey = `${sub.name}_${grp.id || grp.name}`;
      const custom = customGroupsData[grpKey];
      if (custom) {
        return { ...grp, heads: custom.heads, subHeads: custom.subHeads, leaderList: custom.leaderList };
      }
      return grp;
    });
  };

  // If a subcommunity like Rathore is clicked, open the Location-Wise view (Image 2)
  if (selectedSubCommunity) {
    return (
      <SubLocalHeadLocationWiseView
        community={comm}
        subCommunity={selectedSubCommunity}
        onBack={() => setSelectedSubCommunity(null)}
        onRefreshCommunities={onRefreshCommunities}
      />
    );
  }

  return (
    <div className="subcomm-view-container">
      {/* Top Breadcrumb & Community Header */}
      <div className="subcomm-top-nav">
        <div className="subcomm-left-header">
          <button type="button" className="subcomm-back-btn" onClick={onBack} title="Back to Main Communities">
            ←
          </button>
          <div className="subcomm-avatar-square">
            {comm.logoUrl ? (
              <img src={comm.logoUrl} alt={comm.name} />
            ) : (
              <span>{(comm.name || 'C').charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div>
            <h2 className="subcomm-main-title">{comm.name}</h2>
            <p className="subcomm-breadcrumb">
              Communities &gt; {comm.name} (Sub-Communities)
            </p>
          </div>
        </div>

        <div className="subcomm-right-meta">
          <div className={`comm-status-pill ${isActive ? 'comm-pill-active' : 'comm-pill-inactive'}`}>
            <span className="pill-dot">●</span> {isActive ? 'ACTIVE' : 'INACTIVE'}
          </div>
          <span className="subcomm-created-badge">
            📅 Created: {createdFormatted}
          </span>
        </div>
      </div>

      {/* Top Stats Summary Strip + "+ Add New Sub-Community" Button.
          Every box is a button: Sub Communities scrolls to the cards below,
          the others open the list of people behind the number. */}
      <div className="subcomm-stats-strip">
        {/* Stat 1: Active Sub-Communities */}
        <button
          type="button"
          className="strip-stat-box strip-stat-btn bg-lavender-strip"
          title="Show the sub-community cards"
          onClick={() => subGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          <div className="strip-stat-icon text-indigo">🏷️</div>
          <div className="strip-stat-num">{displaySubCommunities.length}</div>
          <div className="strip-stat-label">Sub Communities</div>
        </button>

        {[
          { type: 'community_heads', icon: '👥', iconCls: 'text-amber', bg: 'bg-amber-strip', count: totalCommunityHeadsCount, label: 'Total Community Heads' },
          { type: 'local_heads', icon: '👤', iconCls: 'text-sky', bg: 'bg-sky-strip', count: totalLocalHeadsCount, label: 'Total Local Heads' },
          { type: 'sub_heads', icon: '👥', iconCls: 'text-rose', bg: 'bg-rose-strip', count: totalSubCommunityHeadsCount, label: 'Sub Community Heads' },
          { type: 'users', icon: '👥', iconCls: 'text-emerald', bg: 'bg-mint-strip', count: totalUsersCount, label: 'Total Users' }
        ].map(stat => (
          <button
            key={stat.type}
            type="button"
            className={`strip-stat-box strip-stat-btn ${stat.bg}`}
            title={`View ${stat.label.replace(/^Total /, '')}`}
            onClick={() => setPeopleModal({ type: stat.type, title: stat.label.replace(/^Total /, '') })}
          >
            <div className={`strip-stat-icon ${stat.iconCls}`}>{stat.icon}</div>
            <div className="strip-stat-num">{Number(stat.count || 0).toLocaleString()}</div>
            <div className="strip-stat-label">{stat.label}</div>
          </button>
        ))}

        {/* Action Button: + Add Sub-Community */}
        <div className="strip-action-box">
          <button
            type="button"
            className="subcomm-btn-add-primary"
            onClick={() => setShowAddLocationModal(true)}
          >
            + Add Sub-Community
          </button>
        </div>
      </div>

      {peopleModal && (
        <CommunityPeopleModal
          communityId={communityId}
          communityName={comm.name}
          type={peopleModal.type}
          title={peopleModal.title}
          onClose={() => setPeopleModal(null)}
        />
      )}

      {/* Main Sub-Communities Grid matching Image 1 */}
      <div ref={subGridRef} style={{ scrollMarginTop: '16px' }} />
      {loading ? (
        <div className="communities-loading">
          <div className="communities-spinner" />
          <p>Loading sub-communities &amp; gotras...</p>
        </div>
      ) : error ? (
        <div className="communities-error">
          <p>⚠️ {error}</p>
          <button className="community-btn-secondary" onClick={fetchDetails}>Retry</button>
        </div>
      ) : displaySubCommunities.length === 0 ? (
        <div className="communities-empty">
          <p>🏷️ No sub-communities or gotras found for {comm.name}</p>
          <button className="subcomm-btn-add-primary" onClick={() => setShowAddLocationModal(true)}>
            + Add Sub-Community
          </button>
        </div>
      ) : (
        <div className="subcomm-cards-grid">
          {displaySubCommunities.map(sub => {
            const subIsActive = sub.isActive !== false;
            const groups = getSubGroups(sub);
            const isEditing = editingSub?.id === sub._id;

            return (
              <div key={sub._id} className={`subcomm-item-card ${!subIsActive ? 'subcomm-card-inactive' : ''}`}>
                {/* Card Top: Sub-Community Name (Clickable to open Image 2), Status Pill, + Add Group */}
                <div className="subcomm-card-header">
                  <div
                    onClick={() => !isEditing && setSelectedSubCommunity(sub)}
                    className={!isEditing ? "subcomm-card-title-clickable" : ""}
                    title={!isEditing ? `Click to view location-wise sub-local heads for ${sub.name}` : ""}
                  >
                    {isEditing ? (
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }} onClick={e => e.stopPropagation()}>
                        <input
                          autoFocus
                          value={editingSub.name}
                          onChange={e => setEditingSub({ ...editingSub, name: e.target.value })}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleRenameSub(sub._id, editingSub.name);
                            if (e.key === 'Escape') setEditingSub(null);
                          }}
                          className="community-input"
                          style={{ padding: '3px 8px', fontSize: '1rem', width: '160px' }}
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameSub(sub._id, editingSub.name)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#16a34a', fontWeight: 700 }}
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSub(null)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontWeight: 700 }}
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <h3 className="subcomm-card-title">
                        {sub.name}
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#3b82f6', marginLeft: '8px' }}>
                          ↗ View Locations
                        </span>
                      </h3>
                    )}
                    <p className="subcomm-card-subtitle">Total Groups: {groups.length}</p>
                  </div>

                  <div className="subcomm-card-header-actions">
                    <div className={`comm-status-pill ${subIsActive ? 'comm-pill-active' : 'comm-pill-inactive'}`}>
                      <span className="pill-dot">●</span> {subIsActive ? 'ACTIVE' : 'INACTIVE'}
                    </div>
                    <button
                      type="button"
                      className="subcomm-btn-add-group"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowAddGroupModal(sub);
                      }}
                    >
                      + Add Group
                    </button>
                  </div>
                </div>

                {/* 4 Group Columns Matrix matching Image 1 */}
                <div className="subcomm-groups-columns">
                  {groups.map((grp, idx) => (
                    <div key={grp.id || idx} className="subcomm-group-col">
                      <div
                        className={`grp-col-header ${grp.colorClass || 'grp-header-blue'}`}
                        onClick={() => openGroupDetailModal(sub, grp)}
                        title="Click to view, edit, rename or set Home page visibility"
                        style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}
                      >
                        <span>{grp.name}</span>
                        {grp.isVisibleOnHome === false && (
                          <span style={{ fontSize: '0.62rem', fontWeight: 800, background: 'rgba(0,0,0,0.12)', padding: '1px 6px', borderRadius: '8px' }} title="Hidden from Home page">
                            🙈 Hidden
                          </span>
                        )}
                      </div>

                      {/* Community Heads Row */}
                      <div className="grp-row">
                        <div className="grp-count-line">
                          <span className="grp-icon-blue">👤</span>
                          <span
                            className="grp-number"
                            style={{ cursor: (grp.heads > 0) ? 'pointer' : 'default' }}
                            onClick={() => (grp.heads > 0) && setViewLeadersModal({
                              title: `Community Heads • ${sub.name} (${grp.name})`,
                              sub,
                              subName: sub.name,
                              groupName: grp.name,
                              type: 'community_head',
                              leaders: grp.leaderList?.filter(l => l.accountType === 'community_head') || []
                            })}
                            title={grp.heads > 0 ? 'Click to view Community Heads' : ''}
                          >
                            {grp.heads ?? 0}
                          </span>
                          <button
                            type="button"
                            className="grp-plus-btn"
                            title="Directly Create & Appoint Community Head"
                            onClick={(e) => {
                              e.stopPropagation();
                              openLeaderModal(sub, grp, 'community_head');
                            }}
                          >
                            +
                          </button>
                        </div>
                        <div className="grp-label-small">Community Heads</div>
                      </div>

                      {/* Sub Community Heads Row */}
                      <div className="grp-row">
                        <div className="grp-count-line">
                          <span className="grp-icon-red">👥</span>
                          <span
                            className="grp-number"
                            style={{ cursor: (grp.subHeads > 0) ? 'pointer' : 'default' }}
                            onClick={() => (grp.subHeads > 0) && setViewLeadersModal({
                              title: `Sub Community Heads • ${sub.name} (${grp.name})`,
                              sub,
                              subName: sub.name,
                              groupName: grp.name,
                              type: 'sub_community_head',
                              leaders: grp.leaderList?.filter(l => l.accountType !== 'community_head') || []
                            })}
                            title={grp.subHeads > 0 ? 'Click to view Sub-Heads & Powers' : ''}
                          >
                            {grp.subHeads ?? 0}
                          </span>
                          <button
                            type="button"
                            className="grp-plus-btn"
                            title="Directly Create & Appoint Sub Community Head with Powers"
                            onClick={(e) => {
                              e.stopPropagation();
                              openLeaderModal(sub, grp, 'sub_community_head');
                            }}
                          >
                            +
                          </button>
                        </div>
                        <div className="grp-label-small">Sub Community Heads</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Total Users Strip */}
                <div
                  className="subcomm-users-strip"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedSubCommunity(sub)}
                  title={`Click to view locations and members for ${sub.name}`}
                >
                  <span className="users-icon">👥</span>
                  <span className="users-count-bold">{(sub.memberCount || 0).toLocaleString()}</span>
                  <span className="users-label">Total Users ({sub.name})</span>
                </div>

                {/* Action Buttons: View Locations, Edit, Deactivate, Delete */}
                <div className="subcomm-card-action-bar">
                  <button type="button" className="subcomm-act-btn" onClick={() => setModuleSubTarget(sub)}><span>⚙️</span> Modules</button>
                  <button
                    type="button"
                    className="subcomm-act-btn"
                    onClick={() => setEditingSub({ id: sub._id, name: sub.name })}
                  >
                    <span className="comm-icon-orange">✏️</span> Edit
                  </button>
                  <button
                    type="button"
                    className="subcomm-act-btn"
                    onClick={() => handleToggleSubStatus(sub)}
                  >
                    <span className="comm-icon-blue">{subIsActive ? '⏸️' : '▶️'}</span> {subIsActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="subcomm-act-btn subcomm-act-delete"
                    onClick={() => handleDeleteSub(sub)}
                  >
                    <span className="comm-icon-red">🗑️</span> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Large "+ Add Sub-Community" Button */}
      <div className="subcomm-bottom-add-bar">
        <button
          type="button"
          className="subcomm-btn-bottom-add"
          onClick={() => setShowAddLocationModal(true)}
        >
          <span className="plus-symbol">+</span> Add Sub-Community
        </button>
      </div>

      {/* ─────────────────────────────────────────────
          MODAL: Direct Leader Creation with 4-Step Wizard (matching CommunityHeadForm)
      ───────────────────────────────────────────── */}
      {assignLeaderModal && (
        <div className="community-modal-overlay" onClick={() => setAssignLeaderModal(null)}>
          <div 
            className="community-modal" 
            onClick={e => e.stopPropagation()} 
            style={{ maxWidth: '820px', width: '95%', maxHeight: '92vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', borderRadius: '24px' }}
          >
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ffffff' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                  <Shield style={{ width: '22px', height: '22px', color: '#4f46e5' }} />
                  {isEditingLeader ? 'Edit ' : 'Appoint '}
                  {assignLeaderModal.accountType === 'community_head' ? 'Community Head' : 'Sub-Community Head'}
                </h3>
                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '3px 0 0 0' }}>
                  Community: <strong style={{ color: '#1e293b' }}>{comm.name}</strong> • Sub-Community: <strong style={{ color: '#4f46e5' }}>{assignLeaderModal.sub.name}</strong> • Group: <strong style={{ color: '#be185d' }}>{assignLeaderModal.grp.name}</strong>
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setAssignLeaderModal(null)}
                style={{ background: '#f8fafc', border: 'none', borderRadius: '12px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* 4-Step Progress Stepper */}
            <div style={{ padding: '16px 28px 12px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', maxWidth: '580px', margin: '0 auto' }}>
                <div style={{ position: 'absolute', left: '10px', right: '10px', top: '18px', height: '2px', background: '#e2e8f0', zIndex: 0 }}>
                  <div 
                    style={{ 
                      height: '100%', 
                      background: '#4f46e5', 
                      transition: 'width 0.3s ease',
                      width: `${((leaderStep - 1) / 3) * 100}%` 
                    }} 
                  />
                </div>

                {[
                  { stepNum: 1, label: 'PROFILE', icon: User },
                  { stepNum: 2, label: 'COMMUNITIES', icon: Building2 },
                  { stepNum: 3, label: 'PERMISSIONS', icon: Shield },
                  { stepNum: 4, label: 'REVIEW', icon: CheckCircle }
                ].map((s) => {
                  const isCompleted = leaderStep > s.stepNum;
                  const isCurrent = leaderStep === s.stepNum;
                  const Icon = s.icon;
                  return (
                    <div 
                      key={s.stepNum} 
                      onClick={() => {
                        // Allow clicking back to completed steps
                        if (isCompleted || s.stepNum < leaderStep) setLeaderStep(s.stepNum);
                      }}
                      style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', cursor: (isCompleted || isCurrent) ? 'pointer' : 'default' }}
                    >
                      <div 
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.25s ease',
                          background: isCompleted ? '#4f46e5' : isCurrent ? '#ffffff' : '#ffffff',
                          border: isCompleted ? '2px solid #4f46e5' : isCurrent ? '2px solid #4f46e5' : '2px solid #cbd5e1',
                          color: isCompleted ? '#ffffff' : isCurrent ? '#4f46e5' : '#94a3b8',
                          boxShadow: isCurrent ? '0 3px 8px rgba(79, 70, 229, 0.25)' : 'none',
                          fontWeight: 700
                        }}
                      >
                        {isCompleted ? <CheckCircle size={16} /> : <Icon size={16} />}
                      </div>
                      <span 
                        style={{ 
                          fontSize: '0.68rem', 
                          fontWeight: 800, 
                          letterSpacing: '0.05em',
                          color: isCurrent ? '#4f46e5' : isCompleted ? '#1e293b' : '#94a3b8' 
                        }}
                      >
                        {s.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Body with Step Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px', background: '#fafbfc' }}>
              {/* ─────────────────────────────────────────────
                  STEP 1: PROFILE & CREDENTIALS
              ───────────────────────────────────────────── */}
              {leaderStep === 1 && (
                <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Account Type Selector Toggle */}
                  <div style={{ display: 'flex', background: '#eef2ff', padding: '5px', borderRadius: '14px', border: '1px solid #e0e7ff' }}>
                    <button
                      type="button"
                      onClick={() => setAssignLeaderForm(prev => ({ ...prev, accountType: 'community_head' }))}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        fontSize: '0.84rem',
                        fontWeight: 800,
                        borderRadius: '10px',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        background: assignLeaderForm.accountType === 'community_head' ? '#ffffff' : 'transparent',
                        color: assignLeaderForm.accountType === 'community_head' ? '#4338ca' : '#64748b',
                        boxShadow: assignLeaderForm.accountType === 'community_head' ? '0 2px 8px rgba(67, 56, 202, 0.12)' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <User size={16} /> Community Head
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignLeaderForm(prev => ({ ...prev, accountType: 'sub_community_head' }))}
                      style={{
                        flex: 1,
                        padding: '10px 14px',
                        fontSize: '0.84rem',
                        fontWeight: 800,
                        borderRadius: '10px',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        background: assignLeaderForm.accountType === 'sub_community_head' ? '#ffffff' : 'transparent',
                        color: assignLeaderForm.accountType === 'sub_community_head' ? '#be185d' : '#64748b',
                        boxShadow: assignLeaderForm.accountType === 'sub_community_head' ? '0 2px 8px rgba(190, 24, 93, 0.12)' : 'none',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <Users size={16} /> Sub-Community Head (With Powers)
                    </button>
                  </div>

                  {/* Who: a new person, or an existing member of this community */}
                  {!isEditingLeader && (
                    <div style={{ background: '#ffffff', borderRadius: '18px', padding: '16px 20px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {[
                          { key: 'new', label: '➕ Add New Person' },
                          { key: 'existing', label: '🔍 Select Existing Member' }
                        ].map(opt => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => leaderSource !== opt.key && switchLeaderSource(opt.key)}
                            style={{
                              flex: 1, minWidth: '180px', padding: '10px 14px', borderRadius: '12px', fontSize: '0.84rem', fontWeight: 800, cursor: 'pointer',
                              border: leaderSource === opt.key ? '2px solid #4f46e5' : '1.5px solid #e2e8f0',
                              background: leaderSource === opt.key ? '#eef2ff' : '#ffffff',
                              color: leaderSource === opt.key ? '#4338ca' : '#475569'
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {leaderSource === 'existing' && (
                        <div style={{ marginTop: '14px' }}>
                          {assignLeaderForm.userId ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: '14px', background: '#f0fdf4', border: '1.5px solid #86efac' }}>
                              <div style={{ width: '44px', height: '44px', borderRadius: '12px', overflow: 'hidden', background: '#e2e8f0', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                                {assignLeaderForm.avatar ? <img src={assignLeaderForm.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <User size={20} />}
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 800, color: '#14532d', fontSize: '0.9rem' }}>✓ {assignLeaderForm.name}</div>
                                <div style={{ fontSize: '0.76rem', color: '#166534' }}>
                                  {assignLeaderForm.phone}{assignLeaderForm.city ? ` • ${assignLeaderForm.city}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => switchLeaderSource('existing')}
                                style={{ background: '#ffffff', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '6px 12px', fontSize: '0.76rem', fontWeight: 800, color: '#166534', cursor: 'pointer' }}
                              >
                                Change
                              </button>
                            </div>
                          ) : (
                            <>
                              <input
                                type="text"
                                autoFocus
                                placeholder="Search member by name, phone or email..."
                                value={memberQuery}
                                onChange={e => { setMemberQuery(e.target.value); runMemberSearch(e.target.value); }}
                                className="community-input"
                                style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #e2e8f0', fontSize: '0.88rem', boxSizing: 'border-box' }}
                              />
                              <div style={{ marginTop: '10px', maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {memberSearching && memberResults.length === 0 ? (
                                  <p style={{ fontSize: '0.82rem', color: '#94a3b8', textAlign: 'center', padding: '14px 0', margin: 0 }}>Searching...</p>
                                ) : memberResults.length === 0 ? (
                                  <p style={{ fontSize: '0.82rem', color: '#94a3b8', textAlign: 'center', padding: '14px 0', margin: 0 }}>
                                    {memberQuery ? `No member of ${comm.name} matches "${memberQuery}".` : `No members found in ${comm.name}.`}
                                  </p>
                                ) : memberResults.map(m => (
                                  <button
                                    key={m._id}
                                    type="button"
                                    onClick={() => pickMemberAsLeader(m)}
                                    style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', cursor: 'pointer' }}
                                  >
                                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', overflow: 'hidden', background: '#f1f5f9', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                                      {m.avatar ? <img src={m.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <User size={16} />}
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                      <div style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.85rem' }}>{m.name}</div>
                                      <div style={{ fontSize: '0.74rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {[m.phone, m.subCommunity, m.city].filter(Boolean).join(' • ')}
                                      </div>
                                    </div>
                                    <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#4f46e5' }}>Select</span>
                                  </button>
                                ))}
                              </div>
                              <p style={{ fontSize: '0.72rem', color: '#94a3b8', margin: '8px 0 0 0' }}>
                                Shows members of {comm.name} (not existing heads). The member becomes {assignLeaderForm.accountType === 'community_head' ? 'Community Head' : 'Sub-Community Head'} of {assignLeaderModal.sub.name} • {assignLeaderModal.grp.name}.
                              </p>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Head Information Card (pre-filled and editable once a member is picked) */}
                  {(leaderSource === 'new' || isEditingLeader || assignLeaderForm.userId) && (<>
                  <div style={{ background: '#ffffff', borderRadius: '18px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                    <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: '#1e293b', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <User size={16} style={{ color: '#4f46e5' }} /> Head Information
                    </h4>

                    {/* Profile Photo */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
                      <div style={{ position: 'relative', width: '64px', height: '64px', borderRadius: '16px', overflow: 'hidden', background: '#f1f5f9', border: '1px solid #e2e8f0', flexShrink: 0 }}>
                        {assignLeaderForm.avatar ? (
                          <img src={assignLeaderForm.avatar} alt="Profile preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                            <User size={26} />
                          </div>
                        )}
                      </div>
                      <div>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', background: '#eef2ff', color: '#4338ca', fontSize: '0.78rem', fontWeight: 800, borderRadius: '12px', cursor: 'pointer' }}>
                          <Upload size={13} />
                          {assignLeaderForm.avatar ? 'Change Photo' : 'Upload Photo'}
                          <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" style={{ display: 'none' }} onChange={handleLeaderAvatarSelect} />
                        </label>
                        {assignLeaderForm.avatar && (
                          <button
                            type="button"
                            onClick={() => { setAssignLeaderForm(prev => ({ ...prev, avatar: '' })); setLeaderAvatarFile(null); }}
                            style={{ marginLeft: '8px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 800, color: '#94a3b8' }}
                          >
                            Remove
                          </button>
                        )}
                        <p style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '6px', margin: 0 }}>Optional — JPG, PNG or WEBP, up to 5MB.</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div className="community-form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Rahul Sharma"
                          value={assignLeaderForm.name}
                          onChange={e => setAssignLeaderForm({ ...assignLeaderForm, name: e.target.value })}
                          className="community-input"
                          style={{ padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #e2e8f0', fontSize: '0.88rem' }}
                        />
                      </div>

                      <div className="community-form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Phone Number (Login ID) *
                        </label>
                        <input
                          type="tel"
                          required
                          maxLength="10"
                          placeholder="9876543210"
                          value={assignLeaderForm.phone}
                          onChange={e => {
                            const val = e.target.value.replace(/\D/g, '');
                            setAssignLeaderForm({ 
                              ...assignLeaderForm, 
                              phone: val,
                              loginId: assignLeaderForm.loginId === assignLeaderForm.phone ? val : assignLeaderForm.loginId
                            });
                          }}
                          className="community-input"
                          style={{ padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #e2e8f0', fontSize: '0.88rem' }}
                        />
                      </div>

                      <div className="community-form-group" style={{ gridColumn: 'span 2', marginBottom: 0 }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Email Address (Optional)
                        </label>
                        <input
                          type="email"
                          placeholder="head@community.com"
                          value={assignLeaderForm.email}
                          onChange={e => setAssignLeaderForm({ ...assignLeaderForm, email: e.target.value })}
                          className="community-input"
                          style={{ padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #e2e8f0', fontSize: '0.88rem' }}
                        />
                        <p style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px', margin: 0 }}>Official contact email for notifications and alerts.</p>
                      </div>

                      <div className="community-form-group" style={{ gridColumn: 'span 2', marginBottom: 0 }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Designation (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder={`e.g. Adhyaksh, President — leave blank for "${assignLeaderForm.accountType === 'community_head' ? 'Community Head' : 'Sub-Community Head'}"`}
                          value={assignLeaderForm.designation || ''}
                          onChange={e => setAssignLeaderForm({ ...assignLeaderForm, designation: e.target.value })}
                          className="community-input"
                          style={{ padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #e2e8f0', fontSize: '0.88rem' }}
                        />
                        <p style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px', margin: 0 }}>Shown as their title across the app instead of the default role name.</p>
                      </div>
                    </div>
                  </div>

                  {/* Head Panel Login Credentials Card */}
                  <div style={{ background: '#ffffff', borderRadius: '18px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                    <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: '#4f46e5', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Key size={16} /> Head Panel Login Credentials
                    </h4>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div className="community-form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Login ID *
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '0 12px' }}>
                          <User size={16} style={{ color: '#94a3b8', marginRight: '8px' }} />
                          <input
                            type="text"
                            placeholder="e.g. rahul_head or 9876543210"
                            value={assignLeaderForm.loginId || assignLeaderForm.phone}
                            onChange={e => setAssignLeaderForm({ ...assignLeaderForm, loginId: e.target.value })}
                            style={{ border: 'none', background: 'transparent', outline: 'none', padding: '10px 0', width: '100%', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b' }}
                          />
                        </div>
                        <p style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px', margin: 0 }}>Unique ID used to log in to the Head Panel.</p>
                      </div>

                      <div className="community-form-group" style={{ marginBottom: 0 }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Login Password {assignLeaderForm.userId ? '(leave blank to keep current)' : '*'}
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '12px', padding: '0 12px' }}>
                          <Key size={16} style={{ color: '#94a3b8', marginRight: '8px' }} />
                          <input
                            type={showLeaderPassword ? 'text' : 'password'}
                            required={!assignLeaderForm.userId}
                            placeholder="Min 6 characters (e.g. 123456)"
                            value={assignLeaderForm.password}
                            onChange={e => setAssignLeaderForm({ ...assignLeaderForm, password: e.target.value })}
                            style={{ border: 'none', background: 'transparent', outline: 'none', padding: '10px 0', width: '100%', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', fontFamily: showLeaderPassword ? 'inherit' : 'monospace' }}
                          />
                          <button
                            type="button"
                            onClick={() => setShowLeaderPassword(prev => !prev)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px', display: 'flex', alignItems: 'center' }}
                            title={showLeaderPassword ? 'Hide Password' : 'Show Password'}
                          >
                            {showLeaderPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        <p style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px', margin: 0 }}>
                          {assignLeaderForm.promoteMember
                            ? 'Leave blank and they log in to the Head Panel with their current app password, or set a new one here.'
                            : 'Password for Head Panel authentication.'}
                        </p>
                      </div>
                    </div>
                  </div>
                  </>)}
                </div>
              )}

              {/* ─────────────────────────────────────────────
                  STEP 2: COMMUNITIES & HIERARCHY SCOPE
              ───────────────────────────────────────────── */}
              {leaderStep === 2 && (
                <div style={{ maxWidth: '680px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Primary Scope Highlight Card */}
                  <div style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)', borderRadius: '18px', padding: '20px 24px', color: '#ffffff', boxShadow: '0 8px 24px rgba(79, 70, 229, 0.25)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, background: 'rgba(255,255,255,0.2)', padding: '4px 10px', borderRadius: '20px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Primary Target Scope
                      </span>
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#c7d2fe' }}>
                        Active Context
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                      <div style={{ background: 'rgba(255,255,255,0.12)', padding: '12px 14px', borderRadius: '14px', backdropFilter: 'blur(8px)' }}>
                        <div style={{ fontSize: '0.7rem', color: '#c7d2fe', fontWeight: 700, textTransform: 'uppercase' }}>Main Community</div>
                        <div style={{ fontSize: '0.98rem', fontWeight: 900, marginTop: '2px' }}>{comm.name}</div>
                      </div>

                      <div style={{ background: 'rgba(255,255,255,0.12)', padding: '12px 14px', borderRadius: '14px', backdropFilter: 'blur(8px)' }}>
                        <div style={{ fontSize: '0.7rem', color: '#c7d2fe', fontWeight: 700, textTransform: 'uppercase' }}>Sub-Community</div>
                        <div style={{ fontSize: '0.98rem', fontWeight: 900, marginTop: '2px' }}>{assignLeaderModal.sub.name}</div>
                      </div>

                      <div style={{ background: 'rgba(255,255,255,0.12)', padding: '12px 14px', borderRadius: '14px', backdropFilter: 'blur(8px)' }}>
                        <div style={{ fontSize: '0.7rem', color: '#c7d2fe', fontWeight: 700, textTransform: 'uppercase' }}>Assigned Group</div>
                        <input
                          type="text"
                          value={assignLeaderForm.group}
                          onChange={e => setAssignLeaderForm(prev => ({ ...prev, group: e.target.value }))}
                          placeholder="e.g. Group 2"
                          style={{
                            width: '100%', marginTop: '4px', background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.3)',
                            borderRadius: '8px', padding: '6px 8px', fontSize: '0.98rem', fontWeight: 900, color: '#ffffff', outline: 'none'
                          }}
                        />
                        <div style={{ fontSize: '0.66rem', color: '#c7d2fe', marginTop: '4px' }}>Type a new name to start a new group</div>
                      </div>
                    </div>
                  </div>

                  {/* Additional Sub-Communities Assignment Multi-Select */}
                  <div style={{ background: '#ffffff', borderRadius: '18px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                      <div>
                        <h4 style={{ fontSize: '0.88rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
                          Sub-Communities in {comm.name}
                        </h4>
                        <p style={{ fontSize: '0.74rem', color: '#64748b', margin: '2px 0 0 0' }}>
                          Select all sub-communities this head will manage.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const allIds = displaySubCommunities.map(s => s._id || s.name);
                          const isAllSelected = allIds.every(id => (assignLeaderForm.assignedSubCommunityIds || []).includes(id));
                          setAssignLeaderForm(prev => ({
                            ...prev,
                            assignedSubCommunityIds: isAllSelected ? [assignLeaderModal.sub._id || assignLeaderModal.sub.name] : allIds
                          }));
                        }}
                        style={{ fontSize: '0.75rem', fontWeight: 800, color: '#4f46e5', background: '#eef2ff', border: 'none', padding: '6px 12px', borderRadius: '8px', cursor: 'pointer' }}
                      >
                        {displaySubCommunities.every(s => (assignLeaderForm.assignedSubCommunityIds || []).includes(s._id || s.name)) ? 'Deselect Others' : 'Select All Sub-Communities'}
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      {displaySubCommunities.map(sub => {
                        const subId = sub._id || sub.name;
                        const isPrimary = sub.name === assignLeaderModal.sub.name;
                        const isChecked = isPrimary || (assignLeaderForm.assignedSubCommunityIds || []).includes(subId);

                        return (
                          <label
                            key={subId}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '12px 14px',
                              borderRadius: '14px',
                              border: isChecked ? '2px solid #4f46e5' : '1.5px solid #e2e8f0',
                              background: isChecked ? '#f5f3ff' : '#ffffff',
                              cursor: isPrimary ? 'default' : 'pointer',
                              transition: 'all 0.2s ease'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isPrimary}
                              onChange={(e) => {
                                if (isPrimary) return;
                                const curr = assignLeaderForm.assignedSubCommunityIds || [];
                                if (e.target.checked) {
                                  setAssignLeaderForm(prev => ({ ...prev, assignedSubCommunityIds: [...curr, subId] }));
                                } else {
                                  setAssignLeaderForm(prev => ({ ...prev, assignedSubCommunityIds: curr.filter(id => id !== subId) }));
                                }
                              }}
                              style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                            />
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#1e293b' }}>{sub.name}</span>
                                {isPrimary && (
                                  <span style={{ fontSize: '0.62rem', fontWeight: 800, background: '#4f46e5', color: '#ffffff', padding: '1px 6px', borderRadius: '6px' }}>
                                    PRIMARY
                                  </span>
                                )}
                              </div>
                              <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                {sub.memberCount || 0} Members
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ─────────────────────────────────────────────
                  STEP 3: PERMISSIONS (Full 15-Module Controls)
              ───────────────────────────────────────────── */}
              {leaderStep === 3 && (
                <div style={{ maxWidth: '740px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Module Access Controls Header & Master Toggle */}
                  <div style={{ background: '#ffffff', borderRadius: '16px', padding: '16px 20px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                    <div>
                      <h4 style={{ fontSize: '0.92rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Shield size={18} style={{ color: '#4f46e5' }} /> Head Module Access Controls
                      </h4>
                      <p style={{ fontSize: '0.74rem', color: '#64748b', margin: '3px 0 0 0' }}>
                        Toggle modules ACTIVE to grant full management access, or DISABLED to restrict.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const allActive = FULL_HEAD_MODULES.every(mod => mod.keys.some(k => assignLeaderForm.headPermissions?.[k]));
                        const updated = { ...(assignLeaderForm.headPermissions || DEFAULT_HEAD_PERMISSIONS) };
                        FULL_HEAD_MODULES.forEach(mod => {
                          mod.keys.forEach(k => { updated[k] = !allActive; });
                        });
                        setAssignLeaderForm(prev => ({ ...prev, headPermissions: updated }));
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        border: 'none',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        background: FULL_HEAD_MODULES.every(mod => mod.keys.some(k => assignLeaderForm.headPermissions?.[k])) ? '#ffe4e6' : '#e0e7ff',
                        color: FULL_HEAD_MODULES.every(mod => mod.keys.some(k => assignLeaderForm.headPermissions?.[k])) ? '#e11d48' : '#4338ca'
                      }}
                    >
                      <CheckCircle size={14} />
                      {FULL_HEAD_MODULES.every(mod => mod.keys.some(k => assignLeaderForm.headPermissions?.[k])) ? 'Disable All Modules' : 'Enable All Modules'}
                    </button>
                  </div>

                  {/* Module Switch Cards Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    {FULL_HEAD_MODULES.map(mod => {
                      const ModuleIcon = mod.icon;
                      const isActive = mod.keys.some(k => assignLeaderForm.headPermissions?.[k]);

                      return (
                        <div
                          key={mod.id}
                          onClick={() => {
                            const updated = { ...(assignLeaderForm.headPermissions || DEFAULT_HEAD_PERMISSIONS) };
                            mod.keys.forEach(k => { updated[k] = !isActive; });
                            setAssignLeaderForm(prev => ({ ...prev, headPermissions: updated }));
                          }}
                          style={{
                            padding: '14px 16px',
                            borderRadius: '16px',
                            border: isActive ? '2px solid #4f46e5' : '1.5px solid #e2e8f0',
                            background: isActive ? '#ffffff' : '#f8fafc',
                            boxShadow: isActive ? '0 4px 14px rgba(79, 70, 229, 0.08)' : 'none',
                            opacity: isActive ? 1 : 0.75,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            transition: 'all 0.2s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                            <div 
                              style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '12px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                background: isActive ? '#eef2ff' : '#f1f5f9',
                                color: isActive ? '#4f46e5' : '#94a3b8'
                              }}
                            >
                              <ModuleIcon size={20} />
                            </div>

                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#1e293b' }}>
                                  {mod.title}
                                </span>
                                <span 
                                  style={{
                                    fontSize: '0.62rem',
                                    fontWeight: 800,
                                    padding: '1px 6px',
                                    borderRadius: '10px',
                                    background: isActive ? '#dcfce7' : '#f1f5f9',
                                    color: isActive ? '#15803d' : '#64748b'
                                  }}
                                >
                                  {isActive ? 'ACTIVE' : 'DISABLED'}
                                </span>
                              </div>
                              <p style={{ fontSize: '0.7rem', color: '#64748b', margin: '2px 0 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {mod.description}
                              </p>
                            </div>
                          </div>

                          {/* iOS Style Switch Toggle */}
                          <div 
                            style={{
                              width: '42px',
                              height: '24px',
                              borderRadius: '24px',
                              padding: '2px',
                              flexShrink: 0,
                              marginLeft: '10px',
                              transition: 'background 0.2s ease',
                              background: isActive ? '#4f46e5' : '#cbd5e1',
                              position: 'relative'
                            }}
                          >
                            <div 
                              style={{
                                width: '20px',
                                height: '20px',
                                borderRadius: '50%',
                                background: '#ffffff',
                                boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                                transition: 'transform 0.2s ease',
                                transform: isActive ? 'translateX(18px)' : 'translateX(0px)'
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ─────────────────────────────────────────────
                  STEP 4: REVIEW & CONFIRM
              ───────────────────────────────────────────── */}
              {leaderStep === 4 && (
                <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Hero Summary Card */}
                  <div style={{ background: '#ffffff', borderRadius: '20px', padding: '24px', border: '1px solid #e2e8f0', textAlign: 'center', boxShadow: '0 4px 16px rgba(0,0,0,0.04)' }}>
                    <div 
                      style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: '50%',
                        background: '#eef2ff',
                        color: '#4f46e5',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 12px auto'
                      }}
                    >
                      <User size={32} />
                    </div>

                    <h3 style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                      {assignLeaderForm.name || 'Unnamed Leader'}
                    </h3>
                    <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '4px 0 0 0' }}>
                      {assignLeaderForm.email || 'No email'} • {assignLeaderForm.phone || 'No phone'}
                    </p>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: assignLeaderForm.accountType === 'community_head' ? '#eef2ff' : '#fdf2f8', color: assignLeaderForm.accountType === 'community_head' ? '#4338ca' : '#be185d', padding: '4px 12px', borderRadius: '20px', fontSize: '0.75rem', fontWeight: 800, marginTop: '10px' }}>
                      <Shield size={13} />
                      {assignLeaderForm.accountType === 'community_head' ? 'Community Head' : 'Sub-Community Head'} • Login ID: {assignLeaderForm.loginId || assignLeaderForm.phone}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginTop: '20px', paddingTop: '18px', borderTop: '1px solid #f1f5f9', textAlign: 'left' }}>
                      {/* Assigned Hierarchy */}
                      <div>
                        <h5 style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                          Assigned Scope
                        </h5>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                            🏛️ Community: <strong>{comm.name}</strong>
                          </div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                            🏷️ Sub-Community: <strong>{assignLeaderModal.sub.name}</strong>
                          </div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                            👥 Group: <strong>{assignLeaderModal.grp.name}</strong>
                          </div>
                        </div>
                      </div>

                      {/* Active Modules Badges */}
                      <div>
                        <h5 style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                          Active Modules ({FULL_HEAD_MODULES.filter(m => m.keys.some(k => assignLeaderForm.headPermissions?.[k])).length} of {FULL_HEAD_MODULES.length})
                        </h5>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxHeight: '120px', overflowY: 'auto' }}>
                          {FULL_HEAD_MODULES.filter(m => m.keys.some(k => assignLeaderForm.headPermissions?.[k])).map(m => (
                            <span 
                              key={m.id}
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                background: '#ecfdf5',
                                color: '#047857',
                                border: '1px solid #a7f3d0',
                                padding: '2px 7px',
                                borderRadius: '8px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}
                            >
                              ✓ {m.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid #f1f5f9', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                type="button"
                onClick={() => {
                  if (leaderStep > 1) {
                    setLeaderStep(prev => prev - 1);
                  } else {
                    setAssignLeaderModal(null);
                  }
                }}
                style={{
                  padding: '10px 20px',
                  borderRadius: '12px',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  border: '1.5px solid #e2e8f0',
                  background: '#ffffff',
                  color: '#64748b',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {leaderStep > 1 ? <><ChevronLeft size={16} /> Back</> : 'Cancel'}
              </button>

              {leaderStep < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (leaderStep === 1) {
                      if (leaderSource === 'existing' && !assignLeaderForm.userId) {
                        alert('Please choose a member to appoint');
                        return;
                      }
                      if (!assignLeaderForm.name.trim()) {
                        alert('Please enter Full Name');
                        return;
                      }
                      if (!assignLeaderForm.phone.trim()) {
                        alert('Please enter Phone Number');
                        return;
                      }
                      // Password is only required when creating a brand-new account —
                      // editing an existing leader can leave it blank to keep the current one.
                      if (!assignLeaderForm.userId && !assignLeaderForm.password.trim()) {
                        alert('Please enter a Login Password');
                        return;
                      }
                    }
                    setLeaderStep(prev => Math.min(4, prev + 1));
                  }}
                  style={{
                    padding: '10px 24px',
                    borderRadius: '12px',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)'
                  }}
                >
                  Continue <ChevronRight size={16} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAssignLeaderSubmit}
                  disabled={submittingLeader}
                  style={{
                    padding: '10px 24px',
                    borderRadius: '12px',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    cursor: submittingLeader ? 'not-allowed' : 'pointer',
                    opacity: submittingLeader ? 0.7 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)'
                  }}
                >
                  {submittingLeader
                    ? (isEditingLeader ? 'Saving Changes...' : 'Appointing Leader...')
                    : (isEditingLeader ? '✓ Save Changes' : '✓ Appoint & Grant Powers')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
          MODAL: Group Detail — everyone in it, rename, and Home page visibility
      ───────────────────────────────────────────── */}
      {groupDetailModal && (() => {
        const gdHeads = groupDetailModal.grp.leaderList?.filter(l => l.accountType === 'community_head') || [];
        const gdSubHeads = groupDetailModal.grp.leaderList?.filter(l => l.accountType !== 'community_head') || [];
        const isVisible = groupDetailModal.grp.isVisibleOnHome !== false;
        return (
          <div className="community-modal-overlay" onClick={() => setGroupDetailModal(null)}>
            <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '640px' }}>
              <div className="community-modal-header">
                <div style={{ flex: 1 }}>
                  {editingGroupName ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        autoFocus
                        type="text"
                        value={groupNameDraft}
                        onChange={e => setGroupNameDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleSaveGroupRename(); if (e.key === 'Escape') setEditingGroupName(false); }}
                        className="community-input"
                        style={{ padding: '4px 10px', fontSize: '1.05rem', fontWeight: 800, width: '220px' }}
                      />
                      <button type="button" disabled={savingGroupMeta} onClick={handleSaveGroupRename} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#16a34a', fontWeight: 800 }}>✓</button>
                      <button type="button" onClick={() => setEditingGroupName(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontWeight: 800 }}>✕</button>
                    </div>
                  ) : (
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      👥 {groupDetailModal.grp.name}
                      <button
                        type="button"
                        title="Rename Group"
                        onClick={() => { setGroupNameDraft(groupDetailModal.grp.name); setEditingGroupName(true); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem', color: '#4f46e5' }}
                      >
                        ✏️
                      </button>
                    </h3>
                  )}
                  <p className="text-xs text-slate-500 mt-0.5">{groupDetailModal.sub.name} • {gdHeads.length} Community Head(s) • {gdSubHeads.length} Sub-Community Head(s)</p>
                </div>
                <button type="button" className="community-modal-close" onClick={() => setGroupDetailModal(null)}>✕</button>
              </div>

              <div className="community-modal-body" style={{ maxHeight: '55vh', overflowY: 'auto' }}>
                {/* Home Page Visibility Toggle */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '14px', padding: '14px 16px', marginBottom: '16px'
                }}>
                  <div>
                    <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 800, color: '#1e293b' }}>Show this group on the Home page?</p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#64748b' }}>Members will {isVisible ? '' : 'not '}see this Community Head and their team on the leadership directory.</p>
                  </div>
                  <div style={{ display: 'flex', background: '#e2e8f0', padding: '3px', borderRadius: '10px', gap: '2px', flexShrink: 0 }}>
                    <button
                      type="button"
                      disabled={savingGroupMeta}
                      onClick={() => handleToggleGroupVisibility(true)}
                      style={{
                        padding: '6px 14px', borderRadius: '8px', border: 'none', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer',
                        background: isVisible ? '#16a34a' : 'transparent', color: isVisible ? '#fff' : '#475569'
                      }}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      disabled={savingGroupMeta}
                      onClick={() => handleToggleGroupVisibility(false)}
                      style={{
                        padding: '6px 14px', borderRadius: '8px', border: 'none', fontSize: '0.76rem', fontWeight: 800, cursor: 'pointer',
                        background: !isVisible ? '#dc2626' : 'transparent', color: !isVisible ? '#fff' : '#475569'
                      }}
                    >
                      No
                    </button>
                  </div>
                </div>

                {/* Community Head(s) */}
                <p style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 8px' }}>Community Head</p>
                {gdHeads.length === 0 ? (
                  <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: '0 0 16px' }}>No Community Head appointed in this group yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                    {gdHeads.map((leader, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#eef2ff', border: '1.5px solid #c7d2fe', borderRadius: '12px' }}>
                        <div>
                          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem', color: '#1e293b' }}>{leader.name}</p>
                          <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>📞 {leader.phone}</p>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" title="Edit" onClick={() => { setGroupDetailModal(null); openEditLeaderModal(leader, groupDetailModal.sub, 'community_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#fff', color: '#4f46e5', cursor: 'pointer' }}>✏️</button>
                          <button type="button" title="Delete" onClick={() => { setGroupDetailModal(null); handleDeleteLeader(leader, 'community_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fff1f2', color: '#dc2626', cursor: 'pointer' }}>🗑️</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Sub-Community Head(s) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 0 8px' }}>
                  <p style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', margin: 0 }}>Sub-Community Heads</p>
                  <button
                    type="button"
                    onClick={() => { setGroupDetailModal(null); openLeaderModal(groupDetailModal.sub, groupDetailModal.grp, 'sub_community_head'); }}
                    style={{ fontSize: '0.72rem', fontWeight: 800, color: '#4f46e5', background: '#eef2ff', border: '1px solid #c7d2fe', padding: '3px 10px', borderRadius: '8px', cursor: 'pointer' }}
                  >
                    + Add
                  </button>
                </div>
                {gdSubHeads.length === 0 ? (
                  <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>No Sub-Community Heads in this group yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {gdSubHeads.map((leader, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '12px' }}>
                        <div>
                          <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#1e293b' }}>{leader.name}</p>
                          <p style={{ margin: 0, fontSize: '0.76rem', color: '#64748b' }}>📞 {leader.phone}</p>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" title="Edit" onClick={() => { setGroupDetailModal(null); openEditLeaderModal(leader, groupDetailModal.sub, 'sub_community_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#fff', color: '#4f46e5', cursor: 'pointer' }}>✏️</button>
                          <button type="button" title="Delete" onClick={() => { setGroupDetailModal(null); handleDeleteLeader(leader, 'sub_community_head'); }} style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fff1f2', color: '#dc2626', cursor: 'pointer' }}>🗑️</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="community-modal-actions">
                <button type="button" className="community-btn-primary" onClick={() => setGroupDetailModal(null)}>Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ─────────────────────────────────────────────
          MODAL: View Group Assigned Leaders & Powers
      ───────────────────────────────────────────── */}
      {viewLeadersModal && (
        <div className="community-modal-overlay" onClick={() => setViewLeadersModal(null)}>
          <div className="community-modal community-modal-wide" onClick={e => e.stopPropagation()} style={{ maxWidth: '620px' }}>
            <div className="community-modal-header">
              <div>
                <h3>👥 {viewLeadersModal.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing assigned leaders in {viewLeadersModal.subName} • {viewLeadersModal.groupName}
                </p>
              </div>
              <button type="button" className="community-modal-close" onClick={() => setViewLeadersModal(null)}>✕</button>
            </div>

            <div className="community-modal-body" style={{ maxHeight: '420px', overflowY: 'auto' }}>
              {(!viewLeadersModal.leaders || viewLeadersModal.leaders.length === 0) ? (
                <div style={{ textAlign: 'center', padding: '30px 20px', color: '#64748b' }}>
                  <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>👤</div>
                  <h4 style={{ margin: '0 0 6px', color: '#1e293b' }}>No Leader Profiles Found in Cache</h4>
                  <p style={{ fontSize: '0.85rem', margin: 0 }}>
                    Click the <strong>+</strong> button to appoint new leaders with login passwords and permissions.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {viewLeadersModal.leaders.map((leader, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        background: '#f8fafc',
                        border: '1.5px solid #e2e8f0',
                        borderRadius: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '10px',
                            background: '#e0e7ff',
                            color: '#4338ca',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800
                          }}
                        >
                          {(leader.name || 'L').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#1e293b' }}>
                            {leader.name}
                          </h4>
                          <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                            📞 {leader.phone} {leader.email ? `• ✉️ ${leader.email}` : ''}
                          </p>
                          {leader.plainPassword && (
                            <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#4f46e5', fontWeight: 600 }}>
                              🔑 Login Password: <span style={{ fontFamily: 'monospace', background: '#eef2ff', padding: '1px 6px', borderRadius: '4px' }}>{leader.plainPassword}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '3px 10px', borderRadius: '12px', background: '#dcfce7', color: '#15803d' }}>
                          ● ACTIVE
                        </span>
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => openEditLeaderModal(leader, viewLeadersModal.sub, viewLeadersModal.type)}
                          style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#4f46e5', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => handleDeleteLeader(leader, viewLeadersModal.type)}
                          style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fff1f2', color: '#dc2626', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="community-modal-actions">
              <button type="button" className="community-btn-primary" onClick={() => setViewLeadersModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Sub-Community Modal */}
      {showAddLocationModal && (
        <div className="community-modal-overlay" onClick={() => setShowAddLocationModal(false)}>
          <div className="community-modal" onClick={e => e.stopPropagation()}>
            <div className="community-modal-header">
              <h3>🏷️ Add New Sub-Community / Gotra</h3>
              <button type="button" className="community-modal-close" onClick={() => setShowAddLocationModal(false)}>✕</button>
            </div>
            <form onSubmit={handleAddLocationOrSub}>
              <div className="community-modal-body">
                <div className="community-form-group">
                  <label>Sub-Community / Gotra Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Rathore, Chauhan, Sisodiya, Parmar..."
                    value={newLocationName}
                    onChange={e => setNewLocationName(e.target.value)}
                    className="community-input"
                    autoFocus
                  />
                  <small className="community-hint">Enter gotra or sub-community name under {comm.name}.</small>
                </div>
              </div>
              <div className="community-modal-actions">
                <button type="button" className="community-btn-secondary" onClick={() => setShowAddLocationModal(false)}>Cancel</button>
                <button type="submit" className="community-btn-primary" disabled={addingLocation || !newLocationName.trim()}>
                  {addingLocation ? 'Adding...' : '✓ Add Sub-Community'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Group Modal */}
      {showAddGroupModal && (
        <div className="community-modal-overlay" onClick={() => setShowAddGroupModal(null)}>
          <div className="community-modal" onClick={e => e.stopPropagation()}>
            <div className="community-modal-header">
              <h3>👥 Add Group to {showAddGroupModal.name}</h3>
              <button type="button" className="community-modal-close" onClick={() => setShowAddGroupModal(null)}>✕</button>
            </div>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!newGroupName.trim()) return;
              // A group only really exists once it has a real Community Head, so
              // "Add Group" goes straight into appointing that group's first Head —
              // this used to just add a fake, unsaved card that vanished on refresh.
              const sub = showAddGroupModal;
              const groupName = newGroupName.trim();
              setNewGroupName('');
              setShowAddGroupModal(null);
              openLeaderModal(sub, { id: `new-${Date.now()}`, name: groupName }, 'community_head');
            }}>
              <div className="community-modal-body">
                <div className="community-form-group">
                  <label>Group Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Group 2, Ward 10, Youth Team..."
                    value={newGroupName}
                    onChange={e => setNewGroupName(e.target.value)}
                    className="community-input"
                    autoFocus
                  />
                  <small className="community-hint">You'll appoint this group's Community Head next — the group is created the moment they're saved.</small>
                </div>
              </div>
              <div className="community-modal-actions">
                <button type="button" className="community-btn-secondary" onClick={() => setShowAddGroupModal(null)}>Cancel</button>
                <button type="submit" className="community-btn-primary" disabled={!newGroupName.trim()}>
                  Continue → Appoint Head
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {moduleSubTarget && <SubCommunityModuleSettingsPanel community={data.community} subCommunity={moduleSubTarget} onClose={() => setModuleSubTarget(null)} onUpdated={async () => { await fetchDetails(); if (onRefreshCommunities) await onRefreshCommunities(); }} />}
    </div>
  );
};

// ─────────────────────────────────────────────
// CommunitiesPage — Main Page
// ─────────────────────────────────────────────
const CommunitiesPage = () => {
  const [communities, setCommunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [moduleTarget, setModuleTarget] = useState(null);
  const [selectedCommunity, setSelectedCommunity] = useState(null); // Active Community for Image 2 view
  const [search, setSearch] = useState('');

  const fetchCommunities = async () => {
    setLoading(true);
    try {
      const res = await getAllCommunities();
      setCommunities(res.data || []);
      // If a community is selected, update it with newest data
      if (selectedCommunity) {
        const found = (res.data || []).find(c => c._id === selectedCommunity._id);
        if (found) setSelectedCommunity(found);
      }
    } catch (err) {
      setError('Failed to load communities. Is backend connected?');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCommunities();
  }, []);

  const handleToggleStatus = async (community) => {
    const isActive = community.isActive !== false && community.status !== 'Inactive';
    const action = isActive ? 'deactivate' : 'activate';
    if (!window.confirm(`Are you sure you want to ${action} "${community.name}"?`)) return;
    try {
      await toggleCommunityStatus(community._id);
      fetchCommunities();
    } catch (err) {
      alert(err.response?.data?.message || `${action.toUpperCase()} failed`);
    }
  };

  const handleDelete = async (community) => {
    if (!(await confirmCommunityDeletion(community._id, community.name))) return;
    try {
      const res = await deleteCommunity(community._id);
      if (res?.message) alert(res.message);
      if (selectedCommunity?._id === community._id) {
        setSelectedCommunity(null);
      }
      fetchCommunities();
    } catch (err) {
      alert(err.response?.data?.message || 'Deletion failed');
    }
  };

  const filtered = communities.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.city && c.city.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <>
      <style>{COMMUNITIES_PAGE_STYLES}</style>

      <div className="communities-page">
        {/* If a community is selected, render Location-Wise Sub-Communities view (Image 2) */}
        {selectedCommunity ? (
          <SubCommunityLocationView
            community={selectedCommunity}
            onBack={() => setSelectedCommunity(null)}
            onEditCommunity={setEditTarget}
            onRefreshCommunities={fetchCommunities}
          />
        ) : (
          /* Otherwise render Main Communities list (Image 1) */
          <>
            {/* Top Navigation Tabs Header */}
            {!loading && communities.length > 0 && (
              <div className="comm-top-tabs-scroll">
                <button
                  type="button"
                  onClick={() => setSelectedCommunity(null)}
                  className={`comm-top-tab-btn ${!selectedCommunity ? 'tab-active-main' : ''}`}
                >
                  🏛️ All Main Communities ({communities.length})
                </button>
                {communities.map(comm => (
                  <button
                    key={comm._id}
                    type="button"
                    onClick={() => setSelectedCommunity(comm)}
                    className="comm-top-tab-btn"
                  >
                    <span>{comm.name}</span>
                    <span className="tab-pill-purple">
                      👥 {comm.memberCount || comm.totalUsers || 0}
                    </span>
                    {comm.subCommunities && comm.subCommunities.length > 0 && (
                      <span className="tab-pill-amber">
                        🏷️ {comm.subCommunities.length}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Communities new members asked for under "Other" (admin creates / merges / dismisses) */}
            <CommunityRequestsPanel communities={communities} onChanged={fetchCommunities} />

            {/* Header / Create Community Action */}
            <div className="communities-header">
              <div>
                <h1 className="communities-title">🏛️ Community Management</h1>
                <p className="communities-subtitle">
                  Centralized platform for creating communities, managing gotras &amp; location hierarchies, configuring module toggles, and assigning leadership.
                </p>
              </div>
              <button className="community-btn-primary communities-create-btn" onClick={() => setShowCreate(true)}>
                + New Community
              </button>
            </div>

            {/* Search */}
            <div className="communities-search-bar">
              <input
                type="text"
                placeholder="🔍 Search by community name or city..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="communities-search-input"
              />
            </div>

            {/* Communities Grid */}
            {loading ? (
              <div className="communities-loading">
                <div className="communities-spinner" />
                <p>Loading communities...</p>
              </div>
            ) : error ? (
              <div className="communities-error">
                <p>⚠️ {error}</p>
                <button className="community-btn-secondary" onClick={fetchCommunities}>Retry</button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="communities-empty">
                <p>🏛️ No communities found</p>
                <button className="community-btn-primary" onClick={() => setShowCreate(true)}>
                  Create First Community
                </button>
              </div>
            ) : (
              <div className="comm-cards-masonry-grid">
                {filtered.map(community => (
                  <CommunityCard
                    key={community._id}
                    community={community}
                    onEdit={setEditTarget}
                    onModules={setModuleTarget}
                    onToggleStatus={handleToggleStatus}
                    onDelete={handleDelete}
                    onViewSubCommunities={setSelectedCommunity}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      {showCreate && (
        <CreateCommunityModal
          onClose={() => setShowCreate(false)}
          onCreated={fetchCommunities}
        />
      )}
      {editTarget && (
        <EditCommunityModal
          community={editTarget}
          onClose={() => setEditTarget(null)}
          onUpdated={fetchCommunities}
        />
      )}
      {moduleTarget && (
        <ModuleSettingsPanel
          community={moduleTarget}
          onClose={() => setModuleTarget(null)}
          onUpdated={fetchCommunities}
        />
      )}
    </>
  );
};

// ─────────────────────────────────────────────
// Scoped CSS Styles matching Image 1 & Image 2
// ─────────────────────────────────────────────
const COMMUNITIES_PAGE_STYLES = `
  .communities-page {
    padding: 24px;
    max-width: 1320px;
    margin: 0 auto;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    color: #1e293b;
  }
  
  .communities-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
    flex-wrap: wrap;
    gap: 16px;
  }
  .communities-title {
    font-size: 1.6rem;
    font-weight: 800;
    color: #0f172a;
    margin: 0;
  }
  .communities-subtitle {
    color: #64748b;
    margin: 4px 0 0;
    font-size: 0.88rem;
  }
  
  /* Top Navigation Tabs */
  .comm-top-tabs-scroll {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 12px;
    margin-bottom: 20px;
    scrollbar-width: thin;
  }
  .comm-top-tab-btn {
    padding: 8px 16px;
    border-radius: 12px;
    font-size: 0.82rem;
    font-weight: 700;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 8px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    color: #475569;
    white-space: nowrap;
    transition: all 0.15s ease;
  }
  .comm-top-tab-btn:hover {
    background: #f8fafc;
    border-color: #cbd5e1;
  }
  .comm-top-tab-btn.tab-active-main {
    border: 1.5px solid #4f46e5;
    background: #4f46e5;
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
  }
  .tab-pill-purple {
    font-size: 0.7rem;
    padding: 2px 7px;
    border-radius: 10px;
    background: #ede9fe;
    color: #6d28d9;
    font-weight: 700;
  }
  .tab-pill-amber {
    font-size: 0.7rem;
    padding: 2px 7px;
    border-radius: 10px;
    background: #fef3c7;
    color: #92400e;
    font-weight: 700;
  }

  .communities-search-bar {
    margin-bottom: 22px;
  }
  .communities-search-input {
    width: 100%;
    padding: 12px 18px;
    border: 1.5px solid #e2e8f0;
    border-radius: 12px;
    font-size: 0.92rem;
    outline: none;
    transition: all 0.2s;
    box-sizing: border-box;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(0,0,0,0.02);
  }
  .communities-search-input:focus {
    border-color: #3b82f6;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12);
  }

  /* Masonry / Grid for Main Community Cards (Image 1) */
  .comm-cards-masonry-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
    gap: 24px;
  }

  /* ─────────────────────────────────────────────
     IMAGE 1: MAIN COMMUNITY CARD
     ───────────────────────────────────────────── */
  .comm-main-card {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 20px;
    padding: 22px;
    position: relative;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
    transition: transform 0.2s ease, box-shadow 0.2s ease;
    display: flex;
    flex-direction: column;
  }
  .comm-main-card:hover {
    transform: translateY(-3px);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.08);
  }
  .comm-card-inactive {
    opacity: 0.65;
  }

  /* Status Pill Badge (Top Right) */
  .comm-status-pill {
    position: absolute;
    top: 20px;
    right: 20px;
    font-size: 0.72rem;
    font-weight: 800;
    padding: 4px 12px;
    border-radius: 20px;
    letter-spacing: 0.05em;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    text-transform: uppercase;
  }
  .comm-pill-active {
    background: #dcfce7;
    color: #15803d;
  }
  .comm-pill-inactive {
    background: #fee2e2;
    color: #b91c1c;
  }
  .comm-pill-bullet {
    font-size: 0.65rem;
  }

  /* Card Header: Avatar + Title */
  .comm-header-clickable {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 18px;
    padding-right: 80px;
  }
  .comm-avatar-box {
    width: 54px;
    height: 54px;
    border-radius: 14px;
    background: linear-gradient(135deg, #2563eb, #3b82f6);
    color: #ffffff;
    font-size: 1.55rem;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-shadow: 0 4px 10px rgba(37, 99, 235, 0.25);
    overflow: hidden;
  }
  .comm-avatar-box img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .comm-header-text {
    min-width: 0;
  }
  .comm-title-name {
    font-size: 1.35rem;
    font-weight: 800;
    color: #0f172a;
    margin: 0;
    line-height: 1.2;
  }
  .comm-title-slug {
    font-size: 0.82rem;
    color: #64748b;
    margin: 2px 0 0;
    font-weight: 500;
  }
  .comm-created-date {
    font-size: 0.78rem;
    color: #64748b;
    margin: 4px 0 0;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .comm-cal-emoji {
    font-size: 0.85rem;
  }

  /* 6-box Stats Grid (2 rows x 3 columns) */
  .comm-six-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-bottom: 18px;
  }
  .comm-stat-cell {
    border-radius: 12px;
    padding: 12px 6px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    cursor: pointer;
    user-select: none;
    position: relative;
  }
  .comm-stat-cell:hover {
    transform: translateY(-3px) scale(1.03);
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.08);
  }
  .comm-stat-cell:active {
    transform: translateY(-1px) scale(1.01);
  }

  /* Box Pastel Colors */
  .bg-lavender { background: #f0f2fe; border: 1px solid #e0e7ff; }
  .bg-amber    { background: #fef8e7; border: 1px solid #fef3c7; }
  .bg-mint     { background: #f0fdf4; border: 1px solid #dcfce7; }
  .bg-sky      { background: #f0f9ff; border: 1px solid #e0f2fe; }
  .bg-rose     { background: #fef2f2; border: 1px solid #fee2e2; }
  .bg-violet   { background: #faf5ff; border: 1px solid #f3e8ff; }

  /* Icon Colors */
  .text-indigo  { color: #4f46e5; }
  .text-amber   { color: #d97706; }
  .text-emerald { color: #059669; }
  .text-sky     { color: #0284c7; }
  .text-rose    { color: #e11d48; }
  .text-violet  { color: #7c3aed; }

  .comm-stat-icon {
    font-size: 1.15rem;
    margin-bottom: 2px;
  }
  .comm-stat-num {
    font-size: 1.35rem;
    font-weight: 800;
    color: #0f172a;
    line-height: 1.1;
  }
  .comm-stat-desc {
    font-size: 0.68rem;
    font-weight: 600;
    color: #334155;
    margin-top: 4px;
    line-height: 1.15;
  }

  /* Modules Section */
  .comm-modules-divider {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 10px;
  }
  .comm-modules-tag {
    font-size: 0.74rem;
    font-weight: 800;
    color: #64748b;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .comm-modules-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 18px;
  }
  .comm-mod-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    padding: 4px 10px;
    border-radius: 20px;
    font-size: 0.75rem;
    font-weight: 600;
    color: #334155;
  }
  .comm-mod-more {
    background: #f1f5f9;
    color: #64748b;
    font-weight: 700;
  }

  /* Action Buttons */
  .comm-card-action-grid {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: auto;
  }
  .comm-btn-pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .comm-btn-card {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 9px 12px;
    border-radius: 10px;
    background: #ffffff;
    border: 1.5px solid #e2e8f0;
    font-size: 0.82rem;
    font-weight: 700;
    color: #1e293b;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .comm-btn-card:hover {
    background: #f8fafc;
    border-color: #cbd5e1;
  }
  .comm-btn-delete {
    border-color: #fee2e2;
    color: #dc2626;
  }
  .comm-btn-delete:hover {
    background: #fef2f2;
    border-color: #fca5a5;
    color: #b91c1c;
  }
  .comm-btn-subcommunities {
    width: 100%;
    margin-top: 4px;
    border-color: #e2e8f0;
    background: #ffffff;
    font-weight: 800;
  }
  .comm-btn-subcommunities:hover {
    background: #f8fafc;
    border-color: #cbd5e1;
  }
  .comm-icon-tag {
    font-size: 0.95rem;
  }

  /* ─────────────────────────────────────────────
     IMAGE 2: SUB-COMMUNITIES / LOCATION VIEW
     ───────────────────────────────────────────── */
  .subcomm-view-container {
    animation: fadeIn 0.2s ease;
  }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

  .subcomm-top-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
    flex-wrap: wrap;
    gap: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #f1f5f9;
  }
  .subcomm-left-header {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .subcomm-back-btn {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    border: 1.5px solid #e2e8f0;
    background: #ffffff;
    font-size: 1.1rem;
    font-weight: 800;
    color: #334155;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.15s;
  }
  .subcomm-back-btn:hover {
    background: #f1f5f9;
    border-color: #cbd5e1;
    color: #0f172a;
  }
  .subcomm-avatar-square {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    background: linear-gradient(135deg, #1e3a8a, #2563eb);
    color: #ffffff;
    font-size: 1.4rem;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .subcomm-avatar-square img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .subcomm-main-title {
    font-size: 1.45rem;
    font-weight: 800;
    color: #0f172a;
    margin: 0;
    line-height: 1.2;
  }
  .subcomm-breadcrumb {
    font-size: 0.78rem;
    color: #64748b;
    margin: 2px 0 0;
    font-weight: 500;
  }
  .subcomm-right-meta {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .subcomm-created-badge {
    font-size: 0.78rem;
    color: #64748b;
    font-weight: 600;
  }

  /* Top Summary Stats Strip */
  .subcomm-stats-strip {
    display: grid;
    grid-template-columns: repeat(5, 1fr) auto;
    gap: 12px;
    margin-bottom: 24px;
  }
  @media (max-width: 1024px) {
    .subcomm-stats-strip {
      grid-template-columns: repeat(3, 1fr);
    }
  }
  @media (max-width: 640px) {
    .subcomm-stats-strip {
      grid-template-columns: 1fr 1fr;
    }
  }

  .strip-stat-box {
    border-radius: 12px;
    padding: 14px 12px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }
  .strip-stat-btn {
    font: inherit;
    color: inherit;
    cursor: pointer;
    width: 100%;
    transition: transform 0.15s ease, box-shadow 0.15s ease;
  }
  .strip-stat-btn:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(15, 23, 42, 0.08); }
  .strip-stat-btn:focus-visible { outline: 2px solid #4f46e5; outline-offset: 2px; }
  .bg-lavender-strip { background: #f5f3ff; border: 1px solid #ede9fe; }
  .bg-amber-strip    { background: #fffbeb; border: 1px solid #fef3c7; }
  .bg-sky-strip      { background: #f0f9ff; border: 1px solid #e0f2fe; }
  .bg-rose-strip     { background: #fef2f2; border: 1px solid #fee2e2; }
  .bg-mint-strip     { background: #f0fdf4; border: 1px solid #dcfce7; }

  .strip-stat-icon {
    font-size: 1.15rem;
    margin-bottom: 2px;
  }
  .strip-stat-num {
    font-size: 1.35rem;
    font-weight: 800;
    color: #0f172a;
    line-height: 1.1;
  }
  .strip-stat-label {
    font-size: 0.7rem;
    font-weight: 600;
    color: #475569;
    margin-top: 4px;
    white-space: nowrap;
  }

  .strip-action-box {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .subcomm-btn-add-primary {
    background: #2563eb;
    color: #ffffff;
    border: none;
    border-radius: 12px;
    padding: 0 20px;
    height: 100%;
    min-height: 50px;
    font-size: 0.88rem;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s;
    box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);
  }
  .subcomm-btn-add-primary:hover {
    background: #1d4ed8;
  }

  /* Sub-Communities 2-Column Cards Grid */
  .subcomm-cards-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 20px;
    margin-bottom: 24px;
  }
  @media (max-width: 900px) {
    .subcomm-cards-grid {
      grid-template-columns: 1fr;
    }
  }

  .subcomm-item-card {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 16px;
    padding: 18px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.03);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .subcomm-card-inactive {
    opacity: 0.65;
  }

  .subcomm-card-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .subcomm-card-title {
    font-size: 1.2rem;
    font-weight: 800;
    color: #0f172a;
    margin: 0;
  }
  .subcomm-card-subtitle {
    font-size: 0.78rem;
    color: #64748b;
    margin: 3px 0 0;
  }
  .subcomm-card-header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .subcomm-btn-add-group {
    background: #2563eb;
    color: #ffffff;
    border: none;
    border-radius: 8px;
    padding: 5px 12px;
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.15s;
  }
  .subcomm-btn-add-group:hover {
    background: #1d4ed8;
  }

  /* Group Columns Matrix (4 columns) */
  .subcomm-groups-columns {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    background: #f8fafc;
    border: 1px solid #f1f5f9;
    border-radius: 12px;
    padding: 10px;
  }
  @media (max-width: 600px) {
    .subcomm-groups-columns {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  .subcomm-group-col {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .grp-col-header {
    font-size: 0.72rem;
    font-weight: 800;
    text-align: center;
    padding: 5px 4px;
    border-bottom: 1px solid rgba(0,0,0,0.05);
  }
  .grp-header-blue   { background: #e0f2fe; color: #0369a1; }
  .grp-header-pink   { background: #fce7f3; color: #be185d; }
  .grp-header-green  { background: #dcfce7; color: #15803d; }
  .grp-header-yellow { background: #fef3c7; color: #b45309; }

  .grp-row {
    padding: 6px 4px;
    text-align: center;
    border-bottom: 1px solid #f1f5f9;
  }
  .grp-row:last-child {
    border-bottom: none;
  }
  .grp-count-line {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .grp-number {
    font-size: 0.92rem;
    font-weight: 800;
    color: #0f172a;
  }
  .grp-icon-blue { color: #0284c7; font-size: 0.82rem; }
  .grp-icon-red  { color: #e11d48; font-size: 0.82rem; }
  .grp-plus-btn {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #e0f2fe;
    color: #0284c7;
    border: none;
    font-size: 0.75rem;
    font-weight: 800;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
  }
  .grp-plus-btn:hover {
    background: #bae6fd;
  }
  .grp-label-small {
    font-size: 0.62rem;
    color: #475569;
    margin-top: 1px;
    line-height: 1.1;
  }

  /* Total Users Strip in Card */
  .subcomm-users-strip {
    background: #f0fdf4;
    border: 1px solid #dcfce7;
    border-radius: 10px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: 0.82rem;
    color: #15803d;
    font-weight: 700;
  }
  .users-icon { font-size: 1rem; }
  .users-count-bold { font-size: 1.05rem; font-weight: 800; }
  .users-label { font-size: 0.78rem; font-weight: 700; }

  /* Sub-Community Card Actions */
  .subcomm-card-action-bar {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }
  .subcomm-act-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 7px 8px;
    border-radius: 8px;
    background: #ffffff;
    border: 1.5px solid #e2e8f0;
    font-size: 0.78rem;
    font-weight: 700;
    color: #1e293b;
    cursor: pointer;
    transition: all 0.15s;
  }
  .subcomm-act-btn:hover {
    background: #f8fafc;
    border-color: #cbd5e1;
  }
  .subcomm-act-delete {
    border-color: #fee2e2;
    color: #dc2626;
  }
  .subcomm-act-delete:hover {
    background: #fef2f2;
    border-color: #fca5a5;
    color: #b91c1c;
  }

  /* Sub-Community Title Clickable */
  .subcomm-card-title-clickable {
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .subcomm-card-title-clickable:hover .subcomm-card-title {
    color: #2563eb;
  }

  /* Location Card Heritage Monument Badges */
  .location-header-left {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .location-monument-badge {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
    flex-shrink: 0;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  }
  .bg-gold-monument       { background: linear-gradient(135deg, #fef3c7, #fde68a); border: 1.5px solid #fcd34d; }
  .bg-amber-monument      { background: linear-gradient(135deg, #fffbeb, #fef3c7); border: 1.5px solid #fde68a; }
  .bg-orange-monument     { background: linear-gradient(135deg, #ffedd5, #fed7aa); border: 1.5px solid #fdba74; }
  .bg-terracotta-monument { background: linear-gradient(135deg, #fee2e2, #fecaca); border: 1.5px solid #fca5a5; }
  .monument-svg {
    width: 32px;
    height: 32px;
  }

  /* Large Bottom Add Location Button */
  .subcomm-bottom-add-bar {
    margin-top: 10px;
  }
  .subcomm-btn-bottom-add {
    width: 100%;
    padding: 14px 20px;
    background: #f0f7ff;
    border: 1.5px dashed #93c5fd;
    border-radius: 14px;
    color: #1d4ed8;
    font-size: 0.95rem;
    font-weight: 800;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transition: all 0.15s;
  }
  .subcomm-btn-bottom-add:hover {
    background: #e0f0fe;
    border-color: #60a5fa;
  }
  .plus-symbol {
    font-size: 1.2rem;
    line-height: 1;
  }

  /* Modal Base Styles */
  .community-modal-overlay {
    position: fixed; inset: 0; background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(8px);
    display: flex; align-items: center; justify-content: center; z-index: 9999; padding: 20px;
    overflow-y: auto;
  }
  .community-modal {
    background: #fff; border-radius: 20px; width: 100%; max-width: 500px;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); animation: modalSlideIn 0.25s ease;
    display: flex; flex-direction: column; max-height: 88vh; overflow: hidden;
  }
  .community-modal-wide { max-width: 820px; }
  @keyframes modalSlideIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
  .community-modal-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 18px 24px; border-bottom: 1px solid #f1f5f9; flex-shrink: 0; background: #ffffff;
  }
  .community-modal-header h3 { font-size: 1.15rem; font-weight: 700; color: #1e1b4b; margin: 0; display: flex; align-items: center; gap: 8px; }
  .community-modal-close {
    background: none; border: none; font-size: 1.1rem; cursor: pointer; color: #94a3b8;
    width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    transition: all 0.15s;
  }
  .community-modal-close:hover { background: #f1f5f9; color: #334155; }
  .community-modal-body {
    padding: 20px 24px; overflow-y: auto; flex: 1; min-height: 0;
  }
  .community-form-grid-2 {
    display: grid; grid-template-columns: 1fr 1fr; gap: 16px;
  }
  @media (max-width: 768px) {
    .community-form-grid-2 { grid-template-columns: 1fr; }
    .community-modal-wide { max-width: 100%; }
    .community-modal { max-height: 94vh; }
  }
  .community-form-group { margin-bottom: 14px; }
  .community-form-group label { display: block; font-size: 0.82rem; font-weight: 600; color: #334155; margin-bottom: 5px; }
  .community-input, .community-textarea {
    width: 100%; padding: 9px 12px; border: 1.5px solid #e2e8f0; border-radius: 10px;
    font-size: 0.88rem; outline: none; transition: border-color 0.2s, box-shadow 0.2s; box-sizing: border-box;
    font-family: inherit; color: #1e293b; background: #ffffff;
  }
  .community-input:focus, .community-textarea:focus { border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1); }
  .community-hint { font-size: 0.73rem; color: #94a3b8; margin-top: 4px; display: block; }
  .community-form-error { color: #ef4444; font-size: 0.82rem; margin: 0; }
  .community-modal-actions {
    display: flex; gap: 10px; justify-content: space-between; align-items: center;
    padding: 14px 24px; border-top: 1px solid #f1f5f9; background: #f8fafc; flex-shrink: 0;
  }

  .community-module-grid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px;
  }
  .community-module-toggle {
    display: flex; align-items: center; gap: 8px; padding: 12px;
    border: 1.5px solid #e5e7eb; border-radius: 10px; cursor: pointer;
    transition: all 0.15s; user-select: none;
    width: 100%; text-align: left; font: inherit; color: inherit; background: #fff;
  }
  .community-module-toggle:disabled { cursor: wait; }
  .community-module-toggle.locked { cursor: not-allowed; opacity: 0.55; }
  .community-module-toggle.active { border-color: #667eea; background: #eef2ff; }
  .community-module-toggle.inactive { opacity: 0.6; }
  .community-module-icon { font-size: 1.1rem; }
  .community-module-label { flex: 1; font-size: 0.82rem; font-weight: 600; color: #374151; }
  .community-toggle-switch {
    width: 36px; height: 20px; border-radius: 10px; position: relative; flex-shrink: 0; transition: background 0.2s;
  }
  .community-toggle-switch.on { background: #667eea; }
  .community-toggle-switch.off { background: #d1d5db; }
  .community-toggle-knob {
    position: absolute; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff;
    transition: left 0.2s; box-shadow: 0 1px 3px rgba(0,0,0,0.2);
  }
  .community-toggle-switch.on .community-toggle-knob { left: 18px; }
  .community-toggle-switch.off .community-toggle-knob { left: 2px; }

  /* Standard Buttons */
  .community-btn-primary {
    background: linear-gradient(135deg, #2563eb, #1d4ed8);
    color: #fff; border: none; border-radius: 10px; padding: 10px 20px;
    font-size: 0.9rem; font-weight: 700; cursor: pointer; transition: opacity 0.2s;
  }
  .community-btn-primary:hover:not(:disabled) { opacity: 0.92; }
  .community-btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
  .community-btn-secondary {
    background: #f3f4f6; color: #374151; border: 1.5px solid #e5e7eb;
    border-radius: 10px; padding: 10px 20px; font-size: 0.9rem; font-weight: 600; cursor: pointer;
  }
  .community-btn-secondary:hover { background: #e5e7eb; }
  .community-btn-danger-sm {
    margin-left: auto; background: #fef2f2; color: #ef4444;
    border: 1px solid #fecaca; border-radius: 8px; padding: 5px 12px;
    font-size: 0.8rem; font-weight: 600; cursor: pointer;
  }
  .communities-create-btn { padding: 12px 24px; white-space: nowrap; }
  .communities-loading, .communities-error, .communities-empty {
    text-align: center; padding: 60px 20px; color: #6b7280;
  }
  .communities-spinner {
    width: 40px; height: 40px; border: 3px solid #e5e7eb; border-top-color: #2563eb;
    border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
`;

export default CommunitiesPage;
