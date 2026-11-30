const mongoose = require('mongoose');

/**
 * A member looked at another member's contact (tapped Call on a connected
 * matrimonial profile). One row per pair; `count` / `lastViewedAt` track repeats.
 * Feeds Matrimony → Contact Views ("Contacts viewed by me" / "Viewed my contact").
 */
const contactViewSchema = new mongoose.Schema({
  viewerId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  ownerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'MatrimonialProfile', required: true }, // owner's profile
  count:     { type: Number, default: 1 },
  lastViewedAt: { type: Date, default: Date.now }
}, { timestamps: true });

contactViewSchema.index({ viewerId: 1, ownerId: 1 }, { unique: true });
contactViewSchema.index({ ownerId: 1, lastViewedAt: -1 });
contactViewSchema.index({ viewerId: 1, lastViewedAt: -1 });

module.exports = mongoose.model('ContactView', contactViewSchema);
