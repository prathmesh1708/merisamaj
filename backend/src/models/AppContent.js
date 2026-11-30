const mongoose = require('mongoose');

const exclusiveFeatureSchema = new mongoose.Schema({
  id: { type: String, required: true },
  label: { type: String, required: true, trim: true },
  desc: { type: String, default: '', trim: true },
  path: { type: String, required: true, default: '/member/directory' },
  state: { type: mongoose.Schema.Types.Mixed, default: null },
  icon: { type: String, default: 'Briefcase' },
  bgImage: { 
    type: String, 
    default: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=600&q=80' 
  },
  displayOrder: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true }
}, { _id: false });

const successStorySchema = new mongoose.Schema({
  id: { type: String, required: true },
  title: { type: String, required: true, trim: true },
  tag: { type: String, default: 'Featured Match', trim: true },
  quote: { type: String, default: '', trim: true },
  shortDescription: { type: String, default: '', trim: true },
  coverImage: { 
    type: String, 
    default: ''
  },
  weddingDate: { type: String, default: '' },
  groomName: { type: String, default: '' },
  brideName: { type: String, default: '' },
  featured: { type: Boolean, default: false },
  displayOrder: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true }
}, { _id: false });

const committeeMemberSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  role: { type: String, default: 'Executive Member', trim: true },
  designation: { type: String, default: 'Executive Member', trim: true },
  avatar: { 
    type: String, 
    default: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80' 
  },
  phone: { type: String, default: '' },
  city: { type: String, default: 'Indore' },
  displayOrder: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true }
}, { _id: false });

// A Local Head's per-city override of the home hero banner — lets members in
// that specific city see a banner their own Local Head set, instead of the
// community-wide default below. Looked up by matching `city` to the viewing
// member's own `city` field (see memberAppContentController.getMemberAppContent).
const locationHeroBannerSchema = new mongoose.Schema({
  city: { type: String, required: true, trim: true },
  backgroundImage: { type: String, default: '' },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  buttonText: { type: String, default: '' },
  buttonLink: { type: String, default: '/member/directory' },
  enabled: { type: Boolean, default: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  updatedAt: { type: Date, default: Date.now }
}, { _id: false });

const promotionalBannerSchema = new mongoose.Schema({
  id: { type: String, required: true },
  tag: { type: String, default: 'Announcement', trim: true },
  tagColor: { type: String, default: 'from-purple-600 to-indigo-600 text-white', trim: true },
  title: { type: String, required: true, trim: true },
  subtitle: { type: String, default: '', trim: true },
  buttonText: { type: String, default: 'View Details', trim: true },
  link: { type: String, default: '/member/events', trim: true },
  image: { 
    type: String, 
    default: '',
    trim: true 
  },
  accentColor: { type: String, default: '#7C3AED' },
  displayOrder: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true }
}, { _id: false });

const appContentSchema = new mongoose.Schema({
  communityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    required: true,
    unique: true,
    index: true
  },
  promotionalBanners: {
    type: [promotionalBannerSchema],
    default: []
  },
  heroBanner: {
    backgroundImage: {
      type: String,
      default: ''
    },
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    buttonText: { type: String, default: '' },
    buttonLink: { type: String, default: '/member/directory' },
    enabled: { type: Boolean, default: true }
  },
  locationHeroBanners: {
    type: [locationHeroBannerSchema],
    default: []
  },
  exclusiveFeatures: {
    type: [exclusiveFeatureSchema],
    default: []
  },
  successStories: {
    type: [successStorySchema],
    default: []
  },
  coreMembers: {
    communityHead: {
      name: { type: String, default: 'Dr. Rajesh Agrawal' },
      role: { type: String, default: 'Community Head (President)' },
      designation: { type: String, default: 'Community Head (President)' },
      avatar: { type: String, default: '' }, // only a real uploaded photo
      city: { type: String, default: 'Indore' },
      state: { type: String, default: 'Madhya Pradesh' },
      phone: { type: String, default: '+91 98260 12345' },
      termYears: { type: String, default: '2024-2027' },
      enabled: { type: Boolean, default: true }
    },
    committee: {
      type: [committeeMemberSchema],
      default: []
    }
  },
  donationBanner: {
    badge: { type: String, default: 'Community Welfare' },
    title: { type: String, default: 'Empower & Support Community Causes' },
    subtitle: {
      type: String,
      default: 'Your generous contributions directly fund medical emergencies, education scholarships, temple development, and social welfare initiatives.'
    },
    bannerImage: { type: String, default: '' },
    enabled: { type: Boolean, default: true }
  },
  censusBanner: {
    backgroundImage: {
      type: String,
      default: ''
    },
    overlayOpacity: {
      type: Number,
      default: 75
    },
    overlayGradient: {
      type: String,
      default: 'purple' // 'purple' | 'dark' | 'indigo' | 'royal'
    },
    enabled: {
      type: Boolean,
      default: true
    }
  },
  footerArtwork: {
    artworkType: {
      type: String,
      default: 'svg' // 'svg' | 'image'
    },
    backgroundImage: {
      type: String,
      default: ''
    },
    hashtagText: {
      type: String,
      default: '#ApniSamaj'
    },
    caughtUpTitle: {
      type: String,
      default: "You're all caught up!"
    },
    caughtUpSubtitle: {
      type: String,
      default: 'Check back later for new updates'
    },
    enabled: {
      type: Boolean,
      default: true
    }
  }
}, { timestamps: true });

// Sub-community content uses its own collection so existing community-wide
// documents and their unique communityId index remain compatible.
const subCommunityAppContentSchema = appContentSchema.clone();
// clone() copies the path's already-registered `unique` index, so flipping
// options.unique is not enough — reset the path index to a plain one. Only the
// compound (communityId, subCommunity) index below may be unique, otherwise a
// community can hold content for just one of its sub-communities (E11000).
subCommunityAppContentSchema.path('communityId').options.unique = false;
subCommunityAppContentSchema.path('communityId').index(true);
subCommunityAppContentSchema.add({
  subCommunity: { type: String, required: true, trim: true }
});
subCommunityAppContentSchema.index({ communityId: 1, subCommunity: 1 }, { unique: true });

// Location (city) content, set by the admin for one city of a community, or one city
// of one sub-community. Members in that city see it instead of the sub-community /
// community content (see memberAppContentController). Starts as a copy of the parent.
const locationAppContentSchema = appContentSchema.clone();
locationAppContentSchema.path('communityId').options.unique = false;
locationAppContentSchema.path('communityId').index(true);
locationAppContentSchema.add({
  subCommunity: { type: String, default: '', trim: true }, // '' = the whole community
  city: { type: String, required: true, trim: true },      // as shown to the admin
  cityKey: { type: String, required: true, lowercase: true, trim: true } // for matching
});
locationAppContentSchema.index({ communityId: 1, subCommunity: 1, cityKey: 1 }, { unique: true });

// Sections a sub-community / location has edited for itself. Every other section
// follows the level above (location → sub-community → community), so a later
// community-wide change still reaches its members. `undefined` = an older copy made
// before this existed: it owns every section until the admin hands one back.
const CONTENT_SECTIONS = [
  'heroBanner', 'locationHeroBanners', 'promotionalBanners', 'exclusiveFeatures',
  'successStories', 'coreMembers', 'donationBanner', 'censusBanner', 'footerArtwork'
];
[subCommunityAppContentSchema, locationAppContentSchema].forEach(schema => schema.add({
  customizedSections: { type: [{ type: String, enum: CONTENT_SECTIONS }], default: undefined }
}));

module.exports = mongoose.model('AppContent', appContentSchema);
module.exports.CONTENT_SECTIONS = CONTENT_SECTIONS;
module.exports.SubCommunityAppContent = mongoose.model('SubCommunityAppContent', subCommunityAppContentSchema);
module.exports.LocationAppContent = mongoose.model('LocationAppContent', locationAppContentSchema);
