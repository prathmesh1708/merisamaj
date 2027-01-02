const mongoose = require('mongoose');
const bcrypt = require('../utils/bcrypt');

const userSchema = new mongoose.Schema({
  // Basic Auth Fields
  phone: { type: String, required: true, unique: true },
  email: { type: String, unique: true, sparse: true },
  loginId: { type: String, unique: true, sparse: true },
  password: { type: String, required: true },
  plainPassword: { type: String }, // Stored purely for Admin visibility in Head Panel
  
  // Basic Profile Fields
  name: { type: String, required: true, trim: true },
  avatar: { type: String }, // URL from cloudinary or base64
  cover: { type: String }, // Cover image URL
  bio: { type: String, trim: true },
  about: { type: String, trim: true, default: 'Available' },
  gender: { type: String },
  dob: { type: Date },
  bloodGroup: { type: String },
  maritalStatus: { type: String },
  gotra: { type: String },
  familyType: { type: String },
  
  // Social Links
  facebook: { type: String },
  twitter: { type: String },
  linkedin: { type: String },
  
  // Community Fields
  /**
   * communityId — PRIMARY community isolation key (ObjectId ref to Community model).
   * This is the single source of truth for community membership.
   * The old `community` String field below is DEPRECATED and kept only for migration.
   */
  communityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
    index: true,
    default: null,
  },
  // @deprecated — use communityId (ObjectId) instead. Will be removed after migration.
  community: { type: String },
  subCommunity: { type: String },
  
  // Location Fields
  city: { type: String },
  district: { type: String },
  state: { type: String },
  pincode: { type: String },
  
  // Education & Profession
  qualification: { type: String },
  school: { type: String },
  passingYear: { type: String },
  profession: { type: String },
  company: { type: String },
  annualIncome: { type: String },
  workCity: { type: String },
  
  // Detailed Address
  houseNumber: { type: String },
  streetAddress: { type: String },
  landmark: { type: String },
  areaAddress: { type: String },
  pincodeAddress: { type: String },
  detailedAddress: { type: String },
  alternatePhone: { type: String },
  otpPhone: { type: String, default: '' }, // Non-unique mobile number used for Admin Login OTP
  alternateEmail: { type: String },
  
  // Profile Privacy Configuration
  isPrivate: { type: Boolean, default: false },
  phonePrivacy: { type: String, enum: ['public', 'followers', 'private'], default: 'followers' },
  emailPrivacy: { type: String, enum: ['public', 'followers', 'private'], default: 'followers' },
  familyPrivacy: { type: String, enum: ['public', 'followers', 'private'], default: 'followers' },
  
  // Family Members Array — legacy/denormalized view. The source of truth is the
  // Family + FamilyMember collections; services/familyService.js rewrites this array
  // whenever the family changes so older screens keep working.
  familyMembers: [{
    name: String,
    relation: String,
    age: String,
    dob: Date,
    gender: String,
    phone: String,
    mobile: String,
    gotra: String,
    maritalStatus: String,
    occupation: String,
    avatar: String,
    recordId: { type: mongoose.Schema.Types.ObjectId, ref: 'FamilyMember' },
    memberCode: String,
    approvalStatus: String,
    linkStatus: String
  }],

  // Family Tree (Samagra-style): shared Family ID + this person's own Member ID record
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', default: null, index: true },
  memberRecordId: { type: mongoose.Schema.Types.ObjectId, ref: 'FamilyMember', default: null },
  
  // Preferences (Matrimonial/Other)
  prefEducation: { type: String },
  prefAge: { type: String },
  prefHeight: { type: String },
  prefOccupation: { type: String },
  prefCity: { type: String },
  
  // Verification Flags
  isAadharVerified: { type: Boolean, default: false },
  // Set only by the server after a successful Aadhaar OTP (aadhaarKycService).
  // The full Aadhaar number is never stored. Who may see what is decided in
  // utils/aadhaarSerializer.js; DOB/gender/address/photo live encrypted in AadhaarKycRecord.
  // Name exactly as on the Aadhaar card — separate from the member's own `name`.
  aadhaarVerifiedName: { type: String, default: '', trim: true },
  // Hidden from every query unless explicitly selected (+field): self and Admin only.
  aadhaarLast4: { type: String, default: '', select: false },
  aadhaarVerifiedAt: { type: Date, default: null, select: false },
  aadhaarHash: { type: String, default: null, select: false, index: true },
  isFaceVerified: { type: Boolean, default: false },
  isPhoneVerified: { type: Boolean, default: true }, // Default true for development ease
  isEmailVerified: { type: Boolean, default: true }, // Default true for development ease
  
  // Centralized Status Fields
  // Bumped to end every login of this account at once (e.g. its community or
  // sub-community was deleted). Tokens carry it as `sv`; an older value is rejected.
  sessionVersion: { type: Number, default: 0 },
  // All 4 registration steps finished (utils/registration.js). false at registration,
  // true when the last step is saved; missing on accounts from before 2026-11-30.
  onboardingCompleted: { type: Boolean },
  // App language chosen with the language switcher; restored on the next login
  preferredLanguage: { type: String, enum: ['en', 'hi'] },
  // Set when the admin deleted this member's sub-community: the app asks them to
  // choose a sub-community again; cleared once they save one.
  mustChooseSubCommunity: { type: Boolean, default: false },
  // Community typed under "Other" that doesn't exist yet: the member waits while the
  // admin creates it (see CommunityRequest). Cleared once they get a community.
  requestedCommunity: { type: String, trim: true, default: '' },
  // Same for a sub-community typed under "Other": the member is in the community,
  // waiting for the admin to create this sub-community.
  requestedSubCommunity: { type: String, trim: true, default: '' },

  accountStatus: {
    type: String, 
    enum: ['active', 'inactive', 'blocked', 'deleted', 'pending verification'], 
    default: 'pending verification' 
  },
  verificationStatus: { 
    type: String, 
    enum: ['pending', 'verified', 'rejected'], 
    default: 'pending' // New users require approval by Community Head
  },
  registrationSource: {
    type: String,
    default: 'mobile'
  },
  // Who decided this member's community-membership request, so Heads can list
  // their Approved / Rejected requests (stamped by headDashboardController).
  membershipReview: {
    status: { type: String, enum: ['approved', 'rejected', null], default: null },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: null },
    note: { type: String, trim: true, default: '' }
  },
  
  // Preferences
  notificationPreferences: {
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: true },
    push: { type: Boolean, default: true },
    announcements: { type: Boolean, default: true }
  },
  
  // FCM Device tokens for notifications
  deviceTokens: [{ type: String }],
  
  // Audit fields
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  country: { type: String, default: 'India' },
  
  // Referral & Rewards Fields
  referralCode: { type: String, default: undefined },
  referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  pointsBalance: { type: Number, default: 0 },
  pointsReserved: { type: Number, default: 0, min: 0 },
  // Lifetime points earned (never goes down) and points paid out as cash
  totalPointsEarned: { type: Number, default: 0 },
  pointsRedeemed: { type: Number, default: 0 },
  // Idempotency keys for wallet increments, so reward retries cannot double-credit.
  processedRewardEventKeys: { type: [String], default: [] },
  // Membership & Subscription Fields
  isPremium: { type: Boolean, default: false },
  membershipPlan: { type: String, default: '' },
  membershipExpiry: { type: String, default: '' },
  membershipStartDate: { type: String, default: '' },
  matrimonySubscription: { type: mongoose.Schema.Types.Mixed, default: null },
  // App plan (services/membershipService.js keeps these in step with the real subscription)
  proBadge: { type: Boolean, default: false },
  appFeatures: { type: mongoose.Schema.Types.Mixed, default: null },
  appPinUsage: { month: { type: String, default: '' }, count: { type: Number, default: 0 } },

  role: { 
    type: String, 
    enum: ['user', 'admin', 'head', 'sub_head', 'admin_sub_head'], 
    default: 'user' 
  },

  // Discriminates sub-head category: admin sub-head, community sub-head, or local sub-head
  subHeadType: {
    type: String,
    enum: ['admin', 'community', 'local'],
    default: null
  },

  // Sub-Leader Hierarchy Fields
  parentHeadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  // Discriminates the purpose of a sub_head account created by an Admin or Head
  // (e.g. Leadership team member vs. Local Head module vs Admin/Community/Local Sub-Head)
  accountType: { 
    type: String, 
    enum: ['leadership', 'local_head', 'admin_sub_head', 'community_sub_head', 'local_sub_head', 'community_head', 'head'] 
  },
  designation: { type: String, default: 'Member' },
  department: { type: String },
  // Leadership "Group" label (Group 1, Group 2, ...) — scopes a Community Head /
  // Local Head and their own sub-heads (matched via parentHeadId) into a display
  // section on the member-facing leadership directory. Was previously being set
  // by several controllers without being declared here, so it was silently
  // dropped by Mongoose's strict mode on every save.
  group: { type: String, default: 'Group 1', trim: true },

  // "Mantri Mandal" (मंत्री मंडल) — a display-only committee a Head curates by
  // picking EXISTING members. Listed under their Sub-Heads on the leadership
  // directory, but these are plain members with no role/accountType change and
  // no headPermissions — purely a recognition list, not a hierarchy level.
  mantriMandal: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    designation: { type: String, default: '' },
    addedAt: { type: Date, default: Date.now }
  }],
  // Whether this Group's section (this Head + their Sub-Heads) is shown on the
  // member-facing Home/Leadership directory. Lives on every member of the group
  // (set together via the "rename/visibility" group action) so any of them can be
  // used to resolve it, but the group's own Head is the authoritative source.
  groupVisibleOnHome: { type: Boolean, default: true },
  termYears: { type: String, default: '2024-2027' },
  joiningDate: { type: Date },
  socialLinks: {
    facebook: { type: String },
    twitter: { type: String },
    linkedin: { type: String },
    whatsapp: { type: String }
  },

  // Assigned communities for Head users (array of ObjectIds for multiple assignments)
  assignedCommunityIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Community',
  }],
  
  // Granular module permissions for Admin Sub-Head users
  adminPermissions: {
    canViewDashboard: { type: Boolean, default: true },
    
    // User & Community Management
    canViewUsers: { type: Boolean, default: false },
    canAddUsers: { type: Boolean, default: false },
    canEditUsers: { type: Boolean, default: false },
    canDeleteUsers: { type: Boolean, default: false },
    canManageCommunities: { type: Boolean, default: false },
    canManageCommunityHeads: { type: Boolean, default: false },
    canManageCities: { type: Boolean, default: false },

    // Platform Modules
    canManageMatrimonial: { type: Boolean, default: false },
    canManageEvents: { type: Boolean, default: false },
    canManageProfessionals: { type: Boolean, default: false },
    canManageDonations: { type: Boolean, default: false },
    canManageFunds: { type: Boolean, default: false },
    canManageDharmashala: { type: Boolean, default: false },
    canManageObituaries: { type: Boolean, default: false },
    canManageCensus: { type: Boolean, default: false },
    canManageLeadership: { type: Boolean, default: false },
    canManageInvitations: { type: Boolean, default: false },
    canManageVoting: { type: Boolean, default: false },

    // Social Management
    canManageSocial: { type: Boolean, default: false },

    // Content, System & Operations
    canManageSubscriptions: { type: Boolean, default: false },
    canManageReferrals: { type: Boolean, default: false },
    canViewReports: { type: Boolean, default: false },
    canSendNotifications: { type: Boolean, default: false },
    canManageShortcuts: { type: Boolean, default: false },
    canManageAppContent: { type: Boolean, default: false },
    canManageSupport: { type: Boolean, default: false },
    canManageSubHeads: { type: Boolean, default: false },
    canManageConfig: { type: Boolean, default: false }
  },

  // Hierarchical module access (Master Admin → Community Head → Local Head → Sub-Head).
  // Which Head-panel modules (config/moduleCatalog.js) this user received from their
  // parent. Effective access is always intersected with the parent's effective
  // access, so a child can never hold a module its parent doesn't have.
  //   restricted=false → inherits every module the parent has (default; pre-existing accounts)
  //   restricted=true  → only `modules` (and only while the parent still has them)
  moduleAccess: {
    restricted: { type: Boolean, default: false },
    modules:    { type: [String], default: [] },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt:  { type: Date, default: null }
  },

  // Granular module permissions for Community & Local Sub-Head users
  headPermissions: {
    canViewDashboard: { type: Boolean, default: true },
    
    // Members
    canViewMembers: { type: Boolean, default: true },
    canAddMembers: { type: Boolean, default: false },
    canEditMembers: { type: Boolean, default: false },
    canRemoveMembers: { type: Boolean, default: false },
    canExportMembers: { type: Boolean, default: false },
    
    // Matrimonial
    canViewProfiles: { type: Boolean, default: true },
    canApproveProfiles: { type: Boolean, default: false },
    canEditProfiles: { type: Boolean, default: false },
    
    // Events
    canViewEvents: { type: Boolean, default: true },
    canCreateEvents: { type: Boolean, default: false },
    canEditEvents: { type: Boolean, default: false },
    canDeleteEvents: { type: Boolean, default: false },
    canManageBookings: { type: Boolean, default: false },
    
    // Donations
    canViewDonations: { type: Boolean, default: true },
    canCreateDonationCampaigns: { type: Boolean, default: false },
    canManageExpenses: { type: Boolean, default: false },
    // Can mark a pending Cash donation as physically collected — only within
    // the donor's own Community Head / Local Head hierarchy (checked at
    // request time, not just this flag). Admin always bypasses via authorizeModule.
    canCollectCashDonations: { type: Boolean, default: false },

    // Funds
    canViewFunds: { type: Boolean, default: true },
    canManageFunds: { type: Boolean, default: false },

    // Leadership & Sub-Heads
    canViewLeadership: { type: Boolean, default: true },
    canManageLeadership: { type: Boolean, default: false },
    canManageSubHeads: { type: Boolean, default: false },
    canManageLocalCommunity: { type: Boolean, default: false },

    // Dharmashala
    canViewDharmashala: { type: Boolean, default: true },
    canManageDharmashala: { type: Boolean, default: false },

    // Social Feed
    canViewSocial: { type: Boolean, default: true },
    canManageSocial: { type: Boolean, default: false },

    // Community Kitchen / Food
    canViewKitchen: { type: Boolean, default: true },
    canManageKitchen: { type: Boolean, default: false },

    // Professional Directory
    canViewDirectory: { type: Boolean, default: true },
    canManageDirectory: { type: Boolean, default: false },

    // Invitations & Obituary
    canViewInvitations: { type: Boolean, default: true },
    canCreateInvitations: { type: Boolean, default: false },
    canManageInvitations: { type: Boolean, default: false },
    canViewObituary: { type: Boolean, default: true },
    canManageObituary: { type: Boolean, default: false },
    
    // Elections & Home Content
    canViewElections: { type: Boolean, default: true },
    canManageElections: { type: Boolean, default: false },
    canViewHomeContent: { type: Boolean, default: true },
    canManageHomeContent: { type: Boolean, default: false },

    // Census & Reports & Notifications
    canViewCensus: { type: Boolean, default: true },
    canManageCensus: { type: Boolean, default: false },
    canSendNotifications: { type: Boolean, default: false },
    canViewReports: { type: Boolean, default: true }
  },

  accountDetails: {
    bankName: { type: String, default: '', trim: true },
    accountNumber: { type: String, default: '', trim: true },
    ifscCode: { type: String, default: '', trim: true },
    upiId: { type: String, default: '', trim: true },
    accountHolderName: { type: String, default: '', trim: true },
    qrCode: { type: String, default: '', trim: true }
  }
}, {
  timestamps: true
});

userSchema.index(
  { referralCode: 1 },
  { unique: true, name: 'uniq_user_referral_code', partialFilterExpression: { referralCode: { $type: 'string', $gt: '' } } }
);

// Concurrent OTP confirmations must never link one Aadhaar to two accounts.
userSchema.index(
  { aadhaarHash: 1, isAadharVerified: 1 },
  {
    unique: true,
    name: 'uniq_verified_aadhaar',
    partialFilterExpression: { isAadharVerified: true, aadhaarHash: { $type: 'string', $gt: '' } }
  }
);

// Password Hash Middleware
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password method
userSchema.methods.matchPassword = async function (enteredPassword) {
  if (this.plainPassword && this.plainPassword === enteredPassword) return true;
  if (this.password === enteredPassword) return true;
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (e) {
    return false;
  }
};

// Compound Indexes for fast Admin & Member queries
userSchema.index({ role: 1, accountStatus: 1, createdAt: -1 });
userSchema.index({ role: 1, verificationStatus: 1, createdAt: -1 });
userSchema.index({ role: 1, communityId: 1, createdAt: -1 });
userSchema.index({ role: 1, city: 1, createdAt: -1 });
userSchema.index({ role: 1, accountStatus: 1, communityId: 1, designation: 1 });

const User = mongoose.model('User', userSchema);

module.exports = User;
