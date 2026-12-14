import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Calendar, Upload } from 'lucide-react';
import {
  formatIncludedModulesLabel,
  formatOccupancyDetails,
  inspectDatesExistingData,
  parseAndValidateImportedPlan,
  type DateOccupancyInfo,
  type IncludedMaintenanceModules,
} from '../lib/planCodec';
import { formatDatesListHuman, formatDayHeaderFull, formatDayHeaderLabel } from '../lib/schedule';
import { acquireBodyScrollLock } from '../lib/scrollLock';
import type { ArchiveMap, ScheduleDay } from '../lib/types';

interface ImportPlanModalProps {
  isOpen: boolean;
  targetDates: string[];
  archive: ArchiveMap;
  activeDays: ScheduleDay[];
  onClose: () => void;
  onImportSuccess: (
    days: ScheduleDay[],
    statuses: string[],
    showSingleDayHeader: boolean | undefined,
    includedModules: IncludedMaintenanceModules
  ) => void;
  onJumpToDates: (dates: string[]) => void;
  onShowToast: (msg: string, type: 'info' | 'success' | 'error') => void;
}

type ImportNoticeState =
  | {
      kind: 'mismatch';
      selected: string[];
      imported: string[];
      includedModules: IncludedMaintenanceModules;
      occupiedOnImported: DateOccupancyInfo[];
    }
  | {
      kind: 'occupied';
      occupiedDates: DateOccupancyInfo[];
      includedModules: IncludedMaintenanceModules;
    };

export const ImportPlanModal: React.FC<ImportPlanModalProps> = ({
  isOpen,
  targetDates,
  archive,
  activeDays,
  onClose,
  onImportSuccess,
  onJumpToDates,
  onShowToast,
}) => {
  const [pastedText, setPastedText] = useState('');
  const [noticeModal, setNoticeModal] = useState<ImportNoticeState | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPastedText('');
    setNoticeModal(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    return acquireBodyScrollLock();
  }, [isOpen]);

  useEffect(() => {
    if (!noticeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setNoticeModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [noticeModal]);

  if (!isOpen) return null;

  const currentOccupied = inspectDatesExistingData(targetDates, archive, activeDays).filter(
    (d) => d.hasAny
  );

  const processRawText = (rawText: string) => {
    const res = parseAndValidateImportedPlan(rawText, targetDates);
    if (res.ok) {
      const occupiedTargets = inspectDatesExistingData(targetDates, archive, activeDays).filter(
        (d) => d.hasAny
      );
      if (occupiedTargets.length > 0) {
        if (fileInputRef.current) fileInputRef.current.value = '';
        setNoticeModal({
          kind: 'occupied',
          occupiedDates: occupiedTargets,
          includedModules: res.includedModules,
        });
        return;
      }
      setNoticeModal(null);
      onImportSuccess(res.days, res.statuses, res.showSingleDayHeader, res.includedModules);
      return;
    }
    if (res.reason === 'mismatch') {
      if (fileInputRef.current) fileInputRef.current.value = '';
      const occupiedOnImported = inspectDatesExistingData(
        res.importedDates,
        archive,
        activeDays
      ).filter((d) => d.hasAny);
      setNoticeModal({
        kind: 'mismatch',
        selected: res.targetDates,
        imported: res.importedDates,
        includedModules: res.includedModules,
        occupiedOnImported,
      });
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

  const noticeModulesLabel = noticeModal
    ? formatIncludedModulesLabel(noticeModal.includedModules)
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="importPlanModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !noticeModal) onClose();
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
              Plik wczyta się tylko wtedy, gdy dotyczy zaznaczonego, pustego dnia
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

        {currentOccupied.length > 0 && (
          <div
            role="status"
            className="rounded-2xl bg-amber-950/55 border border-amber-500/55 px-3.5 py-2.5 text-xs text-amber-100 leading-snug"
          >
            <span className="font-extrabold text-amber-300">Uwaga:</span> ten dzień zawiera już
            zapisane dane ({currentOccupied.map(formatOccupancyDetails).join(' • ')}). Aby wgrać
            plik na ten dzień, trzeba najpierw wyczyścić cały dzień i usunąć wszystkie dane.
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
            className="w-full resize-none bg-[#0A121D] border border-slate-600 rounded-xl p-3 text-white placeholder-slate-400 text-sm focus:outline-none focus:border-sky-400"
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

      {/* Wyskakujące okienko z informacją o innym dniu lub istniejących danych na ten dzień */}
      {noticeModal && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="importNoticeModalTitle"
          data-testid="import-notice-modal"
          data-notice-kind={noticeModal.kind}
          onClick={(e) => {
            if (e.target === e.currentTarget) setNoticeModal(null);
          }}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-[#131F30] border-2 border-rose-500/75 rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl animate-slide-up max-h-[88vh] overflow-y-auto">
            {noticeModal.kind === 'mismatch' ? (
              <>
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/55 flex items-center justify-center text-rose-300 shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h4
                      id="importNoticeModalTitle"
                      className="text-base font-extrabold text-white leading-snug"
                    >
                      Przesuń kalendarz na właściwy dzień
                    </h4>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Ten plik{' '}
                      {noticeModulesLabel ? `(plan lotów + ${noticeModulesLabel}) ` : ''}
                      dotyczy innego dnia. Przesuń kalendarz na dzień, w którym został zapisany ten
                      harmonogram planu lotów.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 bg-[#0B131E] border border-rose-500/35 rounded-2xl p-3.5 text-xs">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-slate-400 font-semibold">Zaznaczono w kalendarzu:</span>
                    <span className="text-slate-200 font-bold">
                      {formatDatesListHuman(noticeModal.selected)}
                    </span>
                  </div>
                  <div className="h-px bg-slate-800 my-1" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-amber-300 font-bold">
                      Dzień odczytany z harmonogramu:
                    </span>
                    <span
                      data-testid="import-notice-file-date"
                      className="text-amber-200 font-extrabold text-sm"
                    >
                      {formatDatesListHuman(noticeModal.imported)}
                    </span>
                  </div>
                </div>

                {noticeModal.occupiedOnImported.length > 0 && (
                  <div
                    data-testid="import-notice-target-occupied-warning"
                    className="rounded-2xl bg-amber-950/65 border border-amber-500/60 p-3.5 space-y-1.5 text-xs text-amber-100 leading-relaxed"
                  >
                    <div className="font-extrabold text-amber-300">
                      Ten dzień zawiera już zapisane dane!
                    </div>
                    <p>
                      Na dzień{' '}
                      <span className="font-bold text-white">
                        {formatDatesListHuman(noticeModal.occupiedOnImported.map((d) => d.date))}
                      </span>{' '}
                      zapisano już:{' '}
                      <span className="font-bold text-amber-200">
                        {noticeModal.occupiedOnImported.map(formatOccupancyDetails).join(' • ')}
                      </span>
                      . Trzeba najpierw wyczyścić cały dzień i usunąć wszystkie dane, żeby móc to
                      załączyć.
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <button
                    type="button"
                    data-testid="import-notice-jump-btn"
                    onClick={() => {
                      const target = noticeModal.imported;
                      setNoticeModal(null);
                      onJumpToDates(target);
                    }}
                    className="w-full min-h-[50px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-extrabold text-xs sm:text-sm transition shadow-md"
                  >
                    {noticeModal.imported.length === 1
                      ? `Przesuń kalendarz na: ${formatDayHeaderLabel(noticeModal.imported[0])}`
                      : `Zaznacz w kalendarzu: ${noticeModal.imported.map(formatDayHeaderLabel).join(' + ')}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNoticeModal(null)}
                    className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition"
                  >
                    Zamknij
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/55 flex items-center justify-center text-rose-300 shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h4
                      id="importNoticeModalTitle"
                      className="text-base font-extrabold text-white leading-snug"
                    >
                      Najpierw wyczyść cały dzień
                    </h4>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Na ten dzień są już zapisane informacje o planie lotów lub obsługach. Musisz
                      najpierw wyczyścić cały dzień i usunąć wszystkie dane, żeby móc załączyć ten
                      plik{noticeModulesLabel ? ` (${noticeModulesLabel})` : ''}.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 bg-[#0B131E] border border-rose-500/35 rounded-2xl p-3.5 text-xs">
                  {noticeModal.occupiedDates.map((item) => (
                    <div key={item.date} className="space-y-0.5">
                      <div className="text-amber-200 font-extrabold">
                        {formatDayHeaderFull(item.date)}
                      </div>
                      <div className="text-slate-300">
                        Zapisane dane:{' '}
                        <span className="text-white font-bold">{formatOccupancyDetails(item)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="import-notice-close-btn"
                  onClick={() => setNoticeModal(null)}
                  className="w-full min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-extrabold text-sm transition"
                >
                  Rozumiem
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
