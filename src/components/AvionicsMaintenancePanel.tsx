import React, { useEffect, useState } from 'react';
import { ChevronDown, Minus, Palette, Plus, User, Wrench, X } from 'lucide-react';
import { AirplaneIcon } from './AirplaneIcon';
import { AutoResizeTextarea } from './AutoResizeTextarea';
import { ConfirmModal } from './ConfirmModal';
import { HeartIcon } from './HeartIcon';
import { C295_AIRCRAFT_NUMBERS, M28_AIRCRAFT_NUMBERS } from '../lib/aircraftFilter';
import {
  DEFAULT_AVIONICS_SHIFT_COUNT,
  MAX_AVIONICS_SHIFT_COUNT,
  collectAvionicsAircraftForDay,
  collectAvionicsRowsForDay,
  collectAvionicsShiftsForDay,
  hasAvionicsHeartContent,
  hasAvionicsShiftSlotRawContent,
  sanitizeAvionicsAircraftColors,
  sanitizeAvionicsShiftColors,
  sanitizeHiddenAvionicsAircraft,
  toAvionicsShiftRoman,
} from '../lib/avionics';
import { getHighlightVisuals, sanitizeHighlightColor } from '../lib/highlightColors';
import { collectScheduledAircraftForDay } from '../lib/maintenance';
import { formatDayHeaderLabel, getAutoDayColor } from '../lib/schedule';
import {
  AIRCRAFT_LIST,
  MULTI_HIGHLIGHT_COLORS,
  type HighlightColor,
  type ScheduleDay,
} from '../lib/types';

interface AvionicsMaintenancePanelProps {
  days: ScheduleDay[];
  multiColorMode: boolean;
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
}

export const AvionicsMaintenancePanel: React.FC<AvionicsMaintenancePanelProps> = ({
  days,
  multiColorMode,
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
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [shiftRowCountByDay, setShiftRowCountByDay] = useState<Record<string, number>>({});
  const [openColorPickerKey, setOpenColorPickerKey] = useState<string | null>(null);
  const [openExtraPickerDayId, setOpenExtraPickerDayId] = useState<string | null>(null);
  const [pendingRemoveShift, setPendingRemoveShift] = useState<{
    dayId: string;
    index: number;
    roman: string;
  } | null>(null);

  useEffect(() => {
    if (!multiColorMode) {
      setOpenColorPickerKey(null);
    }
  }, [multiColorMode]);

  useEffect(() => {
    if (!pendingRemoveShift) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setPendingRemoveShift(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingRemoveShift]);

  const totalDays = days.length;
  const totalCount = days.reduce(
    (sum, d) =>
      sum +
      collectAvionicsShiftsForDay(d).length +
      collectAvionicsRowsForDay(d).length +
      (hasAvionicsHeartContent(d.avionicsHeart) ? 1 : 0),
    0
  );

  const executeRemoveShift = (dayId: string, index: number, currentCount: number) => {
    setOpenColorPickerKey((prev) =>
      prev && prev.startsWith(`shift-${dayId}-`) ? null : prev
    );
    onRemoveAvionicsShift(dayId, index);
    setShiftRowCountByDay((prev) => ({
      ...prev,
      [dayId]: Math.max(1, currentCount - 1),
    }));
  };

  const renderInlineColorBar = (
    activeColor: HighlightColor,
    testIdPrefix: string,
    targetLabel: string,
    onSelect: (color: HighlightColor) => void
  ) => (
    <div
      data-testid={`${testIdPrefix}-color-bar`}
      className="flex flex-wrap items-center gap-1.5 pt-1.5 mt-1.5 border-t border-teal-500/20"
    >
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
        Kolor:
      </span>
      <button
        type="button"
        data-testid={`${testIdPrefix}-color-none`}
        aria-label={`Usuń kolor — ${targetLabel}`}
        onClick={() => {
          onSelect('');
          setOpenColorPickerKey(null);
        }}
        className={`h-7 px-2 rounded-lg text-[11px] font-bold border transition active:scale-95 ${
          activeColor === ''
            ? 'bg-slate-700/90 border-slate-300 text-white'
            : 'bg-[#08101C] border-slate-700 text-slate-400 hover:text-slate-200'
        }`}
      >
        Brak
      </button>
      {MULTI_HIGHLIGHT_COLORS.filter((s) => s.hex !== '').map((swatch) => {
        const selected = activeColor === swatch.hex;
        return (
          <button
            key={swatch.hex}
            type="button"
            data-testid={`${testIdPrefix}-color-${swatch.hex.slice(1).toLowerCase()}`}
            title={swatch.label}
            aria-label={`${swatch.label} — ${targetLabel}`}
            aria-pressed={selected}
            onClick={() => {
              onSelect(selected ? '' : swatch.hex);
              setOpenColorPickerKey(null);
            }}
            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition active:scale-90 ${
              selected
                ? 'border-white scale-105 shadow-sm'
                : 'border-slate-700/90 bg-[#08101C] hover:border-slate-500'
            }`}
            style={
              selected
                ? { backgroundColor: `${swatch.hex}33`, borderColor: swatch.hex }
                : undefined
            }
          >
            <span
              className="w-3.5 h-3.5 rounded-full shadow-sm"
              style={{ backgroundColor: swatch.hex }}
            />
          </button>
        );
      })}
    </div>
  );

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
              const rawShiftColors = sanitizeAvionicsShiftColors(day.avionicsShiftColors);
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
              const allAvionicsAircraft = collectAvionicsAircraftForDay(day);
              const hiddenSet = new Set(sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft));
              const visibleAircraft = allAvionicsAircraft.filter((sp) => !hiddenSet.has(sp));
              const dismissedAircraft = scheduledAircraft.filter((sp) => hiddenSet.has(sp));
              const visibleSet = new Set(visibleAircraft);
              const availableC295 = AIRCRAFT_LIST.filter(
                (sp) => C295_AIRCRAFT_NUMBERS.has(sp) && !visibleSet.has(sp)
              );
              const availableM28 = AIRCRAFT_LIST.filter(
                (sp) => M28_AIRCRAFT_NUMBERS.has(sp) && !visibleSet.has(sp)
              );
              const isExtraPickerOpen = openExtraPickerDayId === day.id;
              const avionicsMap = day.avionicsMaintenance || {};
              const aircraftColorsMap = sanitizeAvionicsAircraftColors(day.avionicsAircraftColors);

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
                      const shiftColor: HighlightColor = multiColorMode
                        ? rawShiftColors[sIdx] ?? ''
                        : '';
                      const shiftVis = getHighlightVisuals(shiftColor);
                      const pickerKey = `shift-${day.id}-${sIdx}`;
                      const isPickerOpen = multiColorMode && openColorPickerKey === pickerKey;
                      const canRemove = sIdx >= 1;
                      const isLastRow = sIdx === visibleShiftCount - 1;
                      const canAddMore = isLastRow && visibleShiftCount < MAX_AVIONICS_SHIFT_COUNT;
                      const nextRoman = toAvionicsShiftRoman(visibleShiftCount + 1);

                      return (
                        <div
                          key={`avionics-shift-${day.id}-${sIdx}`}
                          data-testid={`avionics-shift-row-${sIdx + 1}`}
                          data-shift-color={shiftColor}
                          style={
                            shiftVis
                              ? {
                                  backgroundColor: shiftVis.softRowBg,
                                  borderColor: shiftVis.softRowBorder,
                                }
                              : undefined
                          }
                          className={`rounded-xl border px-2 py-1.5 transition ${
                            shiftVis
                              ? ''
                              : hasVal
                                ? 'bg-[#102433] border-teal-400/50'
                                : 'bg-[#0D1A26] border-teal-500/25'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <div className="w-[46px] shrink-0 inline-flex items-center justify-center">
                              <span
                                data-testid={`avionics-shift-roman-${sIdx + 1}`}
                                style={shiftVis ? { color: shiftVis.text } : undefined}
                                className={`font-serif text-[14px] font-extrabold tracking-wide leading-none select-none ${
                                  shiftVis ? '' : 'text-teal-200'
                                }`}
                              >
                                {roman}
                              </span>
                            </div>

                            <div className="relative flex-1 min-w-0">
                              <User
                                aria-hidden="true"
                                style={shiftVis ? { color: shiftVis.text } : undefined}
                                className={`w-3.5 h-3.5 absolute left-2 top-[10px] pointer-events-none ${
                                  shiftVis ? '' : 'text-slate-400/80'
                                }`}
                              />
                              <AutoResizeTextarea
                                id={`avionics-shift-${day.id}-${sIdx + 1}`}
                                minHeightPx={34}
                                aria-label={`Obsługa Awionika zmiana ${roman}`}
                                value={shiftVal}
                                onChange={(e) => onUpdateAvionicsShift(day.id, sIdx, e.target.value)}
                                placeholder="Nazwiska..."
                                style={
                                  shiftVis
                                    ? {
                                        color: shiftVis.text,
                                        borderColor: shiftVis.softRowBorder,
                                      }
                                    : undefined
                                }
                                className={`bg-[#070E18] border rounded-lg pl-7 pr-2 py-1.5 text-[13px] font-semibold leading-[1.35] placeholder-slate-400/80 focus:outline-none ${
                                  shiftVis
                                    ? ''
                                    : 'border-teal-400/35 text-teal-50 focus:border-teal-400'
                                }`}
                              />
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {multiColorMode && (
                                <button
                                  type="button"
                                  data-testid={`avionics-shift-color-btn-${sIdx + 1}`}
                                  title={`Wyróżnij zmianę ${roman} kolorem`}
                                  aria-label={`Wybierz kolor dla zmiany ${roman}`}
                                  aria-expanded={isPickerOpen}
                                  onClick={() =>
                                    setOpenColorPickerKey((prev) =>
                                      prev === pickerKey ? null : pickerKey
                                    )
                                  }
                                  style={
                                    shiftVis
                                      ? {
                                          backgroundColor: `${shiftVis.hex}2b`,
                                          borderColor: shiftVis.hex,
                                        }
                                      : undefined
                                  }
                                  className={`w-6 h-6 rounded-full border flex items-center justify-center active:scale-90 transition shrink-0 ${
                                    shiftVis
                                      ? ''
                                      : isPickerOpen
                                        ? 'bg-teal-900/75 border-teal-300 text-teal-200'
                                        : 'bg-[#07111D] border-teal-500/45 text-teal-300/80 hover:border-teal-400'
                                  }`}
                                >
                                  {shiftVis ? (
                                    <span
                                      className="w-3 h-3 rounded-full"
                                      style={{ backgroundColor: shiftVis.hex }}
                                    />
                                  ) : (
                                    <Palette className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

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
                          </div>

                          {isPickerOpen &&
                            renderInlineColorBar(
                              shiftColor,
                              `avionics-shift-${sIdx + 1}`,
                              `zmiana ${roman}`,
                              (col) => onUpdateAvionicsShiftColor(day.id, sIdx, col)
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
                          const rowColor: HighlightColor = multiColorMode
                            ? aircraftColorsMap[spNum] ?? ''
                            : '';
                          const rowVis = getHighlightVisuals(rowColor);
                          const pickerKey = `sp-${day.id}-${spNum}`;
                          const isPickerOpen = multiColorMode && openColorPickerKey === pickerKey;

                          return (
                            <div
                              key={`avionics-sp-${day.id}-${spNum}`}
                              data-testid={`avionics-aircraft-${spNum}`}
                              data-aircraft-color={rowColor}
                              style={
                                rowVis
                                  ? {
                                      backgroundColor: rowVis.softRowBg,
                                      borderColor: rowVis.softRowBorder,
                                    }
                                  : undefined
                              }
                              className={`rounded-xl border px-2 py-1.5 transition ${
                                rowVis
                                  ? ''
                                  : hasDesc
                                    ? 'bg-[#102433] border-teal-400/50'
                                    : 'bg-[#0D1A26] border-teal-500/25'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <div className="w-[46px] shrink-0 inline-flex items-center gap-1">
                                  <AirplaneIcon
                                    style={rowVis ? { color: rowVis.hex } : undefined}
                                    className={`w-3.5 h-3.5 shrink-0 rotate-45 ${
                                      rowVis ? '' : 'text-teal-300'
                                    }`}
                                  />
                                  <span
                                    data-testid="avionics-aircraft-number"
                                    style={rowVis ? { color: rowVis.text } : undefined}
                                    className={`text-[12.5px] font-extrabold tabular-nums tracking-tight leading-none truncate ${
                                      rowVis ? '' : 'text-teal-100'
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
                                      rowVis
                                        ? {
                                            color: rowVis.text,
                                            borderColor: rowVis.softRowBorder,
                                          }
                                        : undefined
                                    }
                                    className={`bg-[#070E18] border rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold leading-[1.35] placeholder-slate-400/80 focus:outline-none ${
                                      rowVis
                                        ? ''
                                        : 'border-teal-400/35 focus:border-teal-400 text-teal-50'
                                    }`}
                                  />
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {multiColorMode && (
                                    <button
                                      type="button"
                                      data-testid={`avionics-aircraft-color-btn-${spNum}`}
                                      title={`Wyróżnij SP ${spNum} kolorem`}
                                      aria-label={`Wybierz kolor dla SP ${spNum}`}
                                      aria-expanded={isPickerOpen}
                                      onClick={() =>
                                        setOpenColorPickerKey((prev) =>
                                          prev === pickerKey ? null : pickerKey
                                        )
                                      }
                                      style={
                                        rowVis
                                          ? {
                                              backgroundColor: `${rowVis.hex}2b`,
                                              borderColor: rowVis.hex,
                                            }
                                          : undefined
                                      }
                                      className={`w-6 h-6 rounded-full border flex items-center justify-center active:scale-90 transition shrink-0 ${
                                        rowVis
                                          ? ''
                                          : isPickerOpen
                                            ? 'bg-teal-900/75 border-teal-300 text-teal-200'
                                            : 'bg-[#07111D] border-teal-500/45 text-teal-300/80 hover:border-teal-400'
                                      }`}
                                    >
                                      {rowVis ? (
                                        <span
                                          className="w-3 h-3 rounded-full"
                                          style={{ backgroundColor: rowVis.hex }}
                                        />
                                      ) : (
                                        <Palette className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}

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
                              </div>

                              {isPickerOpen &&
                                renderInlineColorBar(
                                  rowColor,
                                  `avionics-aircraft-${spNum}`,
                                  `SP ${spNum}`,
                                  (col) => onUpdateAvionicsAircraftColor(day.id, spNum, col)
                                )}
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

                    <div
                      data-testid="avionics-dismissed-bar"
                      className="flex flex-wrap items-center gap-1.5 pt-0.5"
                    >
                      {dismissedAircraft.length > 0 && (
                        <>
                          <span className="text-[11px] font-bold text-slate-400 mr-0.5">
                            Ukryte:
                          </span>
                          {dismissedAircraft.map((spNum) => (
                            <button
                              key={`restore-avionics-sp-${day.id}-${spNum}`}
                              type="button"
                              aria-label={`Przywróć samolot ${spNum} do listy obsługi awioniki`}
                              onClick={() => onRestoreAvionicsAircraft(day.id, spNum)}
                              className="min-h-[26px] px-2.5 rounded-full bg-[#0D1A26] hover:bg-teal-950/70 border border-teal-500/35 text-xs font-bold text-white inline-flex items-center gap-1 active:scale-95 transition"
                            >
                              <Plus className="w-3 h-3 shrink-0 text-teal-300" />
                              <span>{spNum}</span>
                            </button>
                          ))}
                        </>
                      )}

                      <button
                        type="button"
                        data-testid="avionics-add-extra-aircraft-btn"
                        aria-expanded={isExtraPickerOpen}
                        aria-label="Dodaj dowolny samolot do obsługi awioniki"
                        title="Dodaj samolot spoza planu lotów (C-295 / M-28)"
                        onClick={() =>
                          setOpenExtraPickerDayId((prev) => (prev === day.id ? null : day.id))
                        }
                        className={`min-h-[26px] px-2.5 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-0.5 active:scale-95 transition ${
                          isExtraPickerOpen
                            ? 'bg-teal-900/65 border-teal-400/80 text-teal-100'
                            : 'bg-[#0D1A26] hover:bg-teal-950/70 border-teal-500/35 text-teal-300'
                        }`}
                      >
                        <Plus className="w-3 h-3 shrink-0 stroke-[2.7]" />
                        <Plus className="w-3 h-3 shrink-0 stroke-[2.7] -ml-1" />
                        <Plus className="w-3 h-3 shrink-0 stroke-[2.7] -ml-1" />
                      </button>
                    </div>

                    {isExtraPickerOpen && (
                      <div
                        data-testid="avionics-extra-aircraft-picker"
                        className="rounded-xl bg-[#07111C] border border-teal-500/40 p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-200">
                            Dodaj samolot (C-295 / M-28)
                          </span>
                          <button
                            type="button"
                            aria-label="Zamknij wybór samolotów"
                            onClick={() => setOpenExtraPickerDayId(null)}
                            className="w-6 h-6 rounded-full bg-slate-800/80 hover:bg-slate-700/80 border border-slate-600/60 text-slate-300 hover:text-white flex items-center justify-center active:scale-90 transition shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {availableC295.length === 0 && availableM28.length === 0 ? (
                          <p className="text-xs text-slate-400 py-1">
                            Wszystkie samoloty są już na liście.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {availableC295.length > 0 && (
                              <div className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  CASA C-295
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {availableC295.map((spNum) => (
                                    <button
                                      key={`add-extra-av-${day.id}-${spNum}`}
                                      type="button"
                                      data-testid={`avionics-extra-pick-${spNum}`}
                                      aria-label={`Dodaj samolot ${spNum} do obsługi awioniki`}
                                      onClick={() => onAddExtraAvionicsAircraft(day.id, spNum)}
                                      className="min-h-[28px] px-2.5 rounded-full bg-[#0D1A26] hover:bg-teal-950/80 border border-teal-500/35 hover:border-teal-400/70 text-xs font-bold tabular-nums text-white inline-flex items-center gap-1 active:scale-95 transition"
                                    >
                                      <Plus className="w-3 h-3 shrink-0 text-teal-300" />
                                      <span>{spNum}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {availableM28.length > 0 && (
                              <div className="space-y-1">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  M-28
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {availableM28.map((spNum) => (
                                    <button
                                      key={`add-extra-av-${day.id}-${spNum}`}
                                      type="button"
                                      data-testid={`avionics-extra-pick-${spNum}`}
                                      aria-label={`Dodaj samolot ${spNum} do obsługi awioniki`}
                                      onClick={() => onAddExtraAvionicsAircraft(day.id, spNum)}
                                      className="min-h-[28px] px-2.5 rounded-full bg-[#0D1A26] hover:bg-teal-950/80 border border-teal-500/35 hover:border-teal-400/70 text-xs font-bold tabular-nums text-white inline-flex items-center gap-1 active:scale-95 transition"
                                    >
                                      <Plus className="w-3 h-3 shrink-0 text-teal-300" />
                                      <span>{spNum}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Akcja Serce — nazwiska (taki sam wzorzec jak w module Obsługi PiS) */}
                  {(() => {
                    const heartVal = day.avionicsHeart ?? '';
                    const hasHeartData = hasAvionicsHeartContent(heartVal);
                    const heartColor: HighlightColor = multiColorMode
                      ? sanitizeHighlightColor(day.avionicsHeartColor)
                      : '';
                    const heartVis = getHighlightVisuals(heartColor);
                    const pickerKey = `heart-${day.id}`;
                    const isPickerOpen = multiColorMode && openColorPickerKey === pickerKey;

                    return (
                      <div
                        data-testid="avionics-day-heart"
                        data-heart-color={heartColor}
                        className="pt-2 border-t border-teal-500/20"
                      >
                        <div
                          style={
                            heartVis
                              ? {
                                  backgroundColor: heartVis.softRowBg,
                                  borderColor: heartVis.softRowBorder,
                                }
                              : undefined
                          }
                          className={`rounded-xl border px-2 py-1.5 transition ${
                            heartVis
                              ? ''
                              : hasHeartData
                                ? 'bg-[#102433] border-teal-400/50'
                                : 'bg-[#0D1A26] border-teal-500/25'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <div
                              aria-hidden="true"
                              style={
                                heartVis
                                  ? {
                                      backgroundColor: `${heartVis.hex}22`,
                                      borderColor: heartVis.softRowBorder,
                                      color: heartVis.hex,
                                    }
                                  : undefined
                              }
                              className={`min-h-[34px] w-[46px] rounded-lg border inline-flex items-center justify-center shrink-0 transition ${
                                heartVis
                                  ? ''
                                  : hasHeartData
                                    ? 'bg-slate-300/15 border-slate-300/45 text-sky-300'
                                    : 'bg-slate-400/10 border-slate-400/30 text-sky-300'
                              }`}
                            >
                              <HeartIcon className="w-4 h-4 shrink-0" />
                            </div>

                            <AutoResizeTextarea
                              id={`avionics-day-heart-${day.id}`}
                              minHeightPx={34}
                              aria-label="Obsługa Awionika — serce (nazwiska)"
                              value={heartVal}
                              onChange={(e) => onUpdateAvionicsHeart(day.id, e.target.value)}
                              placeholder="Nazwiska..."
                              style={
                                heartVis
                                  ? {
                                      color: heartVis.text,
                                      borderColor: heartVis.softRowBorder,
                                    }
                                  : undefined
                              }
                              className={`flex-1 bg-[#070E18] border rounded-lg px-2.5 py-1.5 text-[13px] font-semibold leading-[1.35] placeholder-slate-400/80 focus:outline-none ${
                                heartVis
                                  ? ''
                                  : 'border-teal-400/35 text-teal-50 focus:border-teal-400'
                              }`}
                            />

                            {multiColorMode && (
                              <button
                                type="button"
                                data-testid="avionics-heart-color-btn"
                                title="Wyróżnij akcję serce kolorem"
                                aria-label="Wybierz kolor dla akcji serce"
                                aria-expanded={isPickerOpen}
                                onClick={() =>
                                  setOpenColorPickerKey((prev) =>
                                    prev === pickerKey ? null : pickerKey
                                  )
                                }
                                style={
                                  heartVis
                                    ? {
                                        backgroundColor: `${heartVis.hex}2b`,
                                        borderColor: heartVis.hex,
                                      }
                                    : undefined
                                }
                                className={`w-6 h-6 rounded-full border flex items-center justify-center active:scale-90 transition shrink-0 ${
                                  heartVis
                                    ? ''
                                    : isPickerOpen
                                      ? 'bg-teal-900/75 border-teal-300 text-teal-200'
                                      : 'bg-[#07111D] border-teal-500/45 text-teal-300/80 hover:border-teal-400'
                                }`}
                              >
                                {heartVis ? (
                                  <span
                                    className="w-3 h-3 rounded-full"
                                    style={{ backgroundColor: heartVis.hex }}
                                  />
                                ) : (
                                  <Palette className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>

                          {isPickerOpen &&
                            renderInlineColorBar(
                              heartColor,
                              'avionics-heart',
                              'akcja serce',
                              (col) => onUpdateAvionicsHeartColor(day.id, col)
                            )}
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
