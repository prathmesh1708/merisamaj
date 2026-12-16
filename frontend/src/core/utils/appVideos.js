/**
 * "How to use the app" videos (one list) — shared by the admin page and the member app.
 */

export const APP_VIDEO_LANGUAGES = [
  { key: 'hi', label: 'Hindi' },
  { key: 'en', label: 'English' },
  { key: 'both', label: 'Hindi + English' }
];

export const languageLabel = (key) => APP_VIDEO_LANGUAGES.find(l => l.key === key)?.label || '';

/** YouTube video id from a link (watch?v=, youtu.be/, shorts/, embed/, live/) or a bare id. */
export const youtubeIdFrom = (value) => {
  const text = String(value || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  let url;
  try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v');
    if (!id) id = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] || null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
};

export const youtubeThumb = (id) => (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');
export const videoThumb = (video) => video?.thumbnailUrl || youtubeThumb(video?.youtubeId);

/**
 * Links to play an uploaded video, best first. MOV/WEBM/AVI files do not play on every
 * phone, so Cloudinary's MP4 version is tried first and the original file is the fallback.
 */
export const videoSources = (url) => {
  if (!url) return [];
  const dot = url.lastIndexOf('.');
  const hasExtension = dot > url.lastIndexOf('/');
  if (!hasExtension || url.slice(dot).toLowerCase() === '.mp4') return [url];
  return [`${url.slice(0, dot)}.mp4`, url];
};
