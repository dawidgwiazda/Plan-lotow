import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, ChevronDown, Clock, FileText, Pencil, Plus, Upload } from 'lucide-react';
import {
  formatDayHeaderLabel,
  formatFlightRouteOnly,
  formatFlightTaskOnly,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getAutoDayColor,
  getIsoWeekNumber,
  hasActiveHighlights,
  parseIsoDate,
  pluralizeFlights,
} from '../lib/schedule';
import type { ScheduleDay } from '../lib/types';

interface FlightsTabProps {
  days: ScheduleDay[];
  statuses: string[];
  onAddNextDay: () => void;
  onOpenFlightModal: (dayId: string | null, flightId?: string | null) => void;
  onOpenImportPlanModal: () => void;
  onUpdateDayDate: (dayId: string, newIso: string) => void;
  onDeleteDay: (dayId: string) => void;
  onMoveFlight: (dayId: string, index: number, delta: number) => void;
  onOpenMoveFlightModal: (dayId: string, flightId: string) => void;
  onAddStatus: (text: string) => void;
  onUpdateStatus: (index: number, text: string) => void;
  onDeleteStatus: (index: number) => void;
}

export const FlightsTab: React.FC<FlightsTabProps> = ({
  days,
  statuses,
  onAddNextDay,
  onOpenFlightModal,
  onOpenImportPlanModal,
  onUpdateDayDate,
  onDeleteDay,
  onMoveFlight,
  onOpenMoveFlightModal,
  onAddStatus,
  onUpdateStatus,
  onDeleteStatus,
}) => {
  const [statusesOpen, setStatusesOpen] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [editingStatusIdx, setEditingStatusIdx] = useState<number | null>(null);
  const [editingStatusText, setEditingStatusText] = useState('');

  useEffect(() => {
    if (editingStatusIdx !== null && editingStatusIdx >= statuses.length) {
      setEditingStatusIdx(null);
      setEditingStatusText('');
    }
  }, [statuses.length, editingStatusIdx]);

  const totalDays = days.length;
  const hasAnyFlights = days.some((d) => d.flights.length > 0);

  const handleAddStatus = () => {
    const trimmed = newStatus.trim();
    if (!trimmed) return;
    onAddStatus(trimmed);
    setNewStatus('');
  };

  const handleStartEditStatus = (idx: number, currentText: string) => {
    setEditingStatusIdx(idx);
    setEditingStatusText(currentText);
  };

  const handleSaveEditStatus = () => {
    if (editingStatusIdx === null) return;
    const trimmed = editingStatusText.trim();
    if (!trimmed) return;
    onUpdateStatus(editingStatusIdx, trimmed);
    setEditingStatusIdx(null);
    setEditingStatusText('');
  };

  const handleCancelEditStatus = () => {
    setEditingStatusIdx(null);
    setEditingStatusText('');
  };

  const handleRemoveStatus = (idx: number) => {
    if (editingStatusIdx === idx) {
      handleCancelEditStatus();
    } else if (editingStatusIdx !== null && idx < editingStatusIdx) {
      setEditingStatusIdx(editingStatusIdx - 1);
    }
    onDeleteStatus(idx);
  };

  return (
    <section aria-label="Edytor harmonogramu lotów" className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onAddNextDay}
          className="min-h-[54px] px-4 rounded-2xl bg-[#152236] hover:bg-[#1C2D46] active:scale-[0.98] border-2 border-sky-500/45 text-sky-200 font-bold text-sm flex items-center justify-center gap-2 shadow-md transition"
        >
          <Plus className="w-5 h-5 shrink-0" />
          <span>Dodaj dzień</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenFlightModal(null, null)}
          className="min-h-[54px] px-4 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-500/25 transition"
        >
          <Plus className="w-5 h-5 shrink-0 stroke-[2.6]" />
          <span>Dodaj lot</span>
        </button>
      </div>

      {!hasAnyFlights && (
        <button
          type="button"
          onClick={onOpenImportPlanModal}
          className="w-full min-h-[50px] px-4 rounded-2xl bg-[#131F30] hover:bg-[#192940] active:scale-[0.99] border border-slate-600/80 text-slate-100 font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition"
        >
          <Upload className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>Wczytaj plan z pliku / wiadomości</span>
        </button>
      )}

      <div className="space-y-6">
        {days.map((day, dIdx) => {
          const dayAccent = getAutoDayColor(dIdx, totalDays);
          const dayTitleShort = formatDayHeaderLabel(day.date);
          const parsedDayDate = parseIsoDate(day.date);
          const dayYear = parsedDayDate.getFullYear();
          const dayWeek = getIsoWeekNumber(parsedDayDate);
          const flightCount = day.flights.length;

          return (
            <div
              key={day.id}
              className="rounded-3xl overflow-hidden bg-[#0F1927] border-2 shadow-xl"
              style={{ borderColor: `${dayAccent}70` }}
            >
              <div
                className="px-4 py-3.5 border-b border-slate-700/80 space-y-3"
                style={{
                  background: `linear-gradient(135deg, ${dayAccent}24 0%, rgba(15, 25, 39, 0.96) 75%)`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 mt-1"
                      style={{ backgroundColor: dayAccent }}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-sm font-extrabold tracking-wide uppercase leading-snug break-words"
                        style={{ color: dayAccent }}
                      >
                        {dayTitleShort} {dayYear}
                      </div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mt-0.5">
                        TYDZIEŃ {dayWeek}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#0B131E]/85 border border-slate-700 text-slate-200">
                      {pluralizeFlights(flightCount)}
                    </span>
                    {totalDays > 1 && (
                      <button
                        type="button"
                        aria-label={`Usuń dzień ${dayTitleShort} z widoku`}
                        onClick={() => onDeleteDay(day.id)}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-rose-950/75 hover:bg-rose-900/80 text-rose-200 border border-rose-700/60 text-sm font-bold shrink-0 active:scale-95 transition"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor={`date-${day.id}`}
                    className="text-xs font-bold uppercase tracking-wider text-slate-300 shrink-0"
                  >
                    Data:
                  </label>
                  <input
                    id={`date-${day.id}`}
                    type="date"
                    value={day.date}
                    onChange={(e) => onUpdateDayDate(day.id, e.target.value)}
                    className="flex-1 min-h-[48px] bg-[#0A111C] border border-slate-600/90 rounded-xl px-3.5 text-white font-bold focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              <div className="p-3.5 space-y-3.5 bg-[#0C1420]">
                {flightCount === 0 ? (
                  <div className="py-6 px-4 rounded-2xl border-2 border-dashed border-slate-700/90 bg-[#0B131E]/60 text-center text-sm text-slate-300 font-medium">
                    Brak lotów w tym dniu.
                    <br />
                    <span className="text-xs text-slate-400">
                      Kliknij przycisk poniżej, aby dodać pierwszy lot.
                    </span>
                  </div>
                ) : (
                  day.flights.map((f, fIdx) => {
                    const hlColor = f.highlightColor;
                    const t = f.highlightTargets;
                    const stripeColor = hlColor && t.card ? hlColor : dayAccent;
                    const spDisplay = formatSpDisplay(f.sp, f.reserveSp);
                    const hasChanges = hasActiveHighlights(f);
                    const routeHl = Boolean(hlColor && t.route);
                    const crewHl = Boolean(hlColor && t.crew);
                    const taskHl = Boolean(hlColor && t.task);
                    const taskText = formatFlightTaskOnly(f);

                    const hlTextColor =
                      hlColor === '#EF4444'
                        ? '#FCA5A5'
                        : hlColor === '#F59E0B'
                          ? '#FCD34D'
                          : '';

                    const badgeStyle = (active: boolean): React.CSSProperties | undefined =>
                      active && hlColor
                        ? {
                            backgroundColor: `${hlColor}24`,
                            borderColor: `${hlColor}88`,
                            color: hlTextColor,
                          }
                        : undefined;

                    return (
                      <div
                        key={f.id}
                        style={hlColor && t.card ? { borderColor: `${hlColor}99` } : undefined}
                        className="relative overflow-hidden bg-[#172436] border border-slate-600/75 rounded-2xl pl-3 shadow-md transition hover:bg-[#1B2B40]"
                      >
                        <div
                          className="absolute left-0 top-0 bottom-0 w-2.5"
                          style={{ backgroundColor: stripeColor }}
                        />

                        <div className="flex items-stretch gap-2 p-3.5">
                          <button
                            type="button"
                            onClick={() => onOpenFlightModal(day.id, f.id)}
                            aria-label={`Edytuj lot ${spDisplay}`}
                            className="min-w-0 flex-1 text-left space-y-2.5 focus:outline-none"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-700/70">
                              <div className="text-base font-extrabold tracking-tight text-white break-words">
                                LOT{' '}
                                <span style={{ color: hlColor && t.sp ? hlTextColor : '#FFFFFF' }}>
                                  {spDisplay}
                                </span>
                              </div>
                              <div
                                className="inline-flex items-center gap-1.5 text-sm font-extrabold px-2.5 py-1 rounded-lg bg-[#0B131E] border border-slate-700/90 break-words"
                                style={{ color: hlColor && t.time ? hlTextColor : '#FFFFFF' }}
                              >
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>{formatFlightTimeDisplay(f)}</span>
                              </div>
                            </div>

                            {/* TRASA — wyłącznie trasa przelotu / lotniska */}
                            <div className="flex items-start gap-2.5">
                              <span
                                style={badgeStyle(routeHl)}
                                className={`inline-flex items-center justify-center gap-1.5 w-[92px] shrink-0 py-1 px-2 rounded-lg border text-xs font-bold tracking-wide uppercase ${
                                  routeHl
                                    ? ''
                                    : 'bg-slate-800/80 border-slate-600/70 text-slate-300'
                                }`}
                              >
                                <svg
                                  className="w-3.5 h-3.5 shrink-0"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <circle cx="5.5" cy="18.5" r="2.5" />
                                  <circle cx="18.5" cy="5.5" r="2.5" fill="currentColor" />
                                  <path d="M8 18.5 C15 18.5 9 5.5 16 5.5" />
                                </svg>
                                <span>Trasa</span>
                              </span>
                              <p
                                className="text-base font-medium leading-snug break-words whitespace-pre-line flex-1 pt-0.5"
                                style={{ color: routeHl ? hlTextColor : '#E2E8F0' }}
                              >
                                {formatFlightRouteOnly(f)}
                              </p>
                            </div>

                            {/* ZAŁOGA */}
                            <div className="flex items-start gap-2.5 pt-1.5 border-t border-slate-700/50">
                              <span
                                style={badgeStyle(crewHl)}
                                className={`inline-flex items-center justify-center gap-1.5 w-[92px] shrink-0 py-1 px-2 rounded-lg border text-xs font-bold tracking-wide uppercase ${
                                  crewHl
                                    ? ''
                                    : 'bg-slate-800/80 border-slate-600/70 text-slate-300'
                                }`}
                              >
                                <svg
                                  className="w-3.5 h-3.5 shrink-0"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <path d="M1 9.5 L8.8 10.5 C9.3 9.2 10.5 8.5 12 8.5 C13.5 8.5 14.7 9.2 15.2 10.5 L23 9.5 L21.4 12 L15.4 12.6 L20 14.2 L18.4 15.8 L14.5 14.8 C13.9 15.6 13 16 12 16 C11 16 10.1 15.6 9.5 14.8 L5.6 15.8 L4 14.2 L8.6 12.6 L2.6 12 Z" />
                                </svg>
                                <span>Załoga</span>
                              </span>
                              <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                <span
                                  className="text-base font-semibold leading-snug break-words whitespace-pre-line"
                                  style={{ color: crewHl ? hlTextColor : '#FFFFFF' }}
                                >
                                  {(f.crew || '').trim() || '–'}
                                </span>
                                {!taskText && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {hasChanges && hlColor && (
                                      <span
                                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                                        style={{
                                          backgroundColor: `${hlColor}26`,
                                          color: hlTextColor,
                                          border: `1px solid ${hlColor}66`,
                                        }}
                                      >
                                        Zmiana
                                      </span>
                                    )}
                                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-600/70 text-sky-300">
                                      ✎ Edytuj
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* INFO (opcjonalny trzeci wiersz poniżej załogi — wyłącznie gdy wypełniony) */}
                            {taskText && (
                              <div className="flex items-start gap-2.5 pt-1.5 border-t border-slate-700/50">
                                <span
                                  style={badgeStyle(taskHl)}
                                  className={`inline-flex items-center justify-center gap-1.5 w-[92px] shrink-0 py-1 px-2 rounded-lg border text-xs font-bold tracking-wide uppercase ${
                                    taskHl
                                      ? ''
                                      : 'bg-sky-500/10 border-sky-400/35 text-sky-200'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5 shrink-0" />
                                  <span>Info</span>
                                </span>
                                <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                  <span
                                    className="text-sm font-medium leading-snug break-words whitespace-pre-line"
                                    style={{ color: taskHl ? hlTextColor : '#CBD5E1' }}
                                  >
                                    {taskText}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {hasChanges && hlColor && (
                                      <span
                                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                                        style={{
                                          backgroundColor: `${hlColor}26`,
                                          color: hlTextColor,
                                          border: `1px solid ${hlColor}66`,
                                        }}
                                      >
                                        Zmiana
                                      </span>
                                    )}
                                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-600/70 text-sky-300">
                                      ✎ Edytuj
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )}
                          </button>

                          <div className="flex flex-col justify-between items-center gap-2 shrink-0">
                            <div className="flex flex-col gap-1.5">
                              <button
                                type="button"
                                aria-label={`Przesuń lot ${spDisplay} w górę`}
                                disabled={fIdx === 0}
                                onClick={() => onMoveFlight(day.id, fIdx, -1)}
                                className="w-10 h-10 rounded-xl bg-[#0B131E] border border-slate-700 text-slate-200 text-sm font-bold disabled:opacity-25 active:scale-95 transition"
                              >
                                ▲
                              </button>
                              <button
                                type="button"
                                aria-label={`Przesuń lot ${spDisplay} w dół`}
                                disabled={fIdx === flightCount - 1}
                                onClick={() => onMoveFlight(day.id, fIdx, 1)}
                                className="w-10 h-10 rounded-xl bg-[#0B131E] border border-slate-700 text-slate-200 text-sm font-bold disabled:opacity-25 active:scale-95 transition"
                              >
                                ▼
                              </button>
                            </div>
                            <button
                              type="button"
                              title="Przenieś lot na inny dzień"
                              aria-label={`Przenieś lot ${spDisplay} na inny dzień`}
                              onClick={() => onOpenMoveFlightModal(day.id, f.id)}
                              className="w-10 h-10 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-300 flex items-center justify-center active:scale-95 transition"
                            >
                              <ArrowLeftRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                <button
                  type="button"
                  onClick={() => onOpenFlightModal(day.id, null)}
                  style={{
                    borderColor: `${dayAccent}70`,
                    backgroundColor: `${dayAccent}14`,
                  }}
                  className="w-full min-h-[54px] rounded-2xl hover:brightness-110 active:scale-[0.99] border-2 text-sm font-extrabold text-white flex items-center justify-center gap-2 transition shadow-sm"
                >
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-slate-950 font-black text-base leading-none"
                    style={{ backgroundColor: dayAccent }}
                  >
                    +
                  </span>
                  <span>Dodaj lot do: {dayTitleShort}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rozwijany niebieski panel: Statusy SP / Informacje */}
      <div className="bg-gradient-to-br from-[#10203E] to-[#0C172E] border-2 border-blue-500/60 rounded-2xl overflow-hidden shadow-xl shadow-blue-950/35">
        <button
          type="button"
          aria-expanded={statusesOpen}
          onClick={() => setStatusesOpen((v) => !v)}
          className="w-full min-h-[60px] px-4 py-3.5 flex items-center justify-between text-left active:bg-blue-500/15 transition"
        >
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-blue-500/25 border border-blue-400/50 flex items-center justify-center text-blue-200 text-sm font-extrabold shrink-0">
              i
            </span>
            <div>
              <h2 className="text-sm font-extrabold tracking-wide text-blue-100">
                Statusy SP / Informacje
              </h2>
              <p className="text-xs text-blue-200/80">
                Komunikaty na dole grafiki (
                <span className="font-bold text-blue-300">{statuses.length}</span>)
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-6 h-6 text-blue-300 transition-transform shrink-0 ${
              statusesOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {statusesOpen && (
          <div className="px-4 pb-4 pt-3.5 border-t border-blue-500/30 bg-[#0A1326]/90 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Nowy komunikat statusu SP"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddStatus();
                  }
                }}
                placeholder="np. SP 020 — Gotowy do lotu"
                className="flex-1 min-h-[52px] bg-[#070E1C] border border-blue-400/45 rounded-xl px-3.5 text-blue-50 placeholder-blue-200/45 focus:outline-none focus:border-blue-400"
              />
              <button
                type="button"
                onClick={handleAddStatus}
                className="min-h-[52px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-extrabold text-sm transition shrink-0"
              >
                Dodaj
              </button>
            </div>

            {statuses.length > 0 && (
              <div className="space-y-2">
                {statuses.map((st, idx) => {
                  const isEditing = editingStatusIdx === idx;
                  if (isEditing) {
                    return (
                      <div
                        key={`edit-${idx}`}
                        className="bg-[#0F1E3A] border-2 border-sky-400/80 rounded-xl p-2.5 space-y-2"
                      >
                        <input
                          type="text"
                          autoFocus
                          aria-label="Edytuj treść komunikatu statusu SP"
                          value={editingStatusText}
                          onChange={(e) => setEditingStatusText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEditStatus();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              handleCancelEditStatus();
                            }
                          }}
                          className="w-full min-h-[48px] bg-[#070E1C] border border-sky-400/60 rounded-xl px-3.5 text-base text-blue-50 placeholder-blue-200/45 focus:outline-none focus:border-sky-400"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={handleCancelEditStatus}
                            className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold transition"
                          >
                            Anuluj
                          </button>
                          <button
                            type="button"
                            disabled={!editingStatusText.trim()}
                            onClick={handleSaveEditStatus}
                            className="min-h-[42px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition"
                          >
                            <Check className="w-4 h-4 stroke-[2.6]" />
                            <span>Zapisz</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${idx}-${st.slice(0, 12)}`}
                      className="flex items-center justify-between gap-2 bg-[#0F1E3A] border border-blue-400/40 rounded-xl px-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleStartEditStatus(idx, st)}
                        aria-label={`Edytuj status: ${st}`}
                        className="flex-1 min-w-0 min-h-[40px] text-left text-sm font-medium text-blue-50 hover:text-sky-200 break-words py-1 transition"
                      >
                        ⓘ {st}
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Edytuj komunikat: ${st}`}
                          onClick={() => handleStartEditStatus(idx, st)}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-blue-500/20 hover:bg-blue-500/35 border border-blue-400/50 text-sky-200 flex items-center justify-center active:scale-95 transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Usuń status: ${st}`}
                          onClick={() => handleRemoveStatus(idx)}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-rose-950/75 hover:bg-rose-900/80 border border-rose-700/50 text-rose-200 text-sm font-bold flex items-center justify-center active:scale-95 transition"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
