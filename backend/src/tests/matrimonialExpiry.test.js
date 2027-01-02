const test = require('node:test');
const assert = require('node:assert/strict');
const Subscription = require('../models/UserSubscription');
const Plan = require('../models/SubscriptionPlan');
const usage = require('../services/matrimonialUsageService');
const { checkInterestLimit, checkFeature } = require('../middleware/subscriptionMiddleware');

for (const [label, active, expired, limit, expected] of [
  ['expired paid plan', false, true, 0, 'expired'],
  ['never subscribed', false, false, 0, 'upgrade'],
  ['renewed plan', true, true, -1, 'allowed'],
  ['expired with free allowance', false, true, 2, 'allowed']
]) {
  test(label, async t => {
    const features = { interestLimit: limit, chat: limit !== 0 };
    const query = value => ({ sort: () => ({ lean: async () => value }) });
    t.mock.method(Subscription, 'find', () => query(active ? [{ status: 'active', featuresSnapshot: features }] : []));
    t.mock.method(Subscription, 'exists', filter => {
      assert.equal(filter.planType.$ne, 'app');
      assert.equal(filter.pricePaid.$gt, 0);
      assert.ok(filter.endDate.$lt instanceof Date);
      return expired;
    });
    t.mock.method(Plan, 'findOne', () => query({ features }));
    t.mock.method(usage, 'countInterests', async () => 0);
    for (const middleware of [checkInterestLimit, checkFeature('chat')]) {
      let result;
      const res = { status(code) { assert.equal(code, 403); return this; }, json(body) { result = body.message; } };
      await middleware({ user: { _id: 'member' } }, res, err => { if (err) throw err; result = 'allowed'; });
      assert.match(result, new RegExp(expected, 'i'));
    }
  });
}
