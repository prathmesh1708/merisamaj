/**
 * "How to use the app" videos (one list, no sections).
 *   Admin  /api/v1/admin/app-videos         list / create / update / delete / sign an upload
 *   Member /api/v1/member/app-videos        active videos (Settings page, Home intro card)
 */
const AppVideo = require('../models/AppVideo');
const { APP_VIDEO_LANGUAGES } = require('../models/AppVideo');
const cacheService = require('../utils/cacheService');
require('../utils/uploadDataUri'); // configures Cloudinary
const cloudinary = require('cloudinary').v2;
const config = require('../config/config');

const CACHE_KEY = 'app_videos_public';
const UPLOAD_FOLDER = 'merisamaj/app_videos';

const cloudinaryReady = () => !!(config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret);

/** YouTube video id from a link (watch?v=, youtu.be/, shorts/, embed/, live/) or a bare id. */
const youtubeIdFrom = (value) => {
  const text = String(value || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  let url;
  try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v');
    if (!id) {
      const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      id = m ? m[1] : null;
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
};

const isOurUpload = (url) => typeof url === 'string'
  && url.startsWith(`https://res.cloudinary.com/${config.cloudinary.cloudName}/video/upload/`);

// A frame from the uploaded video as its picture
const thumbnailFor = (publicId) => cloudinary.url(publicId, {
  resource_type: 'video', format: 'jpg', secure: true,
  transformation: [{ start_offset: '1' }, { width: 640, crop: 'limit' }]
});

const deleteUploadedFile = async (publicId) => {
  if (!publicId || !cloudinaryReady()) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'video', invalidate: true });
  } catch (err) {
    console.warn('[AppVideo] Could not delete uploaded video:', err.message);
  }
};

const toPublic = (v) => ({
  _id: v._id,
  title: v.title,
  description: v.description || '',
  language: v.language,
  sourceType: v.sourceType,
  youtubeId: v.sourceType === 'youtube' ? v.youtubeId : '',
  videoUrl: v.sourceType === 'upload' ? v.videoUrl : '',
  thumbnailUrl: v.thumbnailUrl || (v.youtubeId ? `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg` : ''),
  showOnHome: !!v.showOnHome,
  displayOrder: v.displayOrder || 0
});

/** Checks the admin's form; returns { data } or { error }. `existing` when editing. */
const readVideoForm = (body, existing) => {
  const data = { section: 'general' };
  const has = (k) => body[k] !== undefined;

  if (!existing || has('title')) {
    data.title = String(body.title || '').trim();
    if (!data.title) return { error: 'Please enter a title.' };
    if (data.title.length > 120) return { error: 'The title can be at most 120 letters.' };
  }
  if (has('description')) {
    data.description = String(body.description || '').trim();
    if (data.description.length > 600) return { error: 'The description can be at most 600 letters.' };
  }
  if (has('language')) {
    if (!APP_VIDEO_LANGUAGES.includes(body.language)) return { error: 'Choose a valid language.' };
    data.language = body.language;
  }
  if (has('displayOrder')) data.displayOrder = Math.max(0, Math.min(9999, Number(body.displayOrder) || 0));
  if (has('isActive')) data.isActive = body.isActive === true || body.isActive === 'true';
  if (has('showOnHome')) data.showOnHome = body.showOnHome === true || body.showOnHome === 'true';

  const sourceType = has('sourceType') ? body.sourceType : existing?.sourceType;
  if (!['youtube', 'upload'].includes(sourceType)) return { error: 'Choose a YouTube link or an uploaded video.' };
  data.sourceType = sourceType;

  if (sourceType === 'youtube') {
    if (has('youtubeUrl') || has('youtubeId') || !existing || existing.sourceType !== 'youtube') {
      const id = youtubeIdFrom(body.youtubeUrl ?? body.youtubeId);
      if (!id) return { error: 'That is not a YouTube video link. Copy the link from YouTube’s Share button.' };
      data.youtubeId = id;
    }
    data.videoUrl = '';
    data.videoPublicId = '';
    data.thumbnailUrl = `https://i.ytimg.com/vi/${data.youtubeId || existing?.youtubeId}/hqdefault.jpg`;
  } else {
    if (has('videoUrl') || !existing || existing.sourceType !== 'upload') {
      const publicId = String(body.videoPublicId || '').trim();
      // Only files uploaded through this page (our folder): the id is used to delete the file later
      if (!isOurUpload(body.videoUrl) || !publicId.startsWith(`${UPLOAD_FOLDER}/`) || !body.videoUrl.includes(publicId)) {
        return { error: 'Please upload the video file first.' };
      }
      data.videoUrl = body.videoUrl;
      data.videoPublicId = publicId;
      data.thumbnailUrl = thumbnailFor(publicId);
    }
    data.youtubeId = '';
  }
  return { data };
};

// Only one video is the Home intro
const keepSingleHomeVideo = async (video) => {
  if (video.showOnHome) await AppVideo.updateMany({ _id: { $ne: video._id }, showOnHome: true }, { $set: { showOnHome: false } });
};

// ─── Admin ────────────────────────────────────────────────────────────────────

exports.adminList = async (req, res) => {
  try {
    const videos = await AppVideo.find({}).sort({ displayOrder: 1, createdAt: 1 }).lean();
    res.json({ success: true, data: videos.map(v => ({ ...toPublic(v), isActive: v.isActive !== false, createdAt: v.createdAt })) });
  } catch (err) {
    console.error('[AppVideo] list:', err);
    res.status(500).json({ success: false, message: 'Could not load the videos.' });
  }
};

exports.adminCreate = async (req, res) => {
  try {
    const { data, error } = readVideoForm(req.body || {}, null);
    if (error) return res.status(400).json({ success: false, message: error });
    const video = await AppVideo.create({ ...data, createdBy: req.user._id });
    await keepSingleHomeVideo(video);
    cacheService.del(CACHE_KEY);
    res.status(201).json({ success: true, data: { ...toPublic(video.toObject()), isActive: video.isActive } });
  } catch (err) {
    console.error('[AppVideo] create:', err);
    res.status(500).json({ success: false, message: 'Could not save the video.' });
  }
};

exports.adminUpdate = async (req, res) => {
  try {
    const video = await AppVideo.findById(req.params.id);
    if (!video) return res.status(404).json({ success: false, message: 'Video not found.' });
    const { data, error } = readVideoForm(req.body || {}, video);
    if (error) return res.status(400).json({ success: false, message: error });

    const oldPublicId = video.videoPublicId;
    Object.assign(video, data);
    await video.save();
    // The old uploaded file is no longer used (replaced, or switched to YouTube)
    if (oldPublicId && oldPublicId !== video.videoPublicId) await deleteUploadedFile(oldPublicId);
    await keepSingleHomeVideo(video);
    cacheService.del(CACHE_KEY);
    res.json({ success: true, data: { ...toPublic(video.toObject()), isActive: video.isActive } });
  } catch (err) {
    console.error('[AppVideo] update:', err);
    res.status(500).json({ success: false, message: 'Could not update the video.' });
  }
};

exports.adminDelete = async (req, res) => {
  try {
    const video = await AppVideo.findByIdAndDelete(req.params.id);
    if (!video) return res.status(404).json({ success: false, message: 'Video not found.' });
    await deleteUploadedFile(video.videoPublicId);
    cacheService.del(CACHE_KEY);
    res.json({ success: true, message: 'Video deleted.' });
  } catch (err) {
    console.error('[AppVideo] delete:', err);
    res.status(500).json({ success: false, message: 'Could not delete the video.' });
  }
};

// The browser uploads the file straight to Cloudinary (in 20 MB pieces). Sending it
// through this server first timed out on big videos ("Processing the video…" never
// finished) and ran into the web server's size limit. This only signs that upload:
// one new file, in our folder, valid for Cloudinary's usual hour.
exports.adminUploadSignature = (req, res) => {
  if (!cloudinaryReady()) {
    return res.status(503).json({ success: false, message: 'Video upload is not set up on the server. Please use a YouTube link.' });
  }
  const timestamp = Math.round(Date.now() / 1000);
  const publicId = `video_${Date.now()}_${Math.round(Math.random() * 1e6)}`;
  const params = { folder: UPLOAD_FOLDER, public_id: publicId, timestamp };
  const signature = cloudinary.utils.api_sign_request(params, config.cloudinary.apiSecret);
  res.json({
    success: true,
    data: {
      uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudinary.cloudName}/video/upload`,
      apiKey: config.cloudinary.apiKey,
      ...params,
      signature
    }
  });
};

// ─── Member ───────────────────────────────────────────────────────────────────

exports.memberList = async (req, res) => {
  try {
    let videos = cacheService.get(CACHE_KEY);
    if (!videos) {
      const docs = await AppVideo.find({ isActive: true }).sort({ displayOrder: 1, createdAt: 1 }).lean();
      videos = docs.map(toPublic);
      cacheService.set(CACHE_KEY, videos, 120);
    }
    res.json({ success: true, data: videos });
  } catch (err) {
    console.error('[AppVideo] member list:', err);
    res.status(500).json({ success: false, message: 'Could not load the videos.' });
  }
};

exports._test = { youtubeIdFrom, readVideoForm };
