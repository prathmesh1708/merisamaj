/**
 * subscriptionMiddleware.js
 * Centralized middleware for checking user subscription tier and feature access.
 * Usage:
 *   router.post('/send', protect, checkFeature('chat'), controller);
 */
const UserSubscription = require('../models/UserSubscription');
const MatrimonialSettings = require('../models/MatrimonialSettings');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const { withMatrimonialDefaults, getAppPermissions, LIMIT_PERIOD_DEFAULTS } = require('../services/planFeatureDefaults');

// Fills any feature the Free plan document does not define.
const FREE_FALLBACK = {
  profileViewsPerDay: 10, interestLimit: 5, messageLimit: -1, advancedFilters: false,
  visitorHistory: false, chat: false, profileBoosts: 0, highlightProfile: false,
  priorityListing: false, contactDetailsAccess: false, unlimitedShortlist: false,
  readReceipts: false, profileBadge: false, crossCommunityVisibility: false, communityFilter: false,
  viewOtherSubCommunityProfile: false, viewAllSubCommunityProfiles: false, allSubCommunitiesAccess: false,
  superInterestsPerMonth: 0, viewProfilePhotos: false
};

// ─── Load Active Subscription for a User ─────────────────────────────────────
// planType: 'matrimonial' (default — also matches older records without a type) or 'app'
const planTypeFilter = (planType = 'matrimonial') =>
  planType === 'app' ? { planType: 'app' } : { planType: { $ne: 'app' } };

// A live plan wins over a cancelled one, even if the cancelled one runs longer:
// otherwise a member who cancels and buys again gets the old plan's features.
const STATUS_RANK = { active: 0, grace: 1, cancelled: 2 };

const getActiveSubscription = async (userId, planType = 'matrimonial') => {
  const now = new Date();
  // Includes 'grace' (within grace period) and 'cancelled' (cancelled but paid until endDate)
  const subs = await UserSubscription.find({
    userId,
    ...planTypeFilter(planType),
    status:  { $in: ['active', 'grace', 'cancelled'] },
    endDate: { $gte: now }
  }).sort({ endDate: -1 }).lean();
  subs.sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]); // stable: keeps latest endDate first within a status
  return subs[0] || null;
};

// The Free matrimonial plan as the Admin configured it (active, price 0), or null.
const getFreeMatrimonialPlan = () =>
  SubscriptionPlan.findOne({ isActive: true, price: 0, planType: { $ne: 'app' } }).sort({ displayOrder: 1 }).lean();

// "All Sub-Communities Access" switched on in the Free plan is free for everyone, paid
// or not (the admin page says "Anything you switch on here is free for everyone").
const freePlanGrantsAllSubCommunities = async () =>
  (await getFreeMatrimonialPlan())?.features?.allSubCommunitiesAccess === true;

// ─── Get effective features (subscription snapshot or free defaults) ──────────
const getEffectiveFeatures = async (userId) => {
  const sub = await getActiveSubscription(userId);
  if (sub) {
    const features = withMatrimonialDefaults(sub.featuresSnapshot || {}, { paid: true });
    // From the subscription's package snapshot (not once cancelled), or from the Free
    // plan when the admin made it free for everyone.
    features.allSubCommunitiesAccess = (sub.status !== 'cancelled' && sub.featuresSnapshot?.allSubCommunitiesAccess === true)
      || await freePlanGrantsAllSubCommunities();
    return { features, subscription: sub };
  }

  // No paid plan: use the Free plan exactly as the Admin configured it (active, price 0).
  const freePlan = await getFreeMatrimonialPlan();
  if (freePlan?.features) {
    const features = withMatrimonialDefaults({ ...FREE_FALLBACK, ...freePlan.features }, { paid: false });
    features.allSubCommunitiesAccess = freePlan.features.allSubCommunitiesAccess === true;
    return { features, subscription: null };
  }

  // No Free plan configured: built-in defaults.
  const settings = await MatrimonialSettings.findOne().lean();
  return {
    features: {
      profileViewsPerDay:   10,
      interestLimit:        settings?.freeInterestLimit ?? 5,
      messageLimit:         -1,
      advancedFilters:      false,
      visitorHistory:       false,
      chat:                 false, // paid feature — unlocked by a plan that includes chat
      profileBoosts:        0,
      highlightProfile:     false,
      priorityListing:      false,
      contactDetailsAccess: false,
      unlimitedShortlist:   false,
      readReceipts:         false,
      profileBadge:         false,
      crossCommunityVisibility: false,
      viewOtherSubCommunityProfile: false,
      viewAllSubCommunityProfiles: false,
      allSubCommunitiesAccess: false,
      superInterestsPerMonth: 0,
      viewProfilePhotos: false,
      ...LIMIT_PERIOD_DEFAULTS
    },
    subscription: null
  };
};

/**
 * checkFeature(featureName)
 * Middleware factory — blocks access if the user's plan doesn't support the feature.
 *
 * @param {string} featureName - Key from the features object (e.g., 'chat', 'advancedFilters')
 */
const checkFeature = (featureName) => async (req, res, next) => {
  try {
    const { features } = await getEffectiveFeatures(req.user._id);
    const value = features[featureName];

    // Boolean feature: must be true
    if (typeof value === 'boolean') {
      if (!value) {
        return res.status(403).json({
          status:  'error',
          code:    'PREMIUM_REQUIRED',
          feature: featureName,
          message: `This feature requires a Premium subscription. Please upgrade your plan.`
        });
      }
    }

    // Numeric feature: 0 means disabled; -1 means unlimited
    if (typeof value === 'number' && value === 0) {
      return res.status(403).json({
        status:  'error',
        code:    'PREMIUM_REQUIRED',
        feature: featureName,
        message: `This feature requires a Premium subscription. Please upgrade your plan.`
      });
    }

    // Attach to req for downstream usage tracking
    req.userFeatures = features;
    next();
  } catch (err) {
    next(err);
  }
};

/**
 * checkInterestLimit
 * Checks if user has not exceeded their monthly interest limit.
 */
const checkInterestLimit = async (req, res, next) => {
  try {
    const { features, subscription } = await getEffectiveFeatures(req.user._id);
    const limit = features.interestLimit;

    if (limit === -1) {
      req.userFeatures = features;
      return next(); // Unlimited
    }

    // Count the interests actually sent this day or month, as the plan says (same
    // count the "My Subscription" screen shows), for free and paid plans alike.
    const { countInterests } = require('../services/matrimonialUsageService');
    const period = features.interestPeriod === 'day' ? 'day' : 'month';
    const used = await countInterests(req.user._id, period);
    if (used >= limit) {
      return res.status(403).json({
        status:  'error',
        code:    'INTEREST_LIMIT_REACHED',
        message: `You've reached your ${period === 'day' ? 'daily' : 'monthly'} interest limit of ${limit}. Upgrade to Premium for unlimited interests.`,
        used,
        limit
      });
    }

    req.userFeatures    = features;
    req.userSubscription = subscription;
    next();
  } catch (err) {
    next(err);
  }
};

/**
 * attachSubscription
 * Non-blocking middleware — attaches subscription info to req for use in controllers.
 */
const attachSubscription = async (req, res, next) => {
  try {
    const result = await getEffectiveFeatures(req.user._id);
    req.userFeatures     = result.features;
    req.userSubscription = result.subscription;
    next();
  } catch (err) {
    next(err);
  }
};

const APP_PERMISSION_MESSAGES = {
  socialPosts: 'Creating posts is not included in your plan. Upgrade your membership to post.',
  socialStories: 'Sharing stories is not included in your plan. Upgrade your membership to share stories.',
  professionalListing: 'Adding professional or business details is not included in your plan. Upgrade your membership to list your business and services.'
};

/**
 * requireAppPermission(key)
 * Blocks creating posts / stories / professional listings when the member's App plan
 * (or the Free App plan) has that switch off. Community leaders are never blocked.
 */
const requireAppPermission = (key) => async (req, res, next) => {
  try {
    const permissions = await getAppPermissions(req.user);
    if (permissions[key]) return next();
    return res.status(403).json({
      status: 'error',
      code: 'PLAN_FEATURE_REQUIRED',
      feature: key,
      message: APP_PERMISSION_MESSAGES[key] || 'Upgrade your membership to use this feature.'
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { checkFeature, checkInterestLimit, attachSubscription, getActiveSubscription, getEffectiveFeatures, freePlanGrantsAllSubCommunities, planTypeFilter, requireAppPermission };
