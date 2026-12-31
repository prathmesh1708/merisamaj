const test = require('node:test');
const assert = require('node:assert/strict');
const { freeOfferFor } = require('../services/freeOffer');
const plan = { createdAt: '2026-01-01', durationInDays: 30 };

test('a newer profile gets all 30 days, including across a month boundary', () => {
  const offer = freeOfferFor(plan, '2026-01-20', new Date('2026-01-20'));
  assert.equal(offer.daysLeft, 30);
  assert.equal(offer.endDate.toISOString(), '2026-02-19T00:00:00.000Z');
});

test('older profiles start at plan creation and partial days round up until expiry', () => {
  const at = date => freeOfferFor(plan, '2025-01-01', new Date(date));
  assert.equal(at('2026-01-30T23:59:59Z').daysLeft, 1);
  assert.equal(at('2026-01-31').state, 'expired');
  assert.equal(at('2026-02-01').daysLeft, 0);
});

test('no timer without a profile or on perpetual plans', () => {
  assert.equal(freeOfferFor(plan, null, new Date()), null);
  assert.equal(freeOfferFor({ ...plan, durationInDays: 0 }, plan.createdAt, new Date()), null);
});
