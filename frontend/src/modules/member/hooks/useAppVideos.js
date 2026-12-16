import { useEffect, useState } from 'react';
import { axiosPrivate } from '../../../core/api/axiosPrivate';

/**
 * "How to use the app" videos the admin added (Admin → App Videos).
 * Loaded once and shared by every screen (Settings page, Home card);
 * fetched again after 5 minutes.
 */
let cache = null;        // { at, videos }
let inFlight = null;

const loadVideos = () => {
  if (cache && Date.now() - cache.at < 5 * 60 * 1000) return Promise.resolve(cache.videos);
  if (!inFlight) {
    inFlight = axiosPrivate.get('/member/app-videos')
      .then((res) => {
        const videos = Array.isArray(res.data?.data) ? res.data.data : [];
        cache = { at: Date.now(), videos };
        return videos;
      })
      .catch(() => (cache ? cache.videos : []))
      .finally(() => { inFlight = null; });
  }
  return inFlight;
};

/** The active videos, in the admin's order. { videos, loading } */
export const useAppVideos = () => {
  const [videos, setVideos] = useState(() => cache?.videos || []);
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    let cancelled = false;
    loadVideos().then((list) => {
      if (cancelled) return;
      setVideos(list);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  return { videos, loading };
};

export default useAppVideos;
