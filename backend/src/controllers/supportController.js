/**
 * Help & Support — two separate desks, each with its own messages and contact details:
 *   'app'           member Settings → Help & Support      Admin → Help & Support
 *   'matrimonial'   Matrimonial settings → Help & Support Admin → Platform Matrimonial → Help & Support
 *
 *   Member /api/v1/member/support?source=…      contact details, send a message, my messages + replies
 *   Admin  /api/v1/admin/support                read / answer / close messages, edit contact details
 *          /api/v1/admin/matrimonial-support    the same for Matrimonial (req.supportSource, set by the router)
 */
const mongoose = require('mongoose');
const SupportRequest = require('../models/SupportRequest');
const SupportContact = require('../models/SupportContact');
const SupportFaq = require('../models/SupportFaq');
const User = require('../models/User');
const { createNotification } = require('../services/notificationService');

// Where each desk is opened, who answers it, and where its contact details are kept
const DESKS = {
  app: { contactKey: 'main', permission: 'canManageSupport', adminUrl: '/admin/support', memberUrl: '/member/settings?help=1' },
  matrimonial: { contactKey: 'matrimonial', permission: 'canManageMatrimonial', adminUrl: '/admin/matrimonial-support', memberUrl: '/member/matrimonial?tab=my-profile&screen=help' }
};
const sourceOf = (value) => (Object.hasOwn(DESKS, String(value)) ? String(value) : 'app');

// Questions shown until the admin saves their own list
const DEFAULT_FAQS = {
  app: [],
  matrimonial: [
    { question: 'How does photo blur work?', answer: 'When Visibility restriction is on, members only see your blurred photo until you accept their interest request.' },
    { question: 'How do I verify with Aadhaar?', answer: 'Open Aadhaar verification, enter your Aadhaar number and the OTP sent to your Aadhaar-linked mobile number. You then get a verified badge.' }
  ]
};
const MAX_FAQS = 30;

const MAX_PER_HOUR = 5;
const PAGE_SIZE = 20;

const fail = (res, code, message) => res.status(code).json({ success: false, message });
const digitsOf = (value) => String(value || '').replace(/\D/g, '');
const shortText = (text) => (text.length > 120 ? `${text.slice(0, 117)}…` : text);

const toContact = (doc) => ({
  phone: doc?.phone || '',
  whatsapp: doc?.whatsapp || '',
  email: doc?.email || '',
  hours: doc?.hours || ''
});

/** Contact details of a desk. Until Matrimonial has its own, the app's are used (`shared`). */
const loadContact = async (source) => {
  const own = await SupportContact.findOne({ key: DESKS[source].contactKey }).lean();
  if (own || source === 'app') return { ...toContact(own), shared: false };
  return { ...toContact(await SupportContact.findOne({ key: DESKS.app.contactKey }).lean()), shared: true };
};

const toFaqs = (items) => (items || []).map(({ question, answer }) => ({ question, answer }));
const loadFaqs = async (source) => {
  const saved = await SupportFaq.findOne({ key: source }).lean();
  return saved ? toFaqs(saved.items) : DEFAULT_FAQS[source];
};

/** Checks the admin's questions; returns { data } or { error }. Fully empty rows are dropped. */
const readFaqForm = (body) => {
  if (!Array.isArray(body.faqs)) return { error: 'The questions could not be read.' };
  const data = body.faqs
    .map(f => ({ question: String(f?.question || '').trim(), answer: String(f?.answer || '').trim() }))
    .filter(f => f.question || f.answer);
  if (data.length > MAX_FAQS) return { error: `You can add at most ${MAX_FAQS} questions.` };
  for (const { question, answer } of data) {
    if (!question) return { error: `Write the question for this answer: "${shortText(answer)}"` };
    if (!answer) return { error: `Write an answer for: "${shortText(question)}"` };
    if (question.length > 200) return { error: 'A question can be at most 200 letters.' };
    if (answer.length > 1500) return { error: 'An answer can be at most 1500 letters.' };
  }
  return { data };
};

/** Checks the admin's contact form; returns { data } or { error }. Empty = not shown. */
const readContactForm = (body) => {
  const data = {
    phone: String(body.phone || '').trim(),
    whatsapp: String(body.whatsapp || '').trim(),
    email: String(body.email || '').trim().toLowerCase(),
    hours: String(body.hours || '').trim()
  };
  // Letters or symbols would make a "tel:" link that cannot be dialled. Short
  // helpline numbers (e.g. 1930) and toll-free 1800 numbers are fine.
  if (data.phone && (!/^\+?[\d\s()-]+$/.test(data.phone) || digitsOf(data.phone).length < 3 || digitsOf(data.phone).length > 15)) {
    return { error: 'Enter a valid phone number.' };
  }
  if (data.whatsapp) {
    let digits = digitsOf(data.whatsapp);
    if (/^0\d{10}$/.test(digits)) digits = digits.slice(1);
    if (/^[6-9]\d{9}$/.test(digits)) digits = `91${digits}`; // WhatsApp links need the country code
    if (!/^\+?[\d\s()-]+$/.test(data.whatsapp) || digits.length < 11 || digits.length > 15) {
      return { error: 'Enter a valid WhatsApp number (10 digits, or with the country code).' };
    }
    data.whatsapp = `+${digits}`;
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) return { error: 'Enter a valid email address.' };
  if (data.hours.length > 80) return { error: 'Timings can be at most 80 letters.' };
  return { data };
};

// ─── Member ───────────────────────────────────────────────────────────────────

const toMemberView = (r) => ({
  _id: r._id,
  message: r.message,
  status: r.status,
  createdAt: r.createdAt,
  replies: (r.replies || []).map(x => ({ text: x.text, at: x.at }))
});

// GET /member/support?source=app|matrimonial — contact details, questions + my last messages there
exports.memberOverview = async (req, res) => {
  try {
    const source = sourceOf(req.query?.source);
    const [contact, faqs, requests] = await Promise.all([
      loadContact(source),
      loadFaqs(source),
      SupportRequest.find({ userId: req.user._id, source }).sort({ createdAt: -1 }).limit(10).lean()
    ]);
    res.json({ success: true, data: { contact: toContact(contact), faqs, requests: requests.map(toMemberView) } });
  } catch (err) {
    console.error('[Support] member overview:', err);
    fail(res, 500, 'Could not load Help & Support.');
  }
};

// POST /member/support/requests { message, source }
exports.memberCreate = async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    if (message.length < 5) return fail(res, 400, 'Please describe your problem in a few words.');
    if (message.length > 2000) return fail(res, 400, 'The message can be at most 2000 letters.');
    const source = sourceOf(req.body?.source);

    const recent = await SupportRequest.countDocuments({
      userId: req.user._id, createdAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) }
    });
    if (recent >= MAX_PER_HOUR) return fail(res, 429, 'You have sent several messages already. Please wait for a reply or try again after an hour.');

    const request = await SupportRequest.create({
      userId: req.user._id,
      name: req.user.name || '',
      phone: req.user.phone || '',
      communityId: req.user.communityId?._id || req.user.communityId || null,
      source,
      message
    });
    res.status(201).json({ success: true, data: toMemberView(request.toObject()) });

    // Tell the people who can open that Help & Support page (after the member's answer is sent)
    User.find({
      isBlocked: { $ne: true },
      $or: [{ role: 'admin' }, { role: 'admin_sub_head', [`adminPermissions.${DESKS[source].permission}`]: true }]
    }).select('_id').lean()
      .then(admins => Promise.all(admins.map(a => createNotification({
        userId: a._id, module: 'account', type: 'support_request_received',
        title: `${source === 'matrimonial' ? 'Matrimonial help' : 'Help'} request from ${req.user.name || 'a member'}`,
        message: shortText(message),
        icon: '🛟', priority: 'high', actionUrl: DESKS[source].adminUrl,
        referenceId: request._id, referenceType: 'SupportRequest'
      }))))
      .catch(err => console.error('[Support] notify admins:', err.message));
  } catch (err) {
    console.error('[Support] create:', err);
    if (!res.headersSent) fail(res, 500, 'Your message could not be sent. Please try again.');
  }
};

// ─── Admin ────────────────────────────────────────────────────────────────────

const toAdminView = (r) => ({
  _id: r._id,
  userId: r.userId,
  name: r.name || 'Member',
  phone: r.phone || '',
  community: r.communityId?.name || '',
  source: r.source,
  message: r.message,
  status: r.status,
  createdAt: r.createdAt,
  solvedAt: r.solvedAt,
  replies: (r.replies || []).map(x => ({ text: x.text, at: x.at, by: x.by?.name || 'Admin' }))
});

const loadForAdmin = (id) => SupportRequest.findById(id)
  .populate('communityId', 'name').populate('replies.by', 'name').lean();

// (the same handlers serve /admin/matrimonial-support)
// GET /admin/support?status=open|solved&page=1
exports.adminList = async (req, res) => {
  try {
    const source = sourceOf(req.supportSource);
    const status = req.query.status === 'solved' ? 'solved' : 'open';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const [rows, total, open] = await Promise.all([
      // Waiting longest first; solved ones newest first
      SupportRequest.find({ source, status }).sort({ createdAt: status === 'open' ? 1 : -1 })
        .skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
        .populate('communityId', 'name').populate('replies.by', 'name').lean(),
      SupportRequest.countDocuments({ source, status }),
      SupportRequest.countDocuments({ source, status: 'open' })
    ]);
    res.json({ success: true, data: { requests: rows.map(toAdminView), total, open, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) } });
  } catch (err) {
    console.error('[Support] admin list:', err);
    fail(res, 500, 'Could not load the help requests.');
  }
};

// GET /admin/support/count — red badge in the sidebar
exports.adminCount = async (req, res) => {
  try {
    res.json({ success: true, data: { open: await SupportRequest.countDocuments({ source: sourceOf(req.supportSource), status: 'open' }) } });
  } catch (err) {
    console.error('[Support] count:', err);
    fail(res, 500, 'Could not load the count.');
  }
};

// PUT /admin/support/requests/:id { reply?, status? }
exports.adminUpdate = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, 'Invalid request.');
    const reply = String(req.body?.reply || '').trim();
    const status = req.body?.status;
    if (reply.length > 2000) return fail(res, 400, 'The reply can be at most 2000 letters.');
    if (status !== undefined && !['open', 'solved'].includes(status)) return fail(res, 400, 'Invalid status.');
    if (!reply && !status) return fail(res, 400, 'Write a reply first.');

    // Only this desk's messages: the two desks have different permissions
    const source = sourceOf(req.supportSource);
    const request = await SupportRequest.findOne({ _id: req.params.id, source });
    if (!request) return fail(res, 404, 'This help request no longer exists.');

    const nowSolved = status === 'solved' && request.status !== 'solved';
    if (reply) request.replies.push({ text: reply, by: req.user._id });
    if (status) {
      request.status = status;
      if (nowSolved) { request.solvedAt = new Date(); request.solvedBy = req.user._id; }
      if (status === 'open') { request.solvedAt = null; request.solvedBy = null; }
    }
    await request.save();

    if (reply || nowSolved) {
      createNotification({
        userId: request.userId, module: 'account', type: 'support_reply',
        title: reply ? (source === 'matrimonial' ? 'Matrimonial support replied to you' : 'Support replied to you') : 'Your help request is solved',
        message: shortText(reply || request.message),
        icon: '🛟', priority: 'high', actionUrl: DESKS[source].memberUrl,
        referenceId: request._id, referenceType: 'SupportRequest'
      });
    }
    res.json({ success: true, data: toAdminView(await loadForAdmin(request._id)) });
  } catch (err) {
    console.error('[Support] update:', err);
    fail(res, 500, 'Could not save. Please try again.');
  }
};

// GET /admin/support/contact — shared: true = Matrimonial still uses the app's details
exports.adminGetContact = async (req, res) => {
  try {
    res.json({ success: true, data: await loadContact(sourceOf(req.supportSource)) });
  } catch (err) {
    console.error('[Support] get contact:', err);
    fail(res, 500, 'Could not load the contact details.');
  }
};

// PUT /admin/support/contact { phone, whatsapp, email, hours }
exports.adminSaveContact = async (req, res) => {
  try {
    const { data, error } = readContactForm(req.body || {});
    if (error) return fail(res, 400, error);
    const doc = await SupportContact.findOneAndUpdate(
      { key: DESKS[sourceOf(req.supportSource)].contactKey }, { $set: { ...data, updatedBy: req.user._id } }, { upsert: true, new: true }
    ).lean();
    res.json({ success: true, data: { ...toContact(doc), shared: false } });
  } catch (err) {
    console.error('[Support] save contact:', err);
    fail(res, 500, 'Could not save the contact details.');
  }
};

// GET /admin/support/faqs
exports.adminGetFaqs = async (req, res) => {
  try {
    res.json({ success: true, data: await loadFaqs(sourceOf(req.supportSource)) });
  } catch (err) {
    console.error('[Support] get faqs:', err);
    fail(res, 500, 'Could not load the questions.');
  }
};

// PUT /admin/support/faqs { faqs: [{ question, answer }] } — the whole list, in order
exports.adminSaveFaqs = async (req, res) => {
  try {
    const { data, error } = readFaqForm(req.body || {});
    if (error) return fail(res, 400, error);
    await SupportFaq.findOneAndUpdate(
      { key: sourceOf(req.supportSource) }, { $set: { items: data, updatedBy: req.user._id } }, { upsert: true }
    );
    res.json({ success: true, data });
  } catch (err) {
    console.error('[Support] save faqs:', err);
    fail(res, 500, 'Could not save the questions.');
  }
};

exports._test = { readContactForm, readFaqForm };
