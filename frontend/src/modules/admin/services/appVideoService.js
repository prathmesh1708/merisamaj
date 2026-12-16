import { axiosPrivate } from '../../../core/api/axiosPrivate';

const BASE = '/admin/app-videos';
const messageOf = (error, fallback) => error?.response?.data?.message || fallback;
const CHUNK_SIZE = 20 * 1024 * 1024; // Cloudinary chunked upload: 20 MB pieces

/**
 * One piece of the file → Cloudinary. Uses XMLHttpRequest (not axiosPrivate) so the
 * app's login token is never sent to Cloudinary and upload progress is reported.
 */
const cancelledError = () => Object.assign(new Error('Upload cancelled.'), { cancelled: true });

const sendChunk = ({ url, form, headers, signal, onProgress }) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open('POST', url);
  Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
  xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded); };
  xhr.onload = () => {
    let body = null;
    try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
    if (xhr.status >= 200 && xhr.status < 300) resolve(body || {});
    else reject(new Error(body?.error?.message || `Upload failed (${xhr.status}).`));
  };
  xhr.onerror = () => reject(new Error('Network problem while uploading. Please check the internet and try again.'));
  xhr.onabort = () => reject(cancelledError());
  if (signal) {
    // Cancelled before this piece was sent: abort() would fire no event, so reject here
    if (signal.aborted) { reject(cancelledError()); return; }
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
  }
  xhr.send(form);
});

/** "How to use the app" videos — Admin → User App Edits → App Videos */
export const appVideoService = {
  list: async () => {
    try {
      const res = await axiosPrivate.get(BASE);
      return res.data.data || [];
    } catch (error) {
      throw new Error(messageOf(error, 'Could not load the videos.'), { cause: error });
    }
  },

  create: async (data) => {
    try {
      const res = await axiosPrivate.post(BASE, data);
      return res.data.data;
    } catch (error) {
      throw new Error(messageOf(error, 'Could not save the video.'), { cause: error });
    }
  },

  update: async (id, data) => {
    try {
      const res = await axiosPrivate.put(`${BASE}/${id}`, data);
      return res.data.data;
    } catch (error) {
      throw new Error(messageOf(error, 'Could not update the video.'), { cause: error });
    }
  },

  remove: async (id) => {
    try {
      await axiosPrivate.delete(`${BASE}/${id}`);
      return true;
    } catch (error) {
      throw new Error(messageOf(error, 'Could not delete the video.'), { cause: error });
    }
  },

  /**
   * File → Cloudinary directly (signed by our server), in 20 MB pieces.
   * Resolves { videoUrl, videoPublicId }; onProgress(0..100); `signal` cancels.
   */
  uploadFile: async (file, onProgress, signal) => {
    let sig;
    try {
      const res = await axiosPrivate.post(`${BASE}/upload-signature`);
      sig = res.data.data;
    } catch (error) {
      throw new Error(messageOf(error, 'The video could not be uploaded.'), { cause: error });
    }

    const total = file.size;
    const uploadId = `appvideo_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    let result = null;
    for (let start = 0; start < total; start += CHUNK_SIZE) {
      const end = Math.min(start + CHUNK_SIZE, total);
      const form = new FormData();
      form.append('file', file.slice(start, end), file.name);
      form.append('api_key', sig.apiKey);
      form.append('timestamp', String(sig.timestamp));
      form.append('folder', sig.folder);
      form.append('public_id', sig.public_id);
      form.append('signature', sig.signature);
      const headers = total > CHUNK_SIZE
        ? { 'X-Unique-Upload-Id': uploadId, 'Content-Range': `bytes ${start}-${end - 1}/${total}` }
        : {};
      result = await sendChunk({
        url: sig.uploadUrl,
        form,
        headers,
        signal,
        onProgress: (loaded) => onProgress?.(Math.min(99, Math.round(((start + loaded) / total) * 100)))
      });
    }
    if (!result?.secure_url || !result?.public_id) throw new Error('The upload did not finish. Please try again.');
    onProgress?.(100);
    return { videoUrl: result.secure_url, videoPublicId: result.public_id };
  }
};

export default appVideoService;
