import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Clock, Plus, X } from 'lucide-react';
import { AutoResizeTextarea } from './AutoResizeTextarea';
import { CompactClockPicker } from './CompactClockPicker';
import { ConfirmModal } from './ConfirmModal';
import { FlightDirectionIcon } from './FlightDirectionIcon';
import {
  getHighlightVisuals,
  isClassicHighlightColor,
  resolveFieldHighlightColor,
  sanitizeFlightInfoSections,
  sanitizeHighlightColor,
} from '../lib/highlightColors';
import { acquireBodyScrollLock } from '../lib/scrollLock';
import {
  cleanBackupSp,
  createUniqueId,
  emptyHighlightTargets,
  formatDayHeaderLabel,
} from '../lib/schedule';
import {
  AIRCRAFT_LIST,
  HIGHLIGHT_COLORS,
  HIGHLIGHT_TARGETS,
  MAX_FLIGHT_INFO_SECTIONS,
  MULTI_HIGHLIGHT_COLORS,
  type Flight,
  type FlightInfoSection,
  type HighlightColor,
  type HighlightTargetColors,
  type HighlightTargetKey,
  type HighlightTargets,
  type ScheduleDay,
} from '../lib/types';

interface FlightModalProps {
  isOpen: boolean;
  days: ScheduleDay[];
  initialDayId: string;
  editingFlight: Flight | null;
  avionicsMode?: boolean;
  multiColorMode?: boolean;
  onClose: () => void;
  onSave: (targetDayId: string, flight: Flight, originalDayId: string | null) => void;
  onDelete: (dayId: string, flightId: string) => void;
  onValidationError: (msg: string) => void;
}

interface EditableInfoSection {
  text: string;
  color: HighlightColor;
}

const AIRCRAFT_SET = new Set<string>(AIRCRAFT_LIST);

export const FlightModal: React.FC<FlightModalProps> = ({
  isOpen,
  days,
  initialDayId,
  editingFlight,
  avionicsMode = false,
  multiColorMode = false,
  onClose,
  onSave,
  onDelete,
  onValidationError,
}) => {
  const effectiveMultiColor = Boolean(avionicsMode && multiColorMode);
  const [targetDayId, setTargetDayId] = useState(initialDayId);
  const [spSelect, setSpSelect] = useState('');
  const [spCustom, setSpCustom] = useState('');
  const [resSelect, setResSelect] = useState('');
  const [resCustom, setResCustom] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [crew, setCrew] = useState('');
  const [route, setRoute] = useState('');
  const [task, setTask] = useState('');
  const [infoSections, setInfoSections] = useState<EditableInfoSection[]>([
    { text: '', color: '' },
  ]);
  const [pendingRemoveInfoIdx, setPendingRemoveInfoIdx] = useState<number | null>(null);
  const [hlColor, setHlColor] = useState<HighlightColor>('');
  const [hlTargets, setHlTargets] = useState<HighlightTargets>(
    emptyHighlightTargets({ card: true, sp: true })
  );
  const [activeBrush, setActiveBrush] = useState<HighlightColor>('#F59E0B');
  const [hlTargetColors, setHlTargetColors] = useState<HighlightTargetColors>({});
  const [clockField, setClockField] = useState<'start' | 'end' | null>(null);
  const [manualField, setManualField] = useState<'start' | 'end' | null>(null);
  const [highlightOpen, setHighlightOpen] = useState(false);
  const startInputRef = useRef<HTMLInputElement | null>(null);
  const endInputRef = useRef<HTMLInputElement | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setTargetDayId(initialDayId || days[0]?.id || '');

    const rawSp = (editingFlight?.sp || '').trim();
    if (!rawSp || rawSp === '---') {
      setSpSelect('');
      setSpCustom('');
    } else if (AIRCRAFT_SET.has(rawSp)) {
      setSpSelect(rawSp);
      setSpCustom('');
    } else {
      setSpSelect('__custom__');
      setSpCustom(rawSp);
    }

    const rawRes = cleanBackupSp(editingFlight?.reserveSp);
    if (!rawRes) {
      setResSelect('');
      setResCustom('');
    } else if (AIRCRAFT_SET.has(rawRes)) {
      setResSelect(rawRes);
      setResCustom('');
    } else {
      setResSelect('__custom__');
      setResCustom(rawRes);
    }

    setStartTime(editingFlight?.startTime || '');
    setEndTime(editingFlight?.endTime || '');
    setCrew(editingFlight?.crew || '');
    setRoute(editingFlight?.route || '');
    setTask(editingFlight?.task || '');

    const storedSections = sanitizeFlightInfoSections(editingFlight?.infoSections);
    if (storedSections.length > 0) {
      setInfoSections(
        storedSections.map((sec) => ({
          text: sec.text,
          color: sanitizeHighlightColor(sec.color),
        }))
      );
    } else {
      const initialTaskColor = editingFlight
        ? resolveFieldHighlightColor(editingFlight, 'task', effectiveMultiColor)
        : '';
      setInfoSections([{ text: editingFlight?.task || '', color: initialTaskColor }]);
    }
    setPendingRemoveInfoIdx(null);

    const classicColor = sanitizeHighlightColor(editingFlight?.highlightColor);
    setHlColor(isClassicHighlightColor(classicColor) ? classicColor : '');
    setHlTargets(
      editingFlight?.highlightTargets
        ? emptyHighlightTargets(editingFlight.highlightTargets)
        : emptyHighlightTargets({ card: true, sp: true })
    );

    const initialTargetColors: HighlightTargetColors = {};
    if (editingFlight) {
      for (const item of HIGHLIGHT_TARGETS) {
        const resolved = resolveFieldHighlightColor(editingFlight, item.key, true);
        if (resolved) initialTargetColors[item.key] = resolved;
      }
    }
    setHlTargetColors(initialTargetColors);
    const firstActive = Object.values(initialTargetColors).find(Boolean) || '#F59E0B';
    setActiveBrush(firstActive);

    setClockField(null);
    setManualField(null);
    setHighlightOpen(false);
    submittingRef.current = false;
    // Intentionally exclude `days` so external re-renders never wipe unsaved modal edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialDayId, editingFlight, avionicsMode, multiColorMode]);

  useEffect(() => {
    if (!isOpen) return;
    return acquireBodyScrollLock();
  }, [isOpen]);

  useEffect(() => {
    if (pendingRemoveInfoIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setPendingRemoveInfoIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [pendingRemoveInfoIdx]);

  if (!isOpen) return null;

  const handleSelectColor = (hex: HighlightColor) => {
    const wasEmpty = !hlColor;
    setHlColor(hex);
    if (hex && (wasEmpty || !Object.values(hlTargets).some(Boolean))) {
      setHlTargets(emptyHighlightTargets({ card: true, sp: true }));
    }
  };

  const handleToggleTarget = (key: HighlightTargetKey) => {
    setHlTargets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApplyMultiColorTarget = (key: HighlightTargetKey) => {
    setHlTargetColors((prev) => {
      const next: HighlightTargetColors = { ...prev };
      if (!activeBrush || next[key] === activeBrush) {
        delete next[key];
      } else {
        next[key] = activeBrush;
      }
      if (key === 'task' && infoSections.length === 1) {
        const newColor = next.task || '';
        setInfoSections((secs) =>
          secs.length === 1 ? [{ ...secs[0], color: newColor }] : secs
        );
      }
      return next;
    });
  };

  const handleUpdateInfoSectionText = (idx: number, text: string) => {
    setInfoSections((prev) => prev.map((sec, i) => (i === idx ? { ...sec, text } : sec)));
  };

  const handleUpdateInfoSectionColor = (idx: number, color: HighlightColor) => {
    setInfoSections((prev) => prev.map((sec, i) => (i === idx ? { ...sec, color } : sec)));
    if (idx === 0 && infoSections.length === 1) {
      setHlTargetColors((prev) => {
        const next: HighlightTargetColors = { ...prev };
        if (color) next.task = color;
        else delete next.task;
        return next;
      });
    }
  };

  const handleAddInfoSection = () => {
    if (infoSections.length >= MAX_FLIGHT_INFO_SECTIONS) return;
    setInfoSections((prev) => [...prev, { text: '', color: '' }]);
  };

  const removeInfoSectionAt = (idx: number) => {
    setInfoSections((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 1) {
        const remainingColor = sanitizeHighlightColor(next[0]?.color);
        setHlTargetColors((prevColors) => {
          const updated: HighlightTargetColors = { ...prevColors };
          if (remainingColor) updated.task = remainingColor;
          else delete updated.task;
          return updated;
        });
      }
      return next;
    });
  };

  const handleRequestRemoveInfoSection = (idx: number) => {
    if (idx === 0 || idx >= infoSections.length) return;
    if ((infoSections[idx]?.text || '').trim().length > 0) {
      setPendingRemoveInfoIdx(idx);
      return;
    }
    removeInfoSectionAt(idx);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const sp = (spSelect === '__custom__' ? spCustom : spSelect).trim();
    const reserveSp = cleanBackupSp(resSelect === '__custom__' ? resCustom : resSelect);
    const trimmedRoute = route.trim();

    let cleanInfoSections: FlightInfoSection[] = [];
    let trimmedTask = '';
    if (avionicsMode) {
      cleanInfoSections = infoSections
        .map((sec): FlightInfoSection | null => {
          const t = sec.text.trim();
          const c = effectiveMultiColor ? sanitizeHighlightColor(sec.color) : '';
          return t ? (c ? { text: t, color: c } : { text: t }) : null;
        })
        .filter((item): item is FlightInfoSection => item !== null);
      trimmedTask = cleanInfoSections.map((s) => s.text).join('\n');
    } else {
      trimmedTask = task.trim();
    }

    if (!sp && !trimmedRoute && !trimmedTask) {
      onValidationError('Wpisz przynajmniej numer SP, trasę lub dodatkowe info.');
      return;
    }

    const resolvedDayId =
      days.some((d) => d.id === targetDayId) ? targetDayId : (days[0]?.id ?? '');
    if (!resolvedDayId) return;

    let finalHighlightColor: HighlightColor = hlColor;
    let finalTargets: HighlightTargets = hlColor
      ? emptyHighlightTargets(hlTargets)
      : emptyHighlightTargets();
    let finalTargetColors: HighlightTargetColors | undefined;

    if (effectiveMultiColor) {
      const cleanedMap: HighlightTargetColors = {};
      for (const item of HIGHLIGHT_TARGETS) {
        if (item.key === 'task') continue;
        const col = sanitizeHighlightColor(hlTargetColors[item.key]);
        if (col) cleanedMap[item.key] = col;
      }
      if (cleanInfoSections.length === 1 && cleanInfoSections[0].color) {
        cleanedMap.task = cleanInfoSections[0].color;
      }
      finalTargetColors = Object.keys(cleanedMap).length > 0 ? cleanedMap : undefined;

      const syncedTargets = emptyHighlightTargets();
      for (const item of HIGHLIGHT_TARGETS) {
        syncedTargets[item.key] = Boolean(cleanedMap[item.key]);
      }
      finalTargets = syncedTargets;

      const allColors = [
        ...Object.values(cleanedMap).filter(Boolean),
        ...cleanInfoSections.map((s) => s.color || '').filter(Boolean),
      ] as HighlightColor[];
      const preferredClassic = allColors.find((c) => isClassicHighlightColor(c) && c !== '');
      finalHighlightColor = preferredClassic || allColors[0] || '';
    }

    submittingRef.current = true;
    const flightObj: Flight = {
      id: editingFlight?.id || createUniqueId('fl'),
      sp: sp || '---',
      reserveSp,
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      route: trimmedRoute,
      task: trimmedTask,
      ...(avionicsMode && cleanInfoSections.length > 0
        ? { infoSections: cleanInfoSections }
        : editingFlight?.infoSections && !avionicsMode
          ? { infoSections: undefined }
          : {}),
      crew: crew.trim(),
      highlightColor: finalHighlightColor,
      highlightTargets: finalTargets,
      ...(finalTargetColors ? { highlightTargetColors: finalTargetColors } : {}),
    };

    onSave(resolvedDayId, flightObj, editingFlight ? initialDayId : null);
  };

  const activeMultiColors = effectiveMultiColor
    ? Array.from(
        new Set(
          [
            ...Object.values(hlTargetColors),
            ...infoSections.map((s) => s.color),
          ].filter((c): c is Exclude<HighlightColor, ''> => Boolean(c))
        )
      )
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="flightModalTitle"
      className="fixed inset-0 z-50 bg-[#09101A] flex flex-col animate-slide-up"
    >
      <div className="sticky top-0 z-10 bg-[#0D1624]/98 backdrop-blur-md border-b border-slate-700/80 px-3.5 pb-2.5 pt-safe flex items-center justify-between gap-2">
        <h2 id="flightModalTitle" className="text-base font-extrabold tracking-tight text-white truncate">
          {editingFlight ? `Edycja lotu ${editingFlight.sp}` : 'Dodaj nowy lot'}
        </h2>
        <button
          type="button"
          aria-label="Zamknij formularz lotu"
          onClick={onClose}
          className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 text-slate-100 flex items-center justify-center font-bold text-base active:scale-95 transition shrink-0"
        >
          ✕
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
        <div
          data-scroll-container
          className="flex-1 overflow-y-auto px-2.5 py-2 space-y-2 max-w-xl w-full mx-auto"
        >
          {days.length > 1 && (
            <div className="bg-[#111D2D] border border-slate-700/75 rounded-xl px-2.5 pt-2.5 pb-2">
              <div className="relative">
                <label
                  htmlFor="fDaySelect"
                  className="absolute -top-[7px] left-2.5 z-10 px-1 bg-[#111D2D] text-[10px] font-extrabold uppercase tracking-wider text-sky-300 leading-none rounded"
                >
                  Dzień harmonogramu
                </label>
                <select
                  id="fDaySelect"
                  value={targetDayId}
                  onChange={(e) => setTargetDayId(e.target.value)}
                  className="w-full min-h-[42px] bg-[#09111C] border border-slate-600/85 rounded-lg px-3 text-sm text-white font-bold focus:outline-none focus:border-sky-400 transition-colors"
                >
                  {days.map((d) => (
                    <option key={d.id} value={d.id}>
                      {formatDayHeaderLabel(d.date)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* 1. Statki powietrzne */}
          <div className="bg-[#111D2D] border border-slate-700/75 rounded-xl px-2.5 pt-2 pb-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-700/50 pb-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                1. Statki powietrzne (SP)
              </span>
              <span className="text-[10.5px] text-slate-400 shrink-0">
                Zapas automatycznie z „Z”
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5 min-w-0">
                <div className="relative">
                  <label
                    htmlFor="fSpSelect"
                    className="absolute -top-[7px] left-2 z-10 px-1 bg-[#111D2D] text-[10.5px] font-bold text-slate-300 leading-none rounded max-w-[calc(100%-16px)] truncate cursor-pointer"
                  >
                    Nr samolotu
                  </label>
                  <select
                    id="fSpSelect"
                    value={spSelect}
                    onChange={(e) => setSpSelect(e.target.value)}
                    className="w-full min-h-[42px] bg-[#09111C] border border-slate-600/85 hover:border-slate-500 rounded-lg px-2.5 text-sm text-white font-bold tabular-nums focus:outline-none focus:border-sky-400 transition-colors"
                  >
                    <option value="">-- Wybierz SP --</option>
                    {AIRCRAFT_LIST.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                    <option value="__custom__">Inny / kilka SP...</option>
                  </select>
                </div>
                {spSelect === '__custom__' && (
                  <input
                    id="fSpCustom"
                    type="text"
                    aria-label="Własny numer lub kilka SP"
                    value={spCustom}
                    onChange={(e) => setSpCustom(e.target.value)}
                    placeholder="np. 016, 018, 027"
                    className="w-full min-h-[40px] bg-[#09111C] border border-sky-400 rounded-lg px-2.5 text-sm text-white font-bold placeholder-slate-400 focus:outline-none focus:border-sky-300"
                  />
                )}
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="relative">
                  <label
                    htmlFor="fReserveSpSelect"
                    className="absolute -top-[7px] left-2 z-10 px-1 bg-[#111D2D] text-[10.5px] font-bold text-slate-300 leading-none rounded max-w-[calc(100%-16px)] truncate cursor-pointer"
                  >
                    Nr zapasu
                  </label>
                  <select
                    id="fReserveSpSelect"
                    value={resSelect}
                    onChange={(e) => setResSelect(e.target.value)}
                    className="w-full min-h-[42px] bg-[#09111C] border border-slate-600/85 hover:border-slate-500 rounded-lg px-2.5 text-sm text-white font-bold tabular-nums focus:outline-none focus:border-sky-400 transition-colors"
                  >
                    <option value="">Brak zapasu</option>
                    {AIRCRAFT_LIST.map((n) => (
                      <option key={n} value={n}>
                        Z {n}
                      </option>
                    ))}
                    <option value="__custom__">Inny / kilka zapasów...</option>
                  </select>
                </div>
                {resSelect === '__custom__' && (
                  <input
                    id="fReserveSpCustom"
                    type="text"
                    aria-label="Własny numer zapasu lub kilka zapasów"
                    value={resCustom}
                    onChange={(e) => setResCustom(e.target.value)}
                    placeholder="np. 015, 026"
                    className="w-full min-h-[40px] bg-[#09111C] border border-sky-400 rounded-lg px-2.5 text-sm text-white font-bold placeholder-slate-400 focus:outline-none focus:border-sky-300"
                  />
                )}
              </div>
            </div>
          </div>

          {/* 2. Godziny lotu */}
          <div className="bg-[#111D2D] border border-slate-700/75 rounded-xl px-2.5 pt-2 pb-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-700/50 pb-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                2. Godziny lotu
              </span>
              <span className="text-[10.5px] text-slate-400 shrink-0">
                Zegarek lub wpis ręczny
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div className="relative min-w-0">
                <label
                  htmlFor="fStartTime"
                  className="absolute -top-[8px] left-2 z-10 px-1 bg-[#111D2D] inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-200 leading-none rounded max-w-[calc(100%-16px)] cursor-pointer"
                >
                  <FlightDirectionIcon direction="takeoff" size="xs" decorative />
                  <span className="truncate">Start</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    ref={startInputRef}
                    id="fStartTime"
                    type="text"
                    readOnly={manualField !== 'start'}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    onClick={() => {
                      if (manualField !== 'start') setClockField('start');
                    }}
                    onKeyDown={(e) => {
                      if (manualField !== 'start' && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        setClockField('start');
                      }
                    }}
                    onBlur={() => {
                      if (manualField === 'start') setManualField(null);
                    }}
                    placeholder="np. 08:20"
                    className={`w-full min-h-[42px] bg-[#09111C] border rounded-lg pl-2.5 pr-10 text-sm text-white font-semibold tabular-nums placeholder-slate-400/85 focus:outline-none focus:border-sky-400 transition-colors ${
                      manualField === 'start'
                        ? 'border-sky-400'
                        : 'border-slate-600/85 hover:border-slate-500 cursor-pointer'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label="Otwórz zegar dla godziny startu"
                    onClick={() => {
                      setManualField(null);
                      setClockField('start');
                    }}
                    className="absolute right-0.5 min-h-[40px] min-w-[38px] rounded-lg text-slate-400 hover:text-sky-300 flex items-center justify-center transition-colors"
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative min-w-0">
                <label
                  htmlFor="fEndTime"
                  className="absolute -top-[8px] left-2 z-10 px-1 bg-[#111D2D] inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-200 leading-none rounded max-w-[calc(100%-16px)] cursor-pointer"
                >
                  <FlightDirectionIcon direction="landing" size="xs" decorative />
                  <span className="truncate">Lądowanie / powrót</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    ref={endInputRef}
                    id="fEndTime"
                    type="text"
                    readOnly={manualField !== 'end'}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    onClick={() => {
                      if (manualField !== 'end') setClockField('end');
                    }}
                    onKeyDown={(e) => {
                      if (manualField !== 'end' && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        setClockField('end');
                      }
                    }}
                    onBlur={() => {
                      if (manualField === 'end') setManualField(null);
                    }}
                    placeholder="np. 16:40"
                    className={`w-full min-h-[42px] bg-[#09111C] border rounded-lg pl-2.5 pr-10 text-sm text-white font-semibold tabular-nums placeholder-slate-400/85 focus:outline-none focus:border-sky-400 transition-colors ${
                      manualField === 'end'
                        ? 'border-sky-400'
                        : 'border-slate-600/85 hover:border-slate-500 cursor-pointer'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label="Otwórz zegar dla godziny lądowania"
                    onClick={() => {
                      setManualField(null);
                      setClockField('end');
                    }}
                    className="absolute right-0.5 min-h-[40px] min-w-[38px] rounded-lg text-slate-400 hover:text-sky-300 flex items-center justify-center transition-colors"
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Obsługa wielu linii */}
          <div className="bg-[#111D2D] border border-slate-700/75 rounded-xl px-2.5 pt-2 pb-2.5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-700/50 pb-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300 shrink-0">
                3.
              </span>
              <span className="text-[10.5px] text-slate-400 whitespace-nowrap">
                Obsługa wielu linii (Enter)
              </span>
            </div>

            <div className="relative">
              <label
                htmlFor="fRoute"
                className="absolute -top-[7px] left-2.5 z-10 px-1 bg-[#111D2D] text-[10.5px] font-bold text-slate-300 leading-none rounded max-w-[calc(100%-20px)] truncate cursor-pointer"
              >
                Trasa przelotu
              </label>
              <AutoResizeTextarea
                id="fRoute"
                minHeightPx={42}
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                placeholder="np. Kraków – Warszawa – Kraków"
                className="bg-[#09111C] border border-slate-600/85 hover:border-slate-500 rounded-lg px-3 pt-2.5 pb-2 text-sm leading-[1.35] text-white placeholder-slate-400/80 focus:outline-none focus:border-sky-400 transition-colors"
              />
            </div>

            <div className="relative">
              <label
                htmlFor="fCrew"
                className="absolute -top-[7px] left-2.5 z-10 px-1 bg-[#111D2D] text-[10.5px] font-bold text-slate-300 leading-none rounded max-w-[calc(100%-20px)] truncate cursor-pointer"
              >
                Skład załogi (po przecinku lub w liniach)
              </label>
              <AutoResizeTextarea
                id="fCrew"
                minHeightPx={42}
                value={crew}
                onChange={(e) => setCrew(e.target.value)}
                placeholder="np. Kowalski, Nowak, Wiśniewski"
                className="bg-[#09111C] border border-slate-600/85 hover:border-slate-500 rounded-lg px-3 pt-2.5 pb-2 text-sm leading-[1.35] text-white placeholder-slate-400/80 focus:outline-none focus:border-sky-400 transition-colors"
              />
            </div>

            {!avionicsMode ? (
              <div className="relative">
                <label
                  htmlFor="fTask"
                  className="absolute -top-[7px] left-2.5 z-10 px-1 bg-[#111D2D] text-[10.5px] font-bold text-slate-300 leading-none rounded max-w-[calc(100%-20px)] truncate cursor-pointer"
                >
                  Dodatkowe informacje / zadanie{' '}
                  <span className="font-normal text-slate-400">(osobny wiersz INFO)</span>
                </label>
                <AutoResizeTextarea
                  id="fTask"
                  minHeightPx={42}
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  placeholder="np. Lot szkolny, przebazowanie (puste = ukryte)"
                  className="bg-[#09111C] border border-slate-600/85 hover:border-slate-500 rounded-lg px-3 pt-2.5 pb-2 text-sm leading-[1.35] text-white placeholder-slate-400/80 focus:outline-none focus:border-sky-400 transition-colors"
                />
              </div>
            ) : (
              <div className="space-y-2.5" data-testid="flight-info-sections-editor">
                {infoSections.map((sec, idx) => {
                  const visuals = effectiveMultiColor ? getHighlightVisuals(sec.color) : null;
                  const sectionLabel =
                    infoSections.length === 1
                      ? 'Dodatkowe informacje / zadanie'
                      : `INFO ${idx + 1}`;
                  return (
                    <div
                      key={`info-sec-${idx}`}
                      data-testid={`flight-info-section-${idx}`}
                      className="space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`fTask-${idx}`}
                          className="text-[10.5px] font-bold text-slate-300 leading-none truncate cursor-pointer"
                        >
                          {sectionLabel}
                          {infoSections.length === 1 && (
                            <span className="font-normal text-slate-400"> (wiersz INFO)</span>
                          )}
                        </label>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {effectiveMultiColor && (
                            <div
                              role="group"
                              aria-label={`Kolor sekcji ${sectionLabel}`}
                              className="inline-flex items-center gap-1 bg-[#09111C] border border-slate-700/80 rounded-full px-1.5 py-0.5"
                            >
                              {MULTI_HIGHLIGHT_COLORS.map((c) => {
                                const isSel = sec.color === c.hex;
                                return (
                                  <button
                                    key={c.hex || 'none'}
                                    type="button"
                                    data-testid={`info-section-${idx}-color-${c.hex || 'none'}`}
                                    aria-label={`${sectionLabel} — kolor ${c.label}`}
                                    aria-pressed={isSel}
                                    onClick={() => handleUpdateInfoSectionColor(idx, c.hex)}
                                    className={`w-5 h-5 rounded-full flex items-center justify-center transition active:scale-90 ${
                                      isSel
                                        ? 'ring-2 ring-white ring-offset-1 ring-offset-[#09111C]'
                                        : 'opacity-75 hover:opacity-100'
                                    }`}
                                    style={
                                      c.hex
                                        ? { backgroundColor: c.hex }
                                        : {
                                            backgroundColor: '#1E293B',
                                            border: '1px solid #64748B',
                                          }
                                    }
                                  >
                                    {!c.hex && (
                                      <span className="text-[9px] font-black text-slate-300 leading-none">
                                        –
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {idx > 0 && (
                            <button
                              type="button"
                              data-testid={`remove-info-section-${idx}`}
                              aria-label={`Usuń sekcję INFO ${idx + 1}`}
                              onClick={() => handleRequestRemoveInfoSection(idx)}
                              className="w-6 h-6 rounded-full bg-slate-800/90 hover:bg-rose-950/80 border border-slate-600/80 hover:border-rose-500/70 text-slate-300 hover:text-rose-200 flex items-center justify-center active:scale-90 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <AutoResizeTextarea
                        id={`fTask-${idx}`}
                        minHeightPx={40}
                        value={sec.text}
                        onChange={(e) => handleUpdateInfoSectionText(idx, e.target.value)}
                        placeholder={
                          idx === 0
                            ? 'np. Zapas MSD, przebazowanie (puste = ukryte)'
                            : 'np. Nagrać bazę Anglia, zadanie awioniki...'
                        }
                        style={
                          visuals
                            ? {
                                borderColor: visuals.softRowBorder,
                                backgroundColor: visuals.softRowBg,
                                color: visuals.text,
                              }
                            : undefined
                        }
                        className={`rounded-lg px-3 py-2 text-sm font-medium leading-[1.35] placeholder-slate-400/80 focus:outline-none transition-colors border ${
                          visuals
                            ? ''
                            : 'bg-[#09111C] border-slate-600/85 hover:border-slate-500 text-white focus:border-sky-400'
                        }`}
                      />
                    </div>
                  );
                })}

                {infoSections.length < MAX_FLIGHT_INFO_SECTIONS && (
                  <button
                    type="button"
                    data-testid="add-info-section-btn"
                    onClick={handleAddInfoSection}
                    className="w-full min-h-[36px] px-3 rounded-lg border border-dashed border-sky-500/45 bg-sky-500/8 hover:bg-sky-500/15 text-sky-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                    <span>Dodaj osobną sekcję INFO</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 4. Oznaczenie zmian kolorem (rozwijana lista — domyślnie zwinięta) */}
          <div className="bg-[#111D2D] border border-slate-700/75 rounded-xl overflow-hidden">
            <button
              type="button"
              aria-expanded={highlightOpen}
              onClick={() => setHighlightOpen((v) => !v)}
              className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left active:bg-slate-800/40 transition"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                  4. Oznaczenie zmian kolorem
                </span>
                {effectiveMultiColor ? (
                  activeMultiColors.length > 0 && (
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {activeMultiColors.map((hex) => (
                        <span
                          key={hex}
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                  )
                ) : (
                  hlColor && (
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: hlColor }}
                    />
                  )
                )}
              </div>
              <ChevronDown
                className={`w-4 h-4 text-sky-300 transition-transform shrink-0 ${
                  highlightOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {highlightOpen && !effectiveMultiColor && (
              <div className="px-2.5 pb-2.5 pt-2 border-t border-slate-700/55 space-y-2.5">
                <div className="grid grid-cols-[minmax(0,0.72fr)_minmax(0,1.3fr)_minmax(0,0.98fr)] gap-1.5">
                  {HIGHLIGHT_COLORS.map((c) => {
                    const isSelected = hlColor === c.hex;
                    if (!c.hex) {
                      return (
                        <button
                          key="none"
                          type="button"
                          onClick={() => handleSelectColor('')}
                          className={`min-h-[42px] px-2 rounded-lg border-2 text-xs font-bold flex items-center justify-center gap-1 transition ${
                            isSelected
                              ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                              : 'bg-[#09111C] border-slate-700 text-slate-300'
                          }`}
                        >
                          <span>Brak</span>
                        </button>
                      );
                    }
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => handleSelectColor(c.hex)}
                        style={
                          isSelected
                            ? {
                                backgroundColor: `${c.hex}26`,
                                borderColor: c.hex,
                                color: c.hex === '#EF4444' ? '#FCA5A5' : '#FCD34D',
                              }
                            : undefined
                        }
                        className={`min-h-[42px] px-1.5 rounded-lg border-2 text-xs font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                          isSelected ? '' : 'bg-[#09111C] border-slate-700 text-slate-200'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>

                {hlColor && (
                  <div className="pt-2 border-t border-slate-700/60 space-y-2">
                    <p className="text-[11px] font-bold text-slate-300">
                      Zaznacz zmienione pola do podświetlenia:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {HIGHLIGHT_TARGETS.map((t) => {
                        const active = Boolean(hlTargets[t.key]);
                        return (
                          <button
                            key={t.key}
                            type="button"
                            data-testid={`highlight-target-${t.key}`}
                            aria-pressed={active}
                            onClick={() => handleToggleTarget(t.key)}
                            style={
                              active
                                ? {
                                    backgroundColor: `${hlColor}26`,
                                    borderColor: hlColor,
                                    color: hlColor === '#EF4444' ? '#FCA5A5' : '#FCD34D',
                                  }
                                : undefined
                            }
                            className={`min-h-[38px] px-3 rounded-lg border-2 text-xs font-bold transition ${
                              active ? '' : 'bg-[#09111C] border-slate-700 text-slate-300'
                            }`}
                          >
                            {active ? '✓ ' : ''}
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {highlightOpen && effectiveMultiColor && (
              <div
                data-testid="multi-color-highlighter"
                className="px-2.5 pb-2.5 pt-2 border-t border-slate-700/55 space-y-2.5"
              >
                <div className="grid grid-cols-3 gap-1.5">
                  {MULTI_HIGHLIGHT_COLORS.map((c) => {
                    const isSelected = activeBrush === c.hex;
                    const vis = getHighlightVisuals(c.hex);
                    return (
                      <button
                        key={c.hex || 'none'}
                        type="button"
                        data-testid={`brush-color-${c.hex || 'none'}`}
                        aria-pressed={isSelected}
                        onClick={() => setActiveBrush(c.hex)}
                        style={
                          isSelected && vis
                            ? {
                                backgroundColor: vis.pillBg,
                                borderColor: vis.hex,
                                color: vis.text,
                              }
                            : undefined
                        }
                        className={`min-h-[40px] px-1.5 rounded-lg border-2 text-xs font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                          isSelected && !vis
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : isSelected
                              ? ''
                              : 'bg-[#09111C] border-slate-700 text-slate-200'
                        }`}
                      >
                        {c.hex ? (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: c.hex }}
                          />
                        ) : null}
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-700/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-slate-300">
                      Wybierz kolor powyżej i stuknij pola:
                    </p>
                    {Object.keys(hlTargetColors).length > 0 && (
                      <button
                        type="button"
                        data-testid="clear-all-field-colors"
                        onClick={() => {
                          setHlTargetColors({});
                          if (infoSections.length === 1) {
                            setInfoSections((secs) =>
                              secs.length === 1 ? [{ ...secs[0], color: '' }] : secs
                            );
                          }
                        }}
                        className="text-[11px] font-bold text-slate-400 hover:text-rose-300 underline shrink-0"
                      >
                        Wyczyść
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {HIGHLIGHT_TARGETS.filter(
                      (t) => !(t.key === 'task' && infoSections.length > 1)
                    ).map((t) => {
                      const assigned = sanitizeHighlightColor(hlTargetColors[t.key]);
                      const vis = getHighlightVisuals(assigned);
                      const active = Boolean(vis);
                      return (
                        <button
                          key={t.key}
                          type="button"
                          data-testid={`highlight-target-${t.key}`}
                          data-field-color={assigned}
                          aria-pressed={active}
                          onClick={() => handleApplyMultiColorTarget(t.key)}
                          style={
                            vis
                              ? {
                                  backgroundColor: vis.pillBg,
                                  borderColor: vis.hex,
                                  color: vis.text,
                                }
                              : undefined
                          }
                          className={`min-h-[38px] px-3 rounded-lg border-2 text-xs font-bold inline-flex items-center gap-1.5 transition ${
                            active ? '' : 'bg-[#09111C] border-slate-700 text-slate-300'
                          }`}
                        >
                          {vis && (
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: vis.hex }}
                            />
                          )}
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {infoSections.length > 1 && (
                    <p className="text-[11px] text-slate-400">
                      Kolory oddzielnych sekcji INFO ustawiasz bezpośrednio przy każdym polu INFO powyżej.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="h-1" />
        </div>

        <div className="sticky bottom-0 z-10 bg-[#0D1624]/98 backdrop-blur-md border-t border-slate-700/80 px-3 py-2 pb-safe">
          <div className="max-w-xl mx-auto flex items-center gap-2">
            {editingFlight && (
              <button
                type="button"
                onClick={() => onDelete(initialDayId, editingFlight.id)}
                className="min-h-[46px] px-3.5 rounded-xl bg-rose-950/75 hover:bg-rose-900/80 border border-rose-700/70 text-rose-200 font-bold text-sm active:scale-95 transition"
              >
                Usuń
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-sm active:scale-95 transition"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm shadow-lg shadow-sky-500/25 transition"
            >
              Zapisz lot
            </button>
          </div>
        </div>
      </form>

      <CompactClockPicker
        isOpen={clockField !== null}
        label={clockField === 'end' ? 'Lądowanie / powrót' : 'Start'}
        initialValue={clockField === 'end' ? endTime : startTime}
        onConfirm={(val) => {
          if (clockField === 'start') setStartTime(val);
          else if (clockField === 'end') setEndTime(val);
          setClockField(null);
        }}
        onClear={() => {
          if (clockField === 'start') setStartTime('');
          else if (clockField === 'end') setEndTime('');
          setClockField(null);
        }}
        onSwitchToKeyboard={() => {
          const target = clockField;
          setClockField(null);
          if (!target) return;
          setManualField(target);
          window.requestAnimationFrame(() => {
            const input = target === 'end' ? endInputRef.current : startInputRef.current;
            input?.focus();
          });
        }}
        onClose={() => setClockField(null)}
      />

      <ConfirmModal
        isOpen={pendingRemoveInfoIdx !== null}
        title={
          pendingRemoveInfoIdx !== null
            ? `Usunąć sekcję INFO ${pendingRemoveInfoIdx + 1}?`
            : 'Usunąć sekcję INFO?'
        }
        description="W tej sekcji INFO wpisano już tekst. Czy na pewno chcesz ją usunąć?"
        confirmLabel="Usuń sekcję"
        onCancel={() => setPendingRemoveInfoIdx(null)}
        onConfirm={() => {
          if (pendingRemoveInfoIdx !== null) {
            const idxToRemove = pendingRemoveInfoIdx;
            setPendingRemoveInfoIdx(null);
            removeInfoSectionAt(idxToRemove);
          }
        }}
      />
    </div>
  );
};
