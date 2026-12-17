const test = require('node:test');
const assert = require('node:assert');
const { _test: { readContactForm, readFaqForm } } = require('../controllers/supportController');

test('support contact: good details are kept, WhatsApp gets the country code', () => {
  for (const wa of ['9812345670', '09812345670', '+91 98123 45670', '919812345670']) {
    assert.strictEqual(readContactForm({ whatsapp: wa }).data.whatsapp, '+919812345670', wa);
  }
  const { data } = readContactForm({ phone: '1800-123-456', email: ' Help@Example.com ', hours: '10 AM - 7 PM' });
  assert.deepStrictEqual(data, { phone: '1800-123-456', whatsapp: '', email: 'help@example.com', hours: '10 AM - 7 PM' });
  assert.ok(readContactForm({}).data, 'all fields may be empty');
});

test('support contact: wrong details are refused', () => {
  for (const bad of [{ phone: 'call me' }, { phone: '12' }, { whatsapp: '12345' }, { whatsapp: 'abc' }, { email: 'help@' }, { hours: 'x'.repeat(81) }]) {
    assert.ok(readContactForm(bad).error, JSON.stringify(bad));
  }
});

// ─── Two separate desks: user profile ('app') and Matrimonial ───
const SupportRequest = require('../models/SupportRequest');
const SupportContact = require('../models/SupportContact');
const ctrl = require('../controllers/supportController');

const callCtrl = async (fn, req) => {
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await fn({ query: {}, body: {}, params: {}, user: { _id: 'me' }, ...req }, res);
  return res;
};

test('support contact: Matrimonial uses the app details until it has its own', async (t) => {
  const docs = [{ key: 'main', phone: '111' }];
  t.mock.method(SupportContact, 'findOne', ({ key }) => ({ lean: async () => docs.find(d => d.key === key) || null }));
  t.mock.method(SupportContact, 'findOneAndUpdate', ({ key }, { $set }) => ({
    lean: async () => { const doc = { key, ...$set }; docs.push(doc); return doc; }
  }));
  const matri = { supportSource: 'matrimonial' };
  const before = (await callCtrl(ctrl.adminGetContact, matri)).body.data;
  assert.deepStrictEqual([before.phone, before.shared], ['111', true]);

  await callCtrl(ctrl.adminSaveContact, { ...matri, body: { phone: '222' } });
  const after = (await callCtrl(ctrl.adminGetContact, matri)).body.data;
  assert.deepStrictEqual([after.phone, after.shared], ['222', false]);
  assert.strictEqual((await callCtrl(ctrl.adminGetContact, { supportSource: 'app' })).body.data.phone, '111', 'the app details stay');
});

test('support messages: a desk cannot open or answer the other desk’s message', async (t) => {
  const asked = [];
  t.mock.method(SupportRequest, 'findOne', async (filter) => { asked.push(filter.source); return null; });
  t.mock.method(SupportRequest, 'countDocuments', async (filter) => { asked.push(filter.source); return 0; });
  const params = { id: '5'.repeat(24) };
  for (const supportSource of ['app', 'matrimonial']) {
    assert.strictEqual((await callCtrl(ctrl.adminUpdate, { supportSource, params, body: { reply: 'Hello' } })).code, 404);
    await callCtrl(ctrl.adminCount, { supportSource });
  }
  assert.deepStrictEqual(asked, ['app', 'app', 'matrimonial', 'matrimonial']);
});

test('support questions: empty rows are dropped, half-filled ones are refused', () => {
  const { data } = readFaqForm({ faqs: [{ question: ' How? ', answer: ' Like this. ', extra: 1 }, { question: '', answer: ' ' }] });
  assert.deepStrictEqual(data, [{ question: 'How?', answer: 'Like this.' }]);
  assert.deepStrictEqual(readFaqForm({ faqs: [] }).data, [], 'all questions may be removed');
  const full = { question: 'Q', answer: 'A' };
  for (const faqs of [undefined, 'text', [{ question: 'Q' }], [{ answer: 'A' }], [{ ...full, question: 'x'.repeat(201) }], [{ ...full, answer: 'x'.repeat(1501) }], Array(31).fill(full)]) {
    assert.ok(readFaqForm({ faqs }).error, JSON.stringify(faqs)?.slice(0, 60));
  }
});
