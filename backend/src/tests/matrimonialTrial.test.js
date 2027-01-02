const test = require('node:test');
const assert = require('node:assert/strict');
const Subscription = require('../models/UserSubscription');
const Plan = require('../models/SubscriptionPlan');
const Profile = require('../models/MatrimonialProfile');
const { getEffectiveFeatures } = require('../middleware/subscriptionMiddleware');

for (const [age, paid, state] of [
  [29, false, 'active'], [30, false, 'expired'], [61, false, 'expired'],
  [null, false, undefined], [61, true, undefined]
]) {
  test(`matrimonial trial at day ${age}, paid=${paid}`, async t => {
    const day = 86400000;
    const now = Date.now();
    const query = value => ({ sort: () => ({ lean: async () => value }) });
    t.mock.method(Subscription, 'find', () => query(paid
      ? [{ status: 'active', featuresSnapshot: { chat: true, interestLimit: 20 } }] : []));
    t.mock.method(Plan, 'findOne', () => query({
      createdAt: new Date(now - 100 * day), durationInDays: 30,
      features: { chat: true, interestLimit: 5, allSubCommunitiesAccess: true, contactDetailsAccess: true }
    }));
    t.mock.method(Profile, 'findOne', () => ({ select: () => ({
      lean: async () => age === null ? null : { createdAt: new Date(now - age * day) }
    }) }));
    const { freeOffer, features } = await getEffectiveFeatures('member');
    assert.equal(freeOffer?.state, state);
    assert.equal(features.chat, paid || state === 'active');
    assert.equal(features.interestLimit, paid ? 20 : state === 'active' ? 5 : 0);
    assert.equal(features.allSubCommunitiesAccess, state === 'active');
    if (!paid) assert.equal(features.contactDetailsAccess, state === 'active');
  });
}
