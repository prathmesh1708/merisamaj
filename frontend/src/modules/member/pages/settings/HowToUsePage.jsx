import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Video, MonitorPlay } from 'lucide-react';
import { useAppVideos } from '../../hooks/useAppVideos';
import AppVideoPlayer from '../../../../core/components/AppVideoPlayer';
import { languageLabel, videoThumb } from '../../../../core/utils/appVideos';

/** Settings → How to Use the App. The videos the admin added, in the admin's order. */
const HowToUsePage = () => {
  const navigate = useNavigate();
  const { videos, loading } = useAppVideos();
  const [playing, setPlaying] = useState(null);

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <div className="bg-card border-b border-gray-100 flex items-center gap-3 px-4 h-14 sticky top-0 z-30">
        <button onClick={() => navigate(-1)} className="p-1 -ml-1 press-scale" aria-label="Back">
          <ArrowLeft size={22} className="text-text-primary" />
        </button>
        <h1 className="text-base font-semibold text-text-primary">How to Use the App</h1>
      </div>

      <div className="flex-1 px-4 pt-4 pb-24">
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map(i => <div key={i} className="h-24 rounded-2xl bg-gray-100 animate-pulse" />)}
          </div>
        ) : videos.length === 0 ? (
          <div className="py-16 text-center">
            <Video size={40} className="mx-auto text-gray-300" />
            <p className="mt-3 text-[14px] font-bold text-text-primary">No videos yet</p>
            <p className="text-[12px] text-text-secondary mt-1">Video guides will appear here soon.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {videos.map(v => (
              <button
                key={v._id}
                type="button"
                onClick={() => setPlaying(v)}
                className="w-full flex gap-3 p-2.5 bg-card rounded-2xl border border-gray-100 shadow-sm text-left active:scale-[0.99] transition-transform"
              >
                <div className="relative shrink-0 w-32 aspect-video rounded-xl overflow-hidden bg-slate-800">
                  {videoThumb(v)
                    ? <img src={videoThumb(v)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                    : <Video size={22} className="absolute inset-0 m-auto text-white/40" />}
                  <span className="absolute inset-0 m-auto w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center">
                    <Play size={16} className="ml-0.5" fill="currentColor" />
                  </span>
                </div>
                <div className="min-w-0 flex-1 py-0.5">
                  <p className="text-[13.5px] font-bold text-text-primary line-clamp-2">{v.title}</p>
                  {v.description && <p className="text-[11.5px] text-text-secondary line-clamp-2 mt-0.5">{v.description}</p>}
                  <p className="text-[10.5px] font-semibold text-gray-400 mt-1 flex items-center gap-1">
                    {v.sourceType === 'youtube' && <MonitorPlay size={11} />}
                    {languageLabel(v.language)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <AppVideoPlayer video={playing} onClose={() => setPlaying(null)} />
    </div>
  );
};

export default HowToUsePage;
