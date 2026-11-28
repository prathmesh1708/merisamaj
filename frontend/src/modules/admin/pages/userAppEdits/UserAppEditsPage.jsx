import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  LayoutTemplate, Image as ImageIcon, Sparkles, Heart, Crown, 
  Plus, Edit3, Trash2, CheckCircle2, AlertCircle, Save, 
  ExternalLink, Eye, RefreshCw, ChevronRight, Phone, MapPin, 
  Star, Layers, ShieldCheck, Briefcase, BookOpen, Users, 
  Vote, Building, Wallet, Calendar, GraduationCap, X, Check,
  Upload, Sliders, Smartphone, BarChart3, PieChart, ArrowRight,
  Sparkle, Compass, Building2, Search, ChevronDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { appContentService } from '../../services/appContentService';
import { getAllCommunities } from '../../services/communityService';
import SuccessStoriesManagement from '../matrimonial/SuccessStoriesManagement';
import { CityLandscape } from '../../../member/components/common/CityLandscape';
import { isRealPhoto, getInitials } from '../../../../core/utils/photo';

const AVAILABLE_ICONS = [
  'Briefcase', 'BookOpen', 'Users', 'Vote', 'Building', 'Wallet', 
  'Calendar', 'GraduationCap', 'Heart', 'Sparkles', 'ShieldCheck', 
  'Crown', 'MapPin', 'Layers', 'Sliders'
];

const ICON_COMPONENTS = {
  Briefcase, BookOpen, Users, Vote, Building, Wallet,
  Calendar, GraduationCap, Heart, Sparkles, ShieldCheck,
  Crown, MapPin, Layers, Sliders
};

const CENSUS_PRESET_BACKGROUNDS = [
  {
    name: 'Royal Purple Velvet',
    url: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=1200&q=80',
    tag: 'Recommended'
  },
  {
    name: 'Heritage Palace Architecture',
    url: 'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1200&q=80',
    tag: 'Heritage'
  },
  {
    name: 'Community Gathering & Celebration',
    url: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
    tag: 'Community'
  },
  {
    name: 'Golden Festive Lights',
    url: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=1200&q=80',
    tag: 'Festive'
  },
  {
    name: 'Deep Cosmic Mandala Pattern',
    url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1200&q=80',
    tag: 'Mandala'
  },
  {
    name: 'Royal Emerald Waves',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
    tag: 'Emerald'
  }
];

const FOOTER_PRESET_BACKGROUNDS = [
  {
    name: 'Royal Heritage Palace',
    url: 'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1200&q=80',
    tag: 'Palace'
  },
  {
    name: 'Ancient Temple Domes',
    url: 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1200&q=80',
    tag: 'Temple'
  },
  {
    name: 'Festive Golden Glow',
    url: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=1200&q=80',
    tag: 'Festive'
  },
  {
    name: 'Twilight Spiritual Ghats',
    url: 'https://images.unsplash.com/photo-1561361513-2d000a50f0dc?auto=format&fit=crop&w=1200&q=80',
    tag: 'Ghats'
  },
  {
    name: 'Community Gathering Silhouette',
    url: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
    tag: 'Community'
  }
];

const OVERLAY_TINT_OPTIONS = [
  { id: 'purple', label: 'Samaj Purple', bgClass: 'bg-purple-600', previewGradient: 'from-purple-900/90 to-purple-600/90' },
  { id: 'dark', label: 'Dark Obsidian', bgClass: 'bg-slate-900', previewGradient: 'from-slate-950/95 to-slate-900/90' },
  { id: 'royal', label: 'Royal Indigo', bgClass: 'bg-indigo-950', previewGradient: 'from-indigo-950/95 to-indigo-800/90' },
  { id: 'magenta', label: 'Deep Rose', bgClass: 'bg-rose-900', previewGradient: 'from-pink-950/95 to-rose-900/90' },
];

export const UserAppEditsPage = () => {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') === 'stories' ? 'stories' : 'banner'); // banner | features | stories | leadership | census | footer
  const [storyManagementView, setStoryManagementView] = useState(() => searchParams.get('storyManager') === 'matrimonial' ? 'matrimonial' : 'home');
  const [communities, setCommunities] = useState([]);
  const [selectedCommunityId, setSelectedCommunityId] = useState('');
  const [selectedSubCommunity, setSelectedSubCommunity] = useState('');
  // A city of the selected community / sub-community ('' = all locations)
  const [selectedLocation, setSelectedLocation] = useState('');
  const [locations, setLocations] = useState([]);
  // What every save / delete below edits
  const selectedScope = useMemo(
    () => ({ subCommunity: selectedSubCommunity, locationCity: selectedLocation }),
    [selectedSubCommunity, selectedLocation]
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // App Content state
  const [appContent, setAppContent] = useState(null);

  // Hero Banner Form State
  const [heroForm, setHeroForm] = useState({
    backgroundImage: '',
    title: '',
    subtitle: '',
    buttonText: '',
    buttonLink: '/member/directory',
    enabled: true
  });

  // Census Banner Form State
  const [censusForm, setCensusForm] = useState({
    backgroundImage: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=1200&q=80',
    overlayOpacity: 75,
    overlayGradient: 'purple',
    enabled: true
  });

  // Footer Artwork Form State
  const [footerForm, setFooterForm] = useState({
    artworkType: 'svg', // 'svg' | 'image'
    backgroundImage: '',
    hashtagText: '#ApniSamaj',
    caughtUpTitle: "You're all caught up!",
    caughtUpSubtitle: 'Check back later for new updates',
    enabled: true
  });

  // Modals
  const [featureModal, setFeatureModal] = useState({ isOpen: false, isEditing: false, data: null });
  const [storyModal, setStoryModal] = useState({ isOpen: false, isEditing: false, data: null });
  const [headModal, setHeadModal] = useState({ isOpen: false, data: null });
  const [committeeModal, setCommitteeModal] = useState({ isOpen: false, isEditing: false, data: null });
  const [promoBannerModal, setPromoBannerModal] = useState({ isOpen: false, isEditing: false, data: null });
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, type: '', id: '', title: '' });
  const [isCommunityDropdownOpen, setIsCommunityDropdownOpen] = useState(false);
  const [communitySearchQuery, setCommunitySearchQuery] = useState('');
  const communityDropdownRef = useRef(null);
  const heroImageInputRef = useRef(null);
  const appContentRequestRef = useRef(0);

  // Click outside to close community dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (communityDropdownRef.current && !communityDropdownRef.current.contains(e.target)) {
        setIsCommunityDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const resetScopedEditor = () => {
    appContentRequestRef.current += 1;
    setLoading(true);
    setAppContent(null);
    setFeatureModal({ isOpen: false, isEditing: false, data: null });
    setStoryModal({ isOpen: false, isEditing: false, data: null });
    setHeadModal({ isOpen: false, data: null });
    setCommitteeModal({ isOpen: false, isEditing: false, data: null });
    setPromoBannerModal({ isOpen: false, isEditing: false, data: null });
    setDeleteConfirm({ isOpen: false, type: '', id: '', title: '' });
  };

  // Filtered communities based on search query
  const filteredCommunities = useMemo(() => {
    if (!communitySearchQuery.trim()) return communities;
    const q = communitySearchQuery.toLowerCase();
    return communities.filter(c => 
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.city && c.city.toLowerCase().includes(q)) ||
      (c.state && c.state.toLowerCase().includes(q))
    );
  }, [communities, communitySearchQuery]);

  const selectedCommunity = useMemo(() => {
    return communities.find(c => (c._id === selectedCommunityId || c.id === selectedCommunityId)) || communities[0] || null;
  }, [communities, selectedCommunityId]);

  const communityName = selectedCommunity?.name || 'Agrawal Samaj';
  const communityCity = selectedCommunity?.city || '';
  const communityFullTitle = communityCity ? `${communityName} (${communityCity})` : communityName;
  const subCommunities = useMemo(() => (selectedCommunity?.subCommunities || [])
    .filter(sub => sub.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name)), [selectedCommunity]);

  // Fetch Communities
  useEffect(() => {
    const fetchCommunities = async () => {
      try {
        const res = await getAllCommunities();
        if (res.success && res.data) {
          setCommunities(res.data);
          if (res.data.length > 0 && !selectedCommunityId) {
            setSelectedCommunityId(res.data[0]._id);
          }
        }
      } catch (err) {
        console.error('Error loading communities:', err);
      }
    };
    fetchCommunities();
  }, []);

  // Fetch App Content for selected community
  const fetchAppContent = async (commId, scope = selectedScope) => {
    const requestId = ++appContentRequestRef.current;
    setLoading(true);
    setAppContent(null);
    try {
      const res = await appContentService.getAppContent(commId, scope);
      if (requestId !== appContentRequestRef.current) return;
      if (res.success && res.data) {
        const responseCommunityId = res.data.communityId?._id || res.data.communityId;
        const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
        if (String(responseCommunityId) !== String(commId) ||
            !same(res.data.subCommunity, scope.subCommunity) ||
            !same(res.data.locationCity, scope.locationCity)) {
          throw new Error('The loaded settings do not match the selected community, sub-community and location. Please reload.');
        }
        setAppContent(res.data);
        // After the first save a location has its own content: mark it in the list
        if (scope.locationCity && res.data.inheritedFromParent === false) {
          const key = String(scope.locationCity).trim().toLowerCase();
          setLocations(prev => prev.some(l => l.city.toLowerCase() === key)
            ? prev.map(l => l.city.toLowerCase() === key ? { ...l, hasContent: true } : l)
            : [{ city: scope.locationCity, members: 0, hasContent: true }, ...prev]);
        }
        if (res.data.heroBanner) {
          setHeroForm({
            backgroundImage: res.data.heroBanner.backgroundImage || '',
            title: res.data.heroBanner.title || '',
            subtitle: res.data.heroBanner.subtitle || '',
            buttonText: res.data.heroBanner.buttonText || '',
            buttonLink: res.data.heroBanner.buttonLink || '/member/directory',
            enabled: res.data.heroBanner.enabled !== false
          });
        }
        if (res.data.censusBanner) {
          setCensusForm({
            backgroundImage: res.data.censusBanner.backgroundImage || 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=1200&q=80',
            overlayOpacity: res.data.censusBanner.overlayOpacity !== undefined ? res.data.censusBanner.overlayOpacity : 75,
            overlayGradient: res.data.censusBanner.overlayGradient || 'purple',
            enabled: res.data.censusBanner.enabled !== false
          });
        }
        if (res.data.footerArtwork) {
          setFooterForm({
            artworkType: res.data.footerArtwork.artworkType || 'svg',
            backgroundImage: res.data.footerArtwork.backgroundImage || '',
            // `??`, not `||`: a field the admin cleared stays empty (it isn't shown in the app)
            hashtagText: res.data.footerArtwork.hashtagText ?? '#ApniSamaj',
            caughtUpTitle: res.data.footerArtwork.caughtUpTitle ?? "You're all caught up!",
            caughtUpSubtitle: res.data.footerArtwork.caughtUpSubtitle ?? 'Check back later for new updates',
            enabled: res.data.footerArtwork.enabled !== false
          });
        }
      }
    } catch (err) {
      console.error('Error fetching app content:', err);
      if (requestId === appContentRequestRef.current) {
        showToast(err.response?.data?.message || 'Failed to load app content', 'error');
      }
    } finally {
      if (requestId === appContentRequestRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCommunityId) {
      fetchAppContent(selectedCommunityId, selectedScope);
    }
  }, [selectedCommunityId, selectedScope]);

  // Cities where the selected community's (or sub-community's) members live
  const loadLocations = async (commId = selectedCommunityId, subCommunity = selectedSubCommunity) => {
    try {
      const res = await appContentService.getLocations(commId, subCommunity);
      setLocations(res.success && Array.isArray(res.data) ? res.data : []);
    } catch {
      setLocations([]);
    }
  };
  useEffect(() => {
    if (selectedCommunityId) loadLocations(selectedCommunityId, selectedSubCommunity);
  }, [selectedCommunityId, selectedSubCommunity]);

  const scopeLabel = selectedSubCommunity || communityName;

  // ─── Section inheritance (community → sub-community → location) ───
  // A sub-community / location only "owns" the sections edited at its level; every
  // other section follows the level above, so community-wide changes reach its members.
  const TAB_SECTION = {
    banner: 'heroBanner', promotionalBanners: 'promotionalBanners', features: 'exclusiveFeatures',
    stories: 'successStories', leadership: 'coreMembers', census: 'censusBanner', footer: 'footerArtwork'
  };
  const TAB_SECTION_NAME = {
    banner: 'Top Header Banner', promotionalBanners: 'Sliding Banners', features: 'Exclusive Features',
    stories: 'Success Stories', leadership: 'Core Members', census: 'Census Banner', footer: 'End of Feed'
  };
  const activeSection = TAB_SECTION[activeTab];
  const activeSectionName = TAB_SECTION_NAME[activeTab] || 'this section';
  const editingScopeName = selectedLocation || selectedSubCommunity || communityName;
  const parentScopeName = selectedLocation ? (selectedSubCommunity || communityName) : communityName;
  const isScopedView = !!(selectedSubCommunity || selectedLocation);
  const ownsActiveSection = isScopedView && (appContent?.customizedSections || []).includes(activeSection);
  const sectionOverriddenBy = (activeSection && appContent?.overriddenBy?.[activeSection]) || [];

  const handleInheritSection = async (target) => {
    if (!activeSection) return;
    const question = target === 'self'
      ? `Use the ${parentScopeName} ${activeSectionName} for ${editingScopeName}? Its own ${activeSectionName} is removed, and later ${parentScopeName} changes will show to its members.`
      : `Show this ${activeSectionName} to ${sectionOverriddenBy.length} sub-communit${sectionOverriddenBy.length === 1 ? 'y / location' : 'ies / locations'} too (${sectionOverriddenBy.join(', ')})? Their own ${activeSectionName} is removed.`;
    if (!window.confirm(question)) return;
    try {
      const res = await appContentService.inheritSection(selectedCommunityId, selectedScope, activeSection, target);
      showToast(res.message || 'Updated');
      loadLocations();
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not update', 'error');
    }
  };

  const handleResetLocation = async () => {
    if (!selectedLocation) return;
    if (!window.confirm(`Remove ${selectedLocation}'s own home content? Members in ${selectedLocation} will see the ${scopeLabel} content again.`)) return;
    try {
      const res = await appContentService.resetLocation(selectedCommunityId, selectedScope);
      showToast(res.message || 'Location content removed');
      loadLocations();
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not reset this location', 'error');
    }
  };

  // Save Hero Banner
  const handleSaveHero = async () => {
    setSaving(true);
    try {
      const res = await appContentService.updateHeroBanner(heroForm, selectedCommunityId, selectedScope);
      if (res.success) {
        showToast('Header banner updated successfully!');
        fetchAppContent(selectedCommunityId, selectedScope);
      }
    } catch (err) {
      console.error('Error saving hero banner:', err);
      const message = err.response?.status === 413
        ? 'Banner upload is too large. Choose a smaller image and try again.'
        : err.response?.data?.message || 'Failed to update hero banner';
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Read a locally selected banner image into the existing app-content image field.
  const handleHeroImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image size should be under 5MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      setHeroForm(prev => ({ ...prev, backgroundImage: event.target.result }));
      showToast('Banner image uploaded. Click Save Banner to apply it.');
    };
    reader.onerror = () => showToast('Could not read this image. Please try another file.', 'error');
    reader.readAsDataURL(file);
  };

  // Save Community Census Banner
  const handleSaveCensus = async () => {
    setSaving(true);
    try {
      const res = await appContentService.updateCensusBanner(censusForm, selectedCommunityId, selectedScope);
      if (res.success) {
        showToast('Community Census Banner updated successfully!');
        fetchAppContent(selectedCommunityId, selectedScope);
      }
    } catch (err) {
      console.error('Error saving census banner:', err);
      showToast(err.response?.data?.message || 'Failed to update census banner', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Direct Image File Upload Handler for Census
  const handleImageUploadCensus = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('Image size should be under 5MB', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        setCensusForm(prev => ({
          ...prev,
          backgroundImage: uploadEvent.target.result
        }));
        showToast('Image uploaded! Click Save to apply changes.');
      };
      reader.readAsDataURL(file);
    }
  };

  // Save Footer Artwork
  const handleSaveFooter = async () => {
    setSaving(true);
    try {
      const res = await appContentService.updateFooterArtwork(footerForm, selectedCommunityId, selectedScope);
      if (res.success) {
        showToast('End of Feed & Footer Artwork updated successfully!');
        fetchAppContent(selectedCommunityId, selectedScope);
      }
    } catch (err) {
      console.error('Error saving footer artwork:', err);
      showToast(err.response?.data?.message || 'Failed to update footer artwork', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Direct Image File Upload Handler for Footer
  const handleImageUploadFooter = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('Image size should be under 5MB', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        setFooterForm(prev => ({
          ...prev,
          artworkType: 'image',
          backgroundImage: uploadEvent.target.result
        }));
        showToast('Footer image uploaded! Click Save to apply changes.');
      };
      reader.readAsDataURL(file);
    }
  };

  // Feature Actions
  const handleSaveFeature = async (formData) => {
    setSaving(true);
    try {
      if (featureModal.isEditing) {
        await appContentService.updateFeature(featureModal.data.id, formData, selectedCommunityId, selectedScope);
        showToast('Exclusive feature updated successfully!');
      } else {
        await appContentService.createFeature(formData, selectedCommunityId, selectedScope);
        showToast('New exclusive feature added successfully!');
      }
      setFeatureModal({ isOpen: false, isEditing: false, data: null });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      console.error('Error saving feature:', err);
      showToast(err.response?.data?.message || 'Failed to save feature', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFeature = async (id) => {
    try {
      await appContentService.deleteFeature(id, selectedCommunityId, selectedScope);
      showToast('Feature deleted successfully');
      setDeleteConfirm({ isOpen: false, type: '', id: '', title: '' });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      showToast('Failed to delete feature', 'error');
    }
  };

  // Story Actions
  const handleSaveStory = async (formData) => {
    setSaving(true);
    try {
      if (storyModal.isEditing) {
        await appContentService.updateSuccessStory(storyModal.data.id, formData, selectedCommunityId, selectedScope);
        showToast('Success story updated successfully!');
      } else {
        await appContentService.createSuccessStory(formData, selectedCommunityId, selectedScope);
        showToast('New success story created successfully!');
      }
      setStoryModal({ isOpen: false, isEditing: false, data: null });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      console.error('Error saving story:', err);
      showToast(err.response?.data?.message || 'Failed to save success story', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStory = async (id) => {
    try {
      await appContentService.deleteSuccessStory(id, selectedCommunityId, selectedScope);
      showToast('Success story deleted successfully');
      setDeleteConfirm({ isOpen: false, type: '', id: '', title: '' });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      showToast('Failed to delete story', 'error');
    }
  };

  // Community Head Actions
  const handleSaveHead = async (formData) => {
    setSaving(true);
    try {
      await appContentService.updateCommunityHead(formData, selectedCommunityId, selectedScope);
      showToast('Community Head profile updated successfully!');
      setHeadModal({ isOpen: false, data: null });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      console.error('Error saving community head:', err);
      showToast(err.response?.data?.message || 'Failed to update community head', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Committee Actions
  const handleSaveCommittee = async (formData) => {
    setSaving(true);
    try {
      if (committeeModal.isEditing) {
        await appContentService.updateCommitteeMember(committeeModal.data.id, formData, selectedCommunityId, selectedScope);
        showToast('Committee member updated successfully!');
      } else {
        await appContentService.createCommitteeMember(formData, selectedCommunityId, selectedScope);
        showToast('New committee member added successfully!');
      }
      setCommitteeModal({ isOpen: false, isEditing: false, data: null });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      console.error('Error saving committee member:', err);
      showToast(err.response?.data?.message || 'Failed to save committee member', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCommittee = async (id) => {
    try {
      await appContentService.deleteCommitteeMember(id, selectedCommunityId, selectedScope);
      showToast('Committee member removed successfully');
      setDeleteConfirm({ isOpen: false, type: '', id: '', title: '' });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      showToast('Failed to remove committee member', 'error');
    }
  };

  // Promotional Sliding Banners Actions
  const handleSavePromoBanner = async (formData) => {
    setSaving(true);
    try {
      if (promoBannerModal.isEditing) {
        await appContentService.updatePromotionalBanner(promoBannerModal.data.id, formData, selectedCommunityId, selectedScope);
        showToast('Sliding banner updated successfully!');
      } else {
        await appContentService.createPromotionalBanner(formData, selectedCommunityId, selectedScope);
        showToast('New sliding banner created successfully!');
      }
      setPromoBannerModal({ isOpen: false, isEditing: false, data: null });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      console.error('Error saving promotional banner:', err);
      showToast(err.response?.data?.message || 'Failed to save sliding banner', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePromoBanner = async (id) => {
    try {
      await appContentService.deletePromotionalBanner(id, selectedCommunityId, selectedScope);
      showToast('Sliding banner deleted successfully');
      setDeleteConfirm({ isOpen: false, type: '', id: '', title: '' });
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      showToast('Failed to delete sliding banner', 'error');
    }
  };

  const handleTogglePromoBanner = async (banner) => {
    try {
      await appContentService.updatePromotionalBanner(banner.id, { enabled: !banner.enabled }, selectedCommunityId, selectedScope);
      showToast(`Banner ${!banner.enabled ? 'activated' : 'deactivated'}`);
      fetchAppContent(selectedCommunityId, selectedScope);
    } catch (err) {
      showToast('Failed to toggle banner', 'error');
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in text-left">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold ${
              toast.type === 'error'
                ? 'bg-rose-500 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Bar */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-purple-950 rounded-3xl p-6 text-white shadow-xl shadow-purple-950/20 border border-purple-800/40 relative z-20">
        {/* Title on its own row; the three scope selectors share a grid below it
            (3 across on wide screens, 2 on medium, stacked on small) */}
        <div className="relative z-10 flex flex-col gap-5">
          <div>
            <div className="flex items-center gap-2 text-purple-300 text-xs font-black uppercase tracking-widest mb-1.5">
              <Sliders size={14} className="text-purple-400" />
              <span>Mobile CMS & Content Control</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight">User App Edits</h1>
            <p className="text-purple-200/80 text-xs mt-1 max-w-xl">
              Manage and customize the member mobile home screen: Top Palace Banner, Exclusive Features grid, and Matrimonial Success Stories.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 w-full">
          {/* Searchable Community Switcher */}
          <div className="relative z-50 min-w-0" ref={communityDropdownRef}>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md p-1.5 pl-3 rounded-2xl border border-white/20 shadow-lg h-full">
              <div className="flex items-center gap-1.5 text-purple-200 text-xs font-bold shrink-0">
                <Building2 size={15} className="text-amber-400" />
                <span className="hidden sm:inline">Community:</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCommunityDropdownOpen(prev => !prev);
                  setCommunitySearchQuery('');
                }}
                className="flex-1 min-w-0 flex items-center justify-between gap-2.5 bg-gradient-to-r from-[#211145] to-[#2b1758] hover:from-[#2a1656] hover:to-[#351d6c] text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-purple-400/40 shadow-inner text-left transition-all press-scale"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-sm shadow-emerald-400/50" />
                  <span className="truncate">{communityName}</span>
                  {communityCity && (
                    <span className="text-[10px] font-bold bg-purple-500/30 text-purple-200 px-1.5 py-0.5 rounded border border-purple-400/20 shrink-0">
                      {communityCity}
                    </span>
                  )}
                </div>
                <ChevronDown 
                  size={14} 
                  className={`text-purple-300 shrink-0 transition-transform duration-200 ${isCommunityDropdownOpen ? 'rotate-180 text-amber-300' : ''}`} 
                />
              </button>
            </div>

            {/* Searchable Dropdown Popup */}
            <AnimatePresence>
              {isCommunityDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className="absolute left-0 top-full mt-2 w-full min-w-[260px] max-w-[400px] bg-[#140b2b] border border-purple-500/50 rounded-2xl shadow-2xl shadow-black/80 p-3 z-50 overflow-hidden text-white"
                >
                  {/* Search Box */}
                  <div className="relative mb-2.5">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-purple-300 pointer-events-none" />
                    <input
                      type="text"
                      autoFocus
                      placeholder="Search community or city..."
                      value={communitySearchQuery}
                      onChange={(e) => setCommunitySearchQuery(e.target.value)}
                      className="w-full !bg-[#221344] !text-white placeholder:text-purple-300/60 text-xs font-semibold pl-9 pr-7 py-2.5 rounded-xl border border-purple-400/40 outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition-all"
                    />
                    {communitySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCommunitySearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-400 hover:text-white text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Header / Count */}
                  <div className="flex items-center justify-between px-2 py-1 mb-1 text-[10px] font-bold text-purple-300/70 uppercase tracking-wider">
                    <span>Communities</span>
                    <span className="bg-purple-800/50 text-purple-200 px-1.5 py-0.5 rounded font-black">{filteredCommunities.length}</span>
                  </div>

                  {/* Filtered List */}
                  <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5 scrollbar-thin scrollbar-thumb-purple-700/50">
                    {filteredCommunities.length > 0 ? (
                      filteredCommunities.map((c) => {
                        const isSelected = (c._id === selectedCommunityId || c.id === selectedCommunityId);
                        return (
                          <button
                            key={c._id || c.id}
                            type="button"
                            onClick={() => {
                              resetScopedEditor();
                              setSelectedCommunityId(c._id || c.id);
                              setSelectedSubCommunity('');
                              setSelectedLocation('');
                              setIsCommunityDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-left transition-all ${
                              isSelected
                                ? 'bg-gradient-to-r from-purple-600/90 to-indigo-600/90 text-white border border-purple-400/50 shadow-sm'
                                : 'hover:bg-white/10 text-slate-200 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black shrink-0 ${
                                isSelected ? 'bg-amber-400 text-purple-950' : 'bg-purple-950 text-purple-300 border border-purple-700/40'
                              }`}>
                                {c.name ? c.name.charAt(0).toUpperCase() : 'C'}
                              </div>
                              <div className="truncate">
                                <p className="truncate leading-tight">{c.name}</p>
                                <p className="text-[10px] text-purple-300/80 font-normal">
                                  {c.city || 'National'}{c.state ? `, ${c.state}` : ''}
                                </p>
                              </div>
                            </div>
                            {isSelected && (
                              <Check size={14} className="text-amber-300 shrink-0 ml-1.5" />
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <div className="py-6 text-center text-purple-300/70 text-xs">
                        <p>No communities found</p>
                        <p className="text-[10px] text-purple-400/50 mt-0.5">Try searching with another keyword</p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {/* Always shown; disabled with a hint when the community has no sub-communities */}
          <div
            className="min-w-0 flex items-center gap-2 bg-white/10 backdrop-blur-md p-1.5 pl-3 rounded-2xl border border-white/20 shadow-lg"
            title={subCommunities.length === 0 ? `${communityName} has no sub-communities. Add them in Communities to edit content per sub-community.` : undefined}
          >
            <div className="flex items-center gap-1.5 text-purple-200 text-xs font-bold shrink-0">
              <Layers size={15} className="text-amber-400" />
              <span>Sub-community:</span>
            </div>
            <select
              value={selectedSubCommunity}
              disabled={subCommunities.length === 0}
              onChange={e => {
                resetScopedEditor();
                setSelectedSubCommunity(e.target.value);
                setSelectedLocation(''); // each sub-community has its own list of locations
              }}
              className="flex-1 min-w-0 w-full truncate !bg-[#211145] !text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-purple-400/40 outline-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="" className="bg-white text-slate-900">
                {subCommunities.length === 0 ? 'No sub-communities' : 'Community-wide settings'}
              </option>
              {subCommunities.map(sub => (
                <option key={sub._id || sub.id || sub.name} value={sub.name} className="bg-white text-slate-900">{sub.name}</option>
              ))}
            </select>
          </div>
          {/* Location: one city of the community (or of the selected sub-community) */}
          <div className="min-w-0 flex items-center gap-2 bg-white/10 backdrop-blur-md p-1.5 pl-3 rounded-2xl border border-white/20 shadow-lg">
            <div className="flex items-center gap-1.5 text-purple-200 text-xs font-bold shrink-0">
              <MapPin size={15} className="text-amber-400" />
              <span>Location:</span>
            </div>
            {/* Only the locations set up for this community / sub-community in Admin → Communities */}
            <select
              value={selectedLocation}
              onChange={e => {
                resetScopedEditor();
                setSelectedLocation(e.target.value);
              }}
              title={locations.length === 0 ? `No locations are set up for ${selectedSubCommunity || communityName}. Add them in Communities.` : undefined}
              className="flex-1 min-w-0 w-full truncate !bg-[#211145] !text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-purple-400/40 outline-none cursor-pointer"
            >
              <option value="" className="bg-white text-slate-900">
                {locations.length === 0 ? 'All locations (none set up)' : 'All locations'}
              </option>
              {selectedLocation && !locations.some(l => l.city.toLowerCase() === selectedLocation.toLowerCase()) && (
                <option value={selectedLocation} className="bg-white text-slate-900">{selectedLocation}</option>
              )}
              {locations.map(l => (
                <option key={l.city.toLowerCase()} value={l.city} className="bg-white text-slate-900">
                  {l.city}{l.members ? ` (${l.members} ${l.members === 1 ? 'member' : 'members'})` : ''}{l.hasContent ? ' • custom' : ''}{l.notConfigured ? ' • no longer a location' : ''}
                </option>
              ))}
            </select>
          </div>
          </div>
        </div>
        {selectedLocation && appContent && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-xs text-purple-100">
            <p className="font-semibold leading-relaxed">
              {appContent.inheritedFromParent
                ? <>Members in <b className="text-white">{selectedLocation}</b> currently see the <b className="text-white">{scopeLabel}</b> content shown below. A section you save here becomes {selectedLocation}'s own; the other sections keep following {scopeLabel}.</>
                : <>Editing <b className="text-white">{selectedLocation}</b>. Sections saved here are {selectedLocation}'s own; the rest follow the {scopeLabel} content.</>}
            </p>
            {!appContent.inheritedFromParent && (
              <button
                type="button"
                onClick={handleResetLocation}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white font-bold"
              >
                Reset to {scopeLabel} content
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tab Switcher Navigation */}
      <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 gap-1.5 overflow-x-auto">
        <button
          onClick={() => setActiveTab('banner')}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all ${
            activeTab === 'banner'
              ? 'bg-white text-purple-700 shadow-md shadow-purple-900/5'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <ImageIcon size={15} />
          Top Header Banner
        </button>

        <button
          onClick={() => setActiveTab('promotionalBanners')}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all ${
            activeTab === 'promotionalBanners'
              ? 'bg-white text-purple-700 shadow-md shadow-purple-900/5'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <Layers size={15} />
          Sliding Banners ({(appContent?.promotionalBanners || []).length})
        </button>

        <button
          onClick={() => setActiveTab('features')}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all ${
            activeTab === 'features'
              ? 'bg-white text-purple-700 shadow-md shadow-purple-900/5'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <Sparkles size={15} />
          Exclusive Features ({(appContent?.exclusiveFeatures || []).length})
        </button>

        <button
          onClick={() => setActiveTab('stories')}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all ${
            activeTab === 'stories'
              ? 'bg-white text-purple-700 shadow-md shadow-purple-900/5'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <Heart size={15} />
          Success Stories ({(appContent?.successStories || []).length})
        </button>

        <button
          onClick={() => setActiveTab('census')}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all ${
            activeTab === 'census'
              ? 'bg-white text-purple-700 shadow-md shadow-purple-900/5'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <BarChart3 size={15} />
          Community Census Banner
        </button>

        <button
          onClick={() => setActiveTab('footer')}
          className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all ${
            activeTab === 'footer'
              ? 'bg-white text-purple-700 shadow-md shadow-purple-900/5'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
          }`}
        >
          <Building size={15} />
          End of Feed Artwork
        </button>
      </div>

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
          <RefreshCw className="animate-spin text-purple-600" size={28} />
          <p className="text-xs font-bold">Loading app customization data...</p>
        </div>
      ) : (
        <div>
          {/* Who sees this section: does this scope set it itself, and who below overrides it */}
          {appContent && activeSection && (
            <div className="mb-4 space-y-2">
              {isScopedView && (ownsActiveSection ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-xs text-purple-900">
                  <p className="font-semibold leading-relaxed">
                    <b>{editingScopeName}</b> uses its own {activeSectionName}. Changes to the {parentScopeName} {activeSectionName} do not reach its members.
                  </p>
                  <button type="button" onClick={() => handleInheritSection('self')}
                    className="shrink-0 px-3 py-1.5 rounded-xl bg-white border border-purple-300 text-purple-700 font-bold hover:bg-purple-100">
                    Use {parentScopeName} {activeSectionName}
                  </button>
                </div>
              ) : (
                <p className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-500">
                  This {activeSectionName} follows the <b className="text-slate-700">{parentScopeName}</b> content. Saving it here makes it {editingScopeName}'s own.
                </p>
              ))}
              {sectionOverriddenBy.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <p className="font-semibold leading-relaxed min-w-0">
                    <b>{sectionOverriddenBy.length}</b> {sectionOverriddenBy.length === 1 ? 'sub-community / location uses its' : 'sub-communities / locations use their'} own {activeSectionName}, so changes here do not reach their members: <span className="font-bold">{sectionOverriddenBy.join(', ')}</span>.
                  </p>
                  <button type="button" onClick={() => handleInheritSection('below')}
                    className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold">
                    Use this for all
                  </button>
                </div>
              )}
            </div>
          )}

          {/* A Local Head's city banner (Head panel) replaces the header for this location's
              members unless the admin saves a header for the location here */}
          {activeTab === 'banner' && selectedLocation && appContent?.localHeadBanner && (
            <div className={`mb-4 flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs ${
              appContent.localHeadBanner.heroOwnedHere ? 'border-slate-200 bg-slate-50 text-slate-600' : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}>
              <img src={appContent.localHeadBanner.backgroundImage} alt="Local Head banner" className="w-20 h-12 rounded-lg object-cover shrink-0 border border-white shadow-sm" />
              <p className="font-semibold leading-relaxed">
                {appContent.localHeadBanner.heroOwnedHere
                  ? <>A Local Head has also set this banner for <b>{selectedLocation}</b>. Your header saved here is shown instead.</>
                  : <>Members in <b>{selectedLocation}</b> currently see this <b>Local Head banner</b>, not the header below. Press <b>Save Banner</b> here to show this header to {selectedLocation} instead.</>}
              </p>
            </div>
          )}

          {/* ─── TAB 1: TOP HEADER BANNER ─── */}
          {activeTab === 'banner' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Form Controls */}
              <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Header Banner Settings</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Customize the main palace backdrop and greeting details</p>
                  </div>
                  <button
                    onClick={handleSaveHero}
                    disabled={saving}
                    className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50 press-scale"
                  >
                    <Save size={14} />
                    {saving ? 'Saving...' : 'Save Banner'}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">
                    Background Image (Palace / Temple Backdrop)
                  </label>
                  <input
                    ref={heroImageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleHeroImageUpload}
                    className="sr-only"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    {heroForm.backgroundImage && (
                      <img src={heroForm.backgroundImage} alt="Banner background preview" className="h-16 w-28 rounded-xl object-cover border border-slate-200" />
                    )}
                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => heroImageInputRef.current?.click()}
                        className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-purple-700"
                      >
                        <ImageIcon size={15} />
                        Choose image from device
                      </button>
                      <p className="text-[10px] text-slate-500 mt-1.5">JPG, PNG, or WebP up to 5MB. Recommended: 1200 × 600 px landscape.</p>
                      <input
                        type="url"
                        value={heroForm.backgroundImage.startsWith('data:') ? '' : heroForm.backgroundImage}
                        onChange={(e) => setHeroForm({ ...heroForm, backgroundImage: e.target.value })}
                        placeholder="Or paste a public image URL"
                        className="mt-2 w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Banner Title (Optional)</label>
                    <input
                      type="text"
                      value={heroForm.title}
                      onChange={(e) => setHeroForm({ ...heroForm, title: e.target.value })}
                      placeholder={`e.g. Welcome to ${communityName}`}
                      className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:border-purple-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Banner Subtitle (Optional)</label>
                    <input
                      type="text"
                      value={heroForm.subtitle}
                      onChange={(e) => setHeroForm({ ...heroForm, subtitle: e.target.value })}
                      placeholder="e.g. Uniting our community together"
                      className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:border-purple-500 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Action Button Text (Optional)</label>
                    <input
                      type="text"
                      value={heroForm.buttonText}
                      onChange={(e) => setHeroForm({ ...heroForm, buttonText: e.target.value })}
                      placeholder="e.g. Explore Directory"
                      className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:border-purple-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">Action Button Link</label>
                    <input
                      type="text"
                      value={heroForm.buttonLink}
                      onChange={(e) => setHeroForm({ ...heroForm, buttonLink: e.target.value })}
                      placeholder="/member/directory"
                      className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:bg-white focus:border-purple-500 outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="checkbox"
                    id="heroEnabled"
                    checked={heroForm.enabled}
                    onChange={(e) => setHeroForm({ ...heroForm, enabled: e.target.checked })}
                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
                  />
                  <label htmlFor="heroEnabled" className="text-xs font-bold text-slate-700 cursor-pointer">
                    Enable custom banner image on member home screen
                  </label>
                </div>
              </div>

              {/* Live Preview Column */}
              <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-3">
                <div className="flex items-center gap-2 text-slate-700 text-xs font-black uppercase tracking-wider">
                  <Smartphone size={15} className="text-purple-600" />
                  <span>Live Mobile Preview</span>
                </div>

                <div className="w-full rounded-[28px] overflow-hidden relative shadow-xl bg-slate-100 border-4 border-slate-800">
                  {/* Top Header */}
                  <div className="bg-white px-3 py-2 flex items-center justify-between border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-purple-600 border border-purple-200 flex items-center justify-center font-bold text-xs text-white">
                        RS
                      </div>
                      <div className="text-left">
                        <p className="text-[7.5px] font-bold text-slate-400 uppercase tracking-widest">GOOD AFTERNOON 🕉️</p>
                        <h4 className="text-[11px] font-black text-slate-900 leading-none">Rahul Sharma</h4>
                        <p className="text-[8.5px] text-purple-600 font-semibold mt-0.5">{communityFullTitle}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 font-black text-[9px] flex items-center justify-center border border-slate-200">HI</span>
                      <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 text-[10px] flex items-center justify-center border border-slate-200">🔔</span>
                    </div>
                  </div>

                  {/* Banner Image */}
                  <div className="relative w-full h-[150px] bg-slate-900 overflow-hidden">
                    <img
                      src={heroForm.backgroundImage || 'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1200&q=80'}
                      alt="Header Preview"
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = 'https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1200&q=80';
                      }}
                    />

                    {(heroForm.title || heroForm.subtitle) && (
                      <div className="absolute inset-0 p-3 flex flex-col justify-end text-left bg-gradient-to-t from-black/70 to-transparent">
                        <div className="bg-black/40 backdrop-blur-md p-2 rounded-xl border border-white/20 max-w-fit shadow-md">
                          {heroForm.title && (
                            <h3 className="text-xs font-black text-white">{heroForm.title}</h3>
                          )}
                          {heroForm.subtitle && (
                            <p className="text-[9px] text-white/90 font-medium">{heroForm.subtitle}</p>
                          )}
                          {heroForm.buttonText && (
                            <span className="inline-block mt-1 px-2 py-0.5 bg-[#FF2162] text-white text-[9px] font-black rounded-lg shadow">
                              {heroForm.buttonText} →
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB: SLIDING PROMOTIONAL BANNERS ─── */}
          {activeTab === 'promotionalBanners' && (
            <div className="space-y-6">
              {/* Header Section */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
                <div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                      <Layers size={18} />
                    </div>
                    <h3 className="text-base font-black text-slate-900">Sliding Promotional Banners</h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Manage multi-slide announcements positioned between Recent Donors & Today's Updates on the Member Home screen.
                  </p>
                </div>
                <button
                  onClick={() => setPromoBannerModal({
                    isOpen: true,
                    isEditing: false,
                    data: {
                      tag: '🎉 Grand Event',
                      tagColor: 'from-amber-500 to-orange-500 text-white',
                      title: '',
                      subtitle: '',
                      buttonText: 'View Details',
                      link: '/member/events',
                      image: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
                      displayOrder: (appContent?.promotionalBanners || []).length + 1,
                      enabled: true
                    }
                  })}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 shrink-0 press-scale cursor-pointer"
                >
                  <Plus size={15} />
                  Add Sliding Banner
                </button>
              </div>

              {/* Banners Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {(appContent?.promotionalBanners || []).map((banner, index) => (
                  <div
                    key={banner.id || index}
                    className={`bg-white rounded-3xl overflow-hidden border shadow-sm transition-all duration-300 flex flex-col justify-between ${
                      banner.enabled !== false ? 'border-purple-200/80 hover:shadow-md hover:border-purple-300' : 'border-slate-200 opacity-60'
                    }`}
                  >
                    {/* Banner Image & Tag Preview */}
                    <div className="relative h-44 w-full bg-slate-900 overflow-hidden group">
                      <img
                        src={banner.image}
                        alt={banner.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80';
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
                      
                      {/* Top Badges */}
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-gradient-to-r ${banner.tagColor || 'from-purple-600 to-indigo-600 text-white'} shadow-md border border-white/20 backdrop-blur-md`}>
                          {banner.tag || 'Announcement'}
                        </span>
                        <span className="text-[10px] font-bold text-white/90 bg-black/50 backdrop-blur-md px-2 py-0.5 rounded-full">
                          Order: {banner.displayOrder || index + 1}
                        </span>
                      </div>

                      {/* Bottom Banner Title Overlay */}
                      <div className="absolute bottom-3 left-3 right-3 text-left">
                        <h4 className="text-white text-sm font-black line-clamp-1 drop-shadow-md">
                          {banner.title}
                        </h4>
                        {banner.subtitle && (
                          <p className="text-white/80 text-[11px] font-medium line-clamp-1 mt-0.5 drop-shadow-sm">
                            {banner.subtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Card Body & Info */}
                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between text-left">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400 font-bold text-[10px] uppercase">Destination:</span>
                          <span className="text-purple-600 font-bold text-[11px] truncate max-w-[180px] bg-purple-50 px-2 py-0.5 rounded-md">
                            {banner.link || '/member/events'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-400 font-bold text-[10px] uppercase">CTA Button:</span>
                          <span className="text-slate-700 font-bold text-[11px]">
                            {banner.buttonText || 'View Details'}
                          </span>
                        </div>
                      </div>

                      {/* Card Footer: Status & Actions */}
                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => handleTogglePromoBanner(banner)}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black cursor-pointer transition-colors ${
                            banner.enabled !== false 
                              ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200' 
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${banner.enabled !== false ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                          {banner.enabled !== false ? 'Active' : 'Disabled'}
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setPromoBannerModal({ isOpen: true, isEditing: true, data: banner })}
                            className="p-2 rounded-xl text-slate-500 hover:text-purple-600 hover:bg-purple-50 transition-colors cursor-pointer"
                            title="Edit Banner"
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm({ isOpen: true, type: 'promoBanner', id: banner.id, title: banner.title })}
                            className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete Banner"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {(!appContent?.promotionalBanners || appContent.promotionalBanners.length === 0) && (
                <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/80 shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto mb-3">
                    <Layers size={22} />
                  </div>
                  <h4 className="text-sm font-black text-slate-800">No Sliding Banners Configured</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    Create custom announcement slides for events, matrimony, donations, and jobs to display on the Member Home screen.
                  </p>
                  <button
                    onClick={() => setPromoBannerModal({
                      isOpen: true,
                      isEditing: false,
                      data: {
                        tag: '🎉 Grand Event',
                        tagColor: 'from-amber-500 to-orange-500 text-white',
                        title: '',
                        subtitle: '',
                        buttonText: 'View Details',
                        link: '/member/events',
                        image: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
                        displayOrder: 1,
                        enabled: true
                      }
                    })}
                    className="mt-4 px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black shadow-sm cursor-pointer"
                  >
                    + Add First Banner
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ─── TAB 2: EXCLUSIVE FEATURES (BENTO GRID) ─── */}
          {activeTab === 'features' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
                <div>
                  <h3 className="text-base font-black text-slate-900">Exclusive Features Bento Grid</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Manage the 2-column feature shortcut cards displayed on the member home screen</p>
                </div>
                <button
                  onClick={() => setFeatureModal({
                    isOpen: true,
                    isEditing: false,
                    data: {
                      label: '',
                      desc: '',
                      path: '/member/directory',
                      state: null,
                      icon: 'Briefcase',
                      bgImage: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=600&q=80',
                      displayOrder: (appContent?.exclusiveFeatures || []).length + 1,
                      enabled: true
                    }
                  })}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 press-scale"
                >
                  <Plus size={15} />
                  Add New Feature
                </button>
              </div>

              {/* Grid of Features */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {(appContent?.exclusiveFeatures || []).map((feat, idx) => {
                  const IconComp = ICON_COMPONENTS[feat.icon] || Briefcase;
                  return (
                    <div
                      key={feat.id || idx}
                      className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md transition-all flex flex-col justify-between min-h-[220px] relative overflow-hidden group"
                    >
                      {/* Top Preview Card */}
                      <div className="h-32 rounded-2xl relative overflow-hidden bg-slate-900 mb-3 shadow-inner">
                        <img
                          src={feat.bgImage}
                          alt={feat.label}
                          className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-300"
                        />
                        <div className="absolute inset-0 bg-black/35" />
                        <div className="absolute top-3 left-3 w-9 h-9 rounded-xl bg-white/25 backdrop-blur-md flex items-center justify-center text-white border border-white/30">
                          <IconComp size={18} />
                        </div>
                        <span className={`absolute top-3 right-3 text-[9px] font-black px-2.5 py-0.5 rounded-full ${feat.enabled ? 'bg-emerald-500 text-white' : 'bg-slate-500 text-white'}`}>
                          {feat.enabled ? 'Active' : 'Disabled'}
                        </span>
                        <div className="absolute bottom-2.5 left-3 right-3 text-white">
                          <h4 className="text-xs font-black leading-tight drop-shadow">{feat.label}</h4>
                          <p className="text-[10px] text-white/80 font-medium truncate mt-0.5">{feat.desc}</p>
                        </div>
                      </div>

                      {/* Card Details & Actions */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                        <div className="text-[11px] font-bold text-slate-500 truncate max-w-[140px]">
                          Route: <span className="text-purple-600 font-mono text-[10px]">{feat.path}</span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setFeatureModal({ isOpen: true, isEditing: true, data: feat })}
                            className="p-2 rounded-xl bg-purple-50 text-purple-600 hover:bg-purple-100 transition-colors"
                            title="Edit Feature"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm({ isOpen: true, type: 'feature', id: feat.id, title: feat.label })}
                            className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                            title="Delete Feature"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── TAB 3: SUCCESS STORIES ─── */}
          {activeTab === 'stories' && (
            <div className="space-y-6">
              <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-100 p-1.5">
                <button
                  type="button"
                  onClick={() => setStoryManagementView('home')}
                  className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${storyManagementView === 'home' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600 hover:bg-white/70'}`}
                >
                  Home Screen Stories
                </button>
                <button
                  type="button"
                  onClick={() => setStoryManagementView('matrimonial')}
                  className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${storyManagementView === 'matrimonial' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600 hover:bg-white/70'}`}
                >
                  Matrimonial Stories & Publishing
                </button>
              </div>
              {storyManagementView === 'matrimonial' ? (
                <SuccessStoriesManagement />
              ) : (
                <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
                <div>
                  <h3 className="text-base font-black text-slate-900">Matrimonial Success Stories</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Manage the featured story banner and matrimonial match story cards</p>
                </div>
                <button
                  onClick={() => setStoryModal({
                    isOpen: true,
                    isEditing: false,
                    data: {
                      title: '',
                      tag: 'Featured Match',
                      quote: '',
                      shortDescription: '',
                      coverImage: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=800&q=80',
                      weddingDate: '2024',
                      groomName: '',
                      brideName: '',
                      featured: false,
                      displayOrder: (appContent?.successStories || []).length + 1,
                      enabled: true
                    }
                  })}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-pink-600 to-purple-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 press-scale"
                >
                  <Plus size={15} />
                  Add Success Story
                </button>
              </div>

              {/* Grid of Stories */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {(appContent?.successStories || []).map((story, idx) => (
                  <div
                    key={story.id || idx}
                    className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden group"
                  >
                    {/* Story Preview Photo */}
                    <div className="h-44 rounded-2xl relative overflow-hidden bg-slate-900 mb-3 shadow-inner">
                      <img
                        src={story.coverImage}
                        alt={story.title}
                        className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                      
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        {story.featured && (
                          <span className="bg-amber-400 text-amber-950 text-[9px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow">
                            <Star size={10} fill="currentColor" /> Featured
                          </span>
                        )}
                        <span className="bg-pink-500/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                          {story.tag || 'Success Story'}
                        </span>
                      </div>

                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <h4 className="text-sm font-black drop-shadow">{story.title}</h4>
                        <p className="text-[10px] text-white/80 font-medium mt-0.5">Married in {story.weddingDate || '2024'}</p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 italic line-clamp-2 px-1 mb-3">
                      "{story.quote || story.shortDescription}"
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className={`text-[10px] font-bold ${story.enabled ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {story.enabled ? '● Published' : '○ Hidden'}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setStoryModal({ isOpen: true, isEditing: true, data: story })}
                          className="p-2 rounded-xl bg-purple-50 text-purple-600 hover:bg-purple-100 transition-colors"
                          title="Edit Story"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          onClick={() => setDeleteConfirm({ isOpen: true, type: 'story', id: story.id, title: story.title })}
                          className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                          title="Delete Story"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
                </div>
              )}
            </div>
          )}

          {/* ─── TAB 4: CORE MEMBERS & LEADERSHIP ─── */}
          {activeTab === 'leadership' && (
            <div className="space-y-8">
              {/* 1. Community Head (President) Banner Section */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Community Head (President Banner)</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Edit the primary leadership card displayed on top of the Core Members section</p>
                  </div>
                  <button
                    onClick={() => setHeadModal({ isOpen: true, data: appContent?.coreMembers?.communityHead })}
                    className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 press-scale"
                  >
                    <Edit3 size={14} />
                    Edit Community Head
                  </button>
                </div>

                {/* Head Card Preview */}
                <div className="rounded-[24px] bg-gradient-to-r from-[#1e1145] via-[#2d1b69] to-[#4C1D95] p-5 text-white flex flex-col md:flex-row items-center justify-between gap-5 relative overflow-hidden shadow-xl">
                  <div className="flex items-center gap-4 relative z-10">
                    {isRealPhoto(appContent?.coreMembers?.communityHead?.avatar) ? (
                      <img
                        src={appContent.coreMembers.communityHead.avatar}
                        alt="Head Avatar"
                        className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400/60 shadow-md"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl border-2 border-amber-400/60 shadow-md bg-white/10 flex items-center justify-center text-[20px] font-black">
                        {getInitials(appContent?.coreMembers?.communityHead?.name || 'Head')}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-purple-500/80 text-white text-[9px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-purple-400/30">
                          {appContent?.coreMembers?.communityHead?.role || 'COMMUNITY HEAD (PRESIDENT)'}
                        </span>
                      </div>
                      <h4 className="text-base font-black text-white mt-1">
                        {appContent?.coreMembers?.communityHead?.name || 'Dr. Rajesh Agrawal'}
                      </h4>
                      <p className="text-purple-200/90 text-xs font-medium">
                        {[appContent?.coreMembers?.communityHead?.city, appContent?.coreMembers?.communityHead?.state].filter(Boolean).join(', ') || 'Indore, Madhya Pradesh'}
                        {appContent?.coreMembers?.communityHead?.termYears ? ` • Term: ${appContent.coreMembers.communityHead.termYears}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 relative z-10 text-xs font-bold text-purple-200">
                    <Phone size={14} className="text-purple-300" />
                    <span>{appContent?.coreMembers?.communityHead?.phone || '+91 98260 12345'}</span>
                  </div>
                </div>
              </div>

              {/* 2. Committee Members (Slider Cards) */}
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Core Committee Officers</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Officers shown in the horizontal slider cards on Member Home and Leadership pages</p>
                  </div>
                  <button
                    onClick={() => setCommitteeModal({
                      isOpen: true,
                      isEditing: false,
                      data: {
                        name: '',
                        role: 'Treasurer',
                        designation: 'Treasurer',
                        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
                        phone: '',
                        city: 'Indore',
                        displayOrder: (appContent?.coreMembers?.committee || []).length + 1,
                        enabled: true
                      }
                    })}
                    className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 press-scale"
                  >
                    <Plus size={14} />
                    Add Committee Member
                  </button>
                </div>

                {/* Committee Cards Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {(appContent?.coreMembers?.committee || []).map((member, idx) => (
                    <div
                      key={member.id || idx}
                      className="bg-slate-50 rounded-2xl p-3 border border-slate-200/80 flex flex-col items-center text-center justify-between relative group hover:shadow-md transition-all"
                    >
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-white mb-2 shadow-sm border border-slate-200">
                        <img src={member.avatar} alt={member.name} className="w-full h-full object-cover" />
                      </div>

                      <span className="text-[8.5px] font-black text-white px-2 py-0.5 rounded-md bg-purple-600 mb-1 max-w-full truncate">
                        {member.role || member.designation}
                      </span>

                      <h4 className="text-xs font-black text-slate-900 line-clamp-1">{member.name}</h4>
                      <p className="text-[10px] text-slate-500 font-medium truncate mt-0.5">{member.phone || member.city || 'Indore'}</p>

                      <div className="flex items-center gap-1 mt-2.5 pt-2 border-t border-slate-200/60 w-full justify-center">
                        <button
                          onClick={() => setCommitteeModal({ isOpen: true, isEditing: true, data: member })}
                          className="p-1.5 rounded-lg bg-white text-purple-600 hover:bg-purple-100 transition-colors shadow-2xs"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          onClick={() => setDeleteConfirm({ isOpen: true, type: 'committee', id: member.id, title: member.name })}
                          className="p-1.5 rounded-lg bg-white text-rose-600 hover:bg-rose-100 transition-colors shadow-2xs"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB 5: COMMUNITY CENSUS BANNER ─── */}
          {activeTab === 'census' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Form Controls */}
              <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Community Census Banner</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Upload a custom background photo or select a royal theme for the census card</p>
                  </div>
                  <button
                    onClick={handleSaveCensus}
                    disabled={saving}
                    className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50 press-scale"
                  >
                    <Save size={14} />
                    {saving ? 'Saving...' : 'Save Census Banner'}
                  </button>
                </div>

                {/* 1. Background Image Input & File Upload */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-black uppercase text-slate-500">
                      Background Image (URL or Upload)
                    </label>
                    <label className="cursor-pointer flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-xl transition-colors">
                      <Upload size={13} />
                      <span>Upload from Device</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUploadCensus}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={censusForm.backgroundImage}
                      onChange={(e) => setCensusForm({ ...censusForm, backgroundImage: e.target.value })}
                      placeholder="https://images.unsplash.com/photo-..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                    />
                    {censusForm.backgroundImage && (
                      <button
                        onClick={() => setCensusForm({ ...censusForm, backgroundImage: '' })}
                        className="px-3 py-2 text-xs font-bold text-slate-400 hover:text-slate-600 border border-slate-200 rounded-xl"
                        title="Clear Image"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. Curated Preset Backgrounds */}
                <div>
                  <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                    Or Choose a Curated Theme
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {CENSUS_PRESET_BACKGROUNDS.map((preset, idx) => {
                      const isSelected = censusForm.backgroundImage === preset.url;
                      return (
                        <div
                          key={idx}
                          onClick={() => setCensusForm({ ...censusForm, backgroundImage: preset.url })}
                          className={`group relative h-20 rounded-2xl overflow-hidden cursor-pointer border-2 transition-all ${
                            isSelected
                              ? 'border-purple-600 shadow-md ring-2 ring-purple-400/30 scale-[1.02]'
                              : 'border-slate-200 hover:border-purple-300'
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                          <span className="absolute bottom-1.5 left-2 right-2 text-[10px] font-bold text-white leading-tight truncate">
                            {preset.name}
                          </span>
                          {isSelected && (
                            <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center shadow">
                              <Check size={10} strokeWidth={3} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Overlay Darkness & Tint Controls */}
                <div className="p-4.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-slate-900">Text Legibility & Darkness Overlay</h4>
                      <p className="text-[11px] text-slate-500">Darkens the background photo so white text & statistics remain 100% readable</p>
                    </div>
                    <span className="text-xs font-black text-purple-700 bg-purple-100 px-2.5 py-1 rounded-lg">
                      {censusForm.overlayOpacity}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="30"
                    max="95"
                    step="5"
                    value={censusForm.overlayOpacity}
                    onChange={(e) => setCensusForm({ ...censusForm, overlayOpacity: Number(e.target.value) })}
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                  />

                  <div>
                    <label className="block text-[10.5px] font-black uppercase text-slate-500 mb-2">
                      Overlay Color Tint
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {OVERLAY_TINT_OPTIONS.map((tint) => {
                        const isSelected = censusForm.overlayGradient === tint.id;
                        return (
                          <button
                            key={tint.id}
                            type="button"
                            onClick={() => setCensusForm({ ...censusForm, overlayGradient: tint.id })}
                            className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-bold transition-all ${
                              isSelected
                                ? 'border-purple-600 bg-purple-50 text-purple-900 shadow-xs ring-1 ring-purple-500/20'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span className={`w-3.5 h-3.5 rounded-full ${tint.bgClass} shrink-0 shadow-xs`} />
                            <span className="truncate text-[11px]">{tint.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 4. Enable / Disable Toggle */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-purple-50/60 border border-purple-100">
                  <div>
                    <h4 className="text-xs font-black text-slate-900">Show Census Dashboard on Home Screen</h4>
                    <p className="text-[11px] text-slate-500">Enable or temporarily hide the Community Census banner</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={censusForm.enabled}
                      onChange={(e) => setCensusForm({ ...censusForm, enabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                  </label>
                </div>
              </div>

              {/* Right Column: Live Mobile Preview */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-black text-slate-700 px-1">
                  <Smartphone size={15} className="text-purple-600" />
                  <span>Live Mobile Preview</span>
                  <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 ml-auto">
                    Real-time
                  </span>
                </div>

                {/* Phone Mockup Frame */}
                <div className="bg-slate-950 p-4 rounded-[40px] shadow-2xl border-4 border-slate-800 max-w-[360px] mx-auto text-left">
                  {/* Speaker Bar & Camera notch */}
                  <div className="w-24 h-4 bg-slate-800 rounded-full mx-auto mb-3 flex items-center justify-center">
                    <div className="w-2.5 h-2.5 rounded-full bg-slate-900 border border-slate-700" />
                  </div>

                  {/* Mobile Screen Surface */}
                  <div className="bg-[#0f172a] rounded-[28px] p-3 overflow-hidden text-white space-y-3 min-h-[460px] flex flex-col justify-center">
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider px-1">
                      Member Home Preview
                    </p>

                    {/* Community Census Banner Card */}
                    <div
                      className="w-full rounded-[24px] shadow-xl border border-white/15 text-white relative overflow-hidden transition-all duration-300"
                      style={{
                        background: censusForm.backgroundImage
                          ? `url("${censusForm.backgroundImage}") center/cover no-repeat`
                          : 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 50%, #7C3AED 100%)'
                      }}
                    >
                      {/* Darkness Tint Overlay */}
                      <div
                        className="absolute inset-0 z-0 pointer-events-none"
                        style={{
                          background: censusForm.overlayGradient === 'dark'
                            ? `linear-gradient(135deg, rgba(15,23,42,${censusForm.overlayOpacity / 100}) 0%, rgba(30,27,75,${censusForm.overlayOpacity / 100}) 100%)`
                            : censusForm.overlayGradient === 'royal'
                            ? `linear-gradient(135deg, rgba(30,17,69,${censusForm.overlayOpacity / 100}) 0%, rgba(49,46,129,${censusForm.overlayOpacity / 100}) 100%)`
                            : censusForm.overlayGradient === 'magenta'
                            ? `linear-gradient(135deg, rgba(131,24,67,${censusForm.overlayOpacity / 100}) 0%, rgba(76,5,25,${censusForm.overlayOpacity / 100}) 100%)`
                            : `linear-gradient(135deg, rgba(76,29,149,${censusForm.overlayOpacity / 100}) 0%, rgba(109,40,217,${censusForm.overlayOpacity / 100}) 50%, rgba(124,58,237,${censusForm.overlayOpacity / 100}) 100%)`
                        }}
                      />

                      {/* Content Layer */}
                      <div className="relative z-10 p-3.5 pb-2">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="bg-white/20 text-white text-[8px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-white/10 backdrop-blur-md">
                            Community Census
                          </span>
                        </div>
                        <h4 className="text-[15px] font-black leading-tight tracking-tight text-white drop-shadow-sm">
                          {communityName} Census Dashboard
                        </h4>
                        <p className="text-white/80 text-[10px] mt-1 font-medium leading-tight">
                          Detailed breakdown of total members, men, women &amp; children
                        </p>

                        <button className="mt-2.5 mb-1 px-3 py-1 bg-white/15 border border-white/20 rounded-lg text-white text-[9.5px] font-bold flex items-center gap-1 backdrop-blur-md">
                          View Details <ArrowRight size={10} />
                        </button>
                      </div>

                      {/* Live Census Breakdown Grid */}
                      <div className="relative z-10 mx-2 mb-2 bg-white/10 backdrop-blur-md rounded-xl border border-white/15 grid grid-cols-4 divide-x divide-white/10 text-center py-2">
                        <div>
                          <p className="text-xs font-black text-white">15</p>
                          <p className="text-[8px] font-bold text-purple-200">Members</p>
                        </div>
                        <div>
                          <p className="text-xs font-black text-cyan-300">73%</p>
                          <p className="text-[8px] font-bold text-slate-300">Men</p>
                        </div>
                        <div>
                          <p className="text-xs font-black text-pink-300">27%</p>
                          <p className="text-[8px] font-bold text-slate-300">Women</p>
                        </div>
                        <div>
                          <p className="text-xs font-black text-emerald-300">0%</p>
                          <p className="text-[8px] font-bold text-slate-300">Kids</p>
                        </div>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[10px] text-slate-400 text-center">
                      ✨ The member app will automatically sync this background image immediately.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB 6: END OF FEED & FOOTER ARTWORK ─── */}
          {activeTab === 'footer' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Form Controls */}
              <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900">End of Feed &amp; Footer Artwork</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Customize the bottom illustration, hashtag watermark, and caught-up status card</p>
                  </div>
                  <button
                    onClick={handleSaveFooter}
                    disabled={saving}
                    className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50 press-scale"
                  >
                    <Save size={14} />
                    {saving ? 'Saving...' : 'Save Footer Artwork'}
                  </button>
                </div>

                {/* 1. Artwork Style Selector */}
                <div>
                  <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                    Artwork Display Mode
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setFooterForm({ ...footerForm, artworkType: 'svg' })}
                      className={`p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                        footerForm.artworkType === 'svg'
                          ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-400/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className={`p-2 rounded-xl shrink-0 ${footerForm.artworkType === 'svg' ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        <Sparkles size={16} />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-900">Heritage Vector (SVG)</h4>
                        <p className="text-[10.5px] text-slate-500 mt-0.5">Delicate cultural temple &amp; palace line art illustration</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFooterForm({ ...footerForm, artworkType: 'image' })}
                      className={`p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                        footerForm.artworkType === 'image'
                          ? 'border-purple-600 bg-purple-50/60 ring-2 ring-purple-400/20 shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className={`p-2 rounded-xl shrink-0 ${footerForm.artworkType === 'image' ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        <ImageIcon size={16} />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-900">Custom Photo / Image</h4>
                        <p className="text-[10.5px] text-slate-500 mt-0.5">Upload any temple, palace, or festival landmark photo</p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* 2. If Custom Photo is chosen */}
                {footerForm.artworkType === 'image' && (
                  <div className="space-y-4 p-4.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-black uppercase text-slate-500">
                        Custom Footer Image
                      </label>
                      <label className="cursor-pointer flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:text-purple-700 bg-purple-100/70 hover:bg-purple-100 px-3 py-1.5 rounded-xl transition-colors">
                        <Upload size={13} />
                        <span>Upload from Device</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUploadFooter}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={footerForm.backgroundImage}
                        onChange={(e) => setFooterForm({ ...footerForm, backgroundImage: e.target.value })}
                        placeholder="https://images.unsplash.com/photo-..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                      />
                      {footerForm.backgroundImage && (
                        <button
                          onClick={() => setFooterForm({ ...footerForm, backgroundImage: '' })}
                          className="px-3 py-2 text-xs font-bold text-slate-400 hover:text-slate-600 border border-slate-200 rounded-xl bg-white"
                          title="Clear Image"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-black uppercase text-slate-500 mb-2">
                        Or Pick a Curated Landmark
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {FOOTER_PRESET_BACKGROUNDS.map((preset, idx) => {
                          const isSelected = footerForm.backgroundImage === preset.url;
                          return (
                            <div
                              key={idx}
                              onClick={() => setFooterForm({ ...footerForm, backgroundImage: preset.url })}
                              className={`group relative h-20 rounded-2xl overflow-hidden cursor-pointer border-2 transition-all ${
                                isSelected
                                  ? 'border-purple-600 shadow-md ring-2 ring-purple-400/30 scale-[1.02]'
                                  : 'border-slate-200 hover:border-purple-300'
                              }`}
                            >
                              <img
                                src={preset.url}
                                alt={preset.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                              <span className="absolute bottom-1.5 left-2 right-2 text-[10px] font-bold text-white leading-tight truncate">
                                {preset.name}
                              </span>
                              {isSelected && (
                                <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center shadow">
                                  <Check size={10} strokeWidth={3} />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. Text Customization */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">
                      Hashtag Watermark Text
                    </label>
                    <input
                      type="text"
                      value={footerForm.hashtagText}
                      onChange={(e) => setFooterForm({ ...footerForm, hashtagText: e.target.value })}
                      placeholder="#ApniSamaj"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500 font-mono"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Displayed as the watermark branding at the end of the home feed</p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">
                      Status Card Title
                    </label>
                    <input
                      type="text"
                      value={footerForm.caughtUpTitle}
                      onChange={(e) => setFooterForm({ ...footerForm, caughtUpTitle: e.target.value })}
                      placeholder="You're all caught up!"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-1.5">
                      Status Card Subtitle
                    </label>
                    <input
                      type="text"
                      value={footerForm.caughtUpSubtitle}
                      onChange={(e) => setFooterForm({ ...footerForm, caughtUpSubtitle: e.target.value })}
                      placeholder="Check back later for new updates"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                {/* 4. Enable / Disable Toggle */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-purple-50/60 border border-purple-100">
                  <div>
                    <h4 className="text-xs font-black text-slate-900">Show End of Feed Section on Home Screen</h4>
                    <p className="text-[11px] text-slate-500">Enable or temporarily hide the bottom illustration and caught-up status</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={footerForm.enabled}
                      onChange={(e) => setFooterForm({ ...footerForm, enabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                  </label>
                </div>
              </div>

              {/* Right Column: Live Mobile Preview */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-black text-slate-700 px-1">
                  <Smartphone size={15} className="text-purple-600" />
                  <span>Live Mobile Preview</span>
                  <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 ml-auto">
                    Real-time
                  </span>
                </div>

                {/* Phone Mockup Frame */}
                <div className="bg-slate-950 p-4 rounded-[40px] shadow-2xl border-4 border-slate-800 max-w-[360px] mx-auto text-left">
                  {/* Speaker Bar & Camera notch */}
                  <div className="w-24 h-4 bg-slate-800 rounded-full mx-auto mb-3 flex items-center justify-center">
                    <div className="w-2.5 h-2.5 rounded-full bg-slate-900 border border-slate-700" />
                  </div>

                  {/* Mobile Screen Surface */}
                  <div className="bg-white rounded-[28px] overflow-hidden text-slate-900 relative min-h-[460px] flex flex-col justify-end">
                    {/* Simulated Previous feed post */}
                    <div className="p-3 bg-purple-50/50 border-b border-purple-100/50 mb-auto">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-purple-200 flex items-center justify-center text-[9px] font-bold text-purple-800">
                          {communityName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-800">Recent Community Post...</p>
                          <p className="text-[8px] text-slate-400">{communityName} · 2h ago</p>
                        </div>
                      </div>
                    </div>

                    {/* End of Feed Artwork Container */}
                    <div className="relative w-full h-[320px] flex flex-col items-center justify-end overflow-hidden pb-8 bg-gradient-to-b from-transparent to-purple-50/60">
                      {/* Background Artwork */}
                      {footerForm.artworkType === 'image' && footerForm.backgroundImage ? (
                        <img
                          src={footerForm.backgroundImage}
                          alt="Footer Artwork"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 w-full h-full pointer-events-none select-none text-purple-600">
                          <CityLandscape className="w-full h-full" />
                        </div>
                      )}

                      {/* Hashtag Watermark & Caught-Up Card */}
                      <div className="relative z-10 flex flex-col items-center px-4">
                        {/* Same as the app: an empty field is simply not shown */}
                        {footerForm.hashtagText?.trim() && (
                          <h3 className="text-purple-600/35 text-[34px] font-black italic tracking-tighter mb-2 drop-shadow-sm leading-none select-none">
                            {footerForm.hashtagText}
                          </h3>
                        )}
                        {(footerForm.caughtUpTitle?.trim() || footerForm.caughtUpSubtitle?.trim()) && (
                          <div className="bg-white/90 backdrop-blur-xl px-5 py-2 rounded-2xl border border-purple-200/40 shadow-sm flex flex-col items-center text-center">
                            {footerForm.caughtUpTitle?.trim() && (
                              <span className="text-slate-800 text-xs font-black tracking-wide">
                                {footerForm.caughtUpTitle}
                              </span>
                            )}
                            {footerForm.caughtUpSubtitle?.trim() && (
                              <span className="text-slate-500 text-[10px] font-medium mt-0.5">
                                {footerForm.caughtUpSubtitle}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-2 bg-slate-900 text-white text-[9.5px] text-center font-medium">
                      ✨ Bottom of Member Home Screen
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL: EXCLUSIVE FEATURE ─── */}
      {featureModal.isOpen && (
        <FeatureFormModal
          isOpen={featureModal.isOpen}
          isEditing={featureModal.isEditing}
          initialData={featureModal.data}
          onClose={() => setFeatureModal({ isOpen: false, isEditing: false, data: null })}
          onSave={handleSaveFeature}
          saving={saving}
        />
      )}

      {/* ─── MODAL: SUCCESS STORY ─── */}
      {storyModal.isOpen && (
        <StoryFormModal
          isOpen={storyModal.isOpen}
          isEditing={storyModal.isEditing}
          initialData={storyModal.data}
          onClose={() => setStoryModal({ isOpen: false, isEditing: false, data: null })}
          onSave={handleSaveStory}
          saving={saving}
        />
      )}

      {/* ─── MODAL: COMMUNITY HEAD ─── */}
      {headModal.isOpen && (
        <HeadFormModal
          isOpen={headModal.isOpen}
          initialData={headModal.data}
          onClose={() => setHeadModal({ isOpen: false, data: null })}
          onSave={handleSaveHead}
          saving={saving}
        />
      )}

      {/* ─── MODAL: COMMITTEE MEMBER ─── */}
      {committeeModal.isOpen && (
        <CommitteeFormModal
          isOpen={committeeModal.isOpen}
          isEditing={committeeModal.isEditing}
          initialData={committeeModal.data}
          onClose={() => setCommitteeModal({ isOpen: false, isEditing: false, data: null })}
          onSave={handleSaveCommittee}
          saving={saving}
        />
      )}

      {/* ─── MODAL: PROMOTIONAL SLIDING BANNER ─── */}
      {promoBannerModal.isOpen && (
        <PromoBannerModal
          isOpen={promoBannerModal.isOpen}
          isEditing={promoBannerModal.isEditing}
          initialData={promoBannerModal.data}
          onClose={() => setPromoBannerModal({ isOpen: false, isEditing: false, data: null })}
          onSave={handleSavePromoBanner}
          saving={saving}
        />
      )}

      {/* ─── MODAL: DELETE CONFIRMATION ─── */}
      {deleteConfirm.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 text-center space-y-4 animate-scale-up">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 size={24} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">Delete Item?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to remove <span className="font-bold text-slate-700">"{deleteConfirm.title}"</span>? This will take effect on member app immediately.
              </p>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                onClick={() => setDeleteConfirm({ isOpen: false, type: '', id: '', title: '' })}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (deleteConfirm.type === 'feature') handleDeleteFeature(deleteConfirm.id);
                  if (deleteConfirm.type === 'story') handleDeleteStory(deleteConfirm.id);
                  if (deleteConfirm.type === 'committee') handleDeleteCommittee(deleteConfirm.id);
                  if (deleteConfirm.type === 'promoBanner') handleDeletePromoBanner(deleteConfirm.id);
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black shadow-md hover:bg-rose-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── FORM MODAL COMPONENTS ───

const FeatureFormModal = ({ isOpen, isEditing, initialData, onClose, onSave, saving }) => {
  const [form, setForm] = useState(initialData || {});
  const imageInputRef = useRef(null);
  const [imageError, setImageError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setImageError('Please choose an image file.');
    if (file.size > 5 * 1024 * 1024) return setImageError('Image size should be under 5MB.');
    setImageError('');
    const reader = new FileReader();
    reader.onload = (event) => setForm((prev) => ({ ...prev, bgImage: event.target.result }));
    reader.onerror = () => setImageError('Could not read this image. Please try another file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto space-y-4 animate-scale-up text-left">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-black text-slate-900">{isEditing ? 'Edit Exclusive Feature' : 'Add Exclusive Feature'}</h3>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400"><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Feature Label / Title *</label>
            <input
              type="text"
              required
              value={form.label || ''}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="e.g. Professional Network"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Description / Subtitle</label>
            <input
              type="text"
              value={form.desc || ''}
              onChange={(e) => setForm({ ...form, desc: e.target.value })}
              placeholder="e.g. Find jobs & hire within community"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Target Route *</label>
              <input
                type="text"
                required
                value={form.path || ''}
                onChange={(e) => setForm({ ...form, path: e.target.value })}
                placeholder="/member/professionals"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Icon</label>
              <select
                value={form.icon || 'Briefcase'}
                onChange={(e) => setForm({ ...form, icon: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500 cursor-pointer"
              >
                {AVAILABLE_ICONS.map((ic) => (
                  <option key={ic} value={ic}>{ic}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Background Image</label>
            <input
              type="text"
              value={form.bgImage || ''}
              onChange={(e) => setForm({ ...form, bgImage: e.target.value })}
              placeholder="Paste an image URL or upload below"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
            <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            <button type="button" onClick={() => imageInputRef.current?.click()} className="mt-2 inline-flex items-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 hover:bg-purple-100">
              <Upload size={14} /> Upload image from device
            </button>
            <p className="mt-1 text-[10px] text-slate-500">Upload an image up to 5MB or paste a publicly accessible image URL.</p>
            {imageError && <p className="mt-1 text-[11px] font-semibold text-rose-600">{imageError}</p>}
            {form.bgImage && <img src={form.bgImage} alt="Feature background preview" className="mt-2 h-24 w-full rounded-xl border border-slate-200 object-cover" />}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <input
              type="checkbox"
              id="featEnabled"
              checked={form.enabled !== false}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
            />
            <label htmlFor="featEnabled" className="text-xs font-bold text-slate-700 cursor-pointer">
              Enabled & Visible on Member Home Screen
            </label>
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEditing ? 'Update Feature' : 'Add Feature'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const StoryFormModal = ({ isOpen, isEditing, initialData, onClose, onSave, saving }) => {
  const [form, setForm] = useState(initialData || {});
  const imageInputRef = useRef(null);
  const [imageError, setImageError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setImageError('Please choose an image file.');
    if (file.size > 5 * 1024 * 1024) return setImageError('Image size should be under 5MB.');
    setImageError('');
    const reader = new FileReader();
    reader.onload = (event) => setForm((prev) => ({ ...prev, coverImage: event.target.result }));
    reader.onerror = () => setImageError('Could not read this image. Please try another file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto space-y-4 animate-scale-up text-left">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-black text-slate-900">{isEditing ? 'Edit Success Story' : 'Add Success Story'}</h3>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400"><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Couple Names / Story Title *</label>
            <input
              type="text"
              required
              value={form.title || ''}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Rajesh & Priya Agrawal"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Tag / Badge</label>
              <input
                type="text"
                value={form.tag || ''}
                onChange={(e) => setForm({ ...form, tag: e.target.value })}
                placeholder="e.g. Featured Match"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Wedding Year / Date</label>
              <input
                type="text"
                value={form.weddingDate || ''}
                onChange={(e) => setForm({ ...form, weddingDate: e.target.value })}
                placeholder="e.g. 2024"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Quote / Story Snippet</label>
            <textarea
              rows={3}
              value={form.quote || form.shortDescription || ''}
              onChange={(e) => setForm({ ...form, quote: e.target.value, shortDescription: e.target.value })}
              placeholder="Found their life partner through ApniSamaj within 3 months of verified listing."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Cover Image</label>
            <input
              type="text"
              value={form.coverImage || ''}
              onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
              placeholder="Paste an image URL or upload below"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
            <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            <button type="button" onClick={() => imageInputRef.current?.click()} className="mt-2 inline-flex items-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 hover:bg-purple-100">
              <Upload size={14} /> Upload image from device
            </button>
            <p className="mt-1 text-[10px] text-slate-500">Upload an image up to 5MB or paste a publicly accessible image URL.</p>
            {imageError && <p className="mt-1 text-[11px] font-semibold text-rose-600">{imageError}</p>}
            {form.coverImage && <img src={form.coverImage} alt="Success story cover preview" className="mt-2 h-24 w-full rounded-xl border border-slate-200 object-cover" />}
          </div>

          <div className="flex items-center gap-5 pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={form.featured || false}
                onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400"
              />
              <span>Set as Featured Match (Top Banner)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={form.enabled !== false}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
              />
              <span>Published</span>
            </label>
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 text-white text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEditing ? 'Update Story' : 'Add Story'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const HeadFormModal = ({ isOpen, initialData, onClose, onSave, saving }) => {
  const [form, setForm] = useState(initialData || {});

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto space-y-4 animate-scale-up text-left">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-black text-slate-900">Edit Community Head (President)</h3>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400"><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={form.name || ''}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Dr. Rajesh Agrawal"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Role / Title *</label>
              <input
                type="text"
                required
                value={form.role || ''}
                onChange={(e) => setForm({ ...form, role: e.target.value, designation: e.target.value })}
                placeholder="Community Head (President)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Term Years</label>
              <input
                type="text"
                value={form.termYears || ''}
                onChange={(e) => setForm({ ...form, termYears: e.target.value })}
                placeholder="2024-2027"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">City</label>
              <input
                type="text"
                value={form.city || ''}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Indore"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Phone Number</label>
              <input
                type="text"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98260 12345"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Avatar / Photo URL</label>
            <input
              type="text"
              value={form.avatar || ''}
              onChange={(e) => setForm({ ...form, avatar: e.target.value })}
              placeholder="https://images.unsplash.com/photo-..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Update Head Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const CommitteeFormModal = ({ isOpen, isEditing, initialData, onClose, onSave, saving }) => {
  const [form, setForm] = useState(initialData || {});

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto space-y-4 animate-scale-up text-left">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-black text-slate-900">{isEditing ? 'Edit Committee Member' : 'Add Committee Member'}</h3>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400"><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={form.name || ''}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Ramesh Mittal"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Role / Designation *</label>
              <input
                type="text"
                required
                value={form.role || ''}
                onChange={(e) => setForm({ ...form, role: e.target.value, designation: e.target.value })}
                placeholder="Treasurer / Secretary"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Phone Number</label>
              <input
                type="text"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98262 33445"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">City</label>
              <input
                type="text"
                value={form.city || ''}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Indore"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Display Order</label>
              <input
                type="number"
                value={form.displayOrder || 1}
                onChange={(e) => setForm({ ...form, displayOrder: parseInt(e.target.value) || 1 })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Avatar / Photo URL</label>
            <input
              type="text"
              value={form.avatar || ''}
              onChange={(e) => setForm({ ...form, avatar: e.target.value })}
              placeholder="https://images.unsplash.com/photo-..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <input
              type="checkbox"
              id="commEnabled"
              checked={form.enabled !== false}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
            />
            <label htmlFor="commEnabled" className="text-xs font-bold text-slate-700 cursor-pointer">
              Active on Member Slider Cards
            </label>
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEditing ? 'Update Member' : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const PromoBannerModal = ({ isOpen, isEditing, initialData, onClose, onSave, saving }) => {
  const [form, setForm] = useState(initialData || {
    tag: '🎉 Grand Event',
    tagColor: 'from-amber-500 to-orange-500 text-white',
    title: '',
    subtitle: '',
    buttonText: 'View Details',
    link: '/member/events',
    image: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
    displayOrder: 1,
    enabled: true
  });
  const imageInputRef = useRef(null);
  const [imageError, setImageError] = useState('');

  const TAG_COLOR_OPTIONS = [
    { label: 'Amber Orange', value: 'from-amber-500 to-orange-500 text-white' },
    { label: 'Rose Pink', value: 'from-rose-500 to-pink-500 text-white' },
    { label: 'Blue Indigo', value: 'from-blue-600 to-indigo-600 text-white' },
    { label: 'Emerald Teal', value: 'from-emerald-600 to-teal-600 text-white' },
    { label: 'Purple Violet', value: 'from-purple-600 to-violet-700 text-white' }
  ];

  const LINK_PRESETS = [
    { label: '📅 Events', value: '/member/events' },
    { label: '💍 Matrimony', value: '/member/matrimonial' },
    { label: '💼 Career & Jobs', value: '/member/professional' },
    { label: '🙏 Donations', value: '/member/donation' },
    { label: '🕊️ Shradhanjali', value: '/member/shradhanjali' },
    { label: '🏠 Dharmashala', value: '/member/dharmashala' },
    { label: '📖 Directory', value: '/member/directory' }
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageError('Please choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Image size should be under 5MB.');
      return;
    }
    setImageError('');
    const reader = new FileReader();
    reader.onload = (event) => setForm((prev) => ({ ...prev, image: event.target.result }));
    reader.onerror = () => setImageError('Could not read this image. Please try another file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto space-y-4 animate-scale-up text-left">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-black text-slate-900">{isEditing ? 'Edit Sliding Banner' : 'Add New Sliding Banner'}</h3>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 cursor-pointer"><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Banner Headline / Title *</label>
            <input
              type="text"
              required
              value={form.title || ''}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. All India Samaj Mahasammelan 2026"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Subtitle / Description</label>
            <textarea
              rows={2}
              value={form.subtitle || ''}
              onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
              placeholder="e.g. Join 5,000+ members in Indore. Cultural performances, youth conclave & grand bhandara."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Badge Tag Text</label>
              <input
                type="text"
                value={form.tag || ''}
                onChange={(e) => setForm({ ...form, tag: e.target.value })}
                placeholder="🎉 Grand Event"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Tag Color Theme</label>
              <select
                value={form.tagColor || TAG_COLOR_OPTIONS[0].value}
                onChange={(e) => setForm({ ...form, tagColor: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500 cursor-pointer"
              >
                {TAG_COLOR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">CTA Button Text</label>
              <input
                type="text"
                value={form.buttonText || ''}
                onChange={(e) => setForm({ ...form, buttonText: e.target.value })}
                placeholder="View Event Details"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Display Order</label>
              <input
                type="number"
                value={form.displayOrder || 1}
                onChange={(e) => setForm({ ...form, displayOrder: parseInt(e.target.value) || 1 })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Target Click Destination Route / Link *</label>
            <input
              type="text"
              required
              value={form.link || ''}
              onChange={(e) => setForm({ ...form, link: e.target.value })}
              placeholder="/member/events or https://..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
            {/* Quick Suggestions */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {LINK_PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.value}
                  onClick={() => setForm({ ...form, link: p.value })}
                  className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${
                    form.link === p.value ? 'bg-purple-100 text-purple-700 border-purple-300' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-500 mb-1">Background Image</label>
            <input
              type="text"
              value={form.image || ''}
              onChange={(e) => setForm({ ...form, image: e.target.value })}
              placeholder="Paste an image URL, or upload an image below"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 outline-none focus:border-purple-500"
            />
            <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 hover:bg-purple-100"
            >
              <Upload size={14} /> Upload image from device
            </button>
            <p className="mt-1 text-[10px] text-slate-500">Upload an image (up to 5MB) or paste a publicly accessible image URL.</p>
            {imageError && <p className="mt-1 text-[11px] font-semibold text-rose-600">{imageError}</p>}
            {/* Image Preview */}
            {form.image && (
              <div className="mt-2 h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-900 relative">
                <img src={form.image} alt="Preview" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-xs font-bold">
                  Image Preview
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <input
              type="checkbox"
              id="promoEnabled"
              checked={form.enabled !== false}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
            />
            <label htmlFor="promoEnabled" className="text-xs font-bold text-slate-700 cursor-pointer">
              Active & Visible in Member Home Slider
            </label>
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-black shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : isEditing ? 'Update Banner' : 'Create Banner'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserAppEditsPage;
