const { test } = require('node:test');
const assert = require('node:assert');
const { purchaseState } = require('../controllers/matrimonial/matrimonialSubscriptionController');

const now = new Date('2026-12-04T12:00:00Z');
const running = { startDate: new Date('2026-11-01'), endDate: new Date('2027-11-01') };
const ended = { startDate: new Date('2026-10-01'), endDate: new Date('2026-11-01') };

test('a ₹0 plan granted outside checkout is not "payment pending"', () => {
  // The 21 Jul 2026 bulk grants: status active/cancelled, paymentStatus left at 'pending'
  assert.strictEqual(purchaseState({ ...running, pricePaid: 0, paymentStatus: 'pending', status: 'active' }, now), 'active');
  assert.strictEqual(purchaseState({ ...running, pricePaid: 0, paymentStatus: 'pending', status: 'cancelled' }, now), 'cancelled');
  assert.strictEqual(purchaseState({ ...ended, pricePaid: 0, paymentStatus: 'pending', status: 'active' }, now), 'expired');
});

test('a checkout in progress awaits payment; an abandoned one is left out', () => {
  const checkout = { ...running, pricePaid: 499, paymentStatus: 'pending', status: 'pending' };
  assert.strictEqual(purchaseState({ ...checkout, checkoutExpiresAt: new Date('2026-12-04T12:10:00Z') }, now), 'payment_pending');
  assert.strictEqual(purchaseState({ ...checkout, checkoutExpiresAt: new Date('2026-12-04T11:00:00Z') }, now), null);
  assert.strictEqual(purchaseState({ ...running, pricePaid: 499, paymentStatus: 'cancelled', status: 'cancelled' }, now), null);
});

test('paid plans: active, cancelled until the end date, expired, upcoming, failed', () => {
  const paid = { pricePaid: 499, paymentStatus: 'success' };
  assert.strictEqual(purchaseState({ ...paid, ...running, status: 'active' }, now), 'active');
  assert.strictEqual(purchaseState({ ...paid, ...running, status: 'cancelled' }, now), 'cancelled');
  assert.strictEqual(purchaseState({ ...paid, ...ended, status: 'cancelled' }, now), 'expired');
  assert.strictEqual(purchaseState({ ...paid, startDate: new Date('2027-01-01'), endDate: new Date('2027-02-01'), status: 'active' }, now), 'upcoming');
  assert.strictEqual(purchaseState({ ...running, pricePaid: 499, paymentStatus: 'failed', status: 'active' }, now), 'payment_failed');
});
