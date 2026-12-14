import {
  cloneAvionicsAircraftColors,
  cloneAvionicsMaintenance,
  cloneAvionicsShiftColors,
  cloneAvionicsShifts,
  hasAnyDayAvionicsData,
  hasAvionicsShiftsContent,
  sanitizeAvionicsAircraftColors,
  sanitizeAvionicsHeart,
  sanitizeAvionicsMaintenance,
  sanitizeAvionicsShiftColors,
  sanitizeAvionicsShifts,
  sanitizeExtraAvionicsAircraft,
  sanitizeHiddenAvionicsAircraft,
} from './avionics';
import {
  collectActiveHighlightColors,
  sanitizeFlightInfoSections,
  sanitizeHighlightColor,
  sanitizeHighlightTargetColors,
} from './highlightColors';
import {
  cloneAircraftMaintenance,
  cloneDayMaintenanceShifts,
  collectScheduledAircraftForDay,
  hasAnyDayMaintenanceData,
  hasDayMaintenanceShiftsContent,
  mergeDayMaintenanceShifts,
  normalizeServiceField,
  resolveDayMaintenanceShifts,
  sanitizeAircraftMaintenance,
  sanitizeDayMaintenanceShifts,
  sanitizeHiddenMaintenanceAircraft,
  sanitizeMaintenanceHeart,
  sanitizeMaintenanceNotes,
  stripFlightService,
} from './maintenance';
import {
  BASE_ACCENT_COLOR,
  DAY_ACCENT_PALETTE,
  PL_DAYS,
  PL_MONTHS_GEN,
  type ArchiveEntry,
  type ArchiveMap,
  type AvionicsAircraftColorsMap,
  type AvionicsMaintenanceMap,
  type Flight,
  type HighlightColor,
  type HighlightTargets,
  type ScheduleDay,
  type ScheduleState,
} from './types';

export { sanitizeHighlightColor };

export function emptyHighlightTargets(defaults: Partial<HighlightTargets> = {}): HighlightTargets {
  return {
    card: Boolean(defaults.card),
    sp: Boolean(defaults.sp),
    reserveSp: Boolean(defaults.reserveSp),
    time: Boolean(defaults.time),
    route: Boolean(defaults.route),
    crew: Boolean(defaults.crew),
    task: Boolean(defaults.task),
    service: Boolean(defaults.service),
  };
}

export function hasActiveHighlights(
  flight: Pick<Flight, 'highlightColor' | 'highlightTargets'> &
    Partial<Pick<Flight, 'task' | 'infoSections' | 'highlightTargetColors'>>,
  multiColorEnabled = false
): boolean {
  return (
    collectActiveHighlightColors(
      {
        task: flight.task ?? '',
        infoSections: flight.infoSections,
        highlightColor: flight.highlightColor,
        highlightTargets: flight.highlightTargets,
        highlightTargetColors: flight.highlightTargetColors,
      },
      multiColorEnabled
    ).length > 0
  );
}

export function getAutoDayColor(dayIndex: number, totalDays: number): string {
  return totalDays <= 1
    ? BASE_ACCENT_COLOR
    : DAY_ACCENT_PALETTE[dayIndex % DAY_ACCENT_PALETTE.length];
}

export function pluralizeFlights(n: number): string {
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (abs === 1) return '1 lot';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} loty`;
  return `${n} lotów`;
}

export function pluralizeDays(n: number): string {
  return Math.abs(n) === 1 ? '1 dzień' : `${n} dni`;
}

export function isValidIsoDate(isoStr: unknown): isoStr is string {
  if (typeof isoStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return false;
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseIsoDate(isoStr?: string | null): Date {
  if (!isValidIsoDate(isoStr)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  const [y, m, d] = isoStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toIsoDate(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDayHeaderLabel(isoStr: string): string {
  const d = parseIsoDate(isoStr);
  return `${PL_DAYS[d.getDay()]}, ${d.getDate()} ${PL_MONTHS_GEN[d.getMonth()]}`;
}

export function formatDayHeaderFull(isoStr: string): string {
  const d = parseIsoDate(isoStr);
  return `${PL_DAYS[d.getDay()]}, ${d.getDate()} ${PL_MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;
}

export function cleanBackupSp(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/^[zZ]\s+/, '')
    .trim();
}

export function formatSpDisplay(sp: string, reserveSp?: string): string {
  const main = (sp || '').trim() || '---';
  const cleanRes = cleanBackupSp(reserveSp);
  return cleanRes ? `${main} / Z ${cleanRes}` : main;
}

export type FlightTimeMode = 'empty' | 'both' | 'startOnly' | 'endOnly';

export function getFlightTimeMode(f: Pick<Flight, 'startTime' | 'endTime'>): FlightTimeMode {
  const s = (f.startTime || '').trim();
  const e = (f.endTime || '').trim();
  if (!s && !e) return 'empty';
  if (s && e) return 'both';
  return s ? 'startOnly' : 'endOnly';
}

export function formatFlightTimeDisplay(f: Pick<Flight, 'startTime' | 'endTime'>): string {
  const s = (f.startTime || '').trim();
  const e = (f.endTime || '').trim();
  if (!s && !e) return '--:--';
  return s && e ? `${s} – ${e}` : s || e;
}

/**
 * Displays ONLY the route (never mixes task/info into route).
 */
export function formatFlightRouteOnly(f: Pick<Flight, 'route'>): string {
  const r = (f.route || '').trim();
  return r || '—';
}

export function formatFlightTaskOnly(f: Pick<Flight, 'task'>): string {
  return (f.task || '').trim();
}

export function formatFlightSummaryCompact(f: Pick<Flight, 'route' | 'task'>): string {
  const r = (f.route || '').trim();
  const t = (f.task || '').trim();
  if (r && t) return `${r} • ${t}`;
  return r || t || '—';
}

export function computeScheduleSubtitle(days: ScheduleDay[]): string {
  if (!days || days.length === 0) return '';
  const first = parseIsoDate(days[0].date);
  if (days.length === 1) {
    return `${PL_DAYS[first.getDay()]}, ${first.getDate()} ${PL_MONTHS_GEN[first.getMonth()]} ${first.getFullYear()}`;
  }
  const last = parseIsoDate(days[days.length - 1].date);
  const dayNames = `${PL_DAYS[first.getDay()]} – ${PL_DAYS[last.getDay()]}`;
  if (first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear()) {
    return `${dayNames}, ${first.getDate()}–${last.getDate()} ${PL_MONTHS_GEN[first.getMonth()]} ${first.getFullYear()}`;
  }
  if (first.getFullYear() === last.getFullYear()) {
    return `${dayNames}, ${first.getDate()} ${PL_MONTHS_GEN[first.getMonth()]} – ${last.getDate()} ${PL_MONTHS_GEN[last.getMonth()]} ${last.getFullYear()}`;
  }
  return `${dayNames}, ${first.getDate()} ${PL_MONTHS_GEN[first.getMonth()]} ${first.getFullYear()} – ${last.getDate()} ${PL_MONTHS_GEN[last.getMonth()]} ${last.getFullYear()}`;
}

export function formatDatesListHuman(isoDates: string[]): string {
  if (!isoDates || isoDates.length === 0) return 'Brak wybranego dnia';
  return isoDates.length === 1
    ? formatDayHeaderFull(isoDates[0])
    : isoDates.map(formatDayHeaderLabel).join(' • ');
}

let uniqueIdCounter = 0;

export function createUniqueId(prefix: string): string {
  uniqueIdCounter += 1;
  return `${prefix}_${Date.now()}_${uniqueIdCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function cloneFlights(flights?: Flight[]): Flight[] {
  if (!Array.isArray(flights)) return [];
  return flights
    .filter((f): f is Flight => Boolean(f && typeof f === 'object'))
    .map((f) => {
      const infoSections = sanitizeFlightInfoSections(f.infoSections);
      const targetColors = sanitizeHighlightTargetColors(f.highlightTargetColors);
      const baseTask =
        typeof f.task === 'string' && f.task.trim()
          ? f.task
          : infoSections.length > 0
            ? infoSections.map((s) => s.text).join('\n')
            : String(f.task ?? '');
      return {
        id: typeof f.id === 'string' && f.id.trim() ? f.id : createUniqueId('fl'),
        sp: typeof f.sp === 'string' ? f.sp : String(f.sp ?? '---'),
        reserveSp: cleanBackupSp(f.reserveSp),
        startTime: typeof f.startTime === 'string' ? f.startTime : String(f.startTime ?? ''),
        endTime: typeof f.endTime === 'string' ? f.endTime : String(f.endTime ?? ''),
        route: typeof f.route === 'string' ? f.route : String(f.route ?? ''),
        task: baseTask,
        ...(infoSections.length > 0 ? { infoSections } : {}),
        crew: typeof f.crew === 'string' ? f.crew : String(f.crew ?? ''),
        preFlightService: normalizeServiceField(f.preFlightService),
        postFlightService: normalizeServiceField(f.postFlightService),
        highlightColor: sanitizeHighlightColor(f.highlightColor),
        highlightTargets: emptyHighlightTargets(
          f.highlightTargets && typeof f.highlightTargets === 'object' ? f.highlightTargets : {}
        ),
        ...(Object.keys(targetColors).length > 0 ? { highlightTargetColors: targetColors } : {}),
      };
    });
}

export function sanitizeArchiveMap(raw: unknown): ArchiveMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: ArchiveMap = {};
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidIsoDate(key) || !entry || typeof entry !== 'object') continue;
    const candidate = entry as {
      flights?: unknown;
      aircraftMaintenance?: unknown;
      maintenanceShifts?: unknown;
      maintenanceHeart?: unknown;
      maintenanceNotes?: unknown;
      hiddenMaintenanceAircraft?: unknown;
      avionicsShifts?: unknown;
      avionicsShiftColors?: unknown;
      avionicsHeart?: unknown;
      avionicsHeartColor?: unknown;
      avionicsMaintenance?: unknown;
      avionicsAircraftColors?: unknown;
      hiddenAvionicsAircraft?: unknown;
      extraAvionicsAircraft?: unknown;
      updatedAt?: unknown;
    };
    const flights = Array.isArray(candidate.flights) ? cloneFlights(candidate.flights as Flight[]) : [];
    const aircraftMaintenance = sanitizeAircraftMaintenance(candidate.aircraftMaintenance);
    const maintenanceShifts = resolveDayMaintenanceShifts(
      candidate.maintenanceShifts,
      candidate.aircraftMaintenance
    );
    const maintenanceHeart = sanitizeMaintenanceHeart(candidate.maintenanceHeart);
    const maintenanceNotes = sanitizeMaintenanceNotes(candidate.maintenanceNotes);
    const hiddenMaintenanceAircraft = sanitizeHiddenMaintenanceAircraft(
      candidate.hiddenMaintenanceAircraft
    );
    const avionicsShifts = sanitizeAvionicsShifts(candidate.avionicsShifts);
    const avionicsShiftColors = sanitizeAvionicsShiftColors(candidate.avionicsShiftColors);
    const avionicsHeart = sanitizeAvionicsHeart(candidate.avionicsHeart);
    const avionicsHeartColor = sanitizeHighlightColor(candidate.avionicsHeartColor);
    const avionicsMaintenance = sanitizeAvionicsMaintenance(candidate.avionicsMaintenance);
    const avionicsAircraftColors = sanitizeAvionicsAircraftColors(candidate.avionicsAircraftColors);
    const hiddenAvionicsAircraft = sanitizeHiddenAvionicsAircraft(
      candidate.hiddenAvionicsAircraft
    );
    const extraAvionicsAircraft = sanitizeExtraAvionicsAircraft(candidate.extraAvionicsAircraft);
    if (
      flights.length === 0 &&
      maintenanceNotes.length === 0 &&
      !maintenanceHeart &&
      !hasDayMaintenanceShiftsContent(maintenanceShifts) &&
      Object.keys(aircraftMaintenance).length === 0 &&
      !hasAvionicsShiftsContent(avionicsShifts) &&
      !avionicsHeart &&
      extraAvionicsAircraft.length === 0 &&
      Object.keys(avionicsMaintenance).length === 0
    ) {
      continue;
    }
    result[key] = {
      date: key,
      flights,
      aircraftMaintenance,
      maintenanceShifts,
      maintenanceHeart,
      maintenanceNotes,
      hiddenMaintenanceAircraft,
      avionicsShifts,
      avionicsShiftColors,
      avionicsHeart,
      avionicsHeartColor,
      avionicsMaintenance,
      avionicsAircraftColors,
      hiddenAvionicsAircraft,
      extraAvionicsAircraft,
      updatedAt:
        typeof candidate.updatedAt === 'number' && Number.isFinite(candidate.updatedAt)
          ? candidate.updatedAt
          : Date.now(),
    };
  }
  return result;
}

export function findNextEmptyArchiveDate(startIso: string, archive: ArchiveMap, maxDaysAhead = 365): string {
  const baseIso = isValidIsoDate(startIso) ? startIso : toIsoDate(new Date());
  for (let offset = 0; offset <= maxDaysAhead; offset++) {
    const candidate = offset === 0 ? baseIso : shiftIsoDate(baseIso, offset);
    const entry = archive[candidate];
    if (
      (entry?.flights?.length ?? 0) === 0 &&
      !hasAnyDayMaintenanceData(entry) &&
      !hasAnyDayAvionicsData(entry)
    ) {
      return candidate;
    }
  }
  return baseIso;
}

export function createScheduleDayFromArchive(isoDate: string, archive: ArchiveMap): ScheduleDay {
  const entry = archive[isoDate];
  return {
    id: createUniqueId('day'),
    date: isValidIsoDate(isoDate) ? isoDate : toIsoDate(new Date()),
    flights: cloneFlights(entry?.flights),
    aircraftMaintenance: cloneAircraftMaintenance(entry?.aircraftMaintenance),
    maintenanceShifts: cloneDayMaintenanceShifts(entry?.maintenanceShifts),
    maintenanceHeart: sanitizeMaintenanceHeart(entry?.maintenanceHeart),
    maintenanceNotes: sanitizeMaintenanceNotes(entry?.maintenanceNotes),
    hiddenMaintenanceAircraft: sanitizeHiddenMaintenanceAircraft(entry?.hiddenMaintenanceAircraft),
    avionicsShifts: cloneAvionicsShifts(entry?.avionicsShifts),
    avionicsShiftColors: cloneAvionicsShiftColors(entry?.avionicsShiftColors),
    avionicsHeart: sanitizeAvionicsHeart(entry?.avionicsHeart),
    avionicsHeartColor: sanitizeHighlightColor(entry?.avionicsHeartColor),
    avionicsMaintenance: cloneAvionicsMaintenance(entry?.avionicsMaintenance),
    avionicsAircraftColors: cloneAvionicsAircraftColors(entry?.avionicsAircraftColors),
    hiddenAvionicsAircraft: sanitizeHiddenAvionicsAircraft(entry?.hiddenAvionicsAircraft),
    extraAvionicsAircraft: sanitizeExtraAvionicsAircraft(entry?.extraAvionicsAircraft),
  };
}

export function buildArchiveEntryFromDay(
  day: Pick<
    ScheduleDay,
    | 'date'
    | 'flights'
    | 'aircraftMaintenance'
    | 'maintenanceShifts'
    | 'maintenanceHeart'
    | 'maintenanceNotes'
    | 'hiddenMaintenanceAircraft'
    | 'avionicsShifts'
    | 'avionicsShiftColors'
    | 'avionicsHeart'
    | 'avionicsHeartColor'
    | 'avionicsMaintenance'
    | 'avionicsAircraftColors'
    | 'hiddenAvionicsAircraft'
    | 'extraAvionicsAircraft'
  >,
  now: number = Date.now()
): ArchiveEntry | null {
  if (!isValidIsoDate(day.date)) return null;
  const flights = cloneFlights(day.flights);
  const aircraftMaintenance = sanitizeAircraftMaintenance(day.aircraftMaintenance);
  const maintenanceShifts = sanitizeDayMaintenanceShifts(day.maintenanceShifts);
  const maintenanceHeart = sanitizeMaintenanceHeart(day.maintenanceHeart);
  const maintenanceNotes = sanitizeMaintenanceNotes(day.maintenanceNotes);
  const hiddenMaintenanceAircraft = sanitizeHiddenMaintenanceAircraft(
    day.hiddenMaintenanceAircraft
  );
  const avionicsShifts = sanitizeAvionicsShifts(day.avionicsShifts);
  const avionicsShiftColors = sanitizeAvionicsShiftColors(day.avionicsShiftColors);
  const avionicsHeart = sanitizeAvionicsHeart(day.avionicsHeart);
  const avionicsHeartColor = sanitizeHighlightColor(day.avionicsHeartColor);
  const avionicsMaintenance = sanitizeAvionicsMaintenance(day.avionicsMaintenance);
  const avionicsAircraftColors = sanitizeAvionicsAircraftColors(day.avionicsAircraftColors);
  const hiddenAvionicsAircraft = sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft);
  const extraAvionicsAircraft = sanitizeExtraAvionicsAircraft(day.extraAvionicsAircraft);
  if (
    flights.length === 0 &&
    maintenanceNotes.length === 0 &&
    !maintenanceHeart &&
    !hasDayMaintenanceShiftsContent(maintenanceShifts) &&
    Object.keys(aircraftMaintenance).length === 0 &&
    !hasAvionicsShiftsContent(avionicsShifts) &&
    !avionicsHeart &&
    extraAvionicsAircraft.length === 0 &&
    Object.keys(avionicsMaintenance).length === 0
  ) {
    return null;
  }
  return {
    date: day.date,
    flights,
    aircraftMaintenance,
    maintenanceShifts,
    maintenanceHeart,
    maintenanceNotes,
    hiddenMaintenanceAircraft,
    avionicsShifts,
    avionicsShiftColors,
    avionicsHeart,
    avionicsHeartColor,
    avionicsMaintenance,
    avionicsAircraftColors,
    hiddenAvionicsAircraft,
    extraAvionicsAircraft,
    updatedAt: now,
  };
}

export function mergeDaysByDate(days: ScheduleDay[]): ScheduleDay[] {
  const byDate = new Map<string, ScheduleDay>();
  for (const day of days) {
    if (!day || typeof day !== 'object') continue;
    const iso = isValidIsoDate(day.date) ? day.date : toIsoDate(new Date());
    const notes = sanitizeMaintenanceNotes(day.maintenanceNotes);
    const aircraftMaint = sanitizeAircraftMaintenance(day.aircraftMaintenance);
    const shifts = resolveDayMaintenanceShifts(day.maintenanceShifts, day.aircraftMaintenance);
    const heart = sanitizeMaintenanceHeart(day.maintenanceHeart);
    const hiddenAircraft = sanitizeHiddenMaintenanceAircraft(day.hiddenMaintenanceAircraft);
    const avionicsShifts = sanitizeAvionicsShifts(day.avionicsShifts);
    const avionicsShiftColors = sanitizeAvionicsShiftColors(day.avionicsShiftColors);
    const avionicsHeart = sanitizeAvionicsHeart(day.avionicsHeart);
    const avionicsHeartColor = sanitizeHighlightColor(day.avionicsHeartColor);
    const avionicsMaint = sanitizeAvionicsMaintenance(day.avionicsMaintenance);
    const avionicsAircraftColors = sanitizeAvionicsAircraftColors(day.avionicsAircraftColors);
    const hiddenAvionics = sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft);
    const extraAvionics = sanitizeExtraAvionicsAircraft(day.extraAvionicsAircraft);
    const existing = byDate.get(iso);
    if (existing) {
      existing.flights.push(...cloneFlights(day.flights));
      const existingNotes = sanitizeMaintenanceNotes(existing.maintenanceNotes);
      const mergedNotes = [...existingNotes];
      for (const note of notes) {
        if (!mergedNotes.includes(note)) mergedNotes.push(note);
      }
      existing.maintenanceNotes = mergedNotes;
      existing.aircraftMaintenance = {
        ...sanitizeAircraftMaintenance(existing.aircraftMaintenance),
        ...aircraftMaint,
      };
      existing.maintenanceShifts = mergeDayMaintenanceShifts(existing.maintenanceShifts, shifts);
      const existingHeart = sanitizeMaintenanceHeart(existing.maintenanceHeart);
      existing.maintenanceHeart =
        existingHeart && heart && existingHeart !== heart
          ? `${existingHeart}, ${heart}`
          : existingHeart || heart;
      existing.hiddenMaintenanceAircraft = sanitizeHiddenMaintenanceAircraft([
        ...(existing.hiddenMaintenanceAircraft || []),
        ...hiddenAircraft,
      ]);
      const existingAvShifts = sanitizeAvionicsShifts(existing.avionicsShifts);
      const existingAvColors = sanitizeAvionicsShiftColors(existing.avionicsShiftColors);
      const maxAvLen = Math.max(
        existingAvShifts.length,
        avionicsShifts.length,
        existingAvColors.length,
        avionicsShiftColors.length
      );
      const mergedAvShifts: string[] = [];
      const mergedAvColors: HighlightColor[] = [];
      for (let i = 0; i < maxAvLen; i++) {
        mergedAvShifts.push(avionicsShifts[i] || existingAvShifts[i] || '');
        mergedAvColors.push(avionicsShiftColors[i] || existingAvColors[i] || '');
      }
      existing.avionicsShifts = sanitizeAvionicsShifts(mergedAvShifts);
      existing.avionicsShiftColors = sanitizeAvionicsShiftColors(mergedAvColors);
      const existingAvHeart = sanitizeAvionicsHeart(existing.avionicsHeart);
      existing.avionicsHeart =
        existingAvHeart && avionicsHeart && existingAvHeart !== avionicsHeart
          ? `${existingAvHeart}, ${avionicsHeart}`
          : existingAvHeart || avionicsHeart;
      existing.avionicsHeartColor =
        avionicsHeartColor || sanitizeHighlightColor(existing.avionicsHeartColor);
      existing.avionicsMaintenance = {
        ...sanitizeAvionicsMaintenance(existing.avionicsMaintenance),
        ...avionicsMaint,
      };
      existing.avionicsAircraftColors = {
        ...sanitizeAvionicsAircraftColors(existing.avionicsAircraftColors),
        ...avionicsAircraftColors,
      };
      existing.hiddenAvionicsAircraft = sanitizeHiddenAvionicsAircraft([
        ...(existing.hiddenAvionicsAircraft || []),
        ...hiddenAvionics,
      ]);
      existing.extraAvionicsAircraft = sanitizeExtraAvionicsAircraft([
        ...(existing.extraAvionicsAircraft || []),
        ...extraAvionics,
      ]);
    } else {
      byDate.set(iso, {
        id: typeof day.id === 'string' && day.id.trim() ? day.id : createUniqueId('day'),
        date: iso,
        flights: cloneFlights(day.flights),
        aircraftMaintenance: aircraftMaint,
        maintenanceShifts: shifts,
        maintenanceHeart: heart,
        maintenanceNotes: notes,
        hiddenMaintenanceAircraft: hiddenAircraft,
        avionicsShifts,
        avionicsShiftColors,
        avionicsHeart,
        avionicsHeartColor,
        avionicsMaintenance: avionicsMaint,
        avionicsAircraftColors,
        hiddenAvionicsAircraft: hiddenAvionics,
        extraAvionicsAircraft: extraAvionics,
      });
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function getInitialEmptyState(referenceDate: Date = new Date()): ScheduleState {
  return {
    showSingleDayHeader: false,
    days: [
      {
        id: createUniqueId('day'),
        date: toIsoDate(referenceDate),
        flights: [],
        aircraftMaintenance: {},
        maintenanceShifts: {},
        maintenanceHeart: '',
        maintenanceNotes: [],
        hiddenMaintenanceAircraft: [],
        avionicsShifts: [],
        avionicsShiftColors: [],
        avionicsHeart: '',
        avionicsHeartColor: '',
        avionicsMaintenance: {},
        avionicsAircraftColors: {},
        hiddenAvionicsAircraft: [],
        extraAvionicsAircraft: [],
      },
    ],
    statuses: [],
  };
}

export function shiftIsoDate(isoStr: string, deltaDays: number): string {
  const base = parseIsoDate(isoStr);
  const shifted = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  return toIsoDate(shifted);
}

export function diffIsoDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function formatDayOffsetLabel(deltaDays: number): string {
  if (deltaDays === 0) return 'Ten sam dzień';
  if (deltaDays === 1) return '+1 dzień (dzień później)';
  if (deltaDays === -1) return '−1 dzień (dzień wcześniej)';
  const abs = Math.abs(deltaDays);
  return deltaDays > 0 ? `+${abs} dni później` : `−${abs} dni wcześniej`;
}

export interface MoveFlightDateResult {
  days: ScheduleDay[];
  archive: ArchiveMap;
  movedFlight: Flight;
  sourceDate: string;
  targetDate: string;
  clearedMaintenance: boolean;
  transferredAvionicsCount: number;
}

/**
 * Extracts ONLY per-aircraft Avionics technical work descriptions for the given flights
 * from a source day (skipping aircraft explicitly closed with X on that day).
 * Never carries over personnel/shift names (neither Obsługi PiS nor Avionics shifts).
 */
export function extractTransferredAvionicsMaintenance(
  sourceDay: Pick<ScheduleDay, 'avionicsMaintenance' | 'hiddenAvionicsAircraft'>,
  flights: Flight[]
): AvionicsMaintenanceMap {
  const sourceMap = sanitizeAvionicsMaintenance(sourceDay.avionicsMaintenance);
  if (Object.keys(sourceMap).length === 0) return {};
  const hiddenSet = new Set(sanitizeHiddenAvionicsAircraft(sourceDay.hiddenAvionicsAircraft));
  const aircraft = collectScheduledAircraftForDay({ flights });
  const transferred: AvionicsMaintenanceMap = {};
  for (const spNum of aircraft) {
    if (hiddenSet.has(spNum)) continue;
    const desc = sourceMap[spNum];
    if (desc) {
      transferred[spNum] = desc;
    }
  }
  return transferred;
}

/**
 * Merges transferred per-aircraft Avionics work descriptions onto a target day's map,
 * preserving any existing target-day descriptions without duplicating identical notes.
 */
export function mergeTransferredAvionicsMaintenance(
  existingTargetMap: AvionicsMaintenanceMap | undefined,
  transferred: AvionicsMaintenanceMap
): AvionicsMaintenanceMap {
  const merged = cloneAvionicsMaintenance(existingTargetMap);
  for (const [spNum, desc] of Object.entries(transferred)) {
    const cleanIncoming = desc.trim();
    if (!cleanIncoming) continue;
    const existing = (merged[spNum] || '').trim();
    if (!existing) {
      merged[spNum] = cleanIncoming;
    } else if (existing === cleanIncoming || existing.includes(cleanIncoming)) {
      merged[spNum] = existing;
    } else {
      merged[spNum] = `${existing}\n${cleanIncoming}`;
    }
  }
  return merged;
}

/**
 * Removes orphaned per-aircraft PiS and Avionics entries (and hidden aircraft tags)
 * for aircraft that are no longer scheduled on the day, while preserving any aircraft
 * explicitly added via Avionics extra aircraft (`+++`).
 */
export function pruneDayOrphanedAircraftData(day: ScheduleDay): ScheduleDay {
  const scheduledSet = new Set(collectScheduledAircraftForDay(day));
  const extraAvionics = sanitizeExtraAvionicsAircraft(day.extraAvionicsAircraft);
  const extraAvionicsSet = new Set(extraAvionics);

  const nextAircraftMaint = cloneAircraftMaintenance(day.aircraftMaintenance);
  for (const sp of Object.keys(nextAircraftMaint)) {
    if (!scheduledSet.has(sp)) {
      delete nextAircraftMaint[sp];
    }
  }
  const nextHiddenMaint = sanitizeHiddenMaintenanceAircraft(day.hiddenMaintenanceAircraft).filter(
    (sp) => scheduledSet.has(sp)
  );

  const nextAvionicsMaint = cloneAvionicsMaintenance(day.avionicsMaintenance);
  for (const sp of Object.keys(nextAvionicsMaint)) {
    if (!scheduledSet.has(sp) && !extraAvionicsSet.has(sp)) {
      delete nextAvionicsMaint[sp];
    }
  }

  const nextAvionicsColors = cloneAvionicsAircraftColors(day.avionicsAircraftColors);
  for (const sp of Object.keys(nextAvionicsColors)) {
    if (!scheduledSet.has(sp) && !extraAvionicsSet.has(sp)) {
      delete nextAvionicsColors[sp];
    }
  }

  const nextHiddenAvionics = sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft).filter(
    (sp) => scheduledSet.has(sp)
  );

  return {
    ...day,
    aircraftMaintenance: nextAircraftMaint,
    hiddenMaintenanceAircraft: nextHiddenMaint,
    avionicsMaintenance: nextAvionicsMaint,
    avionicsAircraftColors: nextAvionicsColors,
    hiddenAvionicsAircraft: nextHiddenAvionics,
    extraAvionicsAircraft: extraAvionics,
  };
}

/**
 * Purely moves a single flight from sourceDayId onto targetDate, updating both
 * the currently open days list and the full calendar archive atomically.
 * Categorically blocks carrying over any personnel/shift maintenance assignments
 * (PiS PRE/POST, PiS shifts/notes/heart, and Avionics shift names I, II, III...),
 * while transferring ONLY per-aircraft Avionics work descriptions for the moved aircraft.
 */
export function moveFlightBetweenDays(
  days: ScheduleDay[],
  archive: ArchiveMap,
  sourceDayId: string,
  flightId: string,
  targetDate: string,
  now: number = Date.now()
): MoveFlightDateResult | null {
  if (!isValidIsoDate(targetDate)) return null;
  const sourceDay = days.find((d) => d.id === sourceDayId);
  if (!sourceDay || sourceDay.date === targetDate) return null;

  const flight = sourceDay.flights.find((f) => f.id === flightId);
  if (!flight) return null;

  const [clonedFlight] = cloneFlights([flight]);
  const { flight: movedFlight, hadService } = stripFlightService(clonedFlight);
  const movedAircraft = collectScheduledAircraftForDay({ flights: [flight] });
  const transferredAvionics = extractTransferredAvionicsMaintenance(sourceDay, [flight]);
  const transferredAvionicsCount = Object.keys(transferredAvionics).length;
  const sourceAvionicsColors = sanitizeAvionicsAircraftColors(sourceDay.avionicsAircraftColors);
  const transferredAvionicsColors: AvionicsAircraftColorsMap = {};
  for (const spNum of Object.keys(transferredAvionics)) {
    if (sourceAvionicsColors[spNum]) {
      transferredAvionicsColors[spNum] = sourceAvionicsColors[spNum];
    }
  }

  let clearedMaintenance = hadService;
  const nextArchive: ArchiveMap = { ...archive };
  const targetOpenInView = days.some((d) => d.date === targetDate);

  const nextDays: ScheduleDay[] = days.map((d) => {
    if (d.id === sourceDayId) {
      const remaining = d.flights.filter((f) => f.id !== flightId);
      const remainingAircraft = new Set(collectScheduledAircraftForDay({ flights: remaining }));
      const extraAvionicsSet = new Set(sanitizeExtraAvionicsAircraft(d.extraAvionicsAircraft));
      const nextSourceAircraftMaint = cloneAircraftMaintenance(d.aircraftMaintenance);
      const nextSourceAvionicsMaint = cloneAvionicsMaintenance(d.avionicsMaintenance);
      const nextSourceAvionicsColors = cloneAvionicsAircraftColors(d.avionicsAircraftColors);

      for (const spNum of movedAircraft) {
        if (remainingAircraft.has(spNum)) continue;
        if (nextSourceAircraftMaint[spNum]) {
          clearedMaintenance = true;
          delete nextSourceAircraftMaint[spNum];
        }
        if (!extraAvionicsSet.has(spNum)) {
          if (nextSourceAvionicsMaint[spNum]) {
            delete nextSourceAvionicsMaint[spNum];
          }
          if (nextSourceAvionicsColors[spNum]) {
            delete nextSourceAvionicsColors[spNum];
          }
        }
      }

      const updatedSourceDay: ScheduleDay = pruneDayOrphanedAircraftData({
        ...d,
        flights: remaining,
        aircraftMaintenance: nextSourceAircraftMaint,
        avionicsMaintenance: nextSourceAvionicsMaint,
        avionicsAircraftColors: nextSourceAvionicsColors,
      });
      const archivedSource = buildArchiveEntryFromDay(updatedSourceDay, now);
      if (archivedSource) {
        nextArchive[d.date] = archivedSource;
      } else {
        delete nextArchive[d.date];
      }
      return updatedSourceDay;
    }
    if (d.date === targetDate) {
      const updatedFlights = [...d.flights.filter((f) => f.id !== flightId), movedFlight];
      const nextTargetAvionicsMaint =
        transferredAvionicsCount > 0
          ? mergeTransferredAvionicsMaintenance(d.avionicsMaintenance, transferredAvionics)
          : d.avionicsMaintenance;
      const nextTargetAvionicsColors =
        Object.keys(transferredAvionicsColors).length > 0
          ? {
              ...cloneAvionicsAircraftColors(d.avionicsAircraftColors),
              ...transferredAvionicsColors,
            }
          : d.avionicsAircraftColors;
      const nextTargetHiddenAvionics =
        transferredAvionicsCount > 0
          ? sanitizeHiddenAvionicsAircraft(d.hiddenAvionicsAircraft).filter(
              (sp) => !transferredAvionics[sp]
            )
          : d.hiddenAvionicsAircraft;

      const updatedTargetDay: ScheduleDay = {
        ...d,
        flights: updatedFlights,
        avionicsMaintenance: nextTargetAvionicsMaint,
        avionicsAircraftColors: nextTargetAvionicsColors,
        hiddenAvionicsAircraft: nextTargetHiddenAvionics,
      };
      const archivedTarget = buildArchiveEntryFromDay(updatedTargetDay, now);
      if (archivedTarget) {
        nextArchive[targetDate] = archivedTarget;
      }
      return updatedTargetDay;
    }
    return d;
  });

  if (!targetOpenInView) {
    const existingEntry = nextArchive[targetDate];
    const existingArchived = cloneFlights(existingEntry?.flights).filter(
      (f) => f.id !== flightId
    );
    const nextTargetAvionicsMaint =
      transferredAvionicsCount > 0
        ? mergeTransferredAvionicsMaintenance(
            existingEntry?.avionicsMaintenance,
            transferredAvionics
          )
        : existingEntry?.avionicsMaintenance;
    const nextTargetAvionicsColors =
      Object.keys(transferredAvionicsColors).length > 0
        ? {
            ...cloneAvionicsAircraftColors(existingEntry?.avionicsAircraftColors),
            ...transferredAvionicsColors,
          }
        : existingEntry?.avionicsAircraftColors;
    const nextTargetHiddenAvionics =
      transferredAvionicsCount > 0
        ? sanitizeHiddenAvionicsAircraft(existingEntry?.hiddenAvionicsAircraft).filter(
            (sp) => !transferredAvionics[sp]
          )
        : existingEntry?.hiddenAvionicsAircraft;

    const archivedTarget = buildArchiveEntryFromDay(
      {
        date: targetDate,
        flights: [...existingArchived, movedFlight],
        aircraftMaintenance: existingEntry?.aircraftMaintenance,
        maintenanceShifts: existingEntry?.maintenanceShifts,
        maintenanceHeart: existingEntry?.maintenanceHeart,
        maintenanceNotes: existingEntry?.maintenanceNotes,
        hiddenMaintenanceAircraft: existingEntry?.hiddenMaintenanceAircraft,
        avionicsShifts: existingEntry?.avionicsShifts,
        avionicsShiftColors: existingEntry?.avionicsShiftColors,
        avionicsHeart: existingEntry?.avionicsHeart,
        avionicsHeartColor: existingEntry?.avionicsHeartColor,
        avionicsMaintenance: nextTargetAvionicsMaint,
        avionicsAircraftColors: nextTargetAvionicsColors,
        hiddenAvionicsAircraft: nextTargetHiddenAvionics,
        extraAvionicsAircraft: existingEntry?.extraAvionicsAircraft,
      },
      now
    );
    if (archivedTarget) {
      nextArchive[targetDate] = archivedTarget;
    }
  }

  return {
    days: nextDays,
    archive: nextArchive,
    movedFlight,
    sourceDate: sourceDay.date,
    targetDate,
    clearedMaintenance,
    transferredAvionicsCount,
  };
}

