export type TabId = 'calendar' | 'flights' | 'preview' | 'settings';

export type HighlightColor = '' | '#F59E0B' | '#EF4444' | '#22C55E' | '#38BDF8' | '#A855F7';

export type ClassicHighlightColor = '' | '#F59E0B' | '#EF4444';

export type HighlightTargetKey =
  | 'card'
  | 'sp'
  | 'reserveSp'
  | 'time'
  | 'route'
  | 'crew'
  | 'task'
  | 'service';

export interface HighlightTargets {
  card: boolean;
  sp: boolean;
  reserveSp: boolean;
  time: boolean;
  route: boolean;
  crew: boolean;
  task: boolean;
  service: boolean;
}

export type HighlightTargetColors = Partial<Record<HighlightTargetKey, HighlightColor>>;

export interface FlightInfoSection {
  text: string;
  color?: HighlightColor;
}

export interface Flight {
  id: string;
  sp: string;
  reserveSp: string;
  startTime: string;
  endTime: string;
  route: string;
  task: string;
  infoSections?: FlightInfoSection[];
  crew: string;
  preFlightService?: string;
  postFlightService?: string;
  highlightColor: HighlightColor;
  highlightTargets: HighlightTargets;
  highlightTargetColors?: HighlightTargetColors;
}

export type MaintenanceShiftNumber = 2 | 3 | 4;

export type MaintenanceShiftRoman = 'II' | 'III' | 'IV';

export interface AircraftMaintenanceEntry {
  pre: string;
  post: string;
}

export type AircraftMaintenanceField = 'pre' | 'post';

export type AircraftMaintenanceMap = Record<string, AircraftMaintenanceEntry>;

export type AvionicsMaintenanceMap = Record<string, string>;

export type AvionicsAircraftColorsMap = Record<string, HighlightColor>;

export interface DayMaintenanceShifts {
  shift2?: string;
  shift2Time?: string;
  shift3?: string;
  shift3Time?: string;
  shift4?: string;
  shift4Time?: string;
}

export type DayMaintenanceShiftField = keyof DayMaintenanceShifts;

export interface ScheduleDay {
  id: string;
  date: string; // YYYY-MM-DD
  flights: Flight[];
  aircraftMaintenance?: AircraftMaintenanceMap;
  maintenanceShifts?: DayMaintenanceShifts;
  maintenanceHeart?: string;
  maintenanceNotes?: string[];
  hiddenMaintenanceAircraft?: string[];
  avionicsShifts?: string[];
  avionicsShiftColors?: HighlightColor[];
  avionicsHeart?: string;
  avionicsHeartColor?: HighlightColor;
  avionicsMaintenance?: AvionicsMaintenanceMap;
  avionicsAircraftColors?: AvionicsAircraftColorsMap;
  hiddenAvionicsAircraft?: string[];
  extraAvionicsAircraft?: string[];
}

export interface ScheduleState {
  showSingleDayHeader: boolean;
  days: ScheduleDay[];
  statuses: string[];
}

export interface ArchiveEntry {
  date: string;
  flights: Flight[];
  aircraftMaintenance?: AircraftMaintenanceMap;
  maintenanceShifts?: DayMaintenanceShifts;
  maintenanceHeart?: string;
  maintenanceNotes?: string[];
  hiddenMaintenanceAircraft?: string[];
  avionicsShifts?: string[];
  avionicsShiftColors?: HighlightColor[];
  avionicsHeart?: string;
  avionicsHeartColor?: HighlightColor;
  avionicsMaintenance?: AvionicsMaintenanceMap;
  avionicsAircraftColors?: AvionicsAircraftColorsMap;
  hiddenAvionicsAircraft?: string[];
  extraAvionicsAircraft?: string[];
  updatedAt: number;
}

export type ArchiveMap = Record<string, ArchiveEntry>;

export type StatusHistoryMap = Record<string, string[]>;

export type PngFormatMode = 'fit9x16' | 'longScroll';

export type BooleanSettingKey =
  | 'showC295'
  | 'showM28'
  | 'showMaintenance'
  | 'showAvionicsMaintenance'
  | 'colorAircraftNumbers'
  | 'swapHeaderOrder'
  | 'includePisMaintenanceInShare'
  | 'includeAvionicsMaintenanceInShare';

export interface AppSettings {
  showC295: boolean;
  showM28: boolean;
  showMaintenance: boolean;
  showAvionicsMaintenance: boolean;
  colorAircraftNumbers: boolean;
  swapHeaderOrder: boolean;
  includePisMaintenanceInShare: boolean;
  includeAvionicsMaintenanceInShare: boolean;
  pngFormatMode: PngFormatMode;
}

export const STORAGE_KEY = 'harmonogram_lotow_prod_v1';
export const ARCHIVE_STORAGE_KEY = 'harmonogram_lotow_archive_prod_v1';
export const STATUS_HISTORY_STORAGE_KEY = 'harmonogram_lotow_statuses_prod_v1';
export const SETTINGS_STORAGE_KEY = 'harmonogram_lotow_settings_prod_v1';

export const BASE_ACCENT_COLOR = '#38BDF8';
export const DAY_ACCENT_PALETTE = ['#38BDF8', '#34D399', '#A78BFA', '#F472B6'] as const;

export const HIGHLIGHT_COLORS: ReadonlyArray<{ hex: ClassicHighlightColor; label: string }> = [
  { hex: '', label: 'Brak' },
  { hex: '#F59E0B', label: 'Bursztynowy' },
  { hex: '#EF4444', label: 'Czerwony' },
];

export const MULTI_HIGHLIGHT_COLORS: ReadonlyArray<{ hex: HighlightColor; label: string }> = [
  { hex: '', label: 'Brak' },
  { hex: '#F59E0B', label: 'Bursztynowy' },
  { hex: '#EF4444', label: 'Czerwony' },
  { hex: '#22C55E', label: 'Zielony' },
  { hex: '#38BDF8', label: 'Niebieski' },
  { hex: '#A855F7', label: 'Fioletowy' },
];

export const MAX_FLIGHT_INFO_SECTIONS = 4;

export const HIGHLIGHT_TARGETS: ReadonlyArray<{ key: HighlightTargetKey; label: string }> = [
  { key: 'card', label: 'Pasek karty' },
  { key: 'sp', label: 'SP zasadniczy' },
  { key: 'reserveSp', label: 'SP zapasowy' },
  { key: 'time', label: 'Godziny' },
  { key: 'route', label: 'Trasa' },
  { key: 'crew', label: 'Załoga' },
  { key: 'task', label: 'Dodatkowe info' },
];

export const AIRCRAFT_LIST = [
  '011', '012', '013', '014', '015', '016', '017', '018',
  '020', '021', '022', '023', '024', '025', '026', '027',
  '0218', '0219', '0220', '0221', '0222', '0223', '0224', '0225',
] as const;

export const PL_DAYS = [
  'NIEDZIELA',
  'PONIEDZIAŁEK',
  'WTOREK',
  'ŚRODA',
  'CZWARTEK',
  'PIĄTEK',
  'SOBOTA',
] as const;

export const PL_MONTHS_NOM = [
  'STYCZEŃ',
  'LUTY',
  'MARZEC',
  'KWIECIEŃ',
  'MAJ',
  'CZERWIEC',
  'LIPIEC',
  'SIERPIEŃ',
  'WRZESIEŃ',
  'PAŹDZIERNIK',
  'LISTOPAD',
  'GRUDZIEŃ',
] as const;

export const PL_MONTHS_GEN = [
  'STYCZNIA',
  'LUTEGO',
  'MARCA',
  'KWIETNIA',
  'MAJA',
  'CZERWCA',
  'LIPCA',
  'SIERPNIA',
  'WRZEŚNIA',
  'PAŹDZIERNIKA',
  'LISTOPADA',
  'GRUDNIA',
] as const;
