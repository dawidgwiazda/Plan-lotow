import { extractAircraftNumbers } from './aircraftFilter';
import {
  collectScheduledAircraftForDay,
  compareAircraftNumbers,
  sanitizeHiddenMaintenanceAircraft,
} from './maintenance';
import type { AvionicsMaintenanceMap, Flight, ScheduleDay } from './types';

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
  bg: string;
  border: string;
}

/**
 * Curated high-contrast, maximally distinct dark-mode palette for per-aircraft identification
 * in Obsługi Awionika and flight cards.
 * Ordered so consecutive aircraft jump across distant hue families (no neighboring shades).
 * Strictly excludes Amber (#F59E0B) and Red (#EF4444), which remain reserved for manual
 * schedule-change highlights.
 */
export const AIRCRAFT_COLOR_PALETTE: readonly AircraftColorStyle[] = [
  // 1. Emerald Leaf Green (Zielony) — H=142°
  { hex: '#4ADE80', bg: 'rgba(74, 222, 128, 0.16)', border: 'rgba(74, 222, 128, 0.58)' },
  // 2. Electric Cyan (Turkusowy / Cyjan) — H=188°
  { hex: '#22D3EE', bg: 'rgba(34, 211, 238, 0.16)', border: 'rgba(34, 211, 238, 0.58)' },
  // 3. Hot Pink (Różowy) — H=330°
  { hex: '#F472B6', bg: 'rgba(244, 114, 182, 0.16)', border: 'rgba(244, 114, 182, 0.58)' },
  // 4. Lemon Yellow (Żółty cytrynowy) — H=53° (bright cool yellow, distinct from orange-amber #F59E0B)
  { hex: '#FDE047', bg: 'rgba(253, 224, 71, 0.15)', border: 'rgba(253, 224, 71, 0.56)' },
  // 5. Violet Purple (Fioletowy) — H=270°
  { hex: '#C084FC', bg: 'rgba(192, 132, 252, 0.16)', border: 'rgba(192, 132, 252, 0.58)' },
  // 6. Acid Lime (Limonkowy) — H=83°
  { hex: '#A3E635', bg: 'rgba(163, 230, 53, 0.16)', border: 'rgba(163, 230, 53, 0.58)' },
  // 7. Crisp White-Silver (Biało-srebrny) — Neutral
  { hex: '#F8FAFC', bg: 'rgba(248, 250, 252, 0.14)', border: 'rgba(248, 250, 252, 0.54)' },
  // 8. Royal Blue (Niebieski) — H=213°
  { hex: '#60A5FA', bg: 'rgba(96, 165, 250, 0.17)', border: 'rgba(96, 165, 250, 0.60)' },
  // 9. Warm Sand / Tan (Piaskowy / Beżowy) — Earthy warm neutral
  { hex: '#D6BFA0', bg: 'rgba(214, 191, 160, 0.16)', border: 'rgba(214, 191, 160, 0.56)' },
  // 10. Deep Sea Teal (Morski ciemny) — H=173°, high separation from Cyan #22D3EE and Green #4ADE80
  { hex: '#14B8A6', bg: 'rgba(20, 184, 166, 0.18)', border: 'rgba(20, 184, 166, 0.62)' },
  // 11. Pastel Coral-Rose (Łososiowy pastelowy) — H=351°, L=82%
  { hex: '#FDA4AF', bg: 'rgba(253, 164, 175, 0.16)', border: 'rgba(253, 164, 175, 0.56)' },
  // 12. Periwinkle Indigo (Indygo) — H=234°
  { hex: '#818CF8', bg: 'rgba(129, 140, 248, 0.18)', border: 'rgba(129, 140, 248, 0.60)' },
] as const;

export type AircraftColorMap = Map<string, AircraftColorStyle>;

/**
 * Builds a deterministic, collision-free (up to 10 aircraft) mapping from aircraft number
 * to a distinct color across all open days so the same aircraft always shares the exact
 * same color between flight plan cards and Obsługi Awionika.
 */
export function buildAircraftColorMap(days: ReadonlyArray<Pick<ScheduleDay, 'flights' | 'avionicsMaintenance'>>): AircraftColorMap {
  const unique = new Set<string>();
  for (const day of days) {
    for (const num of collectScheduledAircraftForDay(day)) {
      unique.add(num);
    }
    if (day.avionicsMaintenance && typeof day.avionicsMaintenance === 'object') {
      for (const rawKey of Object.keys(day.avionicsMaintenance)) {
        const cleaned = rawKey.trim().replace(/^z\s*/i, '').trim();
        if (cleaned) unique.add(cleaned);
      }
    }
  }
  const sorted = Array.from(unique).sort(compareAircraftNumbers);
  const map: AircraftColorMap = new Map();
  sorted.forEach((num, idx) => {
    map.set(num, AIRCRAFT_COLOR_PALETTE[idx % AIRCRAFT_COLOR_PALETTE.length]);
  });
  return map;
}

export function getPrimaryAircraftColor(
  flight: Pick<Flight, 'sp' | 'reserveSp'>,
  colorMap?: AircraftColorMap | null
): AircraftColorStyle | null {
  if (!colorMap || colorMap.size === 0) return null;
  const primaryNums = extractAircraftNumbers(flight.sp);
  if (primaryNums.length > 0) {
    const found = colorMap.get(primaryNums[0]);
    if (found) return found;
  }
  const reserveNums = extractAircraftNumbers(flight.reserveSp);
  if (reserveNums.length > 0) {
    const found = colorMap.get(reserveNums[0]);
    if (found) return found;
  }
  return null;
}

export function getReserveAircraftColor(
  flight: Pick<Flight, 'reserveSp'>,
  colorMap?: AircraftColorMap | null
): AircraftColorStyle | null {
  if (!colorMap || colorMap.size === 0) return null;
  const reserveNums = extractAircraftNumbers(flight.reserveSp);
  if (reserveNums.length > 0) {
    return colorMap.get(reserveNums[0]) ?? null;
  }
  return null;
}

export interface ColoredSpSegment {
  text: string;
  color: string | null;
  isSeparator?: boolean;
}

/**
 * Splits any SP header string (single aircraft, primary + reserve, or multi-aircraft formation
 * like "012, 015, 020 / Z 027, 014", "012.015", "Z0218") into styled segments so that ONLY
 * each aircraft's digits receive its assigned color from `colorMap`, while separators
 * ("/", ",", ".", "+") and the "Z" reserve prefix remain uncolored.
 */
export function tokenizeSpDisplayForColors(
  text: string,
  colorMap?: AircraftColorMap | null
): ColoredSpSegment[] {
  const raw = String(text ?? '');
  if (!raw) return [];
  if (!colorMap || colorMap.size === 0) {
    return [{ text: raw, color: null, isSeparator: false }];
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
      Boolean(prev.isSeparator) === Boolean(seg.isSeparator)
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
      pushSeg({ text: part, color: null, isSeparator: hasDivider });
      continue;
    }
    const attachedZ = /^([zZ])(\d+)$/.exec(part);
    if (attachedZ) {
      const [, zPrefix, digits] = attachedZ;
      const found = colorMap.get(digits);
      pushSeg({ text: zPrefix, color: null, isSeparator: false });
      pushSeg({ text: digits, color: found ? found.hex : null, isSeparator: false });
      continue;
    }
    if (/^\d+$/.test(part)) {
      const found = colorMap.get(part);
      pushSeg({ text: part, color: found ? found.hex : null, isSeparator: false });
      continue;
    }
    pushSeg({ text: part, color: null, isSeparator: false });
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

/**
 * Clones avionics shift slots for live editing, preserving trailing empty slots and
 * in-progress whitespace so typing never jumps.
 */
export function cloneAvionicsShifts(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_AVIONICS_SHIFT_COUNT).map((item) => String(item ?? ''));
}

export function hasAvionicsShiftsContent(shifts?: string[] | null): boolean {
  if (!Array.isArray(shifts)) return false;
  return shifts.some((item) => String(item ?? '').trim().length > 0);
}

/**
 * Checks whether a single shift input contains ANY character (even 1 letter, digit, or symbol)
 * to gate destructive removal behind a confirmation modal.
 */
export function hasAvionicsShiftSlotRawContent(value?: string | null): boolean {
  return String(value ?? '').length > 0;
}

/**
 * Resolves the editable shift list for UI rendering:
 * - If undefined (fresh day), initializes with DEFAULT_AVIONICS_SHIFT_COUNT (2 rows: I and II).
 * - Always guarantees at least 1 row (I).
 */
export function getEditableAvionicsShifts(raw?: string[] | null): string[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return Array.from({ length: DEFAULT_AVIONICS_SHIFT_COUNT }, () => '');
  }
  return raw.slice(0, MAX_AVIONICS_SHIFT_COUNT).map((v) => String(v ?? ''));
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
}

export interface AvionicsAircraftRenderItem {
  spPrefix: string;
  text: string;
}

export interface AvionicsDaySection {
  date: string;
  shifts: AvionicsShiftRenderItem[];
  rows: AvionicsAircraftRenderItem[];
}

export function collectAvionicsShiftsForDay(
  day: Pick<ScheduleDay, 'avionicsShifts'>
): AvionicsShiftRenderItem[] {
  if (!Array.isArray(day.avionicsShifts)) return [];
  const items: AvionicsShiftRenderItem[] = [];
  day.avionicsShifts.forEach((raw, idx) => {
    const names = String(raw ?? '').trim();
    if (!names) return;
    items.push({
      shiftIndex: idx + 1,
      roman: toAvionicsShiftRoman(idx + 1),
      names,
    });
  });
  return items;
}

export function collectAvionicsRowsForDay(day: ScheduleDay): AvionicsAircraftRenderItem[] {
  const rows: AvionicsAircraftRenderItem[] = [];
  const map = day.avionicsMaintenance || {};
  const hiddenSet = new Set(sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft));

  for (const spNum of collectScheduledAircraftForDay(day)) {
    if (hiddenSet.has(spNum)) continue;
    const text = String(map[spNum] ?? '').trim();
    if (!text) continue;
    rows.push({ spPrefix: spNum, text });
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
