import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import PhotoGuard from '../../../../../core/components/PhotoGuard';

/**
 * Fullscreen horizontal-scrolling photo viewer for matrimonial profiles.
 * Uses native scroll-snap (`overflow-x-auto snap-x snap-mandatory`) so users can
 * smoothly scroll left/right through all profile photos, while preserving PhotoGuard.
 */
const PhotoLightbox = ({ photos = [], initialIndex = 0, protectPhotos = true, title = '', onClose }) => {
  const safeInitial = Math.min(Math.max(0, initialIndex), Math.max(0, photos.length - 1));
  const [currentIndex, setCurrentIndex] = useState(safeInitial);
  const scrollRef = useRef(null);
  const dragRef = useRef(null);

  const scrollToIndex = useCallback((index, behavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el || photos.length === 0) return;
    const clamped = Math.min(Math.max(0, index), photos.length - 1);
    el.scrollTo({ left: clamped * el.clientWidth, behavior });
    setCurrentIndex(clamped);
  }, [photos.length]);

  // Position at the clicked photo on open without an initial slide animation
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ left: safeInitial * el.clientWidth, behavior: 'auto' });
  }, [safeInitial]);

  // Keep the active photo centered if the viewport resizes
  useEffect(() => {
    const onResize = () => {
      const el = scrollRef.current;
      if (el) el.scrollTo({ left: currentIndex * el.clientWidth, behavior: 'auto' });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [currentIndex]);

  // Keyboard navigation (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.(currentIndex);
      else if (e.key === 'ArrowLeft') scrollToIndex(currentIndex - 1);
      else if (e.key === 'ArrowRight') scrollToIndex(currentIndex + 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, onClose, scrollToIndex]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || !el.clientWidth) return;
    const next = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.min(Math.max(0, next), photos.length - 1);
    if (clamped !== currentIndex) setCurrentIndex(clamped);
  };

  // Mouse drag-to-scroll support so swiping left/right also works with a mouse
  const handleMouseDown = (e) => {
    if (e.button !== 0 || photos.length < 2) return;
    const el = scrollRef.current;
    if (!el) return;
    dragRef.current = { startX: e.clientX, startScrollLeft: el.scrollLeft };
  };

  const handleMouseMove = (e) => {
    if (!dragRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - dragRef.current.startX;
    el.scrollLeft = dragRef.current.startScrollLeft - dx;
  };

  const handleMouseUpOrLeave = (e) => {
    if (!dragRef.current) return;
    const el = scrollRef.current;
    const dx = e.clientX - dragRef.current.startX;
    dragRef.current = null;
    if (!el || !el.clientWidth) return;
    if (Math.abs(dx) > 40) {
      scrollToIndex(currentIndex + (dx < 0 ? 1 : -1));
    } else {
      scrollToIndex(currentIndex);
    }
  };

  if (!photos.length) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Profile photos"
    >
      {/* Top Bar */}
      <div
        className="relative z-20 flex items-center justify-between px-4 pb-3 bg-gradient-to-b from-black/80 to-transparent"
        style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 12px)' }}
      >
        <button
          type="button"
          onClick={() => onClose?.(currentIndex)}
          aria-label="Close photo viewer"
          className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center active:scale-90 transition"
        >
          <X size={20} />
        </button>

        <div className="flex flex-col items-center min-w-0 px-3">
          {title && (
            <p className="text-white text-[13px] font-bold truncate max-w-[55vw]">{title}</p>
          )}
          <span className="text-white/75 text-[11px] font-semibold">
            {currentIndex + 1} / {photos.length}
          </span>
        </div>

        <div className="w-10" />
      </div>

      {/* Horizontal Scrollable Gallery */}
      <div className="relative flex-1 min-h-0 flex items-center">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          className="w-full h-full flex overflow-x-auto snap-x snap-mandatory cursor-grab active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x' }}
        >
          {photos.map((photo, idx) => (
            <div
              key={photo._id || photo.url || idx}
              className="w-full h-full shrink-0 snap-center flex items-center justify-center p-2 sm:p-6"
            >
              <PhotoGuard enabled={protectPhotos} className="relative w-full h-full flex items-center justify-center">
                <img
                  src={photo.url}
                  alt={title ? `${title} - photo ${idx + 1}` : `Photo ${idx + 1}`}
                  className="w-full h-full object-contain"
                  draggable={false}
                />
              </PhotoGuard>
            </div>
          ))}
        </div>

        {/* Left / Right Arrow Controls */}
        {photos.length > 1 && currentIndex > 0 && (
          <button
            type="button"
            onClick={() => scrollToIndex(currentIndex - 1)}
            aria-label="Previous photo"
            className="flex absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/50 hover:bg-white/25 text-white items-center justify-center active:scale-90 transition"
          >
            <ChevronLeft size={22} />
          </button>
        )}
        {photos.length > 1 && currentIndex < photos.length - 1 && (
          <button
            type="button"
            onClick={() => scrollToIndex(currentIndex + 1)}
            aria-label="Next photo"
            className="flex absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/50 hover:bg-white/25 text-white items-center justify-center active:scale-90 transition"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      {/* Bottom Dots / Thumbnails */}
      {photos.length > 1 && (
        <div
          className="relative z-20 flex flex-col items-center gap-2.5 pt-2 px-4 bg-gradient-to-t from-black/80 to-transparent"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 16px)' }}
        >
          <div className="flex items-center gap-2 overflow-x-auto max-w-full py-1 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }}>
            {photos.map((photo, idx) => (
              <button
                key={photo._id || photo.url || idx}
                type="button"
                onClick={() => scrollToIndex(idx)}
                aria-label={`View photo ${idx + 1}`}
                className={`relative w-11 h-11 rounded-lg overflow-hidden shrink-0 transition-all border-2 ${
                  idx === currentIndex ? 'border-white scale-105 opacity-100' : 'border-transparent opacity-50 hover:opacity-80'
                }`}
              >
                <img
                  src={photo.url}
                  alt=""
                  className="w-full h-full object-cover pointer-events-none select-none"
                  draggable={false}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default PhotoLightbox;
