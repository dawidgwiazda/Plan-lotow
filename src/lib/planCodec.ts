import { stripFlightService } from './maintenance';
import {
  sanitizeFlightInfoSections,
  sanitizeHighlightTargetColors,
} from './highlightColors';
import {
  cleanBackupSp,
  computeScheduleSubtitle,
  emptyHighlightTargets,
  isValidIsoDate,
  mergeDaysByDate,
  sanitizeHighlightColor,
  toIsoDate,
} from './schedule';
import type { Flight, ScheduleDay, ScheduleState } from './types';

export const PLAN_START_MARKER = '---DANE-START---';
export const PLAN_END_MARKER = '---DANE-KONIEC---';

export function buildSharePlanText(state: ScheduleState): string {
  const shareableDays = state.days.map((day) => ({
    id: day.id,
    date: day.date,
    flights: day.flights.map((flight) => {
      const { flight: cleaned } = stripFlightService(flight);
      const {
        preFlightService: _pre,
        postFlightService: _post,
        ...flightWithoutService
      } = cleaned;
      return flightWithoutService;
    }),
  }));

  const payload = {
    format: 'HARMONOGRAM_LOTOW_PLAN',
    version: 3,
    exportedAt: new Date().toISOString(),
    showSingleDayHeader: Boolean(state.showSingleDayHeader),
    days: shareableDays,
    statuses: state.statuses || [],
  };
  return [
    '=== HARMONOGRAM LOTÓW — PLIK DO EDYCJI ===',
    computeScheduleSubtitle(state.days),
    'Zaznacz dokładnie ten dzień w Kalendarzu w aplikacji Harmonogram Lotów -> Wczytaj plan z pliku.',
    PLAN_START_MARKER,
    JSON.stringify(payload),
    PLAN_END_MARKER,
  ].join('\n');
}

export function getPlanFilename(days: ScheduleDay[]): string {
  const firstDate = days[0]?.date || toIsoDate(new Date());
  const lastDate = days[days.length - 1]?.date || firstDate;
  return days.length > 1 && lastDate !== firstDate
    ? `plan-lotow-${firstDate}_${lastDate}.txt`
    : `plan-lotow-${firstDate}.txt`;
}

export function getPngFilename(days: ScheduleDay[]): string {
  const firstDate = days[0]?.date || toIsoDate(new Date());
  const lastDate = days[days.length - 1]?.date || firstDate;
  return days.length > 1 && lastDate !== firstDate
    ? `harmonogram-lotow-${firstDate}_${lastDate}.png`
    : `harmonogram-lotow-${firstDate}.png`;
}

export type PlanImportResult =
  | {
      ok: true;
      days: ScheduleDay[];
      statuses: string[];
      showSingleDayHeader?: boolean;
    }
  | {
      ok: false;
      reason: 'mismatch';
      targetDates: string[];
      importedDates: string[];
    }
  | {
      ok: false;
      reason: 'invalid';
      message: string;
    };

export function parseAndValidateImportedPlan(
  rawText: string,
  targetDates: string[],
  idPrefix = `imp_${Date.now()}`
): PlanImportResult {
  try {
    let jsonStr = rawText.trim();
    const sIdx = jsonStr.indexOf(PLAN_START_MARKER);
    const eIdx = jsonStr.indexOf(PLAN_END_MARKER);
    if (sIdx !== -1 && eIdx !== -1 && eIdx > sIdx) {
      jsonStr = jsonStr.slice(sIdx + PLAN_START_MARKER.length, eIdx).trim();
    } else {
      const firstBrace = jsonStr.indexOf('{');
      const lastBrace = jsonStr.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
      }
    }

    const parsed = JSON.parse(jsonStr) as {
      days?: Array<{
        date?: unknown;
        flights?: Array<Record<string, unknown>>;
        maintenanceNotes?: unknown;
      }>;
      statuses?: unknown[];
      showSingleDayHeader?: unknown;
    };

    if (!parsed || !Array.isArray(parsed.days) || parsed.days.length === 0) {
      return {
        ok: false,
        reason: 'invalid',
        message: 'Brak poprawnych dni w pliku planu.',
      };
    }

    const sanitizedDays: ScheduleDay[] = mergeDaysByDate(
      parsed.days.map((d, dIdx) => ({
        id: `day_${idPrefix}_${dIdx}`,
        date: isValidIsoDate(d.date) ? d.date : toIsoDate(new Date()),
        aircraftMaintenance: {},
        maintenanceShifts: {},
        maintenanceHeart: '',
        maintenanceNotes: [],
        hiddenMaintenanceAircraft: [],
        avionicsShifts: [],
        avionicsShiftColors: [],
        avionicsMaintenance: {},
        avionicsAircraftColors: {},
        hiddenAvionicsAircraft: [],
        flights: Array.isArray(d.flights)
          ? d.flights.map((f, fIdx) => {
              const infoSections = sanitizeFlightInfoSections(f.infoSections);
              const targetColors = sanitizeHighlightTargetColors(f.highlightTargetColors);
              const taskStr =
                String(f.task ?? '').trim() || infoSections.map((s) => s.text).join('\n');
              const rawFlight: Flight = {
                id: `fl_${idPrefix}_${dIdx}_${fIdx}`,
                sp: String(f.sp ?? '---').trim() || '---',
                reserveSp: cleanBackupSp(f.reserveSp),
                startTime: String(f.startTime ?? '').trim(),
                endTime: String(f.endTime ?? '').trim(),
                route: String(f.route ?? '').trim(),
                task: taskStr,
                ...(infoSections.length > 0 ? { infoSections } : {}),
                crew: String(f.crew ?? '').trim(),
                preFlightService: '',
                postFlightService: '',
                highlightColor: sanitizeHighlightColor(f.highlightColor),
                highlightTargets: emptyHighlightTargets(
                  typeof f.highlightTargets === 'object' && f.highlightTargets !== null
                    ? (f.highlightTargets as Record<string, boolean>)
                    : {}
                ),
                ...(Object.keys(targetColors).length > 0
                  ? { highlightTargetColors: targetColors }
                  : {}),
              };
              return stripFlightService(rawFlight).flight;
            })
          : [],
      }))
    );

    const importedDates = [...new Set(sanitizedDays.map((d) => d.date))].sort();
    const sortedTargets = [...new Set(targetDates)].sort();
    const datesMatch =
      sortedTargets.length === importedDates.length &&
      sortedTargets.every((d, i) => d === importedDates[i]);

    if (!datesMatch) {
      return {
        ok: false,
        reason: 'mismatch',
        targetDates: sortedTargets,
        importedDates,
      };
    }

    const statuses = Array.isArray(parsed.statuses)
      ? parsed.statuses.map((s) => String(s ?? '').trim()).filter(Boolean)
      : [];

    return {
      ok: true,
      days: sanitizedDays,
      statuses,
      showSingleDayHeader:
        typeof parsed.showSingleDayHeader === 'boolean' ? parsed.showSingleDayHeader : undefined,
    };
  } catch {
    return {
      ok: false,
      reason: 'invalid',
      message: 'Nieprawidłowy plik lub tekst planu. Upewnij się, że wybrano plik z tej aplikacji.',
    };
  }
}
