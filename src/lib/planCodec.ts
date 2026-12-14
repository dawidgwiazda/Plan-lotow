import {
  hasAnyDayAvionicsData,
  sanitizeAvionicsAircraftColors,
  sanitizeAvionicsHeart,
  sanitizeAvionicsMaintenance,
  sanitizeAvionicsShiftColors,
  sanitizeAvionicsShifts,
  sanitizeExtraAvionicsAircraft,
  sanitizeHiddenAvionicsAircraft,
} from './avionics';
import {
  sanitizeFlightInfoSections,
  sanitizeHighlightTargetColors,
} from './highlightColors';
import {
  hasAnyDayMaintenanceData,
  sanitizeAircraftMaintenance,
  sanitizeDayMaintenanceShifts,
  sanitizeHiddenMaintenanceAircraft,
  sanitizeMaintenanceHeart,
  sanitizeMaintenanceNotes,
  stripFlightService,
} from './maintenance';
import {
  cleanBackupSp,
  computeScheduleSubtitle,
  emptyHighlightTargets,
  isValidIsoDate,
  mergeDaysByDate,
  pluralizeFlights,
  sanitizeHighlightColor,
  toIsoDate,
} from './schedule';
import type { ArchiveMap, Flight, ScheduleDay, ScheduleState } from './types';

export const PLAN_START_MARKER = '---DANE-START---';
export const PLAN_END_MARKER = '---DANE-KONIEC---';

export interface SharePlanOptions {
  includePisMaintenance?: boolean;
  includeAvionicsMaintenance?: boolean;
}

export interface IncludedMaintenanceModules {
  pis: boolean;
  avionics: boolean;
}

export interface DateOccupancyInfo {
  date: string;
  flightCount: number;
  hasFlights: boolean;
  hasPis: boolean;
  hasAvionics: boolean;
  hasAny: boolean;
}

export function inspectDatesExistingData(
  isoDates: string[],
  archive: ArchiveMap,
  activeDays: ScheduleDay[] = []
): DateOccupancyInfo[] {
  const uniqueDates = [...new Set(isoDates.filter(isValidIsoDate))].sort();
  return uniqueDates.map((iso) => {
    const activeDay = activeDays.find((d) => d.date === iso);
    const archived = archive[iso];
    const activeFlights = activeDay?.flights?.length ?? 0;
    const archiveFlights = archived?.flights?.length ?? 0;
    const flightCount = Math.max(activeFlights, archiveFlights);
    const hasFlights = flightCount > 0;
    const hasPis = hasAnyDayMaintenanceData(activeDay) || hasAnyDayMaintenanceData(archived);
    const hasAvionics = hasAnyDayAvionicsData(activeDay) || hasAnyDayAvionicsData(archived);
    return {
      date: iso,
      flightCount,
      hasFlights,
      hasPis,
      hasAvionics,
      hasAny: hasFlights || hasPis || hasAvionics,
    };
  });
}

export function formatOccupancyDetails(info: DateOccupancyInfo): string {
  const parts: string[] = [];
  if (info.hasFlights) parts.push(`plan lotów (${pluralizeFlights(info.flightCount)})`);
  if (info.hasPis) parts.push('obsługi PiS');
  if (info.hasAvionics) parts.push('obsługi Awionika');
  return parts.join(', ');
}

export function formatIncludedModulesLabel(modules: IncludedMaintenanceModules): string {
  if (modules.pis && modules.avionics) return 'obsługi PiS oraz obsługi Awionika';
  if (modules.pis) return 'obsługi PiS';
  if (modules.avionics) return 'obsługi Awionika';
  return '';
}

export function buildSharePlanText(
  state: ScheduleState,
  options: SharePlanOptions = {}
): string {
  const includePis = Boolean(options.includePisMaintenance);
  const includeAvionics = Boolean(options.includeAvionicsMaintenance);

  const shareableDays = state.days.map((day) => {
    const baseDay: Record<string, unknown> = {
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
    };

    if (includePis) {
      baseDay.aircraftMaintenance = sanitizeAircraftMaintenance(day.aircraftMaintenance);
      baseDay.maintenanceShifts = sanitizeDayMaintenanceShifts(day.maintenanceShifts);
      baseDay.maintenanceHeart = sanitizeMaintenanceHeart(day.maintenanceHeart);
      baseDay.maintenanceNotes = sanitizeMaintenanceNotes(day.maintenanceNotes);
      baseDay.hiddenMaintenanceAircraft = sanitizeHiddenMaintenanceAircraft(
        day.hiddenMaintenanceAircraft
      );
    }

    if (includeAvionics) {
      baseDay.avionicsShifts = sanitizeAvionicsShifts(day.avionicsShifts);
      baseDay.avionicsShiftColors = sanitizeAvionicsShiftColors(day.avionicsShiftColors);
      baseDay.avionicsHeart = sanitizeAvionicsHeart(day.avionicsHeart);
      baseDay.avionicsHeartColor = sanitizeHighlightColor(day.avionicsHeartColor);
      baseDay.avionicsMaintenance = sanitizeAvionicsMaintenance(day.avionicsMaintenance);
      baseDay.avionicsAircraftColors = sanitizeAvionicsAircraftColors(day.avionicsAircraftColors);
      baseDay.hiddenAvionicsAircraft = sanitizeHiddenAvionicsAircraft(day.hiddenAvionicsAircraft);
      baseDay.extraAvionicsAircraft = sanitizeExtraAvionicsAircraft(day.extraAvionicsAircraft);
    }

    return baseDay;
  });

  const includedModules: IncludedMaintenanceModules = {
    pis: includePis,
    avionics: includeAvionics,
  };

  const payload = {
    format: 'HARMONOGRAM_LOTOW_PLAN',
    version: 4,
    exportedAt: new Date().toISOString(),
    showSingleDayHeader: Boolean(state.showSingleDayHeader),
    includedModules,
    days: shareableDays,
    statuses: state.statuses || [],
  };

  const modulesLabel = formatIncludedModulesLabel(includedModules);
  const lines = [
    '=== HARMONOGRAM LOTÓW — PLIK DO EDYCJI ===',
    computeScheduleSubtitle(state.days),
    ...(modulesLabel ? [`Załączone moduły: ${modulesLabel}`] : []),
    'Zaznacz dokładnie ten dzień w Kalendarzu w aplikacji Harmonogram Lotów -> Wczytaj plan z pliku.',
    PLAN_START_MARKER,
    JSON.stringify(payload),
    PLAN_END_MARKER,
  ];
  return lines.join('\n');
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
      includedModules: IncludedMaintenanceModules;
    }
  | {
      ok: false;
      reason: 'mismatch';
      targetDates: string[];
      importedDates: string[];
      includedModules: IncludedMaintenanceModules;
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
      includedModules?: { pis?: unknown; avionics?: unknown };
      days?: Array<Record<string, unknown>>;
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

    const includedModules: IncludedMaintenanceModules = {
      pis: parsed.includedModules?.pis === true,
      avionics: parsed.includedModules?.avionics === true,
    };

    const sanitizedDays: ScheduleDay[] = mergeDaysByDate(
      parsed.days.map((d, dIdx) => ({
        id: `day_${idPrefix}_${dIdx}`,
        date: isValidIsoDate(d.date) ? d.date : toIsoDate(new Date()),
        aircraftMaintenance: includedModules.pis
          ? sanitizeAircraftMaintenance(d.aircraftMaintenance)
          : {},
        maintenanceShifts: includedModules.pis
          ? sanitizeDayMaintenanceShifts(d.maintenanceShifts)
          : {},
        maintenanceHeart: includedModules.pis ? sanitizeMaintenanceHeart(d.maintenanceHeart) : '',
        maintenanceNotes: includedModules.pis ? sanitizeMaintenanceNotes(d.maintenanceNotes) : [],
        hiddenMaintenanceAircraft: includedModules.pis
          ? sanitizeHiddenMaintenanceAircraft(d.hiddenMaintenanceAircraft)
          : [],
        avionicsShifts: includedModules.avionics ? sanitizeAvionicsShifts(d.avionicsShifts) : [],
        avionicsShiftColors: includedModules.avionics
          ? sanitizeAvionicsShiftColors(d.avionicsShiftColors)
          : [],
        avionicsHeart: includedModules.avionics ? sanitizeAvionicsHeart(d.avionicsHeart) : '',
        avionicsHeartColor: includedModules.avionics
          ? sanitizeHighlightColor(d.avionicsHeartColor)
          : '',
        avionicsMaintenance: includedModules.avionics
          ? sanitizeAvionicsMaintenance(d.avionicsMaintenance)
          : {},
        avionicsAircraftColors: includedModules.avionics
          ? sanitizeAvionicsAircraftColors(d.avionicsAircraftColors)
          : {},
        hiddenAvionicsAircraft: includedModules.avionics
          ? sanitizeHiddenAvionicsAircraft(d.hiddenAvionicsAircraft)
          : [],
        extraAvionicsAircraft: includedModules.avionics
          ? sanitizeExtraAvionicsAircraft(d.extraAvionicsAircraft)
          : [],
        flights: Array.isArray(d.flights)
          ? (d.flights as Array<Record<string, unknown>>).map((f, fIdx) => {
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
        includedModules,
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
      includedModules,
    };
  } catch {
    return {
      ok: false,
      reason: 'invalid',
      message: 'Nieprawidłowy plik lub tekst planu. Upewnij się, że wybrano plik z tej aplikacji.',
    };
  }
}
