const mongoose = require('mongoose');

const photoSchema = new mongoose.Schema({
  url:        { type: String, required: true },
  publicId:   { type: String },           // Cloudinary public_id for deletion
  isPrimary:  { type: Boolean, default: false },
  isVerified: { type: Boolean, default: true },
  status:     { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
  uploadedAt: { type: Date, default: Date.now },
  // Separate blurred copy shown to members who aren't connected yet when the profile
  // is private (made by services/matrimonialPhotoBlur.js; the clear URL is never sent to them)
  blurredUrl:      { type: String },
  blurredPublicId: { type: String },
  blurLevel:       { type: Number }   // blur strength the copy was made with
}, { _id: true });

const matrimonialProfileSchema = new mongoose.Schema(
  {
    // ─── Core Reference ───────────────────────────────────────────────────────
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,  // One profile per user
      index: true
    },
    communityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Community',
      index: true
    },

    // ─── Profile Status & Visibility ──────────────────────────────────────────
    status: {
      type: String,
      enum: ['draft', 'pending', 'active', 'hidden', 'suspended', 'married', 'deleted'],
      default: 'active',
      index: true
    },
    visibility: {
      type: String,
      enum: ['public', 'all_members', 'my_community', 'private'],
      default: 'all_members',
      index: true
    },
    visibilitySettings: {
      otherCommunities: {
        enabled: { type: Boolean, default: true },
        scope: { type: String, enum: ['all', 'selected'], default: 'all' },
        selectedCommunities: { type: [String], default: [] }
      },
      myCommunity: {
        enabled: { type: Boolean, default: true },
        scope: { type: String, default: 'all' }
      },
      mySubCommunity: {
        enabled: { type: Boolean, default: true },
        scope: { type: String, default: 'all' },          // 'all' | 'selected'
        selectedSubCommunities: { type: [String], default: [] }
      },
      allSubCommunities: {
        enabled: { type: Boolean, default: false },
        scope: { type: String, enum: ['all', 'selected'], default: 'all' },
        selectedSubCommunities: { type: [String], default: [] }
      },
      // Viewer filters: narrow the community audience above. Enforced only when
      // viewerFiltersActive (saved from the settings screen); see matrimonialCommunityScope.
      aadharVerifiedOnly: { type: Boolean, default: false },
      communityVerifiedOnly: { type: Boolean, default: false },
      selectedLocations: {
        enabled: { type: Boolean, default: false },
        locations: { type: [String], default: [] }
      },
      viewerFiltersActive: { type: Boolean, default: false },
      visibleOnlyAfterAccept: { type: Boolean, default: true }
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'verified',
      index: true
    },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt:  { type: Date },

    // ─── Profile Completion Tracking ─────────────────────────────────────────
    // Recalculated on every save (services/matrimonialCompletion.js)
    profileCompletion: {
      percentage:        { type: Number, default: 0 },
      completedSections: { type: [String], default: [] },   // completed item keys
      missing: {                                            // what the member still has to fill
        type: [{ _id: false, key: String, label: String, screen: String }],
        default: []
      }
    },

    // ─── Contact Sharing Preferences (post-acceptance) ───────────────────────
    contactSharing: {
      phone: { type: Boolean, default: false },
      email: { type: Boolean, default: false }
    },

    // ─── Privacy & Security Preferences ──────────────────────────────────────
    privacy: {
      showPhoneOnlyAfterAccept:   { type: Boolean, default: true },
      incognitoMode:               { type: Boolean, default: false },
      protectPhotosScreenshot:     { type: Boolean, default: true }
    },

    // ─── Personal Details ─────────────────────────────────────────────────────
    personal: {
      fullName:      { type: String, index: true },
      gender:        { type: String, enum: ['male', 'female', 'other'], index: true },
      dateOfBirth:   { type: Date, index: true },   // Age is always calculated dynamically
      height:        { type: Number },               // in cm
      weight:        { type: Number },               // in kg
      managedBy: { type: String, enum: ['Self', 'Father', 'Mother', 'Brother', 'Sister', 'Other'] },
      maritalStatus: { type: String, index: true },  // Single, Divorced, Widowed…
      religion:      { type: String, index: true },
      community:     { type: String, index: true },
      gotra:         { type: String },
      motherTongue:  { type: String },
      // Physically challenged / disability (Divyang). Type is kept only when hasDisability is true.
      hasDisability:  { type: Boolean, default: false, index: true },
      disabilityType: { type: String, trim: true, maxlength: 100, default: '' }
    },

    // ─── Photos ───────────────────────────────────────────────────────────────
    photos: { type: [photoSchema], default: [] },

    // ─── Education & Profession ───────────────────────────────────────────────
    education: {
      highestQualification: { type: String, index: true },
      college:              { type: String },
      profession:           { type: String, index: true },
      occupation:           { type: String },
      company:              { type: String },
      annualIncome:         { type: String, index: true }
    },

    // ─── Family Details ───────────────────────────────────────────────────────
    family: {
      fatherName:       { type: String },
      fatherOccupation: { type: String },
      motherName:       { type: String },
      motherOccupation: { type: String },
      brothers:         { type: Number, default: 0 },
      sisters:          { type: Number, default: 0 },
      familyType:       { type: String },   // Nuclear, Joint, Extended
      familyValues:     { type: String }    // Traditional, Moderate, Liberal
    },

    // ─── Lifestyle ────────────────────────────────────────────────────────────
    lifestyle: {
      diet:         { type: String },  // Vegetarian, Non-Vegetarian, Vegan…
      smoking:      { type: String },  // Never, Occasionally, Regularly
      drinking:     { type: String },  // Never, Occasionally, Regularly
      disabilities: { type: String },
      hobbies:      { type: [String], default: [] }
    },

    // ─── Location ─────────────────────────────────────────────────────────────
    location: {
      country:  { type: String, default: 'India' },
      state:    { type: String, index: true },
      city:     { type: String, index: true },
      address:  { type: String }
    },

    // ─── Partner Preferences ─────────────────────────────────────────────────
    preferences: {
      ageMin:        { type: Number },
      ageMax:        { type: Number },
      heightMin:     { type: Number },
      heightMax:     { type: Number },
      religion:      { type: String },
      community:     { type: String },
      occupation:    { type: String },
      education:     { type: String },
      incomeMin:     { type: String },
      city:          { type: String },
      maritalStatus: { type: String }
    },

    // ─── Horoscope (Optional) ─────────────────────────────────────────────────
    horoscope: {
      manglik:             { type: String },   // Yes, No, Anshik
      isHoroscopeAvailable:{ type: Boolean, default: false },
      birthTime:           { type: String },
      birthPlace:          { type: String }
    },

    // ─── About ────────────────────────────────────────────────────────────────
    about: {
      biography:           { type: String },
      partnerExpectations: { type: String }
    },

    // ─── Activity & Analytics ─────────────────────────────────────────────────
    lastActiveAt:    { type: Date, default: Date.now, index: true },
    totalProfileViews:   { type: Number, default: 0 },
    monthlyProfileViews: { type: Number, default: 0 },
    weeklyProfileViews:  { type: Number, default: 0 },

    // ─── Marital Lifecycle ────────────────────────────────────────────────────────
    // Tracks progress: single → connected → married
    maritalLifecycle: {
      type: String,
      enum: ['single', 'connected', 'married'],
      default: 'single',
      index: true
    },

    // ─── Marriage / Closure Fields ────────────────────────────────────────────
    isClosed: { type: Boolean, default: false, index: true },   // Removed from all matchmaking
    closedAt: { type: Date },
    marriageConfirmedWith: {                                     // Partner's userId
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    marriageRequestId: {                                         // The MarriageRequest that closed this profile
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MarriageRequest'
    },
    allowPublicStory: { type: Boolean, default: false, index: true },
    // Earlier marriages that ended (member reopened their profile as Divorced/Widowed…)
    previousMarriages: [{
      partnerUserId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      marriageRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'MarriageRequest' },
      marriedAt:         { type: Date },
      endedAt:           { type: Date, default: Date.now },
      newMaritalStatus:  { type: String },
      note:              { type: String, trim: true }
    }],

    // ─── Soft Delete ─────────────────────────────────────────────────────────
    isDeleted:  { type: Boolean, default: false, index: true },
    deletedAt:  { type: Date },

    // ─── Audit ───────────────────────────────────────────────────────────────
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

// ─── Compound Indexes for Search Performance ──────────────────────────────────
matrimonialProfileSchema.index({ status: 1, visibility: 1, isDeleted: 1 });
matrimonialProfileSchema.index({ status: 1, isDeleted: 1, isClosed: 1, 'personal.gender': 1, createdAt: -1 });
matrimonialProfileSchema.index({ 'personal.community': 1, 'personal.gender': 1 });
matrimonialProfileSchema.index({ 'personal.gender': 1, 'personal.community': 1, status: 1 });
matrimonialProfileSchema.index({ 'location.city': 1, 'location.state': 1 });
matrimonialProfileSchema.index({ 'personal.gender': 1, 'location.state': 1, 'location.city': 1 });
matrimonialProfileSchema.index({ 'personal.dateOfBirth': 1, 'personal.gender': 1 });
matrimonialProfileSchema.index({ lastActiveAt: -1, status: 1 });
matrimonialProfileSchema.index({ verificationStatus: 1, status: 1 });
matrimonialProfileSchema.index({ 'personal.gender': 1, 'lifestyle.diet': 1 });

// ─── Virtual: Age (calculated dynamically) ────────────────────────────────────
matrimonialProfileSchema.virtual('age').get(function () {
  if (!this.personal || !this.personal.dateOfBirth) return null;
  const today = new Date();
  const birth  = new Date(this.personal.dateOfBirth);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
});

matrimonialProfileSchema.set('toJSON',   { virtuals: true });
matrimonialProfileSchema.set('toObject', { virtuals: true });

// Disability type only makes sense when the member said they have one;
// a "Yes" also needs a type.
matrimonialProfileSchema.pre('validate', function () {
  if (!this.personal) return;
  const raw = this.personal.hasDisability;
  this.personal.hasDisability = raw === true || raw === 'true' || raw === 'Yes';
  if (!this.personal.hasDisability) {
    this.personal.disabilityType = '';
  } else if (!String(this.personal.disabilityType || '').trim()) {
    this.invalidate('personal.disabilityType', 'Please enter the type of disability.');
  }
});

// Completion is always derived from the data, so it can never go stale
// (profile edits, photo uploads/deletes, preferences all go through save()).
matrimonialProfileSchema.pre('save', function () {
  const { calculateCompletion } = require('../services/matrimonialCompletion');
  this.profileCompletion = calculateCompletion(this);
});

module.exports = mongoose.model('MatrimonialProfile', matrimonialProfileSchema);
