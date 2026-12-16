/**
 * Help & Support.
 *   Member /api/v1/member/support   contact details, send a message, my messages + replies
 *   Admin  /api/v1/admin/support    read / answer / close messages, edit contact details
 */
const mongoose = require('mongoose');
const SupportRequest = require('../models/SupportRequest');
const SupportContact = require('../models/SupportContact');
const User = require('../models/User');
const { createNotification } = require('../services/notificationService');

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

// GET /member/support — contact details + my last messages
exports.memberOverview = async (req, res) => {
  try {
    const [contact, requests] = await Promise.all([
      SupportContact.findOne({ key: 'main' }).lean(),
      SupportRequest.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(10).lean()
    ]);
    res.json({ success: true, data: { contact: toContact(contact), requests: requests.map(toMemberView) } });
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
    const source = SupportRequest.SUPPORT_SOURCES.includes(req.body?.source) ? req.body.source : 'app';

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

    // Tell the people who can open the Help & Support page (after the member's answer is sent)
    User.find({
      isBlocked: { $ne: true },
      $or: [{ role: 'admin' }, { role: 'admin_sub_head', 'adminPermissions.canManageSupport': true }]
    }).select('_id').lean()
      .then(admins => Promise.all(admins.map(a => createNotification({
        userId: a._id, module: 'account', type: 'support_request_received',
        title: `Help request from ${req.user.name || 'a member'}`,
        message: shortText(message),
        icon: '🛟', priority: 'high', actionUrl: '/admin/support',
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

// GET /admin/support?status=open|solved&page=1
exports.adminList = async (req, res) => {
  try {
    const status = req.query.status === 'solved' ? 'solved' : 'open';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const [rows, total, open] = await Promise.all([
      // Waiting longest first; solved ones newest first
      SupportRequest.find({ status }).sort({ createdAt: status === 'open' ? 1 : -1 })
        .skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE)
        .populate('communityId', 'name').populate('replies.by', 'name').lean(),
      SupportRequest.countDocuments({ status }),
      SupportRequest.countDocuments({ status: 'open' })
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
    res.json({ success: true, data: { open: await SupportRequest.countDocuments({ status: 'open' }) } });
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

    const request = await SupportRequest.findById(req.params.id);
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
        title: reply ? 'Support replied to you' : 'Your help request is solved',
        message: shortText(reply || request.message),
        icon: '🛟', priority: 'high', actionUrl: '/member/settings?help=1',
        referenceId: request._id, referenceType: 'SupportRequest'
      });
    }
    res.json({ success: true, data: toAdminView(await loadForAdmin(request._id)) });
  } catch (err) {
    console.error('[Support] update:', err);
    fail(res, 500, 'Could not save. Please try again.');
  }
};

// GET /admin/support/contact
exports.adminGetContact = async (req, res) => {
  try {
    res.json({ success: true, data: toContact(await SupportContact.findOne({ key: 'main' }).lean()) });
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
      { key: 'main' }, { $set: { ...data, updatedBy: req.user._id } }, { upsert: true, new: true }
    ).lean();
    res.json({ success: true, data: toContact(doc) });
  } catch (err) {
    console.error('[Support] save contact:', err);
    fail(res, 500, 'Could not save the contact details.');
  }
};

exports._test = { readContactForm };
