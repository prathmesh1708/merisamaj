import { useEffect, useRef, useState } from 'react';
import {
  Video, Plus, Pencil, Trash2, Eye, EyeOff, Play, MonitorPlay, Upload, X, Check, Home, Loader2, Info
} from 'lucide-react';
import { appVideoService } from '../../services/appVideoService';
import AppVideoPlayer from '../../../../core/components/AppVideoPlayer';
import {
  APP_VIDEO_LANGUAGES, languageLabel, youtubeIdFrom, youtubeThumb, videoThumb, videoSources
} from '../../../../core/utils/appVideos';

const EMPTY_FORM = {
  title: '', description: '', language: 'hi',
  sourceType: 'youtube', youtubeUrl: '',
  videoUrl: '', videoPublicId: '', thumbnailUrl: '',
  displayOrder: 0, isActive: true, showOnHome: false
};

/**
 * Admin → User App Edits → App Videos.
 * "How to use the app" videos members watch in Settings → How to Use the App, and on
 * a one-time Home card (the video marked "Home intro"). One list — no sections.
 */
const AppVideosPage = () => {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);   // null | 'new' | video
  const [playing, setPlaying] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setVideos(await appVideoService.list());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  // First load (later reloads use load())
  useEffect(() => {
    let cancelled = false;
    appVideoService.list()
      .then((list) => { if (!cancelled) setVideos(list); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const toggleActive = async (video) => {
    try {
      const updated = await appVideoService.update(video._id, { isActive: !video.isActive });
      setVideos(list => list.map(v => (v._id === video._id ? { ...v, ...updated } : v)));
      showToast(updated.isActive ? 'Video is visible to members.' : 'Video hidden from members.');
    } catch (err) {
      showToast(err.message);
    }
  };

  const remove = async (video) => {
    if (!window.confirm(`Delete "${video.title}"?${video.sourceType === 'upload' ? ' The uploaded file will be deleted too.' : ''}`)) return;
    try {
      await appVideoService.remove(video._id);
      setVideos(list => list.filter(v => v._id !== video._id));
      showToast('Video deleted.');
    } catch (err) {
      showToast(err.message);
    }
  };

  const onSaved = () => { setEditing(null); load(); showToast('Video saved.'); };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2">
            <Video className="text-brand-primary" /> App Videos
          </h1>
          <p className="text-sm text-slate-500 mt-1">“How to use the app” videos for members.</p>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="px-4 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-bold flex items-center gap-2 shadow-lg shadow-brand-primary/25 hover:opacity-95"
        >
          <Plus size={16} /> Add Video
        </button>
      </div>

      <div className="mb-5 p-3.5 rounded-xl bg-blue-50 border border-blue-100 text-[13px] text-blue-800 flex gap-2.5">
        <Info size={18} className="shrink-0 mt-0.5" />
        <div>
          Members see these in <b>Settings → How to Use the App</b>. The video marked <b>Home intro</b> is also shown once on
          the Home feed to new members. A YouTube link is best (free, smooth on slow networks); you can also upload a
          video file up to 100 MB.
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center text-slate-400"><Loader2 className="animate-spin" /></div>
      ) : error ? (
        <div className="py-10 text-center">
          <p className="text-rose-600 font-semibold">{error}</p>
          <button onClick={load} className="mt-3 text-sm font-bold text-brand-primary">Try again</button>
        </div>
      ) : videos.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-300">
          <Video size={36} className="mx-auto text-slate-300" />
          <p className="mt-3 font-bold text-slate-600">No videos yet</p>
          <p className="text-sm text-slate-400">Add a YouTube link or upload a short video.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map(v => (
            <div key={v._id} className={`bg-white rounded-2xl border overflow-hidden shadow-sm ${v.isActive ? 'border-slate-200' : 'border-slate-200 opacity-60'}`}>
              <button type="button" onClick={() => setPlaying(v)} className="relative block w-full aspect-video bg-slate-900 group">
                {videoThumb(v)
                  ? <img src={videoThumb(v)} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  : <Video size={32} className="absolute inset-0 m-auto text-white/30" />}
                <span className="absolute inset-0 m-auto w-12 h-12 rounded-full bg-black/60 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Play size={22} className="ml-0.5" fill="currentColor" />
                </span>
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-bold flex items-center gap-1">
                  {v.sourceType === 'youtube' ? <><MonitorPlay size={11} /> YouTube</> : <><Upload size={11} /> Uploaded</>}
                </span>
                {v.showOnHome && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-amber-400 text-amber-950 text-[10px] font-black flex items-center gap-1">
                    <Home size={11} /> Home intro
                  </span>
                )}
              </button>
              <div className="p-3.5">
                <p className="font-bold text-slate-800 text-sm line-clamp-2">{v.title}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">{languageLabel(v.language)}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">Order {v.displayOrder || 0}</span>
                  {!v.isActive && <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-bold">Hidden</span>}
                </div>
                <div className="flex items-center gap-1 mt-3 pt-3 border-t border-slate-100">
                  <button onClick={() => setEditing(v)} className="flex-1 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center justify-center gap-1">
                    <Pencil size={13} /> Edit
                  </button>
                  <button onClick={() => toggleActive(v)} className="flex-1 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 flex items-center justify-center gap-1">
                    {v.isActive ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> Show</>}
                  </button>
                  <button onClick={() => remove(v)} className="flex-1 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center justify-center gap-1">
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <VideoFormModal
          video={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
      <AppVideoPlayer video={playing} onClose={() => setPlaying(null)} />

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[300] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
};

const Field = ({ label, children, hint }) => (
  <div className="space-y-1.5">
    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{label}</label>
    {children}
    {hint && <p className="text-[11px] text-slate-400">{hint}</p>}
  </div>
);

const inputClass = 'w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20';

const Toggle = ({ checked, onChange, label, hint }) => (
  <button type="button" onClick={() => onChange(!checked)} className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-left">
    <span>
      <span className="block text-sm font-bold text-slate-700">{label}</span>
      {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
    </span>
    <span className={`shrink-0 w-10 h-6 rounded-full relative transition-colors ${checked ? 'bg-brand-primary' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
    </span>
  </button>
);

const VideoFormModal = ({ video, onClose, onSaved }) => {
  const [form, setForm] = useState(() => (video
    ? {
      ...EMPTY_FORM,
      ...video,
      youtubeUrl: video.youtubeId ? `https://youtu.be/${video.youtubeId}` : '',
      videoPublicId: ''
    }
    : EMPTY_FORM));
  const [uploadPct, setUploadPct] = useState(null); // null = not uploading
  const [newUpload, setNewUpload] = useState(false); // a new file was uploaded in this form
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const fileRef = useRef(null);
  const uploadAbort = useRef(null);

  // Closing the form stops an upload that is still running
  useEffect(() => () => uploadAbort.current?.abort(), []);

  const set = (patch) => { setForm(f => ({ ...f, ...patch })); setFormError(''); };
  const ytId = youtubeIdFrom(form.youtubeUrl);

  const pickFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) { setFormError('Please choose a video file (MP4, MOV, WEBM).'); return; }
    if (file.size > 100 * 1024 * 1024) { setFormError('The video must be smaller than 100 MB. For longer videos, use a YouTube link.'); return; }
    setFormError('');
    setUploadPct(0);
    const controller = new AbortController();
    uploadAbort.current = controller;
    try {
      const up = await appVideoService.uploadFile(file, setUploadPct, controller.signal);
      set({ videoUrl: up.videoUrl, videoPublicId: up.videoPublicId, thumbnailUrl: '' });
      setNewUpload(true);
    } catch (err) {
      if (!err.cancelled) setFormError(err.message);
    } finally {
      uploadAbort.current = null;
      setUploadPct(null);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setFormError('Please enter a title.'); return; }
    if (form.sourceType === 'youtube' && !ytId) { setFormError('Paste a YouTube video link (from YouTube’s Share button).'); return; }
    if (form.sourceType === 'upload' && !form.videoUrl) { setFormError('Please upload the video file first.'); return; }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      language: form.language,
      sourceType: form.sourceType,
      displayOrder: Number(form.displayOrder) || 0,
      isActive: form.isActive,
      showOnHome: form.showOnHome,
      ...(form.sourceType === 'youtube'
        ? { youtubeUrl: form.youtubeUrl }
        : (newUpload || !video || video.sourceType !== 'upload'
          ? { videoUrl: form.videoUrl, videoPublicId: form.videoPublicId }
          : {}))
    };
    setSaving(true);
    try {
      if (video) await appVideoService.update(video._id, payload);
      else await appVideoService.create(payload);
      onSaved();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || uploadPct !== null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <form onSubmit={submit} className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h3 className="text-lg font-black text-slate-800">{video ? 'Edit Video' : 'Add Video'}</h3>
          <button type="button" onClick={onClose} disabled={busy} className="p-1.5 rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-50">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <Field label="Title *">
            <input value={form.title} onChange={e => set({ title: e.target.value })} maxLength={120} placeholder="e.g. How to create your profile" className={inputClass} />
          </Field>

          <Field label="Description">
            <textarea rows={3} value={form.description} onChange={e => set({ description: e.target.value })} maxLength={600} placeholder="What members will learn from this video" className={`${inputClass} resize-none`} />
          </Field>

          <Field label="Language">
            <select value={form.language} onChange={e => set({ language: e.target.value })} className={inputClass}>
              {APP_VIDEO_LANGUAGES.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}
            </select>
          </Field>

          {/* Source */}
          <Field label="Video">
            <div className="grid grid-cols-2 gap-2 mb-2">
              {[{ key: 'youtube', label: 'YouTube link', icon: MonitorPlay }, { key: 'upload', label: 'Upload file', icon: Upload }].map(o => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => set({ sourceType: o.key })}
                  className={`py-2.5 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 ${
                    form.sourceType === o.key ? 'border-brand-primary bg-purple-50 text-brand-primary' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <o.icon size={16} /> {o.label}
                </button>
              ))}
            </div>

            {form.sourceType === 'youtube' ? (
              <>
                <input
                  value={form.youtubeUrl}
                  onChange={e => set({ youtubeUrl: e.target.value })}
                  placeholder="https://youtu.be/… or https://www.youtube.com/watch?v=…"
                  className={inputClass}
                />
                <p className="text-[11px] text-slate-400 mt-1">Tip: upload the video to YouTube as <b>Unlisted</b> so only app members find it.</p>
                {form.youtubeUrl && (ytId ? (
                  <img src={youtubeThumb(ytId)} alt="" className="mt-2 w-full aspect-video object-cover rounded-xl border border-slate-200" />
                ) : (
                  <p className="text-[12px] font-semibold text-rose-600 mt-1">This is not a YouTube video link.</p>
                ))}
              </>
            ) : (
              <>
                <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
                {uploadPct !== null ? (
                  <div className="p-4 rounded-xl border border-slate-200">
                    <p className="text-sm font-bold text-slate-700 mb-2">Uploading… {uploadPct}%</p>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-brand-primary transition-all" style={{ width: `${uploadPct}%` }} />
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <p className="text-[11px] text-slate-400">{uploadPct >= 99 ? 'Finishing… this can take a minute for big videos.' : 'Keep this window open until the upload finishes.'}</p>
                      <button type="button" onClick={() => uploadAbort.current?.abort()} className="shrink-0 text-xs font-bold text-rose-600 hover:underline">Cancel upload</button>
                    </div>
                  </div>
                ) : form.videoUrl ? (
                  <div className="space-y-2">
                    <video key={form.videoUrl} poster={form.thumbnailUrl || undefined} controls playsInline className="w-full rounded-xl bg-black max-h-56">
                      {videoSources(form.videoUrl).map(src => <source key={src} src={src} />)}
                    </video>
                    <button type="button" onClick={() => fileRef.current?.click()} className="text-sm font-bold text-brand-primary">Replace file</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileRef.current?.click()} className="w-full py-8 rounded-xl border-2 border-dashed border-slate-300 text-slate-500 hover:bg-slate-50 flex flex-col items-center gap-1.5">
                    <Upload size={22} />
                    <span className="text-sm font-bold">Choose a video file</span>
                    <span className="text-[11px]">MP4, MOV or WEBM · up to 100 MB</span>
                  </button>
                )}
              </>
            )}
          </Field>

          <Field label="Display order" hint="Smaller numbers are shown first.">
            <input type="number" min={0} max={9999} value={form.displayOrder} onChange={e => set({ displayOrder: e.target.value })} className={inputClass} />
          </Field>

          <Toggle checked={form.isActive} onChange={v => set({ isActive: v })} label="Visible to members" />
          <Toggle
            checked={form.showOnHome}
            onChange={v => set({ showOnHome: v })}
            label="Home intro video"
            hint="Shown once on the Home feed to new members. Only one video can be the Home intro."
          />

          {formError && <p className="text-sm font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">{formError}</p>}
        </div>

        <div className="p-4 border-t border-slate-100 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-100 disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={busy} className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-brand-primary flex items-center gap-2 disabled:opacity-60">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {video ? 'Update Video' : 'Save Video'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AppVideosPage;
