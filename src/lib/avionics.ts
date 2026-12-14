import {
  collectScheduledAircraftForDay,
  compareAircraftNumbers,
  sanitizeHiddenMaintenanceAircraft,
} from './maintenance';
import { sanitizeHighlightColor } from './highlightColors';
import type {
  AvionicsAircraftColorsMap,
  AvionicsMaintenanceMap,
  HighlightColor,
  ScheduleDay,
} from './types';

export const DEFAULT_AVIONICS_SHIFT_COUNT = 2;
export const MAX_AVIONICS_SHIFT_COUNT = 10;

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;

export function toAvionicsShiftRoman(oneBasedIndex: number): string {
  if (oneBasedIndex >= 1 && oneBasedIndex <= ROMAN_NUMERALS.length) {
    return ROMAN_NUMERALS[oneBasedIndex - 1];
  }
  return String(oneBasedIndex);
}

/**
 * Sanitizes avionics shifts for storage/archiving: trims values and drops trailing empty slots
 * while preserving indices of earlier empty slots (so shift II stays II even if shift I is blank).
 */
export function sanitizeAvionicsShifts(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const mapped = raw
    .slice(0, MAX_AVIONICS_SHIFT_COUNT)
    .map((item) => String(item ?? '').trim());
  let lastNonEmpty = -1;
  for (let i = mapped.length - 1; i >= 0; i--) {
    if (mapped[i].length > 0) {
      lastNonEmpty = i;
      break;
    }
  }
  return lastNonEmpty >= 0 ? mapped.slice(0, lastNonEmpty + 1) : [];
}

export function cloneAvionicsShifts(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_AVIONICS_SHIFT_COUNT).map((item) => String(item ?? ''));
}

export function sanitizeAvionicsShiftColors(raw: unknown): HighlightColor[] {
  if (!Array.isArray(raw)) return [];
  const mapped = raw
    .slice(0, MAX_AVIONICS_SHIFT_COUNT)
    .map((item) => sanitizeHighlightColor(item));
  let lastNonEmpty = -1;
  for (let i = mapped.length - 1; i >= 0; i--) {
    if (mapped[i].length > 0) {
      lastNonEmpty = i;
      break;
    }
  }
  return lastNonEmpty >= 0 ? mapped.slice(0, lastNonEmpty + 1) : [];
}

export function cloneAvionicsShiftColors(raw?: HighlightColor[]): HighlightColor[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_AVIONICS_SHIFT_COUNT).map((item) => sanitizeHighlightColor(item));
}

export function removeAvionicsShiftColorAt(colors: HighlightColor[], index: number): HighlightColor[] {
  if (index < 1 || index >= colors.length) return [...colors];
  return colors.filter((_, idx) => idx !== index);
}

export function hasAvionicsShiftsContent(shifts?: string[] | null): boolean {
  if (!Array.isArray(shifts)) return false;
  return shifts.some((item) => String(item ?? '').trim().length > 0);
}

export function hasAvionicsShiftSlotRawContent(value?: string | null): boolean {
  return String(value ?? '').length > 0;
}

export function removeAvionicsShiftAt(shifts: string[], index: number): string[] {
  if (index < 1 || index >= shifts.length) return [...shifts];
  return shifts.filter((_, idx) => idx !== index);
}

export function sanitizeAvionicsMaintenance(raw: unknown): AvionicsMaintenanceMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: AvionicsMaintenanceMap = {};
  for (const [rawKey, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    const cleanedKey = String(rawKey ?? '')
      .trim()
      .replace(/^z\s*/i, '')
      .trim();
    if (!cleanedKey) continue;
    const text = String(rawVal ?? '').trim();
    if (!text) continue;
    result[cleanedKey] = text;
  }
  return result;
}

export function cloneAvionicsMaintenance(raw?: AvionicsMaintenanceMap): AvionicsMaintenanceMap {
  if (!raw || typeof raw !== 'object') return {};
  const result: AvionicsMaintenanceMap = {};
  for (const [key, val] of Object.entries(raw)) {
    const text = String(val ?? '');
    if (text.length === 0) continue;
    result[key] = text;
  }
  return result;
}

export function sanitizeAvionicsAircraftColors(raw: unknown): AvionicsAircraftColorsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: AvionicsAircraftColorsMap = {};
  for (const [rawKey, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    const cleanedKey = String(rawKey ?? '')
      .trim()
      .replace(/^z\s*/i, '')
      .trim();
    if (!cleanedKey) continue;
    const color = sanitizeHighlightColor(rawVal);
    if (!color) continue;
    result[cleanedKey] = color;
  }
  return result;
}

export function cloneAvionicsAircraftColors(
  raw?: AvionicsAircraftColorsMap
): AvionicsAircraftColorsMap {
  return sanitizeAvionicsAircraftColors(raw);
}

export function sanitizeHiddenAvionicsAircraft(raw: unknown): string[] {
  return sanitizeHiddenMaintenanceAircraft(raw);
}

export function sanitizeExtraAvionicsAircraft(raw: unknown): string[] {
  return sanitizeHiddenMaintenanceAircraft(raw);
}

export function collectAvionicsAircraftForDay(
  day: Pick<ScheduleDay, 'flights' | 'extraAvionicsAircraft'>
): string[] {
  const unique = new Set<string>(collectScheduledAircraftForDay(day));
  for (const sp of sanitizeExtraAvionicsAircraft(day.extraAvionicsAircraft)) {
    unique.add(sp);
  }
  return Array.from(unique).sort(compareAircraftNumbers);
}

export function sanitizeAvionicsHeart(raw: unknown): string {
  return String(raw ?? '').trim();
}

export function hasAvionicsHeartContent(heart?: string | null): boolean {
  return sanitizeAvionicsHeart(heart).length > 0;
}

export function hasAnyDayAvionicsData(
  day?: Pick<
    ScheduleDay,
    'avionicsShifts' | 'avionicsHeart' | 'avionicsMaintenance' | 'extraAvionicsAircraft'
  > | null
): boolean {
  if (!day) return false;
  if (hasAvionicsShiftsContent(day.avionicsShifts)) return true;
  if (hasAvionicsHeartContent(day.avionicsHeart)) return true;
  if (sanitizeExtraAvionicsAircraft(day.extraAvionicsAircraft).length > 0) return true;
  return Object.keys(sanitizeAvionicsMaintenance(day.avionicsMaintenance)).length > 0;
}

export interface AvionicsShiftRenderItem {
  shiftIndex: number; // 1-based
  roman: string;
  names: string;
  color: HighlightColor;
}

export interface AvionicsAircraftRenderItem {
  spPrefix: string;
  text: string;
  color: HighlightColor;
}

export interface AvionicsDaySection {
  date: string;
  shifts: AvionicsShiftRenderItem[];
  rows: AvionicsAircraftRenderItem[];
  heart?: string;
  heartColor?: HighlightColor;
}

export function collectAvionicsShiftsForDay(
  day: Pick<ScheduleDay, 'avionicsShifts' | 'avionicsShiftColors'>
): AvionicsShiftRenderItem[] {
  if (!Array.isArray(day.avionicsShifts)) return [];
  const shiftColors = Array.isArray(day.avionicsShiftColors) ? day.avionicsShiftColors : [];
  const items: AvionicsShiftRenderItem[] = [];
  day.avionicsShifts.forEach((raw, idx) => {
    const names = String(raw ?? '').trim();
    if (!names) return;
    items.push({
      shiftIndex: idx + 1,
      roman: toAvionicsShiftRoman(idx + 1),
      names,
      color: sanitizeHighlightColor(shiftColors[idx]),
    });
  });
  return items;
}

export function collectAvionicsRowsForDay(day: ScheduleDay): AvionicsAircraftRenderItem[] {
  const rows: AvionicsAircraftRenderItem[] = [];
  const map = day.avionicsMaintenance || {};
  const colorsMap = sanitizeAvionicsAircraftColors(day.avionicsAircraftColors);
  const hiddenSet = new Set(sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft));

  for (const spNum of collectAvionicsAircraftForDay(day)) {
    if (hiddenSet.has(spNum)) continue;
    const text = String(map[spNum] ?? '').trim();
    rows.push({ spPrefix: spNum, text, color: colorsMap[spNum] || '' });
  }
  return rows;
}

export function collectAvionicsSections(days: ScheduleDay[]): AvionicsDaySection[] {
  const sections: AvionicsDaySection[] = [];
  for (const day of days) {
    const shifts = collectAvionicsShiftsForDay(day);
    const rows = collectAvionicsRowsForDay(day);
    const heart = sanitizeAvionicsHeart(day.avionicsHeart);
    const heartColor = sanitizeHighlightColor(day.avionicsHeartColor);
    if (shifts.length > 0 || rows.length > 0 || heart.length > 0) {
      const section: AvionicsDaySection = { date: day.date, shifts, rows };
      if (heart) {
        section.heart = heart;
        if (heartColor) section.heartColor = heartColor;
      }
      sections.push(section);
    }
  }
  return sections;
}

export function hasAnyVisibleAvionics(days: ScheduleDay[]): boolean {
  return days.some(
    (day) =>
      collectAvionicsShiftsForDay(day).length > 0 ||
      collectAvionicsRowsForDay(day).length > 0 ||
      hasAvionicsHeartContent(day.avionicsHeart)
  );
}

