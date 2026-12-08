import {
  C295_AIRCRAFT_NUMBERS,
  M28_AIRCRAFT_NUMBERS,
  extractAircraftNumbers,
} from './aircraftFilter';
import type {
  AircraftMaintenanceEntry,
  AircraftMaintenanceMap,
  Flight,
  HighlightColor,
  MaintenanceShiftNumber,
  MaintenanceShiftRoman,
  ScheduleDay,
} from './types';

export interface MaintenanceShiftSpec {
  shiftNumber: MaintenanceShiftNumber;
  roman: MaintenanceShiftRoman;
  namesField: 'shift2' | 'shift3' | 'shift4';
  timeField: 'shift2Time' | 'shift3Time' | 'shift4Time';
}

export const MAINTENANCE_SHIFT_SPECS: readonly MaintenanceShiftSpec[] = [
  { shiftNumber: 2, roman: 'II', namesField: 'shift2', timeField: 'shift2Time' },
  { shiftNumber: 3, roman: 'III', namesField: 'shift3', timeField: 'shift3Time' },
  { shiftNumber: 4, roman: 'IV', namesField: 'shift4', timeField: 'shift4Time' },
] as const;

export interface MaintenanceShiftItem {
  shiftNumber: MaintenanceShiftNumber;
  roman: MaintenanceShiftRoman;
  names: string;
  time?: string;
}

export interface MaintenanceRowItem {
  kind: 'flight' | 'note';
  spPrefix?: string;
  text: string;
  shifts?: MaintenanceShiftItem[];
  highlightColor: HighlightColor;
}

export interface MaintenanceDaySection {
  date: string;
  rows: MaintenanceRowItem[];
}

export function normalizeServiceField(val: unknown): string {
  return String(val ?? '').trim();
}

export function hasAircraftMaintenanceContent(
  entry?: AircraftMaintenanceEntry | null
): boolean {
  if (!entry || typeof entry !== 'object') return false;
  if (normalizeServiceField(entry.pre).length > 0) return true;
  if (normalizeServiceField(entry.post).length > 0) return true;
  for (const spec of MAINTENANCE_SHIFT_SPECS) {
    if (normalizeServiceField(entry[spec.namesField]).length > 0) return true;
    if (normalizeServiceField(entry[spec.timeField]).length > 0) return true;
  }
  return false;
}

/**
 * Returns the minimum number of moon-shift rows (1..3 corresponding to II, II–III, II–IV)
 * that must be displayed for an aircraft so no saved shift data is hidden.
 */
export function getRequiredShiftRowCount(entry?: AircraftMaintenanceEntry | null): 1 | 2 | 3 {
  if (!entry || typeof entry !== 'object') return 1;
  if (
    normalizeServiceField(entry.shift4).length > 0 ||
    normalizeServiceField(entry.shift4Time).length > 0
  ) {
    return 3;
  }
  if (
    normalizeServiceField(entry.shift3).length > 0 ||
    normalizeServiceField(entry.shift3Time).length > 0
  ) {
    return 2;
  }
  return 1;
}

/**
 * Removes an extra shift slot (III or IV) from an aircraft maintenance entry.
 * If Shift III is removed, any Shift IV data shifts up to Shift III so numbering stays sequential.
 * Returns undefined when the resulting entry has no remaining content.
 */
export function removeMaintenanceShiftSlot(
  entry: AircraftMaintenanceEntry | undefined,
  shiftNumber: 3 | 4
): AircraftMaintenanceEntry | undefined {
  if (!entry) return undefined;
  const next: AircraftMaintenanceEntry = {
    pre: String(entry.pre ?? ''),
    post: String(entry.post ?? ''),
  };
  const shift2 = String(entry.shift2 ?? '');
  const shift2Time = String(entry.shift2Time ?? '');
  if (shift2) next.shift2 = shift2;
  if (shift2Time) next.shift2Time = shift2Time;

  if (shiftNumber === 3) {
    const promotedNames = String(entry.shift4 ?? '');
    const promotedTime = String(entry.shift4Time ?? '');
    if (promotedNames) next.shift3 = promotedNames;
    if (promotedTime) next.shift3Time = promotedTime;
  } else {
    const shift3 = String(entry.shift3 ?? '');
    const shift3Time = String(entry.shift3Time ?? '');
    if (shift3) next.shift3 = shift3;
    if (shift3Time) next.shift3Time = shift3Time;
  }

  return hasAircraftMaintenanceContent(next) ? next : undefined;
}

export function sanitizeMaintenanceNotes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? '').trim())
    .filter((item) => item.length > 0);
}

export function sanitizeHiddenMaintenanceAircraft(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    const cleaned = String(item ?? '')
      .trim()
      .replace(/^z\s*/i, '')
      .trim();
    if (cleaned) {
      unique.add(cleaned);
    }
  }
  return Array.from(unique).sort(compareAircraftNumbers);
}

export function sanitizeAircraftMaintenance(raw: unknown): AircraftMaintenanceMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: AircraftMaintenanceMap = {};
  for (const [rawKey, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    const cleanedKey = String(rawKey ?? '')
      .trim()
      .replace(/^z\s*/i, '')
      .trim();
    if (!cleanedKey || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) {
      continue;
    }
    const entry = rawVal as Record<string, unknown>;
    const normalized: AircraftMaintenanceEntry = {
      pre: normalizeServiceField(entry.pre),
      post: normalizeServiceField(entry.post),
    };
    for (const spec of MAINTENANCE_SHIFT_SPECS) {
      const names = normalizeServiceField(entry[spec.namesField]);
      const time = normalizeServiceField(entry[spec.timeField]);
      if (names) normalized[spec.namesField] = names;
      if (time) normalized[spec.timeField] = time;
    }
    if (!hasAircraftMaintenanceContent(normalized)) continue;
    result[cleanedKey] = normalized;
  }
  return result;
}

export function cloneAircraftMaintenance(raw?: AircraftMaintenanceMap): AircraftMaintenanceMap {
  if (!raw || typeof raw !== 'object') return {};
  const result: AircraftMaintenanceMap = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!val || typeof val !== 'object') continue;
    const cloned: AircraftMaintenanceEntry = {
      pre: String(val.pre ?? ''),
      post: String(val.post ?? ''),
    };
    for (const spec of MAINTENANCE_SHIFT_SPECS) {
      const names = String(val[spec.namesField] ?? '');
      const time = String(val[spec.timeField] ?? '');
      if (names) cloned[spec.namesField] = names;
      if (time) cloned[spec.timeField] = time;
    }
    if (!hasAircraftMaintenanceContent(cloned)) continue;
    result[key] = cloned;
  }
  return result;
}

export function hasAnyDayMaintenanceData(
  day?: Pick<ScheduleDay, 'aircraftMaintenance' | 'maintenanceNotes'> | null
): boolean {
  if (!day) return false;
  if (sanitizeMaintenanceNotes(day.maintenanceNotes).length > 0) return true;
  return Object.keys(sanitizeAircraftMaintenance(day.aircraftMaintenance)).length > 0;
}

/**
 * Comparator ordering aircraft numbers from lowest to highest:
 * 1) C295 fleet (011–018, 020–027) ascending
 * 2) M28 fleet (0218–0225) ascending
 * 3) Any other custom aircraft numbers ascending
 */
export function compareAircraftNumbers(a: string, b: string): number {
  const rank = (num: string): number => {
    if (C295_AIRCRAFT_NUMBERS.has(num)) return 0;
    if (M28_AIRCRAFT_NUMBERS.has(num)) return 1;
    return 2;
  };
  const rA = rank(a);
  const rB = rank(b);
  if (rA !== rB) return rA - rB;

  const nA = Number(a);
  const nB = Number(b);
  if (Number.isFinite(nA) && Number.isFinite(nB) && nA !== nB) {
    return nA - nB;
  }
  return a.localeCompare(b, 'pl');
}

/**
 * Extracts all unique scheduled aircraft numbers (primary + reserve, without any "Z" prefix)
 * from a day's flights, sorted lowest-to-highest with C295 first and M28 second.
 */
export function collectScheduledAircraftForDay(day: Pick<ScheduleDay, 'flights'>): string[] {
  const unique = new Set<string>();
  for (const flight of day.flights || []) {
    for (const num of extractAircraftNumbers(flight.sp)) {
      unique.add(num);
    }
    for (const num of extractAircraftNumbers(flight.reserveSp)) {
      unique.add(num);
    }
  }
  return Array.from(unique).sort(compareAircraftNumbers);
}

export function hasFlightService(
  flight: Pick<Flight, 'preFlightService' | 'postFlightService'>
): boolean {
  return (
    normalizeServiceField(flight.preFlightService).length > 0 ||
    normalizeServiceField(flight.postFlightService).length > 0
  );
}

/**
 * Formats an aircraft's pre-flight and post-flight technicians cleanly:
 * - Both filled: "PRE: Grabarczyk / POST: Krygier"
 * - Only pre-flight: "PRE: Grabarczyk"
 * - Only post-flight: "POST: Krygier"
 * - Both empty: ""
 */
export function formatFlightServiceValue(pre?: string, post?: string): string {
  const preClean = normalizeServiceField(pre);
  const postClean = normalizeServiceField(post);
  if (preClean && postClean) {
    return `PRE: ${preClean} / POST: ${postClean}`;
  }
  if (preClean) {
    return `PRE: ${preClean}`;
  }
  if (postClean) {
    return `POST: ${postClean}`;
  }
  return '';
}

/**
 * Returns a copy of the flight with legacy per-flight maintenance fields cleared.
 */
export function stripFlightService(flight: Flight): { flight: Flight; hadService: boolean } {
  const hadService = hasFlightService(flight);
  const nextTargets = {
    ...flight.highlightTargets,
    service: false,
  };
  const anyTargetStillActive = Object.values(nextTargets).some(Boolean);
  return {
    hadService,
    flight: {
      ...flight,
      preFlightService: '',
      postFlightService: '',
      highlightTargets: nextTargets,
      highlightColor: anyTargetStillActive ? flight.highlightColor : '',
    },
  };
}

/**
 * Collects all maintenance rows for a single day from the bottom Obsługi panel only
 * (never pulling legacy per-flight service fields):
 * 1) Scheduled aircraft (unique, without "Z", sorted C295 asc -> M28 asc) that have PRE/POST and/or Shift II–IV names filled.
 * 2) Followed by day-scoped extra manual notes (e.g. "Servicing 027", "2 zmiana: Perełka, Łach").
 */
export function collectMaintenanceRowsForDay(day: ScheduleDay): MaintenanceRowItem[] {
  const rows: MaintenanceRowItem[] = [];
  const maintMap: Record<string, AircraftMaintenanceEntry | undefined> =
    day.aircraftMaintenance || {};
  const hiddenSet = new Set(sanitizeHiddenMaintenanceAircraft(day.hiddenMaintenanceAircraft));

  for (const spNum of collectScheduledAircraftForDay(day)) {
    if (hiddenSet.has(spNum)) continue;
    const entry = maintMap[spNum];
    if (!entry) continue;
    const value = formatFlightServiceValue(entry.pre, entry.post);
    const shifts: MaintenanceShiftItem[] = [];
    for (const spec of MAINTENANCE_SHIFT_SPECS) {
      const names = normalizeServiceField(entry[spec.namesField]);
      if (!names) continue;
      const time = normalizeServiceField(entry[spec.timeField]);
      const item: MaintenanceShiftItem = {
        shiftNumber: spec.shiftNumber,
        roman: spec.roman,
        names,
      };
      if (time) item.time = time;
      shifts.push(item);
    }
    if (!value && shifts.length === 0) continue;
    const row: MaintenanceRowItem = {
      kind: 'flight',
      spPrefix: spNum,
      text: value,
      highlightColor: '',
    };
    if (shifts.length > 0) {
      row.shifts = shifts;
    }
    rows.push(row);
  }

  for (const note of sanitizeMaintenanceNotes(day.maintenanceNotes)) {
    rows.push({
      kind: 'note',
      text: note,
      highlightColor: '',
    });
  }

  return rows;
}

/**
 * Aggregates maintenance sections across all open days on the schedule.
 * Days with no filled aircraft maintenance and no extra maintenance notes are omitted.
 */
export function collectMaintenanceSections(days: ScheduleDay[]): MaintenanceDaySection[] {
  const sections: MaintenanceDaySection[] = [];
  for (const day of days) {
    const rows = collectMaintenanceRowsForDay(day);
    if (rows.length > 0) {
      sections.push({ date: day.date, rows });
    }
  }
  return sections;
}

export function hasAnyVisibleMaintenance(days: ScheduleDay[]): boolean {
  return days.some((day) => collectMaintenanceRowsForDay(day).length > 0);
}
