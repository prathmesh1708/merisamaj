const mongoose = require('mongoose');

/**
 * A message a member sent from Help & Support. The admin reads, answers and closes it
 * on the admin Help & Support page of its source (app / matrimonial). Replies are shown
 * to the member in the same Help window.
 */
const SUPPORT_SOURCES = ['app', 'matrimonial'];

const supportRequestSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Copied when sent, so the admin can still call back if the account changes
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    communityId: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', default: null },

    source: { type: String, enum: SUPPORT_SOURCES, default: 'app' },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['open', 'solved'], default: 'open' },

    replies: [{
      text: { type: String, required: true, trim: true, maxlength: 2000 },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      at: { type: Date, default: Date.now }
    }],
    solvedAt: { type: Date, default: null },
    solvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

supportRequestSchema.index({ source: 1, status: 1, createdAt: -1 });
supportRequestSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('SupportRequest', supportRequestSchema);
