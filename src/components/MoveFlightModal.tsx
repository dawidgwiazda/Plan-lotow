import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { FlightDirectionIcon } from './FlightDirectionIcon';
import { acquireBodyScrollLock } from '../lib/scrollLock';
import {
  diffIsoDays,
  formatDayHeaderLabel,
  formatDayOffsetLabel,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getFlightTimeMode,
  isValidIsoDate,
  parseIsoDate,
  pluralizeFlights,
  shiftIsoDate,
} from '../lib/schedule';
import type { ArchiveMap, Flight, ScheduleDay } from '../lib/types';

interface MoveFlightModalProps {
  isOpen: boolean;
  flight: Flight | null;
  sourceDate: string;
  openDays: ScheduleDay[];
  archive: ArchiveMap;
  onConfirm: (targetDate: string) => void;
  onClose: () => void;
}

export const MoveFlightModal: React.FC<MoveFlightModalProps> = ({
  isOpen,
  flight,
  sourceDate,
  openDays,
  archive,
  onConfirm,
  onClose,
}) => {
  const [targetDate, setTargetDate] = useState(sourceDate);

  useEffect(() => {
    if (!isOpen) return;
    setTargetDate(sourceDate);
  }, [isOpen, sourceDate, flight?.id]);

  useEffect(() => {
    if (!isOpen) return;
    return acquireBodyScrollLock();
  }, [isOpen]);

  if (!isOpen || !flight) return null;

  const isSameDay = targetDate === sourceDate;
  const deltaDays = diffIsoDays(sourceDate, targetDate);
  const parsedTarget = parseIsoDate(targetDate);
  const spDisplay = formatSpDisplay(flight.sp, flight.reserveSp);
  const timeDisplay = formatFlightTimeDisplay(flight);
  const timeMode = getFlightTimeMode(flight);

  // Count how many flights already live on targetDate (open view takes precedence over archive)
  const openTargetDay = openDays.find((d) => d.date === targetDate);
  const existingCount = openTargetDay
    ? openTargetDay.flights.length
    : (archive[targetDate]?.flights?.length ?? 0);

  const handleStep = (delta: number) => {
    setTargetDate((curr) => shiftIsoDate(curr, delta));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="moveFlightModalTitle"
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[352px] rounded-3xl bg-[#111B2B] border border-slate-700/80 shadow-2xl shadow-black/70 overflow-hidden">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-sky-400 shrink-0" />
              <h2
                id="moveFlightModalTitle"
                className="text-base font-extrabold text-white tracking-tight"
              >
                Przenieś lot na inny dzień
              </h2>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-300 truncate">
              <span className="truncate">{spDisplay}</span>
              <span className="text-slate-500">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums text-slate-400 shrink-0">
                {timeMode === 'startOnly' && <FlightDirectionIcon direction="takeoff" size="xs" />}
                {timeMode === 'endOnly' && <FlightDirectionIcon direction="landing" size="xs" />}
                <span>{timeDisplay}</span>
              </span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Zamknij okno przenoszenia lotu"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center shrink-0 active:scale-95 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5">
          {/* Current scheduled day reference */}
          <div className="text-xs text-slate-400 flex items-center justify-between gap-2">
            <span>Obecnie zaplanowany:</span>
            <span className="font-bold text-slate-200 truncate">
              {formatDayHeaderLabel(sourceDate)}
            </span>
          </div>

          {/* Primary day stepper: ◀  TARGET DAY  ▶ */}
          <div className="rounded-2xl bg-[#0A121E] border border-slate-700/90 p-2 flex items-center gap-2">
            <button
              type="button"
              aria-label="Poprzedni dzień"
              onClick={() => handleStep(-1)}
              className="min-h-[56px] min-w-[48px] rounded-xl bg-[#152236] hover:bg-[#1E314E] active:scale-95 border border-slate-700/80 text-sky-300 flex items-center justify-center shrink-0 transition"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <div className="flex-1 min-w-0 text-center py-1">
              <div
                data-testid="move-target-label"
                className={`text-sm font-extrabold uppercase tracking-wide leading-tight ${
                  isSameDay ? 'text-slate-200' : 'text-sky-300'
                }`}
              >
                {formatDayHeaderLabel(targetDate)}
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mt-0.5 tabular-nums">
                {parsedTarget.getFullYear()}
              </div>
              <div
                className={`text-xs font-bold mt-1 ${
                  isSameDay
                    ? 'text-slate-500'
                    : deltaDays > 0
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                }`}
              >
                {formatDayOffsetLabel(deltaDays)}
              </div>
            </div>

            <button
              type="button"
              aria-label="Następny dzień"
              onClick={() => handleStep(1)}
              className="min-h-[56px] min-w-[48px] rounded-xl bg-[#152236] hover:bg-[#1E314E] active:scale-95 border border-slate-700/80 text-sky-300 flex items-center justify-center shrink-0 transition"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Quick 1-tap jumps (-1 day / +1 day) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTargetDate(shiftIsoDate(sourceDate, -1))}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition whitespace-nowrap ${
                deltaDays === -1
                  ? 'bg-amber-500/15 border-amber-400/70 text-amber-200'
                  : 'bg-[#0E1826] border-slate-700/80 text-slate-300 hover:border-slate-600'
              }`}
            >
              ← Dzień wcześniej
            </button>
            <button
              type="button"
              onClick={() => setTargetDate(shiftIsoDate(sourceDate, 1))}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition whitespace-nowrap ${
                deltaDays === 1
                  ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200'
                  : 'bg-[#0E1826] border-slate-700/80 text-slate-300 hover:border-slate-600'
              }`}
            >
              Dzień później →
            </button>
          </div>

          {/* Direct calendar date picker for larger jumps */}
          <div className="flex items-center gap-2.5 pt-0.5">
            <label
              htmlFor="moveFlightDateInput"
              className="text-xs font-semibold text-slate-400 flex items-center gap-1.5 shrink-0"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Inna data:</span>
            </label>
            <input
              id="moveFlightDateInput"
              type="date"
              value={targetDate}
              onChange={(e) => {
                if (isValidIsoDate(e.target.value)) {
                  setTargetDate(e.target.value);
                }
              }}
              className="flex-1 min-h-[44px] bg-[#0A121E] border border-slate-700 rounded-xl px-3 text-sm text-white font-bold focus:outline-none focus:border-sky-400"
            />
          </div>

          {/* Contextual note about target day contents */}
          <p className="text-xs text-slate-400 text-center leading-relaxed">
            {isSameDay
              ? 'Użyj strzałek ◀ ▶ lub wybierz inną datę powyżej.'
              : existingCount > 0
                ? `W wybranym dniu jest już ${pluralizeFlights(existingCount)} — lot zostanie dopisany na końcu.`
                : 'Wybrany dzień jest pusty — lot zostanie zapisany w archiwum.'}
          </p>
        </div>

        {/* Footer actions */}
        <div className="px-4 pb-4 pt-1 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-sm active:scale-95 transition"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={isSameDay}
            onClick={() => onConfirm(targetDate)}
            className="flex-1 min-h-[48px] px-4 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] disabled:opacity-35 disabled:pointer-events-none text-slate-950 font-extrabold text-sm shadow-lg shadow-sky-500/20 transition"
          >
            Przenieś lot
          </button>
        </div>
      </div>
    </div>
  );
};
