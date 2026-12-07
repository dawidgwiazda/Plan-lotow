import type { Flight, HighlightColor, ScheduleDay } from './types';

export interface MaintenanceRowItem {
  kind: 'flight' | 'note';
  flightId?: string;
  spPrefix?: string;
  text: string;
  highlightColor: HighlightColor;
}

export interface MaintenanceDaySection {
  date: string;
  rows: MaintenanceRowItem[];
}

export function normalizeServiceField(val: unknown): string {
  return String(val ?? '').trim();
}

export function sanitizeMaintenanceNotes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? '').trim())
    .filter((item) => item.length > 0);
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
 * Formats a flight's pre-flight and post-flight technicians cleanly:
 * - Both filled: "Grabarczyk / Krygier"
 * - Only pre-flight: "Przedlotowa: Grabarczyk"
 * - Only post-flight: "Polotowa: Krygier"
 * - Both empty: ""
 */
export function formatFlightServiceValue(pre?: string, post?: string): string {
  const preClean = normalizeServiceField(pre);
  const postClean = normalizeServiceField(post);
  if (preClean && postClean) {
    return `${preClean} / ${postClean}`;
  }
  if (preClean) {
    return `Przedlotowa: ${preClean}`;
  }
  if (postClean) {
    return `Polotowa: ${postClean}`;
  }
  return '';
}

/**
 * Returns a copy of the flight with all maintenance fields cleared.
 * Used categorically whenever a flight moves to a different calendar day,
 * because daily technicians never carry over automatically across days.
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
 * Collects all maintenance rows for a single day:
 * 1) Automatically derived from flights that have pre-flight and/or post-flight service.
 * 2) Followed by day-scoped manual entries (e.g. "2 zmiana: Perełka, Łach").
 */
export function collectMaintenanceRowsForDay(day: ScheduleDay): MaintenanceRowItem[] {
  const rows: MaintenanceRowItem[] = [];

  for (const flight of day.flights) {
    const value = formatFlightServiceValue(flight.preFlightService, flight.postFlightService);
    if (!value) continue;
    const spClean = normalizeServiceField(flight.sp) || '---';
    const isHighlighted = Boolean(flight.highlightColor && flight.highlightTargets?.service);
    rows.push({
      kind: 'flight',
      flightId: flight.id,
      spPrefix: spClean,
      text: value,
      highlightColor: isHighlighted ? flight.highlightColor : '',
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
 * Days with no flight maintenance and no extra maintenance notes are omitted.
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
