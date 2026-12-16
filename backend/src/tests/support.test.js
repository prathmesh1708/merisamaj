const test = require('node:test');
const assert = require('node:assert');
const { _test: { readContactForm } } = require('../controllers/supportController');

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
