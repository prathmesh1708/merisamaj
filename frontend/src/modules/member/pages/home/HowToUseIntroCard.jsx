import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, X, ChevronRight } from 'lucide-react';
import { useAppVideos } from '../../hooks/useAppVideos';
import { videoThumb } from '../../../../core/utils/appVideos';

const SEEN_KEY = 'merisamaj_howto_intro_seen'; // id of the intro video already watched / closed
const NEW_MEMBER_DAYS = 30;

const readSeen = () => { try { return localStorage.getItem(SEEN_KEY) || ''; } catch { return ''; } };
const writeSeen = (id) => { try { localStorage.setItem(SEEN_KEY, id); } catch { /* private mode */ } };

/**
 * Home feed: "Watch how the app works" — the video the admin marked as Home intro.
 * Shown to members who joined in the last 30 days, until they open or close it
 * (a new intro video shows again once). Tapping the card opens all video guides.
 */
const HowToUseIntroCard = ({ joinedAt }) => {
  const navigate = useNavigate();
  const { videos } = useAppVideos();
  const [seen, setSeen] = useState(readSeen);
  const [now] = useState(() => Date.now());

  const intro = videos.find(v => v.showOnHome);
  const joined = joinedAt ? new Date(joinedAt).getTime() : NaN;
  const isNewMember = Number.isNaN(joined) || now - joined < NEW_MEMBER_DAYS * 86400000;

  if (!intro || !isNewMember || seen === String(intro._id)) return null;

  const markSeen = () => { writeSeen(String(intro._id)); setSeen(String(intro._id)); };
  // Settings goes into the history first, so Back from the guides (the arrow or the
  // phone's button) lands on Settings, where the guides are found again later
  const openGuides = () => {
    markSeen();
    navigate('/member/settings');
    navigate('/member/how-to-use');
  };

  return (
    <div className="mx-3 mt-4 relative z-10">
      <div className="relative rounded-2xl bg-gradient-to-r from-purple-600 to-rose-500 text-white shadow-lg shadow-purple-500/20">
        <button type="button" onClick={openGuides} className="w-full flex items-center gap-3 p-3 text-left">
          <span className="relative shrink-0 w-28 aspect-video rounded-xl overflow-hidden bg-black/30">
            {videoThumb(intro) && <img src={videoThumb(intro)} alt="" className="absolute inset-0 w-full h-full object-cover" />}
            <span className="absolute inset-0 m-auto w-9 h-9 rounded-full bg-white/90 text-purple-700 flex items-center justify-center">
              <Play size={16} className="ml-0.5" fill="currentColor" />
            </span>
          </span>
          <span className="block min-w-0 flex-1 pr-5">
            <span className="block text-[13.5px] font-extrabold leading-tight">Watch how the app works ▶</span>
            <span className="text-[11px] font-semibold text-white/85 line-clamp-2 mt-0.5">{intro.title}</span>
            <span className="mt-1.5 text-[11px] font-bold text-white/95 flex items-center gap-0.5">
              All video guides <ChevronRight size={13} />
            </span>
          </span>
        </button>
        <button type="button" onClick={markSeen} aria-label="Close" className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
          <X size={13} />
        </button>
      </div>
    </div>
  );
};

export default HowToUseIntroCard;
