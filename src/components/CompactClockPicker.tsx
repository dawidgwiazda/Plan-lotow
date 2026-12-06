import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'lucide-react';
import {
  formatTimeWithSuffix,
  hourToPosition,
  isInnerHour,
  minuteToPosition,
  pad2,
  parseTimeValue,
  pointerToHour,
  pointerToMinute,
} from '../lib/clockMath';

interface CompactClockPickerProps {
  isOpen: boolean;
  label: string;
  initialValue: string;
  onConfirm: (formattedValue: string) => void;
  onClear: () => void;
  onSwitchToKeyboard: () => void;
  onClose: () => void;
}

const DIAL_SIZE = 232;
const CENTER = DIAL_SIZE / 2;
const OUTER_RADIUS = 92;
const INNER_RADIUS = 58;
const INNER_THRESHOLD = 75;

const OUTER_HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const INNER_HOURS = [0, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const MINUTE_MARKS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export const CompactClockPicker: React.FC<CompactClockPickerProps> = ({
  isOpen,
  label,
  initialValue,
  onConfirm,
  onClear,
  onSwitchToKeyboard,
  onClose,
}) => {
  const [mode, setMode] = useState<'hours' | 'minutes'>('hours');
  const [hour, setHour] = useState(12);
  const [minute, setMinute] = useState(0);
  const [suffix, setSuffix] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    const parsed = parseTimeValue(initialValue, now.getHours(), 0);
    setHour(parsed.hour);
    setMinute(parsed.minute);
    setSuffix(parsed.suffix);
    setMode('hours');
    setIsDragging(false);
    draggingRef.current = false;
  }, [isOpen, initialValue]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onConfirm(formatTimeWithSuffix(hour, minute, suffix));
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen, hour, minute, suffix, onClose, onConfirm]);

  const updateFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = dialRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = clientX - (rect.left + rect.width / 2);
      const dy = clientY - (rect.top + rect.height / 2);
      if (mode === 'hours') {
        setHour(pointerToHour(dx, dy, (INNER_THRESHOLD * rect.width) / DIAL_SIZE));
      } else {
        setMinute(pointerToMinute(dx, dy));
      }
    },
    [mode]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer id
    }
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    updateFromClientPoint(e.clientX, e.clientY);
    if (mode === 'hours') {
      setMode('minutes');
    }
  };

  if (!isOpen) return null;

  const activePos =
    mode === 'hours'
      ? hourToPosition(hour, OUTER_RADIUS, INNER_RADIUS)
      : minuteToPosition(minute, OUTER_RADIUS);

  const isExactFiveMinute = mode === 'minutes' && minute % 5 === 0;
  const knobSize = mode === 'hours' && isInnerHour(hour) ? 32 : 36;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Wybierz godzinę: ${label}`}
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Ultra-compact clock container — minimal chrome, centered dial */}
      <div className="w-[264px] rounded-3xl bg-[#121C2B] border border-slate-700/70 shadow-2xl shadow-black/60 px-3 pt-2.5 pb-2 select-none">
        {/* Compact digital readout */}
        <div className="flex items-center justify-center gap-0.5 pb-2">
          <button
            type="button"
            aria-label={`Godzina ${pad2(hour)}`}
            aria-pressed={mode === 'hours'}
            onClick={() => setMode('hours')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHour((h) => (h + 1) % 24);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHour((h) => (h + 23) % 24);
              }
            }}
            className={`min-h-[44px] px-2.5 rounded-xl font-mono tabular-nums text-[38px] leading-none font-bold transition-colors ${
              mode === 'hours'
                ? 'text-sky-300 bg-sky-500/15'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {pad2(hour)}
          </button>
          <span
            aria-hidden="true"
            className="font-mono text-[34px] leading-none font-bold text-slate-500 pb-0.5"
          >
            :
          </span>
          <button
            type="button"
            aria-label={`Minuty ${pad2(minute)}`}
            aria-pressed={mode === 'minutes'}
            onClick={() => setMode('minutes')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setMinute((m) => (m + 1) % 60);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setMinute((m) => (m + 59) % 60);
              }
            }}
            className={`min-h-[44px] px-2.5 rounded-xl font-mono tabular-nums text-[38px] leading-none font-bold transition-colors ${
              mode === 'minutes'
                ? 'text-sky-300 bg-sky-500/15'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {pad2(minute)}
          </button>
        </div>

        {/* Circular 24h clock face */}
        <div className="flex justify-center py-0.5">
          <div
            ref={dialRef}
            data-testid="clock-dial"
            data-mode={mode}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              draggingRef.current = false;
              setIsDragging(false);
            }}
            style={{ width: DIAL_SIZE, height: DIAL_SIZE }}
            className="relative rounded-full bg-[#1C283B] touch-none cursor-pointer"
          >
            {/* Hand & center pivot SVG */}
            <svg
              width={DIAL_SIZE}
              height={DIAL_SIZE}
              viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}
              className="absolute inset-0 pointer-events-none"
              aria-hidden="true"
            >
              <line
                x1={CENTER}
                y1={CENTER}
                x2={CENTER + activePos.x}
                y2={CENTER + activePos.y}
                stroke="#38BDF8"
                strokeWidth={2}
                strokeLinecap="round"
                className={isDragging ? '' : 'transition-all duration-150'}
              />
              <circle cx={CENTER} cy={CENTER} r={3.5} fill="#38BDF8" />
            </svg>

            {/* Active selection circle */}
            <div
              aria-hidden="true"
              style={{
                width: knobSize,
                height: knobSize,
                transform: `translate(${CENTER + activePos.x - knobSize / 2}px, ${
                  CENTER + activePos.y - knobSize / 2
                }px)`,
              }}
              className={`absolute top-0 left-0 rounded-full bg-sky-400 pointer-events-none flex items-center justify-center ${
                isDragging ? '' : 'transition-transform duration-150'
              }`}
            >
              {mode === 'minutes' && !isExactFiveMinute && (
                <span className="w-1.5 h-1.5 rounded-full bg-slate-950" />
              )}
            </div>

            {/* Dial numerals */}
            {mode === 'hours' ? (
              <>
                {OUTER_HOURS.map((h) => {
                  const pos = hourToPosition(h, OUTER_RADIUS, INNER_RADIUS);
                  const active = hour === h;
                  return (
                    <span
                      key={`oh-${h}`}
                      aria-hidden="true"
                      style={{
                        left: CENTER + pos.x,
                        top: CENTER + pos.y,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[15px] font-bold tabular-nums pointer-events-none ${
                        active ? 'text-slate-950' : 'text-slate-100'
                      }`}
                    >
                      {h}
                    </span>
                  );
                })}
                {INNER_HOURS.map((h) => {
                  const pos = hourToPosition(h, OUTER_RADIUS, INNER_RADIUS);
                  const active = hour === h;
                  return (
                    <span
                      key={`ih-${h}`}
                      aria-hidden="true"
                      style={{
                        left: CENTER + pos.x,
                        top: CENTER + pos.y,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-semibold tabular-nums pointer-events-none ${
                        active ? 'text-slate-950 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {pad2(h)}
                    </span>
                  );
                })}
              </>
            ) : (
              MINUTE_MARKS.map((m) => {
                const pos = minuteToPosition(m, OUTER_RADIUS);
                const active = minute === m;
                return (
                  <span
                    key={`min-${m}`}
                    aria-hidden="true"
                    style={{
                      left: CENTER + pos.x,
                      top: CENTER + pos.y,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[15px] font-bold tabular-nums pointer-events-none ${
                      active ? 'text-slate-950' : 'text-slate-100'
                    }`}
                  >
                    {pad2(m)}
                  </span>
                );
              })
            )}
          </div>
        </div>

        {/* Minimal single-row footer actions */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            aria-label="Wpisz godzinę z klawiatury"
            title="Wpisz ręcznie"
            onClick={onSwitchToKeyboard}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 flex items-center justify-center transition-colors"
          >
            <Keyboard className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onClear}
              className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors whitespace-nowrap"
            >
              Wyczyść
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors whitespace-nowrap"
            >
              Anuluj
            </button>
            <button
              type="button"
              onClick={() => onConfirm(formatTimeWithSuffix(hour, minute, suffix))}
              className="min-h-[40px] px-3 rounded-xl text-xs font-extrabold text-sky-400 hover:text-sky-300 hover:bg-sky-500/15 transition-colors whitespace-nowrap"
            >
              Ustaw
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
