import React, { useEffect, useState } from 'react';
import { ChevronDown, Minus, Plus, User, Wrench, X } from 'lucide-react';
import { AirplaneIcon } from './AirplaneIcon';
import { AutoResizeTextarea } from './AutoResizeTextarea';
import { ConfirmModal } from './ConfirmModal';
import {
  DEFAULT_AVIONICS_SHIFT_COUNT,
  MAX_AVIONICS_SHIFT_COUNT,
  collectAvionicsRowsForDay,
  collectAvionicsShiftsForDay,
  hasAvionicsShiftSlotRawContent,
  sanitizeHiddenAvionicsAircraft,
  toAvionicsShiftRoman,
  type AircraftColorMap,
} from '../lib/avionics';
import { collectScheduledAircraftForDay } from '../lib/maintenance';
import { formatDayHeaderLabel, getAutoDayColor } from '../lib/schedule';
import type { ScheduleDay } from '../lib/types';

interface AvionicsMaintenancePanelProps {
  days: ScheduleDay[];
  aircraftColorMap: AircraftColorMap | null;
  onUpdateAvionicsShift: (dayId: string, index: number, value: string) => void;
  onRemoveAvionicsShift: (dayId: string, index: number) => void;
  onUpdateAvionicsAircraft: (dayId: string, sp: string, value: string) => void;
  onDismissAvionicsAircraft: (dayId: string, sp: string) => void;
  onRestoreAvionicsAircraft: (dayId: string, sp: string) => void;
}

export const AvionicsMaintenancePanel: React.FC<AvionicsMaintenancePanelProps> = ({
  days,
  aircraftColorMap,
  onUpdateAvionicsShift,
  onRemoveAvionicsShift,
  onUpdateAvionicsAircraft,
  onDismissAvionicsAircraft,
  onRestoreAvionicsAircraft,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [shiftRowCountByDay, setShiftRowCountByDay] = useState<Record<string, number>>({});
  const [pendingRemoveShift, setPendingRemoveShift] = useState<{
    dayId: string;
    index: number;
    roman: string;
  } | null>(null);

  useEffect(() => {
    if (!pendingRemoveShift) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPendingRemoveShift(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingRemoveShift]);

  const totalDays = days.length;
  const totalCount = days.reduce(
    (sum, d) => sum + collectAvionicsShiftsForDay(d).length + collectAvionicsRowsForDay(d).length,
    0
  );

  const executeRemoveShift = (dayId: string, index: number, currentCount: number) => {
    onRemoveAvionicsShift(dayId, index);
    setShiftRowCountByDay((prev) => ({
      ...prev,
      [dayId]: Math.max(1, currentCount - 1),
    }));
  };

  return (
    <>
      <div
        data-testid="avionics-maintenance-panel-bottom"
        className="bg-gradient-to-br from-[#0F242C] to-[#0B1922] border-2 border-teal-500/55 rounded-2xl overflow-hidden shadow-xl shadow-teal-950/35"
      >
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((v) => !v)}
          className="w-full min-h-[60px] px-4 py-3.5 flex items-center justify-between text-left active:bg-teal-500/15 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/50 flex items-center justify-center text-teal-300 shrink-0">
              <Wrench className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex items-center gap-1.5">
              <h2 className="text-sm font-extrabold tracking-wide text-teal-100 truncate">
                Obsługi Awionika
              </h2>
              {totalCount > 0 && (
                <span className="text-xs font-bold text-teal-300 shrink-0">({totalCount})</span>
              )}
            </div>
          </div>
          <ChevronDown
            className={`w-6 h-6 text-teal-300 transition-transform shrink-0 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isOpen && (
          <div className="px-2.5 pb-3 pt-2.5 border-t border-teal-500/30 bg-[#0A151E]/90 space-y-3">
            {days.map((day, dIdx) => {
              const dayAccent = getAutoDayColor(dIdx, totalDays);
              const dayTitleShort = formatDayHeaderLabel(day.date);
              const rawShifts = day.avionicsShifts || [];
              const storedCount = rawShifts.length;
              const explicitCount = shiftRowCountByDay[day.id];
              const visibleShiftCount = Math.min(
                MAX_AVIONICS_SHIFT_COUNT,
                Math.max(
                  storedCount,
                  explicitCount !== undefined ? explicitCount : DEFAULT_AVIONICS_SHIFT_COUNT,
                  1
                )
              );

              const scheduledAircraft = collectScheduledAircraftForDay(day);
              const hiddenSet = new Set(sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft));
              const visibleAircraft = scheduledAircraft.filter((sp) => !hiddenSet.has(sp));
              const dismissedAircraft = scheduledAircraft.filter((sp) => hiddenSet.has(sp));
              const avionicsMap = day.avionicsMaintenance || {};

              return (
                <div
                  key={`avionics-day-${day.id}`}
                  className={
                    dIdx > 0 ? 'pt-3 border-t border-teal-500/25 space-y-2.5' : 'space-y-2.5'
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

                  {/* Zmiany Awioniki (I, II, ...) nad listą samolotów */}
                  <div className="space-y-1.5" data-testid="avionics-shifts-list">
                    {Array.from({ length: visibleShiftCount }, (_, sIdx) => {
                      const roman = toAvionicsShiftRoman(sIdx + 1);
                      const shiftVal = rawShifts[sIdx] ?? '';
                      const hasVal = shiftVal.trim().length > 0;
                      const canRemove = sIdx >= 1;
                      const isLastRow = sIdx === visibleShiftCount - 1;
                      const canAddMore = isLastRow && visibleShiftCount < MAX_AVIONICS_SHIFT_COUNT;
                      const nextRoman = toAvionicsShiftRoman(visibleShiftCount + 1);

                      return (
                        <div
                          key={`avionics-shift-${day.id}-${sIdx}`}
                          data-testid={`avionics-shift-row-${sIdx + 1}`}
                          className={`rounded-xl border px-2 py-1.5 flex items-center gap-1.5 transition ${
                            hasVal
                              ? 'bg-[#102433] border-teal-400/50'
                              : 'bg-[#0D1A26] border-teal-500/25'
                          }`}
                        >
                          <div className="w-[50px] shrink-0 inline-flex items-center justify-center">
                            <span
                              data-testid={`avionics-shift-roman-${sIdx + 1}`}
                              className="font-serif text-[14px] font-extrabold tracking-wide text-teal-200 leading-none select-none"
                            >
                              {roman}
                            </span>
                          </div>

                          <div className="relative flex-1 min-w-0">
                            <User
                              aria-hidden="true"
                              className="w-3.5 h-3.5 text-slate-400/80 absolute left-2 top-[10px] pointer-events-none"
                            />
                            <AutoResizeTextarea
                              id={`avionics-shift-${day.id}-${sIdx + 1}`}
                              minHeightPx={34}
                              aria-label={`Obsługa Awionika zmiana ${roman}`}
                              value={shiftVal}
                              onChange={(e) => onUpdateAvionicsShift(day.id, sIdx, e.target.value)}
                              placeholder="Nazwiska..."
                              className="bg-[#070E18] border border-teal-400/35 rounded-lg pl-7 pr-2 py-1.5 text-[13px] leading-[1.35] text-teal-50 placeholder-slate-400/80 focus:outline-none focus:border-teal-400"
                            />
                          </div>

                          {(canRemove || canAddMore) && (
                            <div className="flex items-center gap-1 shrink-0">
                              {canRemove && (
                                <button
                                  type="button"
                                  data-testid={`avionics-remove-shift-${sIdx + 1}`}
                                  title={`Usuń zmianę ${roman}`}
                                  aria-label={`Usuń zmianę ${roman}`}
                                  onClick={() => {
                                    if (hasAvionicsShiftSlotRawContent(shiftVal)) {
                                      setPendingRemoveShift({
                                        dayId: day.id,
                                        index: sIdx,
                                        roman,
                                      });
                                    } else {
                                      executeRemoveShift(day.id, sIdx, visibleShiftCount);
                                    }
                                  }}
                                  className="w-6 h-6 rounded-full bg-slate-800/80 hover:bg-rose-950/80 border border-slate-500/50 hover:border-rose-500/65 text-slate-300 hover:text-rose-200 flex items-center justify-center active:scale-90 transition shrink-0"
                                >
                                  <Minus className="w-3.5 h-3.5 stroke-[2.8]" />
                                </button>
                              )}

                              {canAddMore && (
                                <button
                                  type="button"
                                  data-testid="avionics-add-shift"
                                  title={`Dodaj zmianę ${nextRoman}`}
                                  aria-label={`Dodaj zmianę ${nextRoman}`}
                                  onClick={() =>
                                    setShiftRowCountByDay((prev) => ({
                                      ...prev,
                                      [day.id]: Math.min(
                                        MAX_AVIONICS_SHIFT_COUNT,
                                        visibleShiftCount + 1
                                      ),
                                    }))
                                  }
                                  className="w-6 h-6 rounded-full bg-[#0F242C] hover:bg-teal-900/80 active:scale-90 border border-teal-400/75 text-emerald-400 flex items-center justify-center shadow-sm shadow-teal-950/60 transition shrink-0"
                                >
                                  <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Lista samolotów z planu dnia */}
                  <div className="pt-2 border-t border-teal-500/20 space-y-1.5">
                    {visibleAircraft.length > 0 ? (
                      <div className="space-y-1.5" data-testid="avionics-aircraft-list">
                        {visibleAircraft.map((spNum) => {
                          const descVal = avionicsMap[spNum] ?? '';
                          const hasDesc = descVal.trim().length > 0;
                          const colorStyle = aircraftColorMap?.get(spNum) ?? null;

                          return (
                            <div
                              key={`avionics-sp-${day.id}-${spNum}`}
                              data-testid={`avionics-aircraft-${spNum}`}
                              data-aircraft-color={colorStyle?.hex || ''}
                              style={
                                colorStyle
                                  ? {
                                      borderColor: hasDesc ? colorStyle.border : `${colorStyle.hex}44`,
                                      backgroundColor: hasDesc ? colorStyle.bg : '#0D1A26',
                                    }
                                  : undefined
                              }
                              className={`rounded-xl border px-2 py-1.5 flex items-center gap-1.5 transition ${
                                colorStyle
                                  ? ''
                                  : hasDesc
                                    ? 'bg-[#102433] border-teal-400/50'
                                    : 'bg-[#0D1A26] border-teal-500/25'
                              }`}
                            >
                              <div className="w-[50px] shrink-0 inline-flex items-center gap-1">
                                <AirplaneIcon
                                  className="w-3.5 h-3.5 shrink-0 rotate-45"
                                  style={{ color: colorStyle ? colorStyle.hex : '#5EEAD4' }}
                                />
                                <span
                                  data-testid="avionics-aircraft-number"
                                  style={colorStyle ? { color: colorStyle.hex } : undefined}
                                  className={`text-[12.5px] font-extrabold tabular-nums tracking-tight leading-none truncate ${
                                    colorStyle ? '' : 'text-teal-100'
                                  }`}
                                >
                                  {spNum}
                                </span>
                              </div>

                              <div className="flex-1 min-w-0">
                                <AutoResizeTextarea
                                  id={`avionics-desc-${day.id}-${spNum}`}
                                  minHeightPx={34}
                                  aria-label={`Opis prac awioniki dla SP ${spNum}`}
                                  value={descVal}
                                  onChange={(e) =>
                                    onUpdateAvionicsAircraft(day.id, spNum, e.target.value)
                                  }
                                  placeholder="Opis prac awioniki na samolocie..."
                                  style={
                                    colorStyle
                                      ? {
                                          color: colorStyle.hex,
                                          borderColor: hasDesc
                                            ? colorStyle.border
                                            : `${colorStyle.hex}44`,
                                        }
                                      : undefined
                                  }
                                  className={`bg-[#070E18] border rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold leading-[1.35] placeholder-slate-400/80 focus:outline-none ${
                                    colorStyle
                                      ? ''
                                      : 'border-teal-400/35 text-teal-50 focus:border-teal-400'
                                  }`}
                                />
                              </div>

                              <button
                                type="button"
                                title={`Usuń ${spNum} z listy obsługi awioniki`}
                                aria-label={`Usuń samolot ${spNum} z listy obsługi awioniki`}
                                onClick={() => onDismissAvionicsAircraft(day.id, spNum)}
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
                          ? 'Wszystkie samoloty ukryte z listy obsługi awioniki.'
                          : 'Brak zaplanowanych samolotów w tym dniu.'}
                      </p>
                    )}

                    {dismissedAircraft.length > 0 && (
                      <div
                        data-testid="avionics-dismissed-bar"
                        className="flex flex-wrap items-center gap-1.5 pt-0.5"
                      >
                        <span className="text-[11px] font-bold text-slate-400 mr-0.5">Ukryte:</span>
                        {dismissedAircraft.map((spNum) => {
                          const chipColor = aircraftColorMap?.get(spNum) ?? null;
                          return (
                            <button
                              key={`restore-avionics-sp-${day.id}-${spNum}`}
                              type="button"
                              aria-label={`Przywróć samolot ${spNum} do listy obsługi awioniki`}
                              onClick={() => onRestoreAvionicsAircraft(day.id, spNum)}
                              style={
                                chipColor
                                  ? { borderColor: chipColor.border, color: chipColor.hex }
                                  : undefined
                              }
                              className={`min-h-[26px] px-2.5 rounded-full bg-[#0D1A26] hover:bg-teal-950/70 border text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition ${
                                chipColor ? '' : 'border-teal-500/35 text-teal-200'
                              }`}
                            >
                              <Plus className="w-3 h-3 shrink-0" />
                              <span>{spNum}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingRemoveShift)}
        title={
          pendingRemoveShift ? `Usunąć zmianę ${pendingRemoveShift.roman}?` : 'Usunąć zmianę?'
        }
        description={
          pendingRemoveShift ? (
            <>
              Dla zmiany{' '}
              <span className="text-white font-bold">{pendingRemoveShift.roman}</span> w sekcji
              Obsługi Awionika zostały już wpisane dane. Czy na pewno chcesz usunąć to pole?
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Usuń pole"
        onCancel={() => setPendingRemoveShift(null)}
        onConfirm={() => {
          if (!pendingRemoveShift) return;
          const { dayId, index } = pendingRemoveShift;
          const targetDay = days.find((d) => d.id === dayId);
          const rawLen = targetDay?.avionicsShifts?.length ?? 0;
          const currentCount = Math.max(
            rawLen,
            shiftRowCountByDay[dayId] ?? DEFAULT_AVIONICS_SHIFT_COUNT,
            1
          );
          setPendingRemoveShift(null);
          executeRemoveShift(dayId, index, currentCount);
        }}
      />
    </>
  );
};
