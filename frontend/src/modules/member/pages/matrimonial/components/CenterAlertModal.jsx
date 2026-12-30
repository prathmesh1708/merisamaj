import React from 'react';

/**
 * Centered popup message for matrimonial pages that stays visible
 * until the user clicks to dismiss it (never auto-vanishes).
 */
const CenterAlertModal = ({ message, onClose }) => {
  if (!message) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center p-5 bg-black/50 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs bg-white rounded-3xl p-5 shadow-2xl border border-slate-100 text-center space-y-4"
      >
        <p className="text-[14px] font-bold text-slate-800 leading-relaxed break-words">
          {message}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[13px] font-extrabold active:scale-95 transition-all"
        >
          OK
        </button>
      </div>
    </div>
  );
};

export default CenterAlertModal;
