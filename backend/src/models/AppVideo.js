const mongoose = require('mongoose');

/**
 * "How to use the app" videos the admin adds (Admin → User App Edits → App Videos).
 * Members see them under Settings → How to Use the App, on a one-time Home card
 * (showOnHome) and on the Matrimonial home ("How it works", section 'matrimonial').
 *
 * A video is a YouTube link (sourceType 'youtube', played in an embedded player) or a
 * file the admin uploaded to Cloudinary (sourceType 'upload').
 */
const APP_VIDEO_SECTIONS = ['general', 'matrimonial', 'feed', 'directory', 'chat', 'profile'];
const APP_VIDEO_LANGUAGES = ['hi', 'en', 'both'];

const appVideoSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 600 },
    section: { type: String, enum: APP_VIDEO_SECTIONS, default: 'general' },
    language: { type: String, enum: APP_VIDEO_LANGUAGES, default: 'hi' },

    sourceType: { type: String, enum: ['youtube', 'upload'], required: true },
    youtubeId: { type: String, default: '', trim: true },
    videoUrl: { type: String, default: '', trim: true },        // uploaded file
    videoPublicId: { type: String, default: '', trim: true },   // Cloudinary id, to delete the file
    thumbnailUrl: { type: String, default: '', trim: true },

    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    // The intro video on the one-time "Watch how the app works" Home card
    showOnHome: { type: Boolean, default: false },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

appVideoSchema.index({ isActive: 1, section: 1, displayOrder: 1 });

const AppVideo = mongoose.model('AppVideo', appVideoSchema);

module.exports = AppVideo;
module.exports.APP_VIDEO_SECTIONS = APP_VIDEO_SECTIONS;
module.exports.APP_VIDEO_LANGUAGES = APP_VIDEO_LANGUAGES;
