import {
  normalizeServiceField,
  sanitizeMaintenanceNotes,
  stripFlightService,
} from './maintenance';
import {
  BASE_ACCENT_COLOR,
  DAY_ACCENT_PALETTE,
  HIGHLIGHT_TARGETS,
  PL_DAYS,
  PL_MONTHS_GEN,
  type ArchiveMap,
  type Flight,
  type HighlightColor,
  type HighlightTargets,
  type ScheduleDay,
  type ScheduleState,
} from './types';

export function emptyHighlightTargets(defaults: Partial<HighlightTargets> = {}): HighlightTargets {
  return {
    card: Boolean(defaults.card),
    sp: Boolean(defaults.sp),
    time: Boolean(defaults.time),
    route: Boolean(defaults.route),
    crew: Boolean(defaults.crew),
    task: Boolean(defaults.task),
    service: Boolean(defaults.service),
  };
}

export function sanitizeHighlightColor(val: unknown): HighlightColor {
  if (val === '#F59E0B' || val === '#EF4444') return val;
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    if (norm === '#f59e0b' || norm === 'amber' || norm === 'yellow') return '#F59E0B';
    if (norm === '#ef4444' || norm === 'red') return '#EF4444';
  }
  return '';
}

export function hasActiveHighlights(flight: Pick<Flight, 'highlightColor' | 'highlightTargets'>): boolean {
  if (!flight.highlightColor) return false;
  const t = flight.highlightTargets;
  return HIGHLIGHT_TARGETS.some((item) => Boolean(t?.[item.key]));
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

export function getIsoWeekNumber(dateObj: Date): number {
  const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatDayHeaderLabel(isoStr: string): string {
  const d = parseIsoDate(isoStr);
  return `${PL_DAYS[d.getDay()]}, ${d.getDate()} ${PL_MONTHS_GEN[d.getMonth()]}`;
}

export function formatDayHeaderFull(isoStr: string): string {
  const d = parseIsoDate(isoStr);
  return `${PL_DAYS[d.getDay()]}, ${d.getDate()} ${PL_MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDayHeaderCanvas(isoStr: string): string {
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
    .map((f) => ({
      id: typeof f.id === 'string' && f.id.trim() ? f.id : createUniqueId('fl'),
      sp: typeof f.sp === 'string' ? f.sp : String(f.sp ?? '---'),
      reserveSp: cleanBackupSp(f.reserveSp),
      startTime: typeof f.startTime === 'string' ? f.startTime : String(f.startTime ?? ''),
      endTime: typeof f.endTime === 'string' ? f.endTime : String(f.endTime ?? ''),
      route: typeof f.route === 'string' ? f.route : String(f.route ?? ''),
      task: typeof f.task === 'string' ? f.task : String(f.task ?? ''),
      crew: typeof f.crew === 'string' ? f.crew : String(f.crew ?? ''),
      preFlightService: normalizeServiceField(f.preFlightService),
      postFlightService: normalizeServiceField(f.postFlightService),
      highlightColor: sanitizeHighlightColor(f.highlightColor),
      highlightTargets: emptyHighlightTargets(
        f.highlightTargets && typeof f.highlightTargets === 'object' ? f.highlightTargets : {}
      ),
    }));
}

export function sanitizeArchiveMap(raw: unknown): ArchiveMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: ArchiveMap = {};
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidIsoDate(key) || !entry || typeof entry !== 'object') continue;
    const candidate = entry as {
      flights?: unknown;
      maintenanceNotes?: unknown;
      updatedAt?: unknown;
    };
    const flights = Array.isArray(candidate.flights) ? cloneFlights(candidate.flights as Flight[]) : [];
    const maintenanceNotes = sanitizeMaintenanceNotes(candidate.maintenanceNotes);
    if (flights.length === 0 && maintenanceNotes.length === 0) continue;
    result[key] = {
      date: key,
      flights,
      maintenanceNotes,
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
    if ((entry?.flights?.length ?? 0) === 0 && (entry?.maintenanceNotes?.length ?? 0) === 0) {
      return candidate;
    }
  }
  return baseIso;
}

export function mergeOcrAppendWithArchive(
  existingOpenDays: ScheduleDay[],
  archive: ArchiveMap,
  newDays: ScheduleDay[]
): ScheduleDay[] {
  const nonEmptyExisting = existingOpenDays.filter(
    (d) => d.flights.length > 0 || sanitizeMaintenanceNotes(d.maintenanceNotes).length > 0
  );
  const openDates = new Set(nonEmptyExisting.map((d) => d.date));

  const archivedBaseDays: ScheduleDay[] = [];
  const seenArchivedDates = new Set<string>();
  for (const incoming of newDays) {
    if (!isValidIsoDate(incoming.date)) continue;
    if (openDates.has(incoming.date) || seenArchivedDates.has(incoming.date)) continue;
    const archivedEntry = archive[incoming.date];
    const archivedFlights = archivedEntry?.flights;
    const archivedNotes = sanitizeMaintenanceNotes(archivedEntry?.maintenanceNotes);
    if ((archivedFlights && archivedFlights.length > 0) || archivedNotes.length > 0) {
      seenArchivedDates.add(incoming.date);
      archivedBaseDays.push({
        id: createUniqueId('day'),
        date: incoming.date,
        flights: cloneFlights(archivedFlights),
        maintenanceNotes: archivedNotes,
      });
    }
  }

  return mergeDaysByDate([...nonEmptyExisting, ...archivedBaseDays, ...newDays]);
}

export function mergeDaysByDate(days: ScheduleDay[]): ScheduleDay[] {
  const byDate = new Map<string, ScheduleDay>();
  for (const day of days) {
    const iso = isValidIsoDate(day.date) ? day.date : toIsoDate(new Date());
    const notes = sanitizeMaintenanceNotes(day.maintenanceNotes);
    const existing = byDate.get(iso);
    if (existing) {
      existing.flights.push(...cloneFlights(day.flights));
      const existingNotes = sanitizeMaintenanceNotes(existing.maintenanceNotes);
      const mergedNotes = [...existingNotes];
      for (const note of notes) {
        if (!mergedNotes.includes(note)) mergedNotes.push(note);
      }
      existing.maintenanceNotes = mergedNotes;
    } else {
      byDate.set(iso, {
        id: typeof day.id === 'string' && day.id.trim() ? day.id : createUniqueId('day'),
        date: iso,
        flights: cloneFlights(day.flights),
        maintenanceNotes: notes,
      });
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function getInitialEmptyState(referenceDate: Date = new Date()): ScheduleState {
  return {
    showSingleDayHeader: false,
    days: [{ id: createUniqueId('day'), date: toIsoDate(referenceDate), flights: [], maintenanceNotes: [] }],
    statuses: [],
  };
}

/**
 * Builds a 17-day reference calendar table (-4 days to +12 days around referenceDate)
 * so Gemini Vision OCR maps weekday headers like "Sobota" / "Niedziela" to exact YYYY-MM-DD dates.
 */
export function build17DayCalendarTable(referenceDate: Date = new Date()): string {
  const base = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const rows: string[] = [];
  for (let offset = -4; offset <= 12; offset++) {
    const d = new Date(base);
    d.setDate(base.getDate() + offset);
    const iso = toIsoDate(d);
    const weekday = PL_DAYS[d.getDay()];
    const week = getIsoWeekNumber(d);
    const tag = offset === 0 ? ' (DZIŚ)' : offset === 1 ? ' (JUTRO)' : '';
    rows.push(`${iso} | ${weekday}, ${d.getDate()} ${PL_MONTHS_GEN[d.getMonth()]} ${d.getFullYear()} | TYDZIEŃ ${week}${tag}`);
  }
  return rows.join('\n');
}

export function stripJsonMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export interface RawOcrFlight {
  sp?: unknown;
  reserveSp?: unknown;
  startTime?: unknown;
  endTime?: unknown;
  isArrivalOnly?: unknown;
  route?: unknown;
  task?: unknown;
  crew?: unknown;
}

export interface RawOcrPayload {
  days?: Array<{
    date?: unknown;
    flights?: RawOcrFlight[];
  }>;
  statuses?: unknown[];
}

export function normalizeOcrPayload(
  raw: RawOcrPayload,
  fallbackIsoDate: string,
  idPrefix = `ocr_${Date.now()}`
): { days: ScheduleDay[]; statuses: string[] } {
  const rawDays = Array.isArray(raw.days) ? raw.days : [];
  const mappedDays: ScheduleDay[] = rawDays
    .map((d, dIdx) => ({
      id: `day_${idPrefix}_${dIdx}`,
      date: isValidIsoDate(d?.date) ? d.date : fallbackIsoDate,
      flights: Array.isArray(d?.flights)
        ? d.flights.map((f, fIdx) => {
            const rawStart = String(f?.startTime ?? '').trim();
            const rawEnd = String(f?.endTime ?? '').trim();
            const isArr = Boolean(f?.isArrivalOnly);
            const arrValue = rawEnd || rawStart;
            return {
              id: `fl_${idPrefix}_${dIdx}_${fIdx}`,
              sp: String(f?.sp ?? '---').trim() || '---',
              reserveSp: cleanBackupSp(f?.reserveSp),
              startTime: isArr ? '' : rawStart,
              endTime: isArr
                ? arrValue
                  ? arrValue.includes('↓')
                    ? arrValue
                    : `${arrValue} ↓`
                  : ''
                : rawEnd,
              route: String(f?.route ?? '').trim(),
              task: String(f?.task ?? '').trim(),
              crew: String(f?.crew ?? '').trim(),
              highlightColor: '' as HighlightColor,
              highlightTargets: emptyHighlightTargets(),
            };
          })
        : [],
    }))
    .filter((d) => d.flights.length > 0);

  const statuses = Array.isArray(raw.statuses)
    ? [...new Set(raw.statuses.map((s) => String(s ?? '').trim()).filter(Boolean))]
    : [];

  return {
    days: mergeDaysByDate(mappedDays),
    statuses,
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
}

/**
 * Purely moves a single flight from sourceDayId onto targetDate, updating both
 * the currently open days list and the full calendar archive atomically.
 * Categorically clears pre-flight / post-flight maintenance on the moved flight
 * because daily technician assignments never transfer across calendar days.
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
  const { flight: movedFlight, hadService: clearedMaintenance } = stripFlightService(clonedFlight);
  const nextArchive: ArchiveMap = { ...archive };
  const targetOpenInView = days.some((d) => d.date === targetDate);

  const nextDays: ScheduleDay[] = days.map((d) => {
    if (d.id === sourceDayId) {
      const remaining = d.flights.filter((f) => f.id !== flightId);
      const sourceNotes = sanitizeMaintenanceNotes(d.maintenanceNotes);
      if (remaining.length > 0 || sourceNotes.length > 0) {
        nextArchive[d.date] = {
          date: d.date,
          flights: cloneFlights(remaining),
          maintenanceNotes: sourceNotes,
          updatedAt: now,
        };
      } else {
        delete nextArchive[d.date];
      }
      return { ...d, flights: remaining };
    }
    if (d.date === targetDate) {
      const updatedFlights = [...d.flights.filter((f) => f.id !== flightId), movedFlight];
      const targetNotes = sanitizeMaintenanceNotes(d.maintenanceNotes);
      nextArchive[targetDate] = {
        date: targetDate,
        flights: cloneFlights(updatedFlights),
        maintenanceNotes: targetNotes,
        updatedAt: now,
      };
      return { ...d, flights: updatedFlights };
    }
    return d;
  });

  if (!targetOpenInView) {
    const existingEntry = nextArchive[targetDate];
    const existingArchived = cloneFlights(existingEntry?.flights).filter(
      (f) => f.id !== flightId
    );
    const existingNotes = sanitizeMaintenanceNotes(existingEntry?.maintenanceNotes);
    nextArchive[targetDate] = {
      date: targetDate,
      flights: [...existingArchived, movedFlight],
      maintenanceNotes: existingNotes,
      updatedAt: now,
    };
  }

  return {
    days: nextDays,
    archive: nextArchive,
    movedFlight,
    sourceDate: sourceDay.date,
    targetDate,
    clearedMaintenance,
  };
}

