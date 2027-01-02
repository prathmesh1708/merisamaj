import React, { useLayoutEffect, useRef } from 'react';

// A native modal sits above fixed navigation and transformed page containers.
const CenterAlertModal = ({ message, onClose }) => {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, [!!message]);

  if (!message) return null;
  return (
    <dialog
      ref={dialog}
      aria-label="Matrimonial notice"
      onCancel={event => event.preventDefault()}
      onClick={event => event.stopPropagation()}
      className="fixed inset-0 m-auto w-[90%] max-w-xs rounded-3xl bg-white p-5 text-center shadow-2xl backdrop:bg-black/50 space-y-4"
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
    </dialog>
  );
};

export default CenterAlertModal;
