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

export interface AircraftColorStyle {
  hex: string;
}

/**
 * Curated high-contrast, maximally distinct dark-mode palette for per-aircraft identification
 * in Obsługi Awionika and flight cards.
 * Ordered so consecutive aircraft jump across distant hue families (no neighboring shades).
 * Strictly excludes:
 * - White (#FFFFFF / #F8FAFC): reserved as the native color for aircraft closed (X) in Obsługi Awionika
 * - Amber, Yellow, Orange, Gold, Tan (hues 15°–85°): reserved for manual Amber (#F59E0B) change highlights
 * - Red and Coral (hues 338°–15°): reserved for manual Red (#EF4444) change highlights
 */
export const AIRCRAFT_COLOR_PALETTE: readonly AircraftColorStyle[] = [
  // 1. Emerald Leaf Green (Zielony) — H=142°
  { hex: '#4ADE80' },
  // 2. Electric Cyan (Turkusowy / Cyjan) — H=188°
  { hex: '#22D3EE' },
  // 3. Hot Pink (Różowy) — H=329°
  { hex: '#F472B6' },
  // 4. Violet Lavender (Fioletowy) — H=255°
  { hex: '#A78BFA' },
  // 5. Vivid Lime Green (Limonkowy zielony) — H=96°, clearly green with zero amber/yellow confusion
  { hex: '#7CE832' },
  // 6. Royal Blue (Niebieski) — H=217°
  { hex: '#5B9BFF' },
  // 7. Vivid Magenta (Fuksja / Magenta) — H=291°
  { hex: '#E040FB' },
  // 8. Deep Sea Teal (Morski ciemny) — H=173°
  { hex: '#14B8A6' },
  // 9. Mint Ice (Miętowy) — H=156°
  { hex: '#6EE7B7' },
  // 10. Deep Orchid (Purpurowy) — H=271°
  { hex: '#A855F7' },
  // 11. Ice Sky (Błękitny) — H=199°
  { hex: '#7DD3FC' },
  // 12. Periwinkle Indigo (Indygo) — H=234°
  { hex: '#818CF8' },
] as const;

export type AircraftColorMap = Map<string, AircraftColorStyle>;

/**
 * Builds a deterministic, collision-free (up to 12 visible aircraft) color mapping ONLY for
 * scheduled aircraft that are currently active (not closed with X) in Obsługi Awionika.
 * Closing an aircraft with X removes it from the color map so it reverts to native white,
 * while remaining open aircraft keep stable colors without jarring shifts.
 */
export function buildAircraftColorMap(
  days: ReadonlyArray<Pick<ScheduleDay, 'flights' | 'hiddenAvionicsAircraft'>>
): AircraftColorMap {
  const allUnique = new Set<string>();
  const visibleUnique = new Set<string>();

  for (const day of days) {
    const hiddenSet = new Set(sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft));
    for (const num of collectScheduledAircraftForDay(day)) {
      allUnique.add(num);
      if (!hiddenSet.has(num)) {
        visibleUnique.add(num);
      }
    }
  }

  const sortedAll = Array.from(allUnique).sort(compareAircraftNumbers);
  const map: AircraftColorMap = new Map();
  const usedPaletteIdx = new Set<number>();
  const paletteLen = AIRCRAFT_COLOR_PALETTE.length;

  sortedAll.forEach((num, idx) => {
    if (!visibleUnique.has(num)) return;
    let colorIdx = idx % paletteLen;
    if (usedPaletteIdx.has(colorIdx) && usedPaletteIdx.size < paletteLen) {
      for (let probe = 0; probe < paletteLen; probe++) {
        if (!usedPaletteIdx.has(probe)) {
          colorIdx = probe;
          break;
        }
      }
    }
    usedPaletteIdx.add(colorIdx);
    map.set(num, AIRCRAFT_COLOR_PALETTE[colorIdx]);
  });

  return map;
}

/**
 * Filters the global aircraft color map for a specific day so an aircraft closed (X)
 * on that day renders in native white even if it remains active on another open day.
 */
export function getAircraftColorMapForDay(
  day: Pick<ScheduleDay, 'hiddenAvionicsAircraft'>,
  globalColorMap?: AircraftColorMap | null
): AircraftColorMap | null {
  if (!globalColorMap || globalColorMap.size === 0) return null;
  const hidden = sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft);
  if (hidden.length === 0) return globalColorMap;
  const hiddenSet = new Set(hidden);
  const filtered: AircraftColorMap = new Map();
  for (const [num, style] of globalColorMap.entries()) {
    if (!hiddenSet.has(num)) {
      filtered.set(num, style);
    }
  }
  return filtered;
}

export interface ColoredSpSegment {
  text: string;
  color: string | null;
  isSeparator?: boolean;
  isReservePrefix?: boolean;
}

export function tokenizeSpDisplayForColors(
  text: string,
  colorMap?: AircraftColorMap | null
): ColoredSpSegment[] {
  const raw = String(text ?? '');
  if (!raw) return [];
  if (!colorMap || colorMap.size === 0) {
    return [{ text: raw, color: null, isSeparator: false, isReservePrefix: false }];
  }

  const segments: ColoredSpSegment[] = [];
  const sepSplitter = /([\s,.;/|+\-():]+)/;
  const parts = raw.split(sepSplitter);

  const pushSeg = (seg: ColoredSpSegment) => {
    if (!seg.text) return;
    const prev = segments[segments.length - 1];
    if (
      prev &&
      prev.color === seg.color &&
      Boolean(prev.isSeparator) === Boolean(seg.isSeparator) &&
      Boolean(prev.isReservePrefix) === Boolean(seg.isReservePrefix)
    ) {
      prev.text += seg.text;
    } else {
      segments.push(seg);
    }
  };

  for (const part of parts) {
    if (!part) continue;
    if (sepSplitter.test(part)) {
      const hasDivider = /[,.;/|+\-():]/.test(part);
      pushSeg({ text: part, color: null, isSeparator: hasDivider, isReservePrefix: false });
      continue;
    }
    if (/^[zZ]$/.test(part)) {
      pushSeg({ text: part, color: null, isSeparator: false, isReservePrefix: true });
      continue;
    }
    const attachedZ = /^([zZ])(\d+)$/.exec(part);
    if (attachedZ) {
      const [, zPrefix, digits] = attachedZ;
      const found = colorMap.get(digits);
      pushSeg({ text: zPrefix, color: null, isSeparator: false, isReservePrefix: true });
      pushSeg({
        text: digits,
        color: found ? found.hex : null,
        isSeparator: false,
        isReservePrefix: false,
      });
      continue;
    }
    if (/^\d+$/.test(part)) {
      const found = colorMap.get(part);
      pushSeg({
        text: part,
        color: found ? found.hex : null,
        isSeparator: false,
        isReservePrefix: false,
      });
      continue;
    }
    pushSeg({ text: part, color: null, isSeparator: false, isReservePrefix: false });
  }

  return segments;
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

export function hasAnyDayAvionicsData(
  day?: Pick<ScheduleDay, 'avionicsShifts' | 'avionicsMaintenance'> | null
): boolean {
  if (!day) return false;
  if (hasAvionicsShiftsContent(day.avionicsShifts)) return true;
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

  for (const spNum of collectScheduledAircraftForDay(day)) {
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
    if (shifts.length > 0 || rows.length > 0) {
      sections.push({ date: day.date, shifts, rows });
    }
  }
  return sections;
}

export function hasAnyVisibleAvionics(days: ScheduleDay[]): boolean {
  return days.some(
    (day) =>
      collectAvionicsShiftsForDay(day).length > 0 || collectAvionicsRowsForDay(day).length > 0
  );
}

