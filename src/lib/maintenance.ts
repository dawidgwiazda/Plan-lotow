import {
  C295_AIRCRAFT_NUMBERS,
  M28_AIRCRAFT_NUMBERS,
  extractAircraftNumbers,
} from './aircraftFilter';
import type {
  AircraftMaintenanceEntry,
  AircraftMaintenanceMap,
  DayMaintenanceShifts,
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
  highlightColor: HighlightColor;
}

export interface MaintenanceDaySection {
  date: string;
  rows: MaintenanceRowItem[];
  shifts: MaintenanceShiftItem[];
  heart?: string;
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
  return false;
}

export function hasDayMaintenanceShiftsContent(
  shifts?: DayMaintenanceShifts | null
): boolean {
  if (!shifts || typeof shifts !== 'object') return false;
  for (const spec of MAINTENANCE_SHIFT_SPECS) {
    if (normalizeServiceField(shifts[spec.namesField]).length > 0) return true;
    if (normalizeServiceField(shifts[spec.timeField]).length > 0) return true;
  }
  return false;
}

export function hasMaintenanceShiftSlotContent(
  shifts: DayMaintenanceShifts | null | undefined,
  shiftNumber: MaintenanceShiftNumber
): boolean {
  if (!shifts || typeof shifts !== 'object') return false;
  const spec = MAINTENANCE_SHIFT_SPECS.find((s) => s.shiftNumber === shiftNumber);
  if (!spec) return false;
  return (
    normalizeServiceField(shifts[spec.namesField]).length > 0 ||
    normalizeServiceField(shifts[spec.timeField]).length > 0
  );
}

/**
 * Returns the minimum number of moon-shift rows (1..3 corresponding to II, II–III, II–IV)
 * that must be displayed for a day so no saved shift data is hidden.
 */
export function getRequiredDayShiftRowCount(shifts?: DayMaintenanceShifts | null): 1 | 2 | 3 {
  if (!shifts || typeof shifts !== 'object') return 1;
  if (
    normalizeServiceField(shifts.shift4).length > 0 ||
    normalizeServiceField(shifts.shift4Time).length > 0
  ) {
    return 3;
  }
  if (
    normalizeServiceField(shifts.shift3).length > 0 ||
    normalizeServiceField(shifts.shift3Time).length > 0
  ) {
    return 2;
  }
  return 1;
}

/**
 * Removes an extra shift slot (III or IV) from a day's combined shifts.
 * If Shift III is removed, any Shift IV data promotes to Shift III so numbering stays sequential.
 */
export function removeDayMaintenanceShiftSlot(
  shifts: DayMaintenanceShifts | undefined,
  shiftNumber: 3 | 4
): DayMaintenanceShifts {
  if (!shifts) return {};
  const next: DayMaintenanceShifts = {};
  const shift2 = String(shifts.shift2 ?? '');
  const shift2Time = String(shifts.shift2Time ?? '');
  if (shift2) next.shift2 = shift2;
  if (shift2Time) next.shift2Time = shift2Time;

  if (shiftNumber === 3) {
    const promotedNames = String(shifts.shift4 ?? '');
    const promotedTime = String(shifts.shift4Time ?? '');
    if (promotedNames) next.shift3 = promotedNames;
    if (promotedTime) next.shift3Time = promotedTime;
  } else {
    const shift3 = String(shifts.shift3 ?? '');
    const shift3Time = String(shifts.shift3Time ?? '');
    if (shift3) next.shift3 = shift3;
    if (shift3Time) next.shift3Time = shift3Time;
  }

  return next;
}

export function sanitizeDayMaintenanceShifts(raw: unknown): DayMaintenanceShifts {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const result: DayMaintenanceShifts = {};
  for (const spec of MAINTENANCE_SHIFT_SPECS) {
    const names = normalizeServiceField(obj[spec.namesField]);
    const time = normalizeServiceField(obj[spec.timeField]);
    if (names) result[spec.namesField] = names;
    if (time) result[spec.timeField] = time;
  }
  return result;
}

export function cloneDayMaintenanceShifts(raw?: DayMaintenanceShifts): DayMaintenanceShifts {
  if (!raw || typeof raw !== 'object') return {};
  const result: DayMaintenanceShifts = {};
  for (const spec of MAINTENANCE_SHIFT_SPECS) {
    const names = String(raw[spec.namesField] ?? '');
    const time = String(raw[spec.timeField] ?? '');
    if (names) result[spec.namesField] = names;
    if (time) result[spec.timeField] = time;
  }
  return result;
}

/**
 * Seamlessly migrates any legacy per-aircraft shift fields (shift2..shift4) into
 * day-wide combined shifts when loading older persisted storage without `maintenanceShifts`.
 */
export function extractLegacyShiftsFromAircraftMaintenance(raw: unknown): DayMaintenanceShifts {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: DayMaintenanceShifts = {};
  const namesByShift: Record<MaintenanceShiftNumber, string[]> = { 2: [], 3: [], 4: [] };

  const sortedKeys = Object.keys(raw as Record<string, unknown>).sort(compareAircraftNumbers);
  for (const key of sortedKeys) {
    const val = (raw as Record<string, unknown>)[key];
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const entry = val as Record<string, unknown>;
    for (const spec of MAINTENANCE_SHIFT_SPECS) {
      const names = normalizeServiceField(entry[spec.namesField]);
      const time = normalizeServiceField(entry[spec.timeField]);
      if (names && !namesByShift[spec.shiftNumber].includes(names)) {
        namesByShift[spec.shiftNumber].push(names);
      }
      if (time && !result[spec.timeField]) {
        result[spec.timeField] = time;
      }
    }
  }

  for (const spec of MAINTENANCE_SHIFT_SPECS) {
    if (namesByShift[spec.shiftNumber].length > 0) {
      result[spec.namesField] = namesByShift[spec.shiftNumber].join(', ');
    }
  }

  return result;
}

export function resolveDayMaintenanceShifts(
  rawShifts: unknown,
  rawLegacyAircraftMaintenance?: unknown
): DayMaintenanceShifts {
  if (rawShifts !== undefined && rawShifts !== null) {
    return sanitizeDayMaintenanceShifts(rawShifts);
  }
  return extractLegacyShiftsFromAircraftMaintenance(rawLegacyAircraftMaintenance);
}

export function mergeDayMaintenanceShifts(
  existing?: DayMaintenanceShifts,
  incoming?: DayMaintenanceShifts
): DayMaintenanceShifts {
  const a = sanitizeDayMaintenanceShifts(existing);
  const b = sanitizeDayMaintenanceShifts(incoming);
  const result: DayMaintenanceShifts = { ...a };
  for (const spec of MAINTENANCE_SHIFT_SPECS) {
    const incomingNames = b[spec.namesField];
    const incomingTime = b[spec.timeField];
    if (incomingNames) {
      result[spec.namesField] = incomingNames;
    }
    if (incomingTime) {
      result[spec.timeField] = incomingTime;
    }
  }
  return result;
}

export function sanitizeMaintenanceNotes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? '').trim())
    .filter((item) => item.length > 0);
}

export function sanitizeMaintenanceHeart(raw: unknown): string {
  return normalizeServiceField(raw);
}

export function hasMaintenanceHeartContent(raw?: string | null): boolean {
  return sanitizeMaintenanceHeart(raw).length > 0;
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
    if (!hasAircraftMaintenanceContent(cloned)) continue;
    result[key] = cloned;
  }
  return result;
}

export function hasAnyDayMaintenanceData(
  day?: Pick<
    ScheduleDay,
    'aircraftMaintenance' | 'maintenanceShifts' | 'maintenanceHeart' | 'maintenanceNotes'
  > | null
): boolean {
  if (!day) return false;
  if (sanitizeMaintenanceNotes(day.maintenanceNotes).length > 0) return true;
  if (hasDayMaintenanceShiftsContent(sanitizeDayMaintenanceShifts(day.maintenanceShifts))) {
    return true;
  }
  if (hasMaintenanceHeartContent(day.maintenanceHeart)) {
    return true;
  }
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
  let nextTargetColors = flight.highlightTargetColors;
  if (nextTargetColors && 'service' in nextTargetColors) {
    const copy = { ...nextTargetColors };
    delete copy.service;
    nextTargetColors = Object.keys(copy).length > 0 ? copy : undefined;
  }
  const anyTargetStillActive =
    Object.values(nextTargets).some(Boolean) ||
    Boolean(nextTargetColors && Object.values(nextTargetColors).some(Boolean));
  return {
    hadService,
    flight: {
      ...flight,
      preFlightService: '',
      postFlightService: '',
      highlightTargets: nextTargets,
      ...(nextTargetColors ? { highlightTargetColors: nextTargetColors } : { highlightTargetColors: undefined }),
      highlightColor: anyTargetStillActive ? flight.highlightColor : '',
    },
  };
}

/**
 * Collects day-wide combined shifts (II, III, IV) independent of flights/aircraft numbers.
 * Shifts appear only once surnames are filled (time-only entries are preserved in storage
 * but omitted from rendered output until names are entered).
 */
export function collectMaintenanceShiftsForDay(
  day: Pick<ScheduleDay, 'maintenanceShifts'>
): MaintenanceShiftItem[] {
  const source = day.maintenanceShifts;
  if (!source || typeof source !== 'object') return [];
  const shifts: MaintenanceShiftItem[] = [];
  for (const spec of MAINTENANCE_SHIFT_SPECS) {
    const names = normalizeServiceField(source[spec.namesField]);
    if (!names) continue;
    const time = normalizeServiceField(source[spec.timeField]);
    const item: MaintenanceShiftItem = {
      shiftNumber: spec.shiftNumber,
      roman: spec.roman,
      names,
    };
    if (time) item.time = time;
    shifts.push(item);
  }
  return shifts;
}

/**
 * Collects per-aircraft PRE/POST rows and day-scoped manual notes from the bottom Obsługi panel:
 * 1) Scheduled aircraft (unique, without "Z", sorted C295 asc -> M28 asc) with PRE and/or POST filled.
 * 2) Followed by day-scoped extra manual notes.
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
    if (!value) continue;
    rows.push({
      kind: 'flight',
      spPrefix: spNum,
      text: value,
      highlightColor: '',
    });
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
 * Days with no filled aircraft PRE/POST, no manual notes, no combined shifts, and no heart entry are omitted.
 */
export function collectMaintenanceSections(days: ScheduleDay[]): MaintenanceDaySection[] {
  const sections: MaintenanceDaySection[] = [];
  for (const day of days) {
    const rows = collectMaintenanceRowsForDay(day);
    const shifts = collectMaintenanceShiftsForDay(day);
    const heart = sanitizeMaintenanceHeart(day.maintenanceHeart);
    if (rows.length > 0 || shifts.length > 0 || heart.length > 0) {
      const section: MaintenanceDaySection = { date: day.date, rows, shifts };
      if (heart) section.heart = heart;
      sections.push(section);
    }
  }
  return sections;
}

export function hasAnyVisibleMaintenance(days: ScheduleDay[]): boolean {
  return days.some(
    (day) =>
      collectMaintenanceRowsForDay(day).length > 0 ||
      collectMaintenanceShiftsForDay(day).length > 0 ||
      hasMaintenanceHeartContent(day.maintenanceHeart)
  );
}
