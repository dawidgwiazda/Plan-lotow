import React, { useEffect } from 'react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import { computeScheduleSubtitle, pluralizeFlights } from '../lib/schedule';
import type { ScheduleState } from '../lib/types';

interface ShareModalProps {
  isOpen: boolean;
  state: ScheduleState;
  onClose: () => void;
  onSharePng: () => void;
  onSharePlanFile: () => void;
  onDownloadPlanFile: () => void;
  onCopyPlanText: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  state,
  onClose,
  onSharePng,
  onSharePlanFile,
  onDownloadPlanFile,
  onCopyPlanText,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const totalFlights = state.days.reduce((sum, d) => sum + d.flights.length, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shareModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
    >
      <div className="bg-[#131F30] border border-slate-700 rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl animate-slide-up">
        <div className="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-3">
          <div>
            <h3 id="shareModalTitle" className="text-lg font-extrabold text-white">
              Udostępnij harmonogram
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              {computeScheduleSubtitle(state.days)} • {pluralizeFlights(totalFlights)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Zamknij okno udostępniania"
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-base active:scale-95"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onSharePng}
            className="w-full text-left p-4 rounded-2xl bg-[#0B131E] hover:bg-slate-900 active:scale-[0.99] border-2 border-sky-500/50 flex items-center gap-3.5 transition"
          >
            <div className="w-12 h-12 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
              <ImageIcon className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-extrabold text-white">
                Wyślij gotową grafikę PNG (9:16)
              </div>
              <div className="text-xs text-slate-300 mt-0.5 leading-snug">
                Gotowy obraz 1080×1920 do publikacji i szybkiego podglądu na Signal / WhatsApp.
              </div>
            </div>
          </button>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-[#0F2422] to-[#0B171D] border-2 border-emerald-500/55 space-y-3">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-emerald-200">
                  Wygeneruj plik z planem do wysłania
                </div>
                <div className="text-xs text-slate-200 mt-0.5 leading-snug">
                  Tworzy edytowalny plik <span className="font-bold text-white">.txt</span> ze
                  wszystkimi lotami, datami i kolorami zmian. Odbiorca wgra go u siebie przyciskiem{' '}
                  <span className="font-bold text-emerald-300">„Wczytaj plan z pliku”</span>.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onSharePlanFile}
                className="min-h-[48px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-extrabold text-xs transition"
              >
                Wyślij plik (WhatsApp / Signal)
              </button>
              <button
                type="button"
                onClick={onDownloadPlanFile}
                className="min-h-[48px] px-3 rounded-xl bg-[#0B131E] hover:bg-slate-800 active:scale-95 border border-emerald-500/50 text-emerald-200 font-bold text-xs transition"
              >
                Pobierz plik .txt
              </button>
            </div>

            <button
              type="button"
              onClick={onCopyPlanText}
              className="w-full min-h-[46px] px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 active:scale-95 border border-slate-600/80 text-slate-200 font-bold text-xs transition"
            >
              Lub skopiuj plan jako wiadomość tekstową
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition"
        >
          Zamknij
        </button>
      </div>
    </div>
  );
};
