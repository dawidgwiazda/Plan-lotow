import React, { useEffect, useId } from 'react';
import { acquireBodyScrollLock } from '../lib/scrollLock';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Anuluj',
  onCancel,
  onConfirm,
}) => {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    return acquireBodyScrollLock();
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-[#141F2E] border border-slate-700 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
        <h3 id={titleId} className="text-base font-extrabold text-white">
          {title}
        </h3>
        <p className="text-sm text-slate-300 leading-relaxed">{description}</p>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-sm transition"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
