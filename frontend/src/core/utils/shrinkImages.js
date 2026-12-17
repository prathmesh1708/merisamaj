/**
 * The live server (nginx) refuses requests that are too big (1 MB unless its
 * client_max_body_size is raised), which the local server never did: a photo straight
 * from a phone saved on localhost but failed on the website. So photos in a request that
 * would be too big are made smaller first. Used by axiosPrivate for every request.
 *
 * Only JPEG / PNG / WebP photos change. GIFs (animation), videos, audio and PDFs are
 * sent as they are and depend on the server's limit.
 */
const MAX_REQUEST_BYTES = 900 * 1024;
// With many photos in one request, don't ruin them to fit: never aim below this each
const MIN_PHOTO_BYTES = 250 * 1024;
const STEPS = [[1920, 0.85], [1920, 0.75], [1600, 0.75], [1280, 0.75], [1080, 0.7], [800, 0.65]]; // [longest side, quality]

const PHOTO_TYPE = /^image\/(jpe?g|png|webp)$/i;
const DATA_PHOTO = /^data:(image\/(?:jpe?g|png|webp));base64,/i;

const drawTo = (bitmap, side, type, quality) => new Promise((resolve) => {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (type === 'image/jpeg') { // has no transparency: white instead of black behind the picture
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  canvas.toBlob(resolve, type, quality);
});

/** Returns a smaller copy of the photo (close to `maxBytes`), or the same one if it can't be read. */
const shrinkPhoto = async (blob, maxBytes) => {
  if (blob.size <= maxBytes || typeof createImageBitmap !== 'function') return blob;
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
    // PNG / WebP may be transparent: WebP keeps that. Browsers that can't write WebP
    // answer with a PNG, which would not get smaller, so those use JPEG.
    let type = /jpe?g/i.test(blob.type) ? 'image/jpeg' : 'image/webp';
    let best = blob;
    for (const [side, quality] of STEPS) {
      let out = await drawTo(bitmap, side, type, quality);
      if (out && out.type !== type) {
        type = 'image/jpeg';
        out = await drawTo(bitmap, side, type, quality);
      }
      if (out && out.size < best.size) best = out;
      if (best.size <= maxBytes) break;
    }
    return best;
  } catch {
    return blob;
  } finally {
    bitmap?.close?.();
  }
};

// fetch(dataUrl) is not allowed by the app's Content-Security-Policy
const dataUrlToBlob = (dataUrl) => {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), c => c.charCodeAt(0));
  return new Blob([bytes], { type: dataUrl.match(DATA_PHOTO)[1] });
};
const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

const shareOf = (total, photoBytes, count) => {
  const others = total - photoBytes;
  return Math.max(MIN_PHOTO_BYTES, Math.floor((MAX_REQUEST_BYTES - others) / count));
};

const shrinkForm = async (form) => {
  const entries = [...form.entries()];
  const sizeOf = (v) => (v instanceof Blob ? v.size : String(v).length);
  const total = entries.reduce((sum, [, v]) => sum + sizeOf(v), 0);
  const photos = entries.filter(([, v]) => v instanceof Blob && PHOTO_TYPE.test(v.type));
  if (total <= MAX_REQUEST_BYTES || !photos.length) return form;

  const share = shareOf(total, photos.reduce((sum, [, v]) => sum + v.size, 0), photos.length);
  const result = new FormData();
  for (const [key, value] of entries) {
    const small = value instanceof Blob && PHOTO_TYPE.test(value.type) ? await shrinkPhoto(value, share) : value;
    if (small === value) result.append(key, value);
    else result.append(key, small, `${(value.name || 'photo').replace(/\.[^.]+$/, '')}.${small.type === 'image/webp' ? 'webp' : 'jpg'}`);
  }
  return result;
};

/** Photos inside JSON as base64 `data:` text, at any depth. */
const shrinkJson = async (data) => {
  let total = 0;
  let photoBytes = 0;
  let count = 0;
  const measure = (value) => {
    if (typeof value === 'string') {
      total += value.length;
      if (DATA_PHOTO.test(value)) { photoBytes += value.length; count += 1; }
    } else if (value && typeof value === 'object') Object.values(value).forEach(measure);
  };
  measure(data);
  if (total <= MAX_REQUEST_BYTES || !count) return data;

  const share = Math.floor(shareOf(total, photoBytes, count) * 0.74); // base64 is a third bigger than the photo
  const replace = async (value) => {
    if (typeof value === 'string') {
      if (!DATA_PHOTO.test(value)) return value;
      const photo = dataUrlToBlob(value);
      const small = await shrinkPhoto(photo, share);
      return small === photo ? value : blobToDataUrl(small);
    }
    if (Array.isArray(value)) return Promise.all(value.map(replace));
    if (value && Object.getPrototypeOf(value) === Object.prototype) {
      return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await replace(v)])));
    }
    return value;
  };
  return replace(data);
};

/** The request body, with its photos made smaller when it is too big. Never throws. */
export const shrinkRequestImages = async (data) => {
  try {
    if (data instanceof FormData) return await shrinkForm(data);
    if (data && (Array.isArray(data) || Object.getPrototypeOf(data) === Object.prototype)) return await shrinkJson(data);
  } catch (err) {
    console.warn('[shrinkImages] sent as it is:', err?.message || err);
  }
  return data;
};
