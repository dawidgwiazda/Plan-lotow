import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Upload } from 'lucide-react';
import { parseAndValidateImportedPlan } from '../lib/planCodec';
import { formatDatesListHuman, formatDayHeaderLabel } from '../lib/schedule';
import type { ScheduleDay } from '../lib/types';

interface ImportPlanModalProps {
  isOpen: boolean;
  targetDates: string[];
  onClose: () => void;
  onImportSuccess: (
    days: ScheduleDay[],
    statuses: string[],
    showSingleDayHeader?: boolean
  ) => void;
  onJumpToDates: (dates: string[]) => void;
  onShowToast: (msg: string, type: 'info' | 'success' | 'error') => void;
}

export const ImportPlanModal: React.FC<ImportPlanModalProps> = ({
  isOpen,
  targetDates,
  onClose,
  onImportSuccess,
  onJumpToDates,
  onShowToast,
}) => {
  const [pastedText, setPastedText] = useState('');
  const [mismatchInfo, setMismatchInfo] = useState<{
    selected: string[];
    imported: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPastedText('');
    setMismatchInfo(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const processRawText = (rawText: string) => {
    const res = parseAndValidateImportedPlan(rawText, targetDates);
    if (res.ok) {
      setMismatchInfo(null);
      onImportSuccess(res.days, res.statuses, res.showSingleDayHeader);
      return;
    }
    if (res.reason === 'mismatch') {
      setMismatchInfo({ selected: res.targetDates, imported: res.importedDates });
      if (fileInputRef.current) fileInputRef.current.value = '';
      onShowToast('Nie na ten dzień — przesuń kalendarz na właściwą datę.', 'error');
      return;
    }
    onShowToast(res.message, 'error');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onShowToast('Wybrany plik jest zbyt duży (maks. 2 MB).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => processRawText(String(ev.target?.result ?? ''));
    reader.onerror = () => onShowToast('Nie udało się odczytać wybranego pliku.', 'error');
    reader.readAsText(file, 'utf-8');
  };

  const handlePasteImport = () => {
    if (!pastedText.trim()) {
      onShowToast('Wklej najpierw wiadomość z planem lotów albo wybierz plik.', 'error');
      return;
    }
    processRawText(pastedText);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="importPlanModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
    >
      <div className="bg-[#131F30] border border-slate-700 rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl animate-slide-up max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-3">
          <div>
            <h3 id="importPlanModalTitle" className="text-lg font-extrabold text-white">
              Wczytaj plan z pliku
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Plik wczyta się tylko wtedy, gdy dotyczy zaznaczonego dnia
            </p>
          </div>
          <button
            type="button"
            aria-label="Zamknij okno importu"
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-base active:scale-95"
          >
            ✕
          </button>
        </div>

        <div className="rounded-2xl bg-[#0B131E] border border-sky-500/45 px-3.5 py-3 flex items-start gap-2.5">
          <Calendar className="w-5 h-5 text-sky-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Aktywny dzień do wgrania:
            </div>
            <div className="text-sm font-extrabold text-white break-words mt-0.5">
              {formatDatesListHuman(targetDates)}
            </div>
          </div>
        </div>

        {mismatchInfo && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-950/90 border-2 border-rose-500/80 p-4 space-y-3 shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              <span className="w-7 h-7 rounded-full bg-rose-500/25 border border-rose-400/60 flex items-center justify-center text-rose-200 font-black text-sm shrink-0">
                !
              </span>
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-rose-100">
                  Plan dotyczy innego dnia — nie wczytano
                </h4>
                <p className="text-xs text-rose-200/90 mt-0.5 leading-snug">
                  Aby uniknąć pomyłki, plik można wgrać tylko na dzień, dla którego został utworzony.
                </p>
              </div>
            </div>

            <div className="space-y-1.5 bg-[#0B131E]/85 border border-rose-500/35 rounded-xl p-3 text-xs">
              <div className="flex flex-col gap-0.5">
                <span className="text-slate-400 font-semibold">Zaznaczono obecnie:</span>
                <span className="text-slate-200 font-bold">
                  {formatDatesListHuman(mismatchInfo.selected)}
                </span>
              </div>
              <div className="h-px bg-rose-500/25 my-1" />
              <div className="flex flex-col gap-0.5">
                <span className="text-amber-300 font-semibold">
                  Ten plik jest przygotowany na:
                </span>
                <span className="text-amber-200 font-extrabold text-sm">
                  {formatDatesListHuman(mismatchInfo.imported)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onJumpToDates(mismatchInfo.imported)}
              className="w-full min-h-[50px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-xs sm:text-sm transition shadow-md"
            >
              {mismatchInfo.imported.length === 1
                ? `Przesuń kalendarz na: ${formatDayHeaderLabel(mismatchInfo.imported[0])}`
                : `Zaznacz w kalendarzu: ${mismatchInfo.imported.map(formatDayHeaderLabel).join(' + ')}`}
            </button>
          </div>
        )}

        <div className="space-y-2">
          <label
            htmlFor="importPlanFileInput"
            className="flex flex-col items-center justify-center gap-2 w-full min-h-[108px] p-4 rounded-2xl border-2 border-dashed border-emerald-500/55 bg-[#0B131E] hover:border-emerald-400 active:scale-[0.99] cursor-pointer transition text-center"
          >
            <Upload className="w-7 h-7 text-emerald-400" />
            <span className="text-sm font-extrabold text-emerald-300">
              Wybierz plik z telefonu (.txt / .json)
            </span>
            <span className="text-xs text-slate-400">
              Otrzymany przez WhatsApp, Signal lub z folderu Pobrane
            </span>
          </label>
          <input
            ref={fileInputRef}
            id="importPlanFileInput"
            type="file"
            accept=".txt,.json,text/plain,application/json"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="h-px bg-slate-700 flex-1" />
          <span className="text-xs font-bold uppercase text-slate-400">lub wklej wiadomość</span>
          <div className="h-px bg-slate-700 flex-1" />
        </div>

        <div className="space-y-2.5">
          <textarea
            aria-label="Wklej wiadomość z planem lotów"
            rows={4}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Wklej tutaj skopiowaną wiadomość z planem lotów..."
            className="w-full bg-[#0A121D] border border-slate-600 rounded-xl p-3 text-white placeholder-slate-400 text-sm focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            onClick={handlePasteImport}
            className="w-full min-h-[50px] rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm transition"
          >
            Wczytaj wklejony plan
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition"
        >
          Anuluj
        </button>
      </div>
    </div>
  );
};
