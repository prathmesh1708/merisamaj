import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { languageLabel, videoSources } from '../utils/appVideos';

/**
 * Full-screen player for a "How to use the app" video: YouTube (embedded player) or a
 * file the admin uploaded. Closes with ✕, the backdrop or Escape.
 */
const AppVideoPlayer = ({ video, onClose }) => {
  useEffect(() => {
    if (!video) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
  }, [video, onClose]);

  if (!video) return null;
  const isYoutube = video.sourceType === 'youtube' && video.youtubeId;

  return createPortal(
    <div className="fixed inset-0 z-[200] bg-black/90 flex flex-col" role="dialog" aria-label={video.title}>
      <div className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3">
        <div className="min-w-0">
          <p className="text-white text-[15px] font-bold truncate">{video.title}</p>
          <p className="text-white/60 text-[11px] font-semibold">
            {languageLabel(video.language)}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close video" className="shrink-0 w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center active:scale-95">
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-2 min-h-0" onClick={onClose}>
        <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
          {isYoutube ? (
            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
              <iframe
                className="absolute inset-0 w-full h-full"
                src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                title={video.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          ) : (
            <video
              key={video.videoUrl}
              poster={video.thumbnailUrl || undefined}
              controls
              autoPlay
              playsInline
              className="w-full max-h-[70dvh] rounded-xl bg-black"
            >
              {videoSources(video.videoUrl).map(src => <source key={src} src={src} />)}
            </video>
          )}
          {video.description && (
            <p className="mt-3 px-2 text-white/80 text-[13px] leading-relaxed whitespace-pre-line max-h-[20dvh] overflow-y-auto">{video.description}</p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AppVideoPlayer;
