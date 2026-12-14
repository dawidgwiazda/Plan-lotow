import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Clock,
  FileText,
  Minus,
  Pencil,
  Plus,
  Upload,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { AirplaneIcon } from './AirplaneIcon';
import { AutoResizeTextarea } from './AutoResizeTextarea';
import { AvionicsMaintenancePanel } from './AvionicsMaintenancePanel';
import { CompactClockPicker } from './CompactClockPicker';
import { ConfirmModal } from './ConfirmModal';
import { CrescentMoonIcon } from './CrescentMoonIcon';
import { FlightDirectionIcon } from './FlightDirectionIcon';
import { HeartIcon } from './HeartIcon';
import {
  collectActiveHighlightColors,
  getHighlightVisuals,
  resolveFieldHighlightColor,
  resolveFlightInfoSections,
  type HighlightVisuals,
} from '../lib/highlightColors';
import {
  MAINTENANCE_SHIFT_SPECS,
  collectMaintenanceRowsForDay,
  collectMaintenanceShiftsForDay,
  collectScheduledAircraftForDay,
  getRequiredDayShiftRowCount,
  hasAircraftMaintenanceContent,
  hasDayMaintenanceShiftsContent,
  hasMaintenanceHeartContent,
  hasMaintenanceShiftSlotContent,
  sanitizeHiddenMaintenanceAircraft,
  sanitizeMaintenanceNotes,
} from '../lib/maintenance';
import {
  cleanBackupSp,
  formatDayHeaderLabel,
  formatFlightRouteOnly,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getAutoDayColor,
  getFlightTimeMode,
  parseIsoDate,
  pluralizeFlights,
} from '../lib/schedule';
import type {
  AircraftMaintenanceField,
  DayMaintenanceShiftField,
  HighlightColor,
  MaintenanceShiftNumber,
  MaintenanceShiftRoman,
  ScheduleDay,
} from '../lib/types';

interface FlightsTabProps {
  days: ScheduleDay[];
  statuses: string[];
  swapHeaderOrder: boolean;
  showMaintenance: boolean;
  showAvionicsMaintenance: boolean;
  colorAircraftNumbers: boolean;
  onAddNextDay: () => void;
  onOpenFlightModal: (dayId: string | null, flightId?: string | null) => void;
  onOpenImportPlanModal: () => void;
  onUpdateDayDate: (dayId: string, newIso: string) => void;
  onDeleteDay: (dayId: string) => void;
  onMoveFlight: (dayId: string, index: number, delta: number) => void;
  onOpenMoveFlightModal: (dayId: string, flightId: string) => void;
  onUpdateAircraftMaintenance: (
    dayId: string,
    sp: string,
    field: AircraftMaintenanceField,
    value: string
  ) => void;
  onUpdateDayMaintenanceShift: (
    dayId: string,
    field: DayMaintenanceShiftField,
    value: string
  ) => void;
  onRemoveDayMaintenanceShift: (dayId: string, shiftNumber: 3 | 4) => void;
  onUpdateDayMaintenanceHeart: (dayId: string, value: string) => void;
  onDismissMaintenanceAircraft: (dayId: string, sp: string) => void;
  onRestoreMaintenanceAircraft: (dayId: string, sp: string) => void;
  onAddMaintenanceNote: (dayId: string, text: string) => void;
  onUpdateMaintenanceNote: (dayId: string, index: number, text: string) => void;
  onDeleteMaintenanceNote: (dayId: string, index: number) => void;
  onUpdateAvionicsShift: (dayId: string, index: number, value: string) => void;
  onUpdateAvionicsShiftColor: (dayId: string, index: number, color: HighlightColor) => void;
  onRemoveAvionicsShift: (dayId: string, index: number) => void;
  onUpdateAvionicsHeart: (dayId: string, value: string) => void;
  onUpdateAvionicsHeartColor: (dayId: string, color: HighlightColor) => void;
  onUpdateAvionicsAircraft: (dayId: string, sp: string, value: string) => void;
  onUpdateAvionicsAircraftColor: (dayId: string, sp: string, color: HighlightColor) => void;
  onDismissAvionicsAircraft: (dayId: string, sp: string) => void;
  onRestoreAvionicsAircraft: (dayId: string, sp: string) => void;
  onAddExtraAvionicsAircraft: (dayId: string, sp: string) => void;
  onAddStatus: (text: string) => void;
  onUpdateStatus: (index: number, text: string) => void;
  onDeleteStatus: (index: number) => void;
}

export const FlightsTab: React.FC<FlightsTabProps> = ({
  days,
  statuses,
  swapHeaderOrder,
  showMaintenance,
  showAvionicsMaintenance,
  colorAircraftNumbers,
  onAddNextDay,
  onOpenFlightModal,
  onOpenImportPlanModal,
  onUpdateDayDate,
  onDeleteDay,
  onMoveFlight,
  onOpenMoveFlightModal,
  onUpdateAircraftMaintenance,
  onUpdateDayMaintenanceShift,
  onRemoveDayMaintenanceShift,
  onUpdateDayMaintenanceHeart,
  onDismissMaintenanceAircraft,
  onRestoreMaintenanceAircraft,
  onAddMaintenanceNote,
  onUpdateMaintenanceNote,
  onDeleteMaintenanceNote,
  onUpdateAvionicsShift,
  onUpdateAvionicsShiftColor,
  onRemoveAvionicsShift,
  onUpdateAvionicsHeart,
  onUpdateAvionicsHeartColor,
  onUpdateAvionicsAircraft,
  onUpdateAvionicsAircraftColor,
  onDismissAvionicsAircraft,
  onRestoreAvionicsAircraft,
  onAddExtraAvionicsAircraft,
  onAddStatus,
  onUpdateStatus,
  onDeleteStatus,
}) => {
  const [statusesOpen, setStatusesOpen] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [editingStatusIdx, setEditingStatusIdx] = useState<number | null>(null);
  const [editingStatusText, setEditingStatusText] = useState('');
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);
  const [newMaintenanceByDay, setNewMaintenanceByDay] = useState<Record<string, string>>({});

  const multiColorActive = showAvionicsMaintenance && colorAircraftNumbers;
  const [editingMaintenance, setEditingMaintenance] = useState<{
    dayId: string;
    idx: number;
    text: string;
  } | null>(null);
  const [shiftRowCountByDay, setShiftRowCountByDay] = useState<Record<string, number>>({});
  const [shiftClockCtx, setShiftClockCtx] = useState<{
    dayId: string;
    dayLabel: string;
    shiftNumber: MaintenanceShiftNumber;
    roman: MaintenanceShiftRoman;
    timeField: 'shift2Time' | 'shift3Time' | 'shift4Time';
  } | null>(null);
  const [shiftManualCtx, setShiftManualCtx] = useState<{
    dayId: string;
    shiftNumber: MaintenanceShiftNumber;
    timeField: 'shift2Time' | 'shift3Time' | 'shift4Time';
  } | null>(null);
  const [pendingRemoveShift, setPendingRemoveShift] = useState<{
    dayId: string;
    shiftNumber: 3 | 4;
    roman: 'III' | 'IV';
  } | null>(null);
  const [pendingRemoveNote, setPendingRemoveNote] = useState<{
    dayId: string;
    idx: number;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!pendingRemoveShift && !pendingRemoveNote) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (pendingRemoveNote) setPendingRemoveNote(null);
        else if (pendingRemoveShift) setPendingRemoveShift(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingRemoveShift, pendingRemoveNote]);

  const executeRemoveDayShift = (dayId: string, shiftNumber: 3 | 4) => {
    if (shiftClockCtx?.dayId === dayId && shiftClockCtx.shiftNumber === shiftNumber) {
      setShiftClockCtx(null);
    }
    if (shiftManualCtx?.dayId === dayId && shiftManualCtx.shiftNumber === shiftNumber) {
      setShiftManualCtx(null);
    }
    onRemoveDayMaintenanceShift(dayId, shiftNumber);
    setShiftRowCountByDay((prev) => ({
      ...prev,
      [dayId]: Math.max(1, shiftNumber - 2),
    }));
  };

  useEffect(() => {
    if (editingStatusIdx !== null && editingStatusIdx >= statuses.length) {
      setEditingStatusIdx(null);
      setEditingStatusText('');
    }
  }, [statuses.length, editingStatusIdx]);

  useEffect(() => {
    if (!editingMaintenance) return;
    const targetDay = days.find((d) => d.id === editingMaintenance.dayId);
    const notesLen = sanitizeMaintenanceNotes(targetDay?.maintenanceNotes).length;
    if (!targetDay || editingMaintenance.idx >= notesLen) {
      setEditingMaintenance(null);
    }
  }, [days, editingMaintenance]);

  const handleAddDayMaintenance = (dayId: string) => {
    const trimmed = (newMaintenanceByDay[dayId] || '').trim();
    if (!trimmed) return;
    onAddMaintenanceNote(dayId, trimmed);
    setNewMaintenanceByDay((prev) => ({ ...prev, [dayId]: '' }));
  };

  const handleSaveEditMaintenance = () => {
    if (!editingMaintenance) return;
    const trimmed = editingMaintenance.text.trim();
    if (!trimmed) return;
    onUpdateMaintenanceNote(editingMaintenance.dayId, editingMaintenance.idx, trimmed);
    setEditingMaintenance(null);
  };

  const handleRemoveDayMaintenance = (dayId: string, idx: number) => {
    if (editingMaintenance && editingMaintenance.dayId === dayId) {
      if (editingMaintenance.idx === idx) {
        setEditingMaintenance(null);
      } else if (idx < editingMaintenance.idx) {
        setEditingMaintenance({ ...editingMaintenance, idx: editingMaintenance.idx - 1 });
      }
    }
    onDeleteMaintenanceNote(dayId, idx);
  };

  const handleRequestRemoveDayMaintenance = (dayId: string, idx: number, noteText: string) => {
    if (noteText.trim().length > 0) {
      setPendingRemoveNote({ dayId, idx, text: noteText });
      return;
    }
    handleRemoveDayMaintenance(dayId, idx);
  };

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
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: dayAccent }}
                    />
                    <div className="min-w-0">
                      <div
                        className="text-sm font-extrabold tracking-wide uppercase leading-snug break-words"
                        style={{ color: dayAccent }}
                      >
                        {dayTitleShort} {dayYear}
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
                    const cardVis = getHighlightVisuals(
                      resolveFieldHighlightColor(f, 'card', multiColorActive)
                    );
                    const primarySpVis = getHighlightVisuals(
                      resolveFieldHighlightColor(f, 'sp', multiColorActive)
                    );
                    const primarySpText = (f.sp || '').trim() || '---';
                    const cleanRes = cleanBackupSp(f.reserveSp);
                    const reserveSpText = cleanRes ? `Z ${cleanRes}` : '';
                    const reserveSpVis = reserveSpText
                      ? getHighlightVisuals(
                          resolveFieldHighlightColor(f, 'reserveSp', multiColorActive)
                        )
                      : null;
                    const timeVis = getHighlightVisuals(
                      resolveFieldHighlightColor(f, 'time', multiColorActive)
                    );
                    const routeVis = getHighlightVisuals(
                      resolveFieldHighlightColor(f, 'route', multiColorActive)
                    );
                    const crewVis = getHighlightVisuals(
                      resolveFieldHighlightColor(f, 'crew', multiColorActive)
                    );
                    const infoSections = resolveFlightInfoSections(f, {
                      allowMultiSections: showAvionicsMaintenance,
                      multiColorEnabled: multiColorActive,
                    });
                    const hasInfo = infoSections.length > 0;
                    const singleInfoVis =
                      infoSections.length === 1
                        ? getHighlightVisuals(infoSections[0].color)
                        : null;
                    const activeColors = collectActiveHighlightColors(f, multiColorActive);
                    const stripeColor = cardVis ? cardVis.bar : dayAccent;
                    const spDisplay = formatSpDisplay(f.sp, f.reserveSp);

                    const badgeStyle = (
                      vis: HighlightVisuals | null
                    ): React.CSSProperties | undefined =>
                      vis
                        ? {
                            backgroundColor: vis.pillBg,
                            borderColor: vis.pillBorder,
                            color: vis.text,
                          }
                        : undefined;

                    const spBoxStyle = (vis: HighlightVisuals): React.CSSProperties => ({
                      backgroundColor: vis.spPillBg,
                      borderColor: vis.spPillBorder,
                      color: vis.spText,
                    });
                    const spHlTextShadow =
                      '0 1px 2px rgba(0, 0, 0, 0.92), 0 0 6px rgba(0, 0, 0, 0.55)';

                    const unifiedSpVis =
                      primarySpVis &&
                      (!reserveSpText || (reserveSpVis && reserveSpVis.hex === primarySpVis.hex))
                        ? primarySpVis
                        : null;
                    const bothSplitSp = Boolean(
                      primarySpVis && reserveSpVis && primarySpVis.hex !== reserveSpVis.hex
                    );
                    const timeDisplay = formatFlightTimeDisplay(f);
                    const timeMode = getFlightTimeMode(f);

                    const spHeaderEl = unifiedSpVis ? (
                      <div
                        data-testid="flight-header-sp"
                        data-sp-hl-mode="unified"
                        style={spBoxStyle(unifiedSpVis)}
                        className="inline-flex items-center gap-1.5 text-[15px] sm:text-base font-extrabold tracking-tight leading-snug break-words px-2 py-0.5 rounded-lg border-2 shadow-sm"
                      >
                        <AirplaneIcon
                          className="w-4 h-4 shrink-0 rotate-45"
                          style={{ color: unifiedSpVis.spText }}
                        />
                        <span style={{ textShadow: spHlTextShadow }}>{spDisplay}</span>
                      </div>
                    ) : bothSplitSp && primarySpVis && reserveSpVis ? (
                      <div
                        data-testid="flight-header-sp"
                        data-sp-hl-mode="both-split"
                        className="inline-flex flex-wrap items-center gap-1.5 text-[15px] sm:text-base font-extrabold tracking-tight leading-snug break-words text-white"
                      >
                        <span
                          data-testid="flight-header-sp-primary-hl"
                          style={spBoxStyle(primarySpVis)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border-2 shadow-sm"
                        >
                          <AirplaneIcon
                            className="w-4 h-4 shrink-0 rotate-45"
                            style={{ color: primarySpVis.spText }}
                          />
                          <span style={{ textShadow: spHlTextShadow }}>{primarySpText}</span>
                        </span>
                        <span className="text-slate-400">/</span>
                        <span
                          data-testid="flight-header-sp-reserve-hl"
                          style={spBoxStyle(reserveSpVis)}
                          className="inline-flex items-center px-2 py-0.5 rounded-lg border-2 shadow-sm"
                        >
                          <span style={{ textShadow: spHlTextShadow }}>{reserveSpText}</span>
                        </span>
                      </div>
                    ) : primarySpVis && reserveSpText ? (
                      <div
                        data-testid="flight-header-sp"
                        data-sp-hl-mode="primary-only"
                        className="inline-flex flex-wrap items-center gap-1.5 text-[15px] sm:text-base font-extrabold tracking-tight leading-snug break-words text-white"
                      >
                        <span
                          data-testid="flight-header-sp-primary-hl"
                          style={spBoxStyle(primarySpVis)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border-2 shadow-sm"
                        >
                          <AirplaneIcon
                            className="w-4 h-4 shrink-0 rotate-45"
                            style={{ color: primarySpVis.spText }}
                          />
                          <span style={{ textShadow: spHlTextShadow }}>{primarySpText}</span>
                        </span>
                        <span className="text-slate-400">/</span>
                        <span>{reserveSpText}</span>
                      </div>
                    ) : reserveSpVis && reserveSpText ? (
                      <div
                        data-testid="flight-header-sp"
                        data-sp-hl-mode="reserve-only"
                        className="inline-flex flex-wrap items-center gap-1.5 text-[15px] sm:text-base font-extrabold tracking-tight leading-snug break-words text-white"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <AirplaneIcon
                            className="w-4 h-4 shrink-0 rotate-45"
                            style={{ color: '#7DD3FC' }}
                          />
                          <span>{primarySpText}</span>
                        </span>
                        <span className="text-slate-400">/</span>
                        <span
                          data-testid="flight-header-sp-reserve-hl"
                          style={spBoxStyle(reserveSpVis)}
                          className="inline-flex items-center px-2 py-0.5 rounded-lg border-2 shadow-sm"
                        >
                          <span style={{ textShadow: spHlTextShadow }}>{reserveSpText}</span>
                        </span>
                      </div>
                    ) : (
                      <div
                        data-testid="flight-header-sp"
                        data-sp-hl-mode=""
                        className="inline-flex items-center gap-1.5 text-[15px] sm:text-base font-extrabold tracking-tight leading-snug break-words text-white"
                      >
                        <AirplaneIcon
                          className="w-4 h-4 shrink-0 rotate-45"
                          style={{ color: '#7DD3FC' }}
                        />
                        <span>{spDisplay}</span>
                      </div>
                    );

                    const singleChangeVis =
                      activeColors.length === 1 ? getHighlightVisuals(activeColors[0]) : null;
                    const actionBadgesEl = (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {activeColors.length === 1 && singleChangeVis && (
                          <span
                            data-testid="flight-change-badge"
                            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                            style={{
                              backgroundColor: singleChangeVis.pillBg,
                              color: singleChangeVis.text,
                              border: `1px solid ${singleChangeVis.pillBorder}`,
                            }}
                          >
                            Zmiana
                          </span>
                        )}
                        {activeColors.length > 1 && (
                          <span
                            data-testid="flight-change-badge"
                            className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-800/90 border border-slate-500/75 text-slate-100 inline-flex items-center gap-1.5"
                          >
                            <span className="inline-flex items-center gap-0.5">
                              {activeColors.map((hex) => (
                                <span
                                  key={hex}
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span>Zmiana</span>
                          </span>
                        )}
                        <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-600/70 text-sky-300">
                          ✎ Edytuj
                        </span>
                      </div>
                    );

                    const timeHeaderEl = (
                      <div
                        data-testid="flight-header-time"
                        data-time-mode={timeMode}
                        style={badgeStyle(timeVis)}
                        className={`inline-flex items-center gap-1.5 text-[15px] sm:text-base font-extrabold tracking-tight leading-snug break-words ${
                          timeVis ? 'px-1.5 py-0.5 rounded-lg border' : 'text-white'
                        }`}
                      >
                        {timeMode !== 'empty' && (
                          <Clock
                            className="w-4 h-4 shrink-0"
                            style={{ color: timeVis ? timeVis.text : '#7DD3FC' }}
                          />
                        )}
                        <span>{timeDisplay}</span>
                        {timeMode === 'startOnly' && (
                          <FlightDirectionIcon
                            direction="takeoff"
                            size="md"
                            highlightedColor={timeVis ? timeVis.text : undefined}
                          />
                        )}
                        {timeMode === 'endOnly' && (
                          <FlightDirectionIcon
                            direction="landing"
                            size="md"
                            highlightedColor={timeVis ? timeVis.text : undefined}
                          />
                        )}
                      </div>
                    );

                    return (
                      <div
                        key={f.id}
                        style={cardVis ? { borderColor: cardVis.cardBorder } : undefined}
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
                            <div className="flex flex-wrap items-center justify-between gap-x-2 sm:gap-x-3 gap-y-1.5 pb-2 border-b border-slate-700/70">
                              {swapHeaderOrder ? (
                                <>
                                  {timeHeaderEl}
                                  {spHeaderEl}
                                </>
                              ) : (
                                <>
                                  {spHeaderEl}
                                  {timeHeaderEl}
                                </>
                              )}
                            </div>

                            {/* TRASA — wyłącznie trasa przelotu / lotniska */}
                            <div className="flex items-start gap-2.5">
                              <span
                                style={badgeStyle(routeVis)}
                                className={`inline-flex items-center justify-center gap-1.5 w-[92px] shrink-0 py-1 px-2 rounded-lg border text-xs font-bold tracking-wide uppercase ${
                                  routeVis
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
                                style={{ color: routeVis ? routeVis.text : '#E2E8F0' }}
                              >
                                {formatFlightRouteOnly(f)}
                              </p>
                            </div>

                            {/* ZAŁOGA */}
                            <div className="flex items-start gap-2.5 pt-1.5 border-t border-slate-700/50">
                              <span
                                style={badgeStyle(crewVis)}
                                className={`inline-flex items-center justify-center gap-1.5 w-[92px] shrink-0 py-1 px-2 rounded-lg border text-xs font-bold tracking-wide uppercase ${
                                  crewVis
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
                                  style={{ color: crewVis ? crewVis.text : '#FFFFFF' }}
                                >
                                  {(f.crew || '').trim() || '–'}
                                </span>
                                {!hasInfo && actionBadgesEl}
                              </div>
                            </div>

                            {/* INFO (opcjonalny trzeci wiersz poniżej załogi — 1 lub wiele sekcji w trybie Awionika) */}
                            {hasInfo && (
                              <div className="flex items-start gap-2.5 pt-1.5 border-t border-slate-700/50">
                                <span
                                  style={badgeStyle(singleInfoVis)}
                                  className={`inline-flex items-center justify-center gap-1.5 w-[92px] shrink-0 py-1 px-2 rounded-lg border text-xs font-bold tracking-wide uppercase ${
                                    singleInfoVis
                                      ? ''
                                      : 'bg-sky-500/10 border-sky-400/35 text-sky-200'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5 shrink-0" />
                                  <span>Info</span>
                                </span>
                                {infoSections.length === 1 ? (
                                  <div className="flex-1 min-w-0 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                    <span
                                      data-testid="flight-info-section-0"
                                      data-info-color={infoSections[0].color}
                                      className="text-sm font-medium leading-snug break-words whitespace-pre-line"
                                      style={{
                                        color: singleInfoVis ? singleInfoVis.text : '#CBD5E1',
                                      }}
                                    >
                                      {infoSections[0].text}
                                    </span>
                                    {actionBadgesEl}
                                  </div>
                                ) : (
                                  <div className="flex-1 min-w-0 space-y-1.5 pt-0.5">
                                    {infoSections.map((sec, secIdx) => {
                                      const secVis = getHighlightVisuals(sec.color);
                                      return (
                                        <div
                                          key={`info-sec-${secIdx}`}
                                          data-testid={`flight-info-section-${secIdx}`}
                                          data-info-color={sec.color}
                                          style={
                                            secVis
                                              ? {
                                                  backgroundColor: secVis.softRowBg,
                                                  borderColor: secVis.softRowBorder,
                                                  color: secVis.text,
                                                }
                                              : undefined
                                          }
                                          className={`text-sm leading-snug break-words whitespace-pre-line ${
                                            secVis
                                              ? 'px-2 py-1 rounded-lg border font-semibold'
                                              : 'font-medium text-slate-300'
                                          }`}
                                        >
                                          {sec.text}
                                        </div>
                                      );
                                    })}
                                    <div className="flex justify-end pt-0.5">{actionBadgesEl}</div>
                                  </div>
                                )}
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

      {/* Rozwijany panel: Obsługi (poza obramowaniem dnia, powyżej Statusy SP / Informacje) */}
      {showMaintenance &&
        (() => {
          const totalMaintCount = days.reduce(
            (sum, d) =>
              sum +
              collectMaintenanceRowsForDay(d).length +
              collectMaintenanceShiftsForDay(d).length +
              (hasMaintenanceHeartContent(d.maintenanceHeart) ? 1 : 0),
            0
          );

          return (
            <div
              data-testid="maintenance-panel-bottom"
              className="bg-gradient-to-br from-[#0F242C] to-[#0B1922] border-2 border-teal-500/55 rounded-2xl overflow-hidden shadow-xl shadow-teal-950/35"
            >
              <button
                type="button"
                aria-expanded={maintenanceOpen}
                onClick={() => setMaintenanceOpen((v) => !v)}
                className="w-full min-h-[60px] px-4 py-3.5 flex items-center justify-between text-left active:bg-teal-500/15 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/50 flex items-center justify-center text-teal-300 shrink-0">
                    <Wrench className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex items-center gap-1.5">
                    <h2 className="text-sm font-extrabold tracking-wide text-teal-100 truncate">
                      Obsługi PiS
                    </h2>
                    {totalMaintCount > 0 && (
                      <span className="text-xs font-bold text-teal-300 shrink-0">
                        ({totalMaintCount})
                      </span>
                    )}
                  </div>
                </div>
                <ChevronDown
                  className={`w-6 h-6 text-teal-300 transition-transform shrink-0 ${
                    maintenanceOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {maintenanceOpen && (
                <div className="px-2.5 pb-3 pt-2.5 border-t border-teal-500/30 bg-[#0A151E]/90 space-y-3">
                  {days.map((day, dIdx) => {
                    const dayAccent = getAutoDayColor(dIdx, totalDays);
                    const dayTitleShort = formatDayHeaderLabel(day.date);
                    const scheduledAircraft = collectScheduledAircraftForDay(day);
                    const hiddenSet = new Set(
                      sanitizeHiddenMaintenanceAircraft(day.hiddenMaintenanceAircraft)
                    );
                    const visibleAircraft = scheduledAircraft.filter((sp) => !hiddenSet.has(sp));
                    const dismissedAircraft = scheduledAircraft.filter((sp) => hiddenSet.has(sp));
                    const dayNotes = sanitizeMaintenanceNotes(day.maintenanceNotes);
                    const draftVal = newMaintenanceByDay[day.id] || '';
                    const maintMap = day.aircraftMaintenance || {};

                    return (
                      <div
                        key={`maint-day-${day.id}`}
                        className={
                          dIdx > 0
                            ? 'pt-3 border-t border-teal-500/25 space-y-2'
                            : 'space-y-2'
                        }
                      >
                        {totalDays > 1 && (
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: dayAccent }}
                            />
                            <span
                              className="text-xs font-extrabold uppercase tracking-wider"
                              style={{ color: dayAccent }}
                            >
                              {dayTitleShort}
                            </span>
                          </div>
                        )}

                        {visibleAircraft.length > 0 ? (
                          <div className="space-y-1.5" data-testid="maintenance-aircraft-list">
                            {visibleAircraft.map((spNum) => {
                              const entry = maintMap[spNum];
                              const preVal = entry?.pre ?? '';
                              const postVal = entry?.post ?? '';
                              const hasEntry = hasAircraftMaintenanceContent(entry);
                              const rowBgClass = hasEntry
                                ? 'bg-[#102433] border-teal-400/50'
                                : 'bg-[#0D1A26] border-teal-500/25';
                              const labelBgClass = hasEntry ? 'bg-[#102433]' : 'bg-[#0D1A26]';

                              return (
                                <div
                                  key={`maint-sp-${day.id}-${spNum}`}
                                  data-testid={`maint-aircraft-${spNum}`}
                                  className={`rounded-xl border px-2 pt-2 pb-1.5 flex items-center gap-1.5 transition ${rowBgClass}`}
                                >
                                  <div className="w-[50px] shrink-0 inline-flex items-center gap-1">
                                    <AirplaneIcon className="w-3.5 h-3.5 shrink-0 rotate-45 text-teal-300" />
                                    <span
                                      data-testid="maint-aircraft-number"
                                      className="text-[12.5px] font-extrabold tabular-nums tracking-tight text-teal-100 leading-none truncate"
                                    >
                                      {spNum}
                                    </span>
                                  </div>

                                  <div className="flex-1 min-w-0 grid grid-cols-2 gap-1.5 items-start">
                                    <div className="relative min-w-0">
                                      <label
                                        htmlFor={`maint-pre-${day.id}-${spNum}`}
                                        className={`absolute -top-[6px] left-1.5 z-10 px-1 text-[9px] font-extrabold uppercase tracking-wider text-teal-300/95 leading-none rounded cursor-pointer ${labelBgClass}`}
                                      >
                                        PRE
                                      </label>
                                      <User
                                        aria-hidden="true"
                                        className="w-3 h-3 text-slate-400/80 absolute left-1.5 top-[10px] pointer-events-none"
                                      />
                                      <AutoResizeTextarea
                                        id={`maint-pre-${day.id}-${spNum}`}
                                        minHeightPx={32}
                                        aria-label={`Obsługa przedlotowa SP ${spNum}`}
                                        value={preVal}
                                        onChange={(e) =>
                                          onUpdateAircraftMaintenance(
                                            day.id,
                                            spNum,
                                            'pre',
                                            e.target.value
                                          )
                                        }
                                        placeholder="Przedlotowa"
                                        className="bg-[#070E18] border border-teal-400/35 rounded-lg pl-5 pr-1.5 py-1.5 text-[12.5px] leading-[1.3] text-teal-50 placeholder-slate-400/80 focus:outline-none focus:border-teal-400"
                                      />
                                    </div>

                                    <div className="relative min-w-0">
                                      <label
                                        htmlFor={`maint-post-${day.id}-${spNum}`}
                                        className={`absolute -top-[6px] left-1.5 z-10 px-1 text-[9px] font-extrabold uppercase tracking-wider text-teal-300/95 leading-none rounded cursor-pointer ${labelBgClass}`}
                                      >
                                        POST
                                      </label>
                                      <User
                                        aria-hidden="true"
                                        className="w-3 h-3 text-slate-400/80 absolute left-1.5 top-[10px] pointer-events-none"
                                      />
                                      <AutoResizeTextarea
                                        id={`maint-post-${day.id}-${spNum}`}
                                        minHeightPx={32}
                                        aria-label={`Obsługa polotowa SP ${spNum}`}
                                        value={postVal}
                                        onChange={(e) =>
                                          onUpdateAircraftMaintenance(
                                            day.id,
                                            spNum,
                                            'post',
                                            e.target.value
                                          )
                                        }
                                        placeholder="Polotowa"
                                        className="bg-[#070E18] border border-teal-400/35 rounded-lg pl-5 pr-1.5 py-1.5 text-[12.5px] leading-[1.3] text-teal-50 placeholder-slate-400/80 focus:outline-none focus:border-teal-400"
                                      />
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    title={`Usuń ${spNum} z listy obsług`}
                                    aria-label={`Usuń samolot ${spNum} z listy obsług`}
                                    onClick={() => onDismissMaintenanceAircraft(day.id, spNum)}
                                    className="w-6 h-6 rounded-full bg-teal-900/55 hover:bg-teal-800/75 active:scale-90 border border-teal-500/45 hover:border-teal-400/75 text-teal-300/90 hover:text-white flex items-center justify-center shadow-sm shadow-teal-950/50 transition shrink-0"
                                  >
                                    <X className="w-3.5 h-3.5 stroke-[2.5]" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs font-medium text-slate-400 text-center py-1">
                            {scheduledAircraft.length > 0
                              ? 'Wszystkie samoloty ukryte z listy obsług.'
                              : 'Brak zaplanowanych samolotów w tym dniu.'}
                          </p>
                        )}

                        {dismissedAircraft.length > 0 && (
                          <div
                            data-testid="maint-dismissed-bar"
                            className="flex flex-wrap items-center gap-1.5 pt-0.5"
                          >
                            <span className="text-[11px] font-bold text-slate-400 mr-0.5">
                              Ukryte:
                            </span>
                            {dismissedAircraft.map((spNum) => (
                              <button
                                key={`restore-sp-${day.id}-${spNum}`}
                                type="button"
                                aria-label={`Przywróć samolot ${spNum} do listy obsług`}
                                onClick={() => onRestoreMaintenanceAircraft(day.id, spNum)}
                                className="min-h-[26px] px-2.5 rounded-full bg-[#0D1A26] hover:bg-teal-950/70 border border-teal-500/35 text-teal-200 text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition"
                              >
                                <Plus className="w-3 h-3 shrink-0" />
                                <span>{spNum}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="space-y-1.5 pt-2 border-t border-teal-500/20">
                          <AutoResizeTextarea
                            minHeightPx={40}
                            aria-label={`Dodaj wpis obsługi dla ${dayTitleShort}`}
                            placeholder="Dodatkowe uwagi obsługi (opcjonalnie)"
                            value={draftVal}
                            onChange={(e) =>
                              setNewMaintenanceByDay((prev) => ({
                                ...prev,
                                [day.id]: e.target.value,
                              }))
                            }
                            className="bg-[#070E18] border border-teal-400/40 rounded-xl px-3 py-2 text-sm text-teal-50 placeholder-slate-500 focus:outline-none focus:border-teal-400"
                          />
                          <button
                            type="button"
                            disabled={!draftVal.trim()}
                            onClick={() => handleAddDayMaintenance(day.id)}
                            className="w-full min-h-[42px] px-4 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-40 active:scale-[0.99] text-slate-950 font-extrabold text-sm transition"
                          >
                            Dodaj
                          </button>
                        </div>

                        {dayNotes.length > 0 && (
                          <div className="space-y-2">
                            {dayNotes.map((note, nIdx) => {
                              const isEditing =
                                editingMaintenance?.dayId === day.id &&
                                editingMaintenance.idx === nIdx;
                              if (isEditing) {
                                return (
                                  <div
                                    key={`medit-${nIdx}`}
                                    className="bg-[#102230] border-2 border-teal-400/80 rounded-xl p-2.5 space-y-2"
                                  >
                                    <AutoResizeTextarea
                                      minHeightPx={56}
                                      autoFocus
                                      aria-label="Edytuj wpis obsługi"
                                      value={editingMaintenance.text}
                                      onChange={(e) =>
                                        setEditingMaintenance({
                                          ...editingMaintenance,
                                          text: e.target.value,
                                        })
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                          e.preventDefault();
                                          setEditingMaintenance(null);
                                        }
                                      }}
                                      className="bg-[#070E18] border border-teal-400/60 rounded-xl px-3 py-2 text-sm text-teal-50 focus:outline-none focus:border-teal-300"
                                    />
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setEditingMaintenance(null)}
                                        className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold transition"
                                      >
                                        Anuluj
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!editingMaintenance.text.trim()}
                                        onClick={handleSaveEditMaintenance}
                                        className="min-h-[40px] px-3.5 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition"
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
                                  key={`mnote-${nIdx}-${note.slice(0, 12)}`}
                                  className="flex items-start justify-between gap-2 bg-[#102230] border border-teal-500/35 rounded-xl px-3 py-2"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingMaintenance({
                                        dayId: day.id,
                                        idx: nIdx,
                                        text: note,
                                      })
                                    }
                                    aria-label={`Edytuj wpis obsługi: ${note}`}
                                    className="flex-1 min-w-0 min-h-[38px] text-left text-sm font-medium text-teal-50 hover:text-teal-200 break-words whitespace-pre-line py-1 transition"
                                  >
                                    {note}
                                  </button>
                                  <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                    <button
                                      type="button"
                                      aria-label={`Edytuj obsługę: ${note}`}
                                      onClick={() =>
                                        setEditingMaintenance({
                                          dayId: day.id,
                                          idx: nIdx,
                                          text: note,
                                        })
                                      }
                                      className="min-h-[40px] min-w-[40px] rounded-xl bg-teal-500/15 hover:bg-teal-500/30 border border-teal-400/40 text-teal-200 flex items-center justify-center active:scale-95 transition"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Usuń wpis obsługi"
                                      aria-label={`Usuń wpis obsługi: ${note}`}
                                      onClick={() =>
                                        handleRequestRemoveDayMaintenance(day.id, nIdx, note)
                                      }
                                      className="w-9 h-9 rounded-full bg-teal-900/55 hover:bg-teal-800/75 active:scale-90 border border-teal-500/45 hover:border-teal-400/75 text-teal-300/90 hover:text-white flex items-center justify-center shadow-sm shadow-teal-950/50 transition shrink-0"
                                    >
                                      <X className="w-4 h-4 stroke-[2.5]" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {(() => {
                          const dayShifts = day.maintenanceShifts || {};
                          const requiredShiftRows = getRequiredDayShiftRowCount(dayShifts);
                          const visibleShiftCount = Math.min(
                            3,
                            Math.max(requiredShiftRows, shiftRowCountByDay[day.id] ?? 1)
                          ) as 1 | 2 | 3;
                          const visibleShiftSpecs = MAINTENANCE_SHIFT_SPECS.slice(
                            0,
                            visibleShiftCount
                          );
                          const canAddShift = visibleShiftCount < 3;
                          const nextRomanLabel = visibleShiftCount === 1 ? 'III' : 'IV';
                          const hasShiftData = hasDayMaintenanceShiftsContent(dayShifts);

                          return (
                            <div
                              data-testid="maint-day-shifts"
                              className="pt-2.5 border-t border-teal-500/20"
                            >
                              <div
                                className={`rounded-xl border px-2.5 py-2 space-y-1.5 transition ${
                                  hasShiftData
                                    ? 'bg-[#102433] border-teal-400/50'
                                    : 'bg-[#0D1A26] border-teal-500/25'
                                }`}
                              >
                                {visibleShiftSpecs.map((spec) => {
                                  const shiftNamesVal = dayShifts[spec.namesField] ?? '';
                                  const shiftTimeVal = dayShifts[spec.timeField] ?? '';
                                  const isManualShiftTime =
                                    shiftManualCtx?.dayId === day.id &&
                                    shiftManualCtx.shiftNumber === spec.shiftNumber;
                                  const isFirstShift = spec.shiftNumber === 2;
                                  const isLastRemovableShift =
                                    (spec.shiftNumber === 3 && visibleShiftCount === 2) ||
                                    (spec.shiftNumber === 4 && visibleShiftCount === 3);

                                  return (
                                    <div
                                      key={`maint-day-shift-${spec.shiftNumber}-${day.id}`}
                                      data-testid={`maint-day-shift${spec.shiftNumber}-row`}
                                      className="flex items-start gap-1.5"
                                    >
                                      {isManualShiftTime ? (
                                        <div className="inline-flex items-center min-h-[40px] px-2 rounded-xl bg-slate-300/15 border border-slate-300/50 text-slate-200 shrink-0">
                                          <span className="inline-flex items-center gap-1 shrink-0">
                                            <CrescentMoonIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                            <span className="font-serif font-bold text-[12px] leading-none tracking-wide text-sky-200 min-w-[20px] text-center">
                                              {spec.roman}
                                            </span>
                                          </span>
                                          <span
                                            aria-hidden="true"
                                            className="w-px h-4 bg-slate-400/35 mx-1.5 shrink-0"
                                          />
                                          <input
                                            type="text"
                                            inputMode="numeric"
                                            autoFocus
                                            aria-label={`Godzina zmiany ${spec.roman}`}
                                            placeholder="HH:MM"
                                            value={shiftTimeVal}
                                            onChange={(e) =>
                                              onUpdateDayMaintenanceShift(
                                                day.id,
                                                spec.timeField,
                                                e.target.value
                                              )
                                            }
                                            onBlur={() => setShiftManualCtx(null)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter' || e.key === 'Escape') {
                                                e.preventDefault();
                                                setShiftManualCtx(null);
                                              }
                                            }}
                                            className="w-[46px] bg-transparent text-xs font-extrabold tabular-nums text-slate-100 placeholder-slate-400 focus:outline-none"
                                          />
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          data-testid={`maint-day-shift${spec.shiftNumber}-time`}
                                          aria-label={`Ustaw godzinę zmiany ${spec.roman}${shiftTimeVal.trim() ? ` (${shiftTimeVal.trim()})` : ''}`}
                                          onClick={() =>
                                            setShiftClockCtx({
                                              dayId: day.id,
                                              dayLabel: dayTitleShort,
                                              shiftNumber: spec.shiftNumber,
                                              roman: spec.roman,
                                              timeField: spec.timeField,
                                            })
                                          }
                                          className={`min-h-[40px] px-2 rounded-xl border inline-flex items-center shrink-0 active:scale-95 transition ${
                                            shiftTimeVal.trim()
                                              ? 'bg-slate-300/15 hover:bg-slate-300/22 border-slate-300/45 text-slate-100'
                                              : 'bg-slate-400/10 hover:bg-slate-300/18 border-slate-400/30 text-slate-300'
                                          }`}
                                        >
                                          <span className="inline-flex items-center gap-1 shrink-0">
                                            <CrescentMoonIcon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                            <span className="font-serif font-bold text-[12px] leading-none tracking-wide text-sky-200 min-w-[20px] text-center">
                                              {spec.roman}
                                            </span>
                                          </span>
                                          <span
                                            aria-hidden="true"
                                            className="w-px h-4 bg-slate-400/35 mx-1.5 shrink-0"
                                          />
                                          <span className="text-xs font-extrabold tabular-nums tracking-wider leading-none min-w-[38px] text-center">
                                            {shiftTimeVal.trim() || '--:--'}
                                          </span>
                                        </button>
                                      )}

                                      <AutoResizeTextarea
                                        id={`maint-day-shift${spec.shiftNumber}-${day.id}`}
                                        minHeightPx={40}
                                        aria-label={`Obsługa zmiana ${spec.roman}`}
                                        value={shiftNamesVal}
                                        onChange={(e) =>
                                          onUpdateDayMaintenanceShift(
                                            day.id,
                                            spec.namesField,
                                            e.target.value
                                          )
                                        }
                                        placeholder="Nazwiska..."
                                        className="flex-1 bg-[#070E18] border border-slate-400/35 rounded-xl px-2.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-slate-300/75"
                                      />

                                      <div className="w-7 min-h-[40px] flex items-center justify-center shrink-0">
                                        {isFirstShift ? (
                                          <button
                                            type="button"
                                            data-testid="maint-add-day-shift"
                                            disabled={!canAddShift}
                                            title={
                                              canAddShift
                                                ? `Dodaj zmianę ${nextRomanLabel}`
                                                : 'Maksymalnie 4 zmiany (II–IV)'
                                            }
                                            aria-label={
                                              canAddShift
                                                ? `Dodaj zmianę ${nextRomanLabel}`
                                                : 'Osiągnięto limit zmian (II–IV)'
                                            }
                                            onClick={() => {
                                              if (!canAddShift) return;
                                              setShiftRowCountByDay((prev) => ({
                                                ...prev,
                                                [day.id]: Math.min(3, visibleShiftCount + 1),
                                              }));
                                            }}
                                            className="w-6 h-6 rounded-full bg-[#0F242C] hover:bg-teal-900/80 active:scale-90 disabled:opacity-35 disabled:hover:bg-[#0F242C] disabled:active:scale-100 border border-teal-400/75 text-emerald-400 flex items-center justify-center shadow-sm shadow-teal-950/60 transition shrink-0"
                                          >
                                            <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                                          </button>
                                        ) : isLastRemovableShift ? (
                                          <button
                                            type="button"
                                            data-testid={`maint-remove-day-shift${spec.shiftNumber}`}
                                            title={`Usuń zmianę ${spec.roman}`}
                                            aria-label={`Usuń zmianę ${spec.roman}`}
                                            onClick={() => {
                                              const targetNum = spec.shiftNumber as 3 | 4;
                                              if (
                                                hasMaintenanceShiftSlotContent(
                                                  day.maintenanceShifts,
                                                  targetNum
                                                )
                                              ) {
                                                setPendingRemoveShift({
                                                  dayId: day.id,
                                                  shiftNumber: targetNum,
                                                  roman: spec.roman as 'III' | 'IV',
                                                });
                                              } else {
                                                executeRemoveDayShift(day.id, targetNum);
                                              }
                                            }}
                                            className="w-6 h-6 rounded-full bg-slate-800/75 hover:bg-rose-950/80 border border-slate-500/50 hover:border-rose-500/65 text-slate-300 hover:text-rose-200 flex items-center justify-center active:scale-90 transition shrink-0"
                                          >
                                            <Minus className="w-3.5 h-3.5 stroke-[2.8]" />
                                          </button>
                                        ) : (
                                          <span aria-hidden="true" className="w-6 h-6 shrink-0" />
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}

                        {(() => {
                          const heartVal = day.maintenanceHeart ?? '';
                          const hasHeartData = hasMaintenanceHeartContent(heartVal);

                          return (
                            <div
                              data-testid="maint-day-heart"
                              className="pt-2.5 border-t border-teal-500/20"
                            >
                              <div
                                className={`rounded-xl border px-2.5 py-2 transition ${
                                  hasHeartData
                                    ? 'bg-[#102433] border-teal-400/50'
                                    : 'bg-[#0D1A26] border-teal-500/25'
                                }`}
                              >
                                <div className="flex items-start gap-1.5">
                                  <div
                                    aria-hidden="true"
                                    className={`min-h-[40px] w-[42px] rounded-xl border inline-flex items-center justify-center shrink-0 transition ${
                                      hasHeartData
                                        ? 'bg-slate-300/15 border-slate-300/45 text-sky-300'
                                        : 'bg-slate-400/10 border-slate-400/30 text-sky-300'
                                    }`}
                                  >
                                    <HeartIcon className="w-4 h-4 shrink-0" />
                                  </div>

                                  <AutoResizeTextarea
                                    id={`maint-day-heart-${day.id}`}
                                    minHeightPx={40}
                                    aria-label="Obsługa — serce (nazwiska)"
                                    value={heartVal}
                                    onChange={(e) =>
                                      onUpdateDayMaintenanceHeart(day.id, e.target.value)
                                    }
                                    placeholder="Nazwiska..."
                                    className="flex-1 bg-[#070E18] border border-slate-400/35 rounded-xl px-2.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-slate-300/75"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

      {/* Rozwijany panel: Obsługi Awionika */}
      {showAvionicsMaintenance && (
        <AvionicsMaintenancePanel
          days={days}
          multiColorMode={multiColorActive}
          onUpdateAvionicsShift={onUpdateAvionicsShift}
          onUpdateAvionicsShiftColor={onUpdateAvionicsShiftColor}
          onRemoveAvionicsShift={onRemoveAvionicsShift}
          onUpdateAvionicsHeart={onUpdateAvionicsHeart}
          onUpdateAvionicsHeartColor={onUpdateAvionicsHeartColor}
          onUpdateAvionicsAircraft={onUpdateAvionicsAircraft}
          onUpdateAvionicsAircraftColor={onUpdateAvionicsAircraftColor}
          onDismissAvionicsAircraft={onDismissAvionicsAircraft}
          onRestoreAvionicsAircraft={onRestoreAvionicsAircraft}
          onAddExtraAvionicsAircraft={onAddExtraAvionicsAircraft}
        />
      )}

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
                Od tego dnia w przód (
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

      {(() => {
        const activeDay = shiftClockCtx
          ? days.find((d) => d.id === shiftClockCtx.dayId)
          : undefined;
        const currentTime =
          shiftClockCtx && activeDay
            ? activeDay.maintenanceShifts?.[shiftClockCtx.timeField] ?? ''
            : '';

        return (
          <CompactClockPicker
            isOpen={Boolean(shiftClockCtx && activeDay)}
            label={
              shiftClockCtx
                ? totalDays > 1
                  ? `${shiftClockCtx.dayLabel} • Zmiana ${shiftClockCtx.roman}`
                  : `Zmiana ${shiftClockCtx.roman}`
                : ''
            }
            initialValue={currentTime}
            onConfirm={(formatted) => {
              if (shiftClockCtx) {
                onUpdateDayMaintenanceShift(
                  shiftClockCtx.dayId,
                  shiftClockCtx.timeField,
                  formatted
                );
              }
              setShiftClockCtx(null);
            }}
            onClear={() => {
              if (shiftClockCtx) {
                onUpdateDayMaintenanceShift(shiftClockCtx.dayId, shiftClockCtx.timeField, '');
              }
              setShiftClockCtx(null);
            }}
            onSwitchToKeyboard={() => {
              const ctx = shiftClockCtx;
              setShiftClockCtx(null);
              if (ctx) {
                setShiftManualCtx({
                  dayId: ctx.dayId,
                  shiftNumber: ctx.shiftNumber,
                  timeField: ctx.timeField,
                });
              }
            }}
            onClose={() => setShiftClockCtx(null)}
          />
        );
      })()}

      <ConfirmModal
        isOpen={Boolean(pendingRemoveShift)}
        title={
          pendingRemoveShift ? `Usunąć zmianę ${pendingRemoveShift.roman}?` : 'Usunąć zmianę?'
        }
        description={
          pendingRemoveShift ? (
            <>
              Dla zmiany{' '}
              <span className="text-white font-bold">{pendingRemoveShift.roman}</span> zostały już
              wpisane dane. Czy na pewno chcesz usunąć tę linię?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Usuń zmianę"
        onCancel={() => setPendingRemoveShift(null)}
        onConfirm={() => {
          if (!pendingRemoveShift) return;
          const { dayId, shiftNumber } = pendingRemoveShift;
          setPendingRemoveShift(null);
          executeRemoveDayShift(dayId, shiftNumber);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(pendingRemoveNote)}
        title="Usunąć uwagę obsługi?"
        description={
          pendingRemoveNote ? (
            <>
              Czy na pewno chcesz usunąć wpis{' '}
              <span className="text-white font-bold">
                „
                {pendingRemoveNote.text.length > 60
                  ? `${pendingRemoveNote.text.slice(0, 60)}…`
                  : pendingRemoveNote.text}
                ”
              </span>{' '}
              z dodatkowych uwag obsługi?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Usuń wpis"
        onCancel={() => setPendingRemoveNote(null)}
        onConfirm={() => {
          if (!pendingRemoveNote) return;
          const { dayId, idx } = pendingRemoveNote;
          setPendingRemoveNote(null);
          handleRemoveDayMaintenance(dayId, idx);
        }}
      />
    </section>
  );
};
