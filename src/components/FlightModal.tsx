import React, { useEffect, useRef, useState } from 'react';
import { Clock, Wrench } from 'lucide-react';
import { CompactClockPicker } from './CompactClockPicker';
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
  type Flight,
  type HighlightColor,
  type HighlightTargetKey,
  type HighlightTargets,
  type ScheduleDay,
} from '../lib/types';

interface FlightModalProps {
  isOpen: boolean;
  days: ScheduleDay[];
  initialDayId: string;
  editingFlight: Flight | null;
  onClose: () => void;
  onSave: (targetDayId: string, flight: Flight, originalDayId: string | null) => void;
  onDelete: (dayId: string, flightId: string) => void;
  onValidationError: (msg: string) => void;
}

const AIRCRAFT_SET = new Set<string>(AIRCRAFT_LIST);

export const FlightModal: React.FC<FlightModalProps> = ({
  isOpen,
  days,
  initialDayId,
  editingFlight,
  onClose,
  onSave,
  onDelete,
  onValidationError,
}) => {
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
  const [preFlightService, setPreFlightService] = useState('');
  const [postFlightService, setPostFlightService] = useState('');
  const [hlColor, setHlColor] = useState<HighlightColor>('');
  const [hlTargets, setHlTargets] = useState<HighlightTargets>(
    emptyHighlightTargets({ card: true, sp: true })
  );
  const [clockField, setClockField] = useState<'start' | 'end' | null>(null);
  const [manualField, setManualField] = useState<'start' | 'end' | null>(null);
  const startInputRef = useRef<HTMLInputElement | null>(null);
  const endInputRef = useRef<HTMLInputElement | null>(null);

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
    setPreFlightService(editingFlight?.preFlightService || '');
    setPostFlightService(editingFlight?.postFlightService || '');
    setHlColor(editingFlight?.highlightColor || '');
    setHlTargets(
      editingFlight?.highlightTargets
        ? emptyHighlightTargets(editingFlight.highlightTargets)
        : emptyHighlightTargets({ card: true, sp: true })
    );
    setClockField(null);
    setManualField(null);
    // Intentionally exclude `days` so external re-renders never wipe unsaved modal edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialDayId, editingFlight]);

  useEffect(() => {
    if (!isOpen) return;
    return acquireBodyScrollLock();
  }, [isOpen]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sp = (spSelect === '__custom__' ? spCustom : spSelect).trim();
    const reserveSp = cleanBackupSp(resSelect === '__custom__' ? resCustom : resSelect);
    const trimmedRoute = route.trim();
    const trimmedTask = task.trim();

    if (!sp && !trimmedRoute && !trimmedTask) {
      onValidationError('Wpisz przynajmniej numer SP, trasę lub dodatkowe info.');
      return;
    }

    const resolvedDayId = targetDayId || days[0]?.id;
    if (!resolvedDayId) return;

    const flightObj: Flight = {
      id: editingFlight?.id || createUniqueId('fl'),
      sp: sp || '---',
      reserveSp,
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      route: trimmedRoute,
      task: trimmedTask,
      crew: crew.trim(),
      preFlightService: preFlightService.trim(),
      postFlightService: postFlightService.trim(),
      highlightColor: hlColor,
      highlightTargets: hlColor ? emptyHighlightTargets(hlTargets) : emptyHighlightTargets(),
    };

    onSave(resolvedDayId, flightObj, editingFlight ? initialDayId : null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="flightModalTitle"
      className="fixed inset-0 z-50 bg-[#09101A] flex flex-col animate-slide-up"
    >
      <div className="sticky top-0 z-10 bg-[#0E1826]/98 backdrop-blur-md border-b border-slate-700/90 px-4 pb-3.5 pt-safe flex items-center justify-between">
        <h2 id="flightModalTitle" className="text-lg font-extrabold text-white">
          {editingFlight ? `Edycja lotu ${editingFlight.sp}` : 'Dodaj nowy lot'}
        </h2>
        <button
          type="button"
          aria-label="Zamknij formularz lotu"
          onClick={onClose}
          className="min-h-[46px] min-w-[46px] rounded-xl bg-slate-800 border border-slate-700 text-slate-100 flex items-center justify-center font-bold text-lg active:scale-95"
        >
          ✕
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4 max-w-xl w-full mx-auto">
          {days.length > 1 && (
            <div className="bg-[#131F30] border border-slate-700/80 rounded-2xl p-4 space-y-2">
              <label
                htmlFor="fDaySelect"
                className="block text-xs font-extrabold uppercase tracking-wider text-sky-300"
              >
                Dzień harmonogramu
              </label>
              <select
                id="fDaySelect"
                value={targetDayId}
                onChange={(e) => setTargetDayId(e.target.value)}
                className="w-full min-h-[52px] bg-[#0A121D] border border-slate-600 rounded-xl px-3.5 text-white font-bold focus:outline-none focus:border-sky-400"
              >
                {days.map((d) => (
                  <option key={d.id} value={d.id}>
                    {formatDayHeaderLabel(d.date)}
                  </option>
                ))}
              </select>
              {editingFlight &&
                targetDayId !== initialDayId &&
                (preFlightService.trim() || postFlightService.trim()) && (
                  <p className="text-xs font-semibold text-amber-300 leading-snug pt-0.5">
                    Zmiana dnia automatycznie wyczyści obsługę przedlotową i polotową (obsługa nie
                    przechodzi na inny dzień).
                  </p>
                )}
            </div>
          )}

          {/* 1. Statki powietrzne */}
          <div className="bg-[#131F30] border border-slate-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                1. Statki powietrzne (SP)
              </span>
              <span className="text-[11px] text-slate-400">Zapas automatycznie z „Z”</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="fSpSelect" className="block text-sm font-bold text-slate-200">
                  Nr samolotu
                </label>
                <select
                  id="fSpSelect"
                  value={spSelect}
                  onChange={(e) => setSpSelect(e.target.value)}
                  className="w-full min-h-[52px] bg-[#0A121D] border border-slate-600 rounded-xl px-3 text-white font-bold focus:outline-none focus:border-sky-400"
                >
                  <option value="">-- Wybierz SP --</option>
                  {AIRCRAFT_LIST.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                  <option value="__custom__">Inny / kilka SP...</option>
                </select>
                {spSelect === '__custom__' && (
                  <input
                    id="fSpCustom"
                    type="text"
                    aria-label="Własny numer lub kilka SP"
                    value={spCustom}
                    onChange={(e) => setSpCustom(e.target.value)}
                    placeholder="np. 016, 018, 027"
                    className="w-full min-h-[52px] bg-[#0A121D] border border-sky-400 rounded-xl px-3.5 text-white font-bold placeholder-slate-400 focus:outline-none focus:border-sky-400"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="fReserveSpSelect"
                  className="block text-sm font-bold text-slate-200"
                >
                  Nr zapasu
                </label>
                <select
                  id="fReserveSpSelect"
                  value={resSelect}
                  onChange={(e) => setResSelect(e.target.value)}
                  className="w-full min-h-[52px] bg-[#0A121D] border border-slate-600 rounded-xl px-3 text-white font-bold focus:outline-none focus:border-sky-400"
                >
                  <option value="">Brak zapasu</option>
                  {AIRCRAFT_LIST.map((n) => (
                    <option key={n} value={n}>
                      Z {n}
                    </option>
                  ))}
                  <option value="__custom__">Inny / kilka zapasów...</option>
                </select>
                {resSelect === '__custom__' && (
                  <input
                    id="fReserveSpCustom"
                    type="text"
                    aria-label="Własny numer zapasu lub kilka zapasów"
                    value={resCustom}
                    onChange={(e) => setResCustom(e.target.value)}
                    placeholder="np. 015, 026"
                    className="w-full min-h-[52px] bg-[#0A121D] border border-sky-400 rounded-xl px-3.5 text-white font-bold placeholder-slate-400 focus:outline-none focus:border-sky-400"
                  />
                )}
              </div>
            </div>
          </div>

          {/* 2. Godziny lotu */}
          <div className="bg-[#131F30] border border-slate-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                2. Godziny lotu
              </span>
              <span className="text-[11px] text-slate-400">Zegarek lub wpis ręczny</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="fStartTime" className="block text-sm font-bold text-slate-200">
                  Start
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
                    className={`w-full min-h-[52px] bg-[#0A121D] border rounded-xl pl-3.5 pr-11 text-white font-semibold tabular-nums placeholder-slate-400 focus:outline-none focus:border-sky-400 ${
                      manualField === 'start'
                        ? 'border-sky-400'
                        : 'border-slate-600 cursor-pointer'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label="Otwórz zegar dla godziny startu"
                    onClick={() => {
                      setManualField(null);
                      setClockField('start');
                    }}
                    className="absolute right-1 min-h-[44px] min-w-[40px] rounded-lg text-slate-400 hover:text-sky-300 flex items-center justify-center transition-colors"
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="fEndTime" className="block text-sm font-bold text-slate-200">
                  Lądowanie / powrót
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
                    className={`w-full min-h-[52px] bg-[#0A121D] border rounded-xl pl-3.5 pr-11 text-white font-semibold tabular-nums placeholder-slate-400 focus:outline-none focus:border-sky-400 ${
                      manualField === 'end'
                        ? 'border-sky-400'
                        : 'border-slate-600 cursor-pointer'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label="Otwórz zegar dla godziny lądowania"
                    onClick={() => {
                      setManualField(null);
                      setClockField('end');
                    }}
                    className="absolute right-1 min-h-[44px] min-w-[40px] rounded-lg text-slate-400 hover:text-sky-300 flex items-center justify-center transition-colors"
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Trasa, załoga i dodatkowe info */}
          <div className="bg-[#131F30] border border-slate-700/80 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-700/60 pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                3. Trasa, załoga i dodatkowe info
              </span>
              <span className="text-[11px] text-slate-400">Obsługa wielu linii (Enter)</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fRoute" className="block text-sm font-bold text-slate-200">
                Trasa przelotu
              </label>
              <textarea
                id="fRoute"
                rows={2}
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                placeholder="np. Kraków – Warszawa – Kraków"
                className="w-full bg-[#0A121D] border border-slate-600 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fCrew" className="block text-sm font-bold text-slate-200">
                Skład załogi (po przecinku lub w liniach)
              </label>
              <textarea
                id="fCrew"
                rows={2}
                value={crew}
                onChange={(e) => setCrew(e.target.value)}
                placeholder="np. Kowalski, Nowak, Wiśniewski"
                className="w-full bg-[#0A121D] border border-slate-600 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fTask" className="block text-sm font-bold text-slate-200">
                Dodatkowe informacje / zadanie{' '}
                <span className="text-xs font-normal text-slate-400">(osobny wiersz INFO)</span>
              </label>
              <textarea
                id="fTask"
                rows={2}
                value={task}
                onChange={(e) => setTask(e.target.value)}
                placeholder="np. Lot szkolny, przebazowanie (puste = ukryte)"
                className="w-full bg-[#0A121D] border border-slate-600 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          {/* 4. Obsługa SP (przedlotowa / polotowa) */}
          <div className="bg-[#131F30] border border-teal-500/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-slate-700/60 pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>4. Obsługa SP</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-400">Tylko na ten dzień</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="fPreFlightService"
                  className="block text-sm font-bold text-slate-200"
                >
                  Przedlotowa
                </label>
                <input
                  id="fPreFlightService"
                  type="text"
                  value={preFlightService}
                  onChange={(e) => setPreFlightService(e.target.value)}
                  placeholder="np. Grabarczyk"
                  className="w-full min-h-[50px] bg-[#0A121D] border border-slate-600 rounded-xl px-3 text-white font-semibold placeholder-slate-400 focus:outline-none focus:border-teal-400"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="fPostFlightService"
                  className="block text-sm font-bold text-slate-200"
                >
                  Polotowa
                </label>
                <input
                  id="fPostFlightService"
                  type="text"
                  value={postFlightService}
                  onChange={(e) => setPostFlightService(e.target.value)}
                  placeholder="np. Krygier"
                  className="w-full min-h-[50px] bg-[#0A121D] border border-slate-600 rounded-xl px-3 text-white font-semibold placeholder-slate-400 focus:outline-none focus:border-teal-400"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Trafia zbiorczo do komórki <strong className="text-teal-200">OBSŁUGI</strong> na dole
              grafiki PNG. Nie przenosi się na kolejne dni.
            </p>
          </div>

          {/* 5. Oznaczenie zmian kolorem */}
          <div className="bg-[#131F30] border border-slate-700/80 rounded-2xl p-4 space-y-3.5">
            <div className="border-b border-slate-700/60 pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                5. Oznaczenie zmian kolorem
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {HIGHLIGHT_COLORS.map((c) => {
                const isSelected = hlColor === c.hex;
                if (!c.hex) {
                  return (
                    <button
                      key="none"
                      type="button"
                      onClick={() => handleSelectColor('')}
                      className={`min-h-[52px] px-3 rounded-xl border-2 text-sm font-bold flex items-center justify-center gap-2 transition ${
                        isSelected
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#0A121D] border-slate-700 text-slate-300'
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
                    className={`min-h-[52px] px-3 rounded-xl border-2 text-sm font-bold flex items-center justify-center gap-2 transition ${
                      isSelected ? '' : 'bg-[#0A121D] border-slate-700 text-slate-200'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>

            {hlColor && (
              <div className="pt-3 border-t border-slate-700/70 space-y-2.5">
                <p className="text-xs font-bold text-slate-200">
                  Zaznacz zmienione pola do podświetlenia:
                </p>
                <div className="flex flex-wrap gap-2">
                  {HIGHLIGHT_TARGETS.map((t) => {
                    const active = Boolean(hlTargets[t.key]);
                    return (
                      <button
                        key={t.key}
                        type="button"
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
                        className={`min-h-[48px] px-4 rounded-xl border-2 text-sm font-bold transition ${
                          active ? '' : 'bg-[#0A121D] border-slate-700 text-slate-300'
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

          <div className="h-4" />
        </div>

        <div className="sticky bottom-0 z-10 bg-[#0E1826]/98 backdrop-blur-md border-t border-slate-700/90 px-4 py-3 pb-safe">
          <div className="max-w-xl mx-auto flex items-center gap-2.5">
            {editingFlight && (
              <button
                type="button"
                onClick={() => onDelete(initialDayId, editingFlight.id)}
                className="min-h-[54px] px-4 rounded-2xl bg-rose-950/75 hover:bg-rose-900/80 border border-rose-700/70 text-rose-200 font-bold text-sm active:scale-95 transition"
              >
                Usuń
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[54px] px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-sm active:scale-95 transition"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[54px] px-5 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-extrabold text-base shadow-lg shadow-sky-500/25 transition"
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
    </div>
  );
};
