import type { AppSettings, Flight, ScheduleDay, ScheduleState } from './types';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  showC295: true,
  showM28: true,
  showMaintenance: true,
  showAvionicsMaintenance: false,
  colorAircraftNumbers: false,
  swapHeaderOrder: false,
  includePisMaintenanceInShare: false,
  includeAvionicsMaintenanceInShare: false,
  pngFormatMode: 'fit9x16',
};

export const C295_AIRCRAFT_NUMBERS: ReadonlySet<string> = new Set([
  '011',
  '012',
  '013',
  '014',
  '015',
  '016',
  '017',
  '018',
  '020',
  '021',
  '022',
  '023',
  '024',
  '025',
  '026',
  '027',
]);

export const M28_AIRCRAFT_NUMBERS: ReadonlySet<string> = new Set([
  '0218',
  '0219',
  '0220',
  '0221',
  '0222',
  '0223',
  '0224',
  '0225',
]);

export function sanitizeAppSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_APP_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    showC295: typeof obj.showC295 === 'boolean' ? obj.showC295 : DEFAULT_APP_SETTINGS.showC295,
    showM28: typeof obj.showM28 === 'boolean' ? obj.showM28 : DEFAULT_APP_SETTINGS.showM28,
    showMaintenance:
      typeof obj.showMaintenance === 'boolean'
        ? obj.showMaintenance
        : DEFAULT_APP_SETTINGS.showMaintenance,
    showAvionicsMaintenance:
      typeof obj.showAvionicsMaintenance === 'boolean'
        ? obj.showAvionicsMaintenance
        : DEFAULT_APP_SETTINGS.showAvionicsMaintenance,
    colorAircraftNumbers:
      typeof obj.colorAircraftNumbers === 'boolean'
        ? obj.colorAircraftNumbers
        : DEFAULT_APP_SETTINGS.colorAircraftNumbers,
    swapHeaderOrder:
      typeof obj.swapHeaderOrder === 'boolean'
        ? obj.swapHeaderOrder
        : DEFAULT_APP_SETTINGS.swapHeaderOrder,
    includePisMaintenanceInShare:
      typeof obj.includePisMaintenanceInShare === 'boolean'
        ? obj.includePisMaintenanceInShare
        : DEFAULT_APP_SETTINGS.includePisMaintenanceInShare,
    includeAvionicsMaintenanceInShare:
      typeof obj.includeAvionicsMaintenanceInShare === 'boolean'
        ? obj.includeAvionicsMaintenanceInShare
        : DEFAULT_APP_SETTINGS.includeAvionicsMaintenanceInShare,
    pngFormatMode:
      obj.pngFormatMode === 'longScroll' || obj.pngFormatMode === 'fit9x16'
        ? obj.pngFormatMode
        : DEFAULT_APP_SETTINGS.pngFormatMode,
  };
}

/**
 * Extracts individual numeric aircraft identifiers from primary or reserve SP strings.
 * Handles reserve "Z" prefixes in any form ("Z 0222", "Z0222", "z.0218", "0221 / Z 027")
 * and multi-aircraft lists ("016, 018, 027", "011.012") without substring false positives.
 */
export function extractAircraftNumbers(raw?: string | null): string[] {
  const str = String(raw ?? '').trim();
  if (!str) return [];
  const parts = str.split(/[\s,.;/|+\-():]+/).filter(Boolean);
  const numbers: string[] = [];
  for (const part of parts) {
    const cleaned = part.replace(/^z/i, '').trim();
    if (/^\d+$/.test(cleaned)) {
      numbers.push(cleaned);
    }
  }
  return numbers;
}

function getFlightAircraftNumbers(flight: Pick<Flight, 'sp' | 'reserveSp'>): string[] {
  return [...extractAircraftNumbers(flight.sp), ...extractAircraftNumbers(flight.reserveSp)];
}

/**
 * Returns true if any aircraft number in the flight's primary or reserve SP
 * belongs to the C295 fleet (011–018, 020–027).
 */
export function isC295Flight(flight: Pick<Flight, 'sp' | 'reserveSp'>): boolean {
  return getFlightAircraftNumbers(flight).some((num) => C295_AIRCRAFT_NUMBERS.has(num));
}

/**
 * Returns true if any aircraft number in the flight's primary or reserve SP
 * belongs to the M28 fleet (0218–0225).
 */
export function isM28Flight(flight: Pick<Flight, 'sp' | 'reserveSp'>): boolean {
  return getFlightAircraftNumbers(flight).some((num) => M28_AIRCRAFT_NUMBERS.has(num));
}

/**
 * Determines whether a flight should be visible in PNG preview under active C295 / M28 settings:
 * - C295 ON  + M28 ON  -> all flights visible
 * - C295 ON  + M28 OFF -> show flights containing any C295 number (011–018, 020–027) as primary or reserve
 * - C295 OFF + M28 ON  -> show flights containing any M28 number (0218–0225) as primary or reserve
 * - C295 OFF + M28 OFF -> hide all flights
 */
export function shouldShowFlight(
  flight: Pick<Flight, 'sp' | 'reserveSp'>,
  settings: Pick<AppSettings, 'showC295' | 'showM28'>
): boolean {
  if (!settings.showC295 && !settings.showM28) return false;
  if (settings.showC295 && settings.showM28) return true;
  return (settings.showC295 && isC295Flight(flight)) || (settings.showM28 && isM28Flight(flight));
}

export function filterFlights(
  flights: Flight[],
  settings: Pick<AppSettings, 'showC295' | 'showM28'>
): Flight[] {
  if (!settings.showC295 && !settings.showM28) return [];
  if (settings.showC295 && settings.showM28) return flights;
  return flights.filter((f) => shouldShowFlight(f, settings));
}

function filterExtraAvionicsAircraftByFleet(
  extra: string[] | undefined,
  settings: Pick<AppSettings, 'showC295' | 'showM28'>
): string[] {
  if (!Array.isArray(extra) || extra.length === 0) return [];
  if (!settings.showC295 && !settings.showM28) return [];
  if (settings.showC295 && settings.showM28) return extra;
  return extra.filter((sp) => {
    const isC295 = C295_AIRCRAFT_NUMBERS.has(sp);
    const isM28 = M28_AIRCRAFT_NUMBERS.has(sp);
    if (!isC295 && !isM28) return true;
    return (settings.showC295 && isC295) || (settings.showM28 && isM28);
  });
}

export function filterScheduleDays(
  days: ScheduleDay[],
  settings: Pick<AppSettings, 'showC295' | 'showM28'> & {
    showMaintenance?: boolean;
    showAvionicsMaintenance?: boolean;
  }
): ScheduleDay[] {
  const showMaintenance = settings.showMaintenance !== false;
  const showAvionics = settings.showAvionicsMaintenance === true;
  if (!settings.showC295 && !settings.showM28) {
    return days.map((d) => ({
      ...d,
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
    }));
  }
  if (settings.showC295 && settings.showM28 && showMaintenance && showAvionics) return days;
  return days.map((d) => ({
    ...d,
    flights: filterFlights(d.flights, settings),
    aircraftMaintenance: showMaintenance ? d.aircraftMaintenance : {},
    maintenanceShifts: showMaintenance ? d.maintenanceShifts : {},
    maintenanceHeart: showMaintenance ? d.maintenanceHeart : '',
    maintenanceNotes: showMaintenance ? d.maintenanceNotes : [],
    hiddenMaintenanceAircraft: showMaintenance ? d.hiddenMaintenanceAircraft : [],
    avionicsShifts: showAvionics ? d.avionicsShifts : [],
    avionicsShiftColors: showAvionics ? d.avionicsShiftColors : [],
    avionicsHeart: showAvionics ? d.avionicsHeart : '',
    avionicsHeartColor: showAvionics ? d.avionicsHeartColor : '',
    avionicsMaintenance: showAvionics ? d.avionicsMaintenance : {},
    avionicsAircraftColors: showAvionics ? d.avionicsAircraftColors : {},
    hiddenAvionicsAircraft: showAvionics ? d.hiddenAvionicsAircraft : [],
    extraAvionicsAircraft: showAvionics
      ? filterExtraAvionicsAircraftByFleet(d.extraAvionicsAircraft, settings)
      : [],
  }));
}

export function filterScheduleState(
  state: ScheduleState,
  settings: Pick<AppSettings, 'showC295' | 'showM28'> & {
    showMaintenance?: boolean;
    showAvionicsMaintenance?: boolean;
  }
): ScheduleState {
  const showMaintenance = settings.showMaintenance !== false;
  const showAvionics = settings.showAvionicsMaintenance === true;
  if (!settings.showC295 && !settings.showM28) {
    return {
      ...state,
      days: state.days.map((d) => ({
        ...d,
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
      })),
      statuses: [],
    };
  }
  if (settings.showC295 && settings.showM28 && showMaintenance && showAvionics) return state;
  return {
    ...state,
    days: filterScheduleDays(state.days, settings),
  };
}
