import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Image as ImageIcon, List, Settings } from 'lucide-react';
import { AirplaneIcon } from './components/AirplaneIcon';
import { CalendarTab } from './components/CalendarTab';
import { ConfirmModal } from './components/ConfirmModal';
import { FlightModal } from './components/FlightModal';
import { FlightsTab } from './components/FlightsTab';
import { ImportPlanModal } from './components/ImportPlanModal';
import { MoveFlightModal } from './components/MoveFlightModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PreviewTab } from './components/PreviewTab';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsTab } from './components/SettingsTab';
import { ShareModal } from './components/ShareModal';
import {
  DEFAULT_APP_SETTINGS,
  filterScheduleState,
  sanitizeAppSettings,
} from './lib/aircraftFilter';
import {
  cloneAvionicsAircraftColors,
  cloneAvionicsMaintenance,
  cloneAvionicsShiftColors,
  cloneAvionicsShifts,
  hasAnyDayAvionicsData,
  hasAvionicsHeartContent,
  hasAvionicsShiftsContent,
  removeAvionicsShiftAt,
  removeAvionicsShiftColorAt,
  sanitizeAvionicsAircraftColors,
  sanitizeAvionicsHeart,
  sanitizeAvionicsShiftColors,
  sanitizeExtraAvionicsAircraft,
  sanitizeHiddenAvionicsAircraft,
} from './lib/avionics';
import { sanitizeHighlightColor } from './lib/highlightColors';
import {
  BACK_GUARD_ACTIVE,
  BACK_GUARD_BASE,
  isGuardHistoryState,
  resolveBackNavigation,
  type BackNavSnapshot,
} from './lib/backNavigation';
import { renderScheduleCanvas } from './lib/canvasRenderer';
import {
  cloneAircraftMaintenance,
  cloneDayMaintenanceShifts,
  collectScheduledAircraftForDay,
  hasAircraftMaintenanceContent,
  hasAnyDayMaintenanceData,
  hasDayMaintenanceShiftsContent,
  removeDayMaintenanceShiftSlot,
  sanitizeHiddenMaintenanceAircraft,
  sanitizeMaintenanceHeart,
  sanitizeMaintenanceNotes,
  stripFlightService,
} from './lib/maintenance';
import {
  buildSharePlanText,
  formatIncludedModulesLabel,
  getPlanFilename,
  getPngFilename,
  inspectDatesExistingData,
  type IncludedMaintenanceModules,
} from './lib/planCodec';
import {
  buildArchiveEntryFromDay,
  computeScheduleSubtitle,
  createScheduleDayFromArchive,
  createUniqueId,
  extractTransferredAvionicsMaintenance,
  findNextEmptyArchiveDate,
  formatDayHeaderLabel,
  formatSpDisplay,
  getInitialEmptyState,
  isValidIsoDate,
  mergeDaysByDate,
  mergeTransferredAvionicsMaintenance,
  moveFlightBetweenDays,
  parseIsoDate,
  pluralizeDays,
  pluralizeFlights,
  pruneDayOrphanedAircraftData,
  sanitizeArchiveMap,
  toIsoDate,
} from './lib/schedule';
import {
  addStatusFromDate,
  deleteStatusFromDate,
  getStatusAnchorDate,
  resolveStatusesForDays,
  sanitizeStatusHistory,
  setStatusesSnapshotAtDate,
  updateStatusFromDate,
} from './lib/statusTimeline';
import {
  ARCHIVE_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  STATUS_HISTORY_STORAGE_KEY,
  STORAGE_KEY,
  type AircraftMaintenanceField,
  type AppSettings,
  type ArchiveMap,
  type BooleanSettingKey,
  type DayMaintenanceShiftField,
  type Flight,
  type HighlightColor,
  type PngFormatMode,
  type ScheduleDay,
  type ScheduleState,
  type StatusHistoryMap,
  type TabId,
} from './lib/types';

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, val: string): void {
  try {
    localStorage.setItem(key, val);
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function loadInitialState(): ScheduleState {
  try {
    const raw = safeGetStorage(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ScheduleState;
      if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0) {
        const mergedDays = mergeDaysByDate(parsed.days);
        if (mergedDays.length > 0) {
          return {
            showSingleDayHeader: Boolean(parsed.showSingleDayHeader),
            days: mergedDays,
            statuses: Array.isArray(parsed.statuses)
              ? parsed.statuses.map((s) => String(s ?? '').trim()).filter(Boolean)
              : [],
          };
        }
      }
    }
  } catch {
    // Fallback to clean empty state
  }
  return getInitialEmptyState();
}

function loadInitialArchive(initialState: ScheduleState): ArchiveMap {
  const raw = safeGetStorage(ARCHIVE_STORAGE_KEY);
  try {
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return sanitizeArchiveMap(parsed);
      }
    }
  } catch {
    // Fallback in memory without overwriting existing raw storage
  }
  const seeded: ArchiveMap = {};
  initialState.days.forEach((d) => {
    const entry = buildArchiveEntryFromDay(d);
    if (entry) seeded[d.date] = entry;
  });
  if (raw === null) {
    safeSetStorage(ARCHIVE_STORAGE_KEY, JSON.stringify(seeded));
  }
  return seeded;
}

function loadInitialStatusHistory(initialState: ScheduleState): {
  history: StatusHistoryMap;
  fromStorage: boolean;
} {
  const raw = safeGetStorage(STATUS_HISTORY_STORAGE_KEY);
  try {
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { history: sanitizeStatusHistory(parsed), fromStorage: true };
      }
    }
  } catch {
    // Fallback in memory without overwriting existing raw storage
  }
  const seeded: StatusHistoryMap = {};
  const anchor = getStatusAnchorDate(initialState.days);
  if (anchor && initialState.statuses.length > 0) {
    seeded[anchor] = [...initialState.statuses];
    if (raw === null) {
      safeSetStorage(STATUS_HISTORY_STORAGE_KEY, JSON.stringify(seeded));
    }
  }
  return { history: seeded, fromStorage: false };
}

function loadInitialSettings(): AppSettings {
  try {
    const raw = safeGetStorage(SETTINGS_STORAGE_KEY);
    if (raw) {
      return sanitizeAppSettings(JSON.parse(raw));
    }
  } catch {
    // Fallback to defaults
  }
  return { ...DEFAULT_APP_SETTINGS };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function App() {
  const [initialBoot] = useState(() => {
    const baseState = loadInitialState();
    const initialArchive = loadInitialArchive(baseState);
    const { history: initialStatusHistory, fromStorage } = loadInitialStatusHistory(baseState);
    const reconciledState: ScheduleState = fromStorage
      ? { ...baseState, statuses: resolveStatusesForDays(initialStatusHistory, baseState.days) }
      : baseState;
    const initialSettings = loadInitialSettings();
    return { reconciledState, initialArchive, initialStatusHistory, initialSettings };
  });

  const [state, setState] = useState<ScheduleState>(initialBoot.reconciledState);
  const [archive, setArchive] = useState<ArchiveMap>(initialBoot.initialArchive);
  const [statusHistory, setStatusHistory] = useState<StatusHistoryMap>(
    initialBoot.initialStatusHistory
  );
  const [settings, setSettings] = useState<AppSettings>(initialBoot.initialSettings);
  const [activeTab, setActiveTab] = useState<TabId>('calendar');

  const previewState = useMemo(() => filterScheduleState(state, settings), [state, settings]);

  const handleToggleSetting = useCallback((key: BooleanSettingKey) => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, [key]: !prev[key] };
      safeSetStorage(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const handleChangePngFormatMode = useCallback((mode: PngFormatMode) => {
    setSettings((prev) => {
      if (prev.pngFormatMode === mode) return prev;
      const next: AppSettings = { ...prev, pngFormatMode: mode };
      safeSetStorage(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const initDate = parseIsoDate(state.days[0]?.date);
  const [calViewYear, setCalViewYear] = useState(initDate.getFullYear());
  const [calViewMonth, setCalViewMonth] = useState(initDate.getMonth());
  const [calSelectedDate, setCalSelectedDate] = useState(toIsoDate(initDate));
  const [calMultiMode, setCalMultiMode] = useState(false);
  const [calMultiDates, setCalMultiDates] = useState<string[]>([]);
  const [calSelectionPending, setCalSelectionPending] = useState(false);

  // Modals
  const [flightModalCtx, setFlightModalCtx] = useState<{
    dayId: string;
    flightId: string | null;
  } | null>(null);
  const [moveFlightCtx, setMoveFlightCtx] = useState<{
    dayId: string;
    flightId: string;
  } | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pendingDeleteArchiveDate, setPendingDeleteArchiveDate] = useState<string | null>(null);
  const [pendingDeleteFlight, setPendingDeleteFlight] = useState<{
    dayId: string;
    flightId: string;
    spLabel: string;
    routeSummary: string;
  } | null>(null);
  const [pendingDismissAircraft, setPendingDismissAircraft] = useState<{
    dayId: string;
    sp: string;
    scope: 'pis' | 'avionics';
  } | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);

  // Toast
  const [toast, setToast] = useState<{ msg: string; type: 'info' | 'success' | 'error' } | null>(
    null
  );
  const toastTimerRef = useRef<number | null>(null);
  const exitFallbackTimerRef = useRef<number | null>(null);
  const exitingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const showToast = useCallback((msg: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ msg, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (exitFallbackTimerRef.current) window.clearTimeout(exitFallbackTimerRef.current);
    };
  }, []);

  const ensureBackGuard = useCallback(() => {
    if (typeof window === 'undefined' || !window.history) return;
    exitingRef.current = false;
    if (exitFallbackTimerRef.current) {
      window.clearTimeout(exitFallbackTimerRef.current);
      exitFallbackTimerRef.current = null;
    }
    try {
      if (!isGuardHistoryState(window.history.state)) {
        window.history.replaceState({ __hlNav: BACK_GUARD_BASE }, '', window.location.href);
        window.history.pushState({ __hlNav: BACK_GUARD_ACTIVE }, '', window.location.href);
      }
    } catch {
      // Ignore restricted history environments
    }
  }, []);

  const handleCancelExit = useCallback(() => {
    setConfirmExitOpen(false);
    ensureBackGuard();
  }, [ensureBackGuard]);

  const handleConfirmExit = useCallback(() => {
    exitingRef.current = true;
    setConfirmExitOpen(false);
    try {
      window.close();
    } catch {
      // Ignore if script close is blocked
    }
    try {
      window.history.back();
    } catch {
      // Ignore history errors
    }
    if (exitFallbackTimerRef.current) window.clearTimeout(exitFallbackTimerRef.current);
    exitFallbackTimerRef.current = window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        showToast('Naciśnij jeszcze raz Wstecz, aby zamknąć aplikację.', 'info');
      }
    }, 350);
  }, [showToast]);

  const persistState = useCallback(
    (nextState: ScheduleState, syncArchive = true, allowEmptyRemoval = false) => {
      setState(nextState);
      safeSetStorage(STORAGE_KEY, JSON.stringify(nextState));

      if (syncArchive) {
        setArchive((prev) => {
          const next = { ...prev };
          nextState.days.forEach((d) => {
            if (!d.date) return;
            const entry = buildArchiveEntryFromDay(d);
            if (entry) {
              next[d.date] = entry;
            } else if (allowEmptyRemoval && next[d.date]) {
              delete next[d.date];
            }
          });
          safeSetStorage(ARCHIVE_STORAGE_KEY, JSON.stringify(next));
          return next;
        });
      }
    },
    []
  );

  const persistStatusHistory = useCallback((nextHistory: StatusHistoryMap) => {
    setStatusHistory(nextHistory);
    safeSetStorage(STATUS_HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
  }, []);

  // Close topmost modal on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (confirmExitOpen) handleCancelExit();
      else if (pendingDismissAircraft) setPendingDismissAircraft(null);
      else if (pendingDeleteFlight) setPendingDeleteFlight(null);
      else if (moveFlightCtx) setMoveFlightCtx(null);
      else if (flightModalCtx) setFlightModalCtx(null);
      else if (shareModalOpen) setShareModalOpen(false);
      else if (importModalOpen) setImportModalOpen(false);
      else if (confirmClearOpen) setConfirmClearOpen(false);
      else if (pendingDeleteArchiveDate) setPendingDeleteArchiveDate(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    confirmExitOpen,
    handleCancelExit,
    pendingDismissAircraft,
    pendingDeleteFlight,
    moveFlightCtx,
    flightModalCtx,
    shareModalOpen,
    importModalOpen,
    confirmClearOpen,
    pendingDeleteArchiveDate,
  ]);

  const backSnapshotRef = useRef<BackNavSnapshot>({
    activeTab: 'calendar',
    confirmExitOpen: false,
    hasPendingDismissAircraft: false,
    hasPendingDeleteFlight: false,
    hasMoveFlightModal: false,
    hasFlightModal: false,
    hasShareModal: false,
    hasImportModal: false,
    hasConfirmClearModal: false,
    hasPendingDeleteArchiveModal: false,
  });

  backSnapshotRef.current = {
    activeTab,
    confirmExitOpen,
    hasPendingDismissAircraft: Boolean(pendingDismissAircraft),
    hasPendingDeleteFlight: Boolean(pendingDeleteFlight),
    hasMoveFlightModal: Boolean(moveFlightCtx),
    hasFlightModal: Boolean(flightModalCtx),
    hasShareModal: shareModalOpen,
    hasImportModal: importModalOpen,
    hasConfirmClearModal: confirmClearOpen,
    hasPendingDeleteArchiveModal: Boolean(pendingDeleteArchiveDate),
  };

  // Android hardware Back button / edge-swipe gesture handler
  useEffect(() => {
    ensureBackGuard();

    const onPopState = (e: PopStateEvent) => {
      if (exitingRef.current) return;
      if (isGuardHistoryState(e.state)) return;

      const action = resolveBackNavigation(backSnapshotRef.current);
      if (action.type === 'close-modal') {
        switch (action.modal) {
          case 'pendingDismissAircraft':
            setPendingDismissAircraft(null);
            break;
          case 'pendingDeleteFlight':
            setPendingDeleteFlight(null);
            break;
          case 'moveFlight':
            setMoveFlightCtx(null);
            break;
          case 'flight':
            setFlightModalCtx(null);
            break;
          case 'share':
            setShareModalOpen(false);
            break;
          case 'import':
            setImportModalOpen(false);
            break;
          case 'confirmClear':
            setConfirmClearOpen(false);
            break;
          case 'pendingDeleteArchive':
            setPendingDeleteArchiveDate(null);
            break;
        }
        ensureBackGuard();
        return;
      }

      if (action.type === 'go-calendar') {
        setActiveTab('calendar');
        window.scrollTo({ top: 0, behavior: 'instant' });
        ensureBackGuard();
        return;
      }

      if (action.type === 'confirm-exit') {
        setConfirmExitOpen(true);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [ensureBackGuard]);

  const applyPendingCalendarSelection = useCallback(() => {
    if (!calSelectionPending) return;
    setCalSelectionPending(false);

    const datesToOpen =
      calMultiMode && calMultiDates.length > 0
        ? [...calMultiDates].sort()
        : !calMultiMode && calSelectedDate
          ? [calSelectedDate]
          : [];
    if (datesToOpen.length === 0) return;

    const nextDays: ScheduleDay[] = datesToOpen.map((isoDate) =>
      createScheduleDayFromArchive(isoDate, archive)
    );
    persistState(
      { ...state, days: nextDays, statuses: resolveStatusesForDays(statusHistory, nextDays) },
      false
    );
  }, [
    calSelectionPending,
    calMultiMode,
    calMultiDates,
    calSelectedDate,
    archive,
    statusHistory,
    state,
    persistState,
  ]);

  const switchTab = useCallback(
    (tab: TabId) => {
      ensureBackGuard();
      if (activeTab === 'calendar' && (tab === 'flights' || tab === 'preview')) {
        applyPendingCalendarSelection();
      }
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [activeTab, applyPendingCalendarSelection, ensureBackGuard]
  );

  // Calendar handlers
  const handleShiftMonth = (delta: number) => {
    let m = calViewMonth + delta;
    let y = calViewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setCalViewMonth(m);
    setCalViewYear(y);
  };

  const handleJumpToday = () => {
    const today = new Date();
    setCalViewYear(today.getFullYear());
    setCalViewMonth(today.getMonth());
    setCalSelectedDate(toIsoDate(today));
    setCalSelectionPending(true);
  };

  const handleSetMultiMode = (isMulti: boolean) => {
    setCalMultiMode(isMulti);
    if (isMulti && calMultiDates.length === 0 && calSelectedDate) {
      setCalMultiDates([calSelectedDate]);
      setCalSelectionPending(true);
    } else {
      setCalSelectionPending(isMulti ? calMultiDates.length > 0 : Boolean(calSelectedDate));
    }
  };

  const handleCalendarDayClick = (isoDate: string) => {
    if (calMultiMode) {
      const next = calMultiDates.includes(isoDate)
        ? calMultiDates.filter((d) => d !== isoDate)
        : [...calMultiDates, isoDate].sort();
      setCalMultiDates(next);
      setCalSelectionPending(next.length > 0);
    } else {
      setCalSelectedDate(isoDate);
      setCalSelectionPending(true);
    }
  };

  const handleOpenSingleDay = (isoDate: string, targetTab: 'flights' | 'preview') => {
    ensureBackGuard();
    setCalSelectionPending(false);
    const openedDay = createScheduleDayFromArchive(isoDate, archive);
    const nextDays: ScheduleDay[] = [openedDay];
    persistState(
      { ...state, days: nextDays, statuses: resolveStatusesForDays(statusHistory, nextDays) },
      false
    );
    setActiveTab(targetTab);
    window.scrollTo({ top: 0, behavior: 'instant' });
    showToast(
      openedDay.flights.length > 0
        ? `Otwarto ${formatDayHeaderLabel(isoDate)} (${pluralizeFlights(openedDay.flights.length)}).`
        : `Otwarto pusty dzień: ${formatDayHeaderLabel(isoDate)}.`,
      'success'
    );
  };

  const handleOpenSelectedMultiDays = () => {
    setCalSelectionPending(false);
    if (calMultiDates.length === 0) {
      showToast('Zaznacz przynajmniej jeden dzień w kalendarzu.', 'error');
      return;
    }
    ensureBackGuard();
    const sorted = [...calMultiDates].sort();
    const nextDays: ScheduleDay[] = sorted.map((isoDate) =>
      createScheduleDayFromArchive(isoDate, archive)
    );
    persistState(
      { ...state, days: nextDays, statuses: resolveStatusesForDays(statusHistory, nextDays) },
      false
    );
    setActiveTab('flights');
    window.scrollTo({ top: 0, behavior: 'instant' });
    showToast(`Otwarto ${pluralizeDays(sorted.length)} na jednym planie.`, 'success');
  };

  const handleExecuteDeleteArchiveDay = () => {
    if (!pendingDeleteArchiveDate) return;
    const targetDate = pendingDeleteArchiveDate;
    setArchive((prev) => {
      const next = { ...prev };
      delete next[targetDate];
      safeSetStorage(ARCHIVE_STORAGE_KEY, JSON.stringify(next));
      return next;
    });

    const touched = state.days.some(
      (d) =>
        d.date === targetDate &&
        (d.flights.length > 0 ||
          hasAnyDayMaintenanceData(d) ||
          hasAnyDayAvionicsData(d) ||
          sanitizeHiddenMaintenanceAircraft(d.hiddenMaintenanceAircraft).length > 0 ||
          sanitizeHiddenAvionicsAircraft(d.hiddenAvionicsAircraft).length > 0)
    );
    if (touched) {
      const nextDays: ScheduleDay[] = state.days.map((d) =>
        d.date === targetDate
          ? {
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
            }
          : d
      );
      persistState({ ...state, days: nextDays }, false);
    }
    setPendingDeleteArchiveDate(null);
    showToast('Usunięto dzień z archiwum.', 'info');
  };

  // Flights editor handlers
  const handleAddNextDay = () => {
    const maxIso = state.days
      .map((d) => d.date)
      .filter(Boolean)
      .sort()
      .pop();
    const nextDate = maxIso ? parseIsoDate(maxIso) : new Date();
    nextDate.setDate(nextDate.getDate() + 1);
    const nextIso = toIsoDate(nextDate);
    const addedDay = createScheduleDayFromArchive(nextIso, archive);

    const nextDays = [...state.days, addedDay].sort((a, b) => a.date.localeCompare(b.date));

    persistState(
      { ...state, days: nextDays, statuses: resolveStatusesForDays(statusHistory, nextDays) },
      false
    );
    showToast(
      addedDay.flights.length > 0
        ? `Dodano dzień z archiwum (${pluralizeFlights(addedDay.flights.length)}).`
        : 'Dodano kolejny dzień do harmonogramu.',
      'success'
    );
  };

  const handleUpdateDayDate = (dayId: string, newIso: string) => {
    if (!isValidIsoDate(newIso)) return;
    const currentDay = state.days.find((d) => d.id === dayId);
    if (!currentDay || currentDay.date === newIso) return;

    if (state.days.some((d) => d.id !== dayId && d.date === newIso)) {
      showToast('Ten dzień jest już dodany w bieżącym planie.', 'error');
      return;
    }

    const oldIso = currentDay.date;
    const targetDayFromArchive = createScheduleDayFromArchive(newIso, archive);
    const currentHasPersonnelMaint =
      hasAnyDayMaintenanceData(currentDay) ||
      hasAvionicsShiftsContent(currentDay.avionicsShifts) ||
      hasAvionicsHeartContent(currentDay.avionicsHeart);

    // Prevent silently overwriting another archived day when moving a day that already has flights
    if (currentDay.flights.length > 0 && targetDayFromArchive.flights.length > 0) {
      showToast(
        `Dzień ${formatDayHeaderLabel(newIso)} ma już zapisane loty w archiwum — zmień datę z Kalendarza lub usuń tamte loty.`,
        'error'
      );
      return;
    }

    let loadedFromArchive = false;
    let movedFlightsToNewDate = false;
    let clearedAnyMaintenance = false;
    let preservedAvionicsTasks = 0;
    const nextDays = state.days
      .map((d) => {
        if (d.id !== dayId) return d;
        if (d.flights.length === 0) {
          if (
            targetDayFromArchive.flights.length > 0 ||
            hasAnyDayMaintenanceData(archive[newIso]) ||
            hasAnyDayAvionicsData(archive[newIso])
          ) {
            loadedFromArchive = true;
          }
          return {
            ...targetDayFromArchive,
            id: d.id,
          };
        }
        // Clear all personnel/shift maintenance (PiS + Avionics shift names),
        // keeping ONLY per-aircraft Avionics work descriptions for the moved aircraft.
        if (currentHasPersonnelMaint) clearedAnyMaintenance = true;
        const strippedFlights = d.flights.map((f) => {
          const { flight: cleaned, hadService } = stripFlightService(f);
          if (hadService) clearedAnyMaintenance = true;
          return cleaned;
        });
        const transferredAvionics = extractTransferredAvionicsMaintenance(d, d.flights);
        preservedAvionicsTasks = Object.keys(transferredAvionics).length;
        const sourceAvionicsColors = sanitizeAvionicsAircraftColors(d.avionicsAircraftColors);
        const transferredAvionicsColors: Record<string, HighlightColor> = {};
        for (const spNum of Object.keys(transferredAvionics)) {
          if (sourceAvionicsColors[spNum]) {
            transferredAvionicsColors[spNum] = sourceAvionicsColors[spNum];
          }
        }
        const nextAvionicsMaintenance =
          preservedAvionicsTasks > 0
            ? mergeTransferredAvionicsMaintenance(
                targetDayFromArchive.avionicsMaintenance,
                transferredAvionics
              )
            : targetDayFromArchive.avionicsMaintenance;
        const nextAvionicsAircraftColors =
          Object.keys(transferredAvionicsColors).length > 0
            ? {
                ...cloneAvionicsAircraftColors(targetDayFromArchive.avionicsAircraftColors),
                ...transferredAvionicsColors,
              }
            : targetDayFromArchive.avionicsAircraftColors;
        const nextHiddenAvionics =
          preservedAvionicsTasks > 0
            ? sanitizeHiddenAvionicsAircraft(targetDayFromArchive.hiddenAvionicsAircraft).filter(
                (sp) => !transferredAvionics[sp]
              )
            : targetDayFromArchive.hiddenAvionicsAircraft;
        movedFlightsToNewDate = true;
        return {
          ...targetDayFromArchive,
          id: d.id,
          flights: strippedFlights,
          avionicsMaintenance: nextAvionicsMaintenance,
          avionicsAircraftColors: nextAvionicsAircraftColors,
          hiddenAvionicsAircraft: nextHiddenAvionics,
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    persistState(
      { ...state, days: nextDays, statuses: resolveStatusesForDays(statusHistory, nextDays) },
      false
    );
    if (movedFlightsToNewDate) {
      setArchive((prev) => {
        const next = { ...prev };
        if (oldIso && oldIso !== newIso) delete next[oldIso];
        const movedDay = nextDays.find((d) => d.id === dayId);
        const archivedMoved = movedDay ? buildArchiveEntryFromDay(movedDay) : null;
        if (archivedMoved) {
          next[newIso] = archivedMoved;
        }
        safeSetStorage(ARCHIVE_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    }
    if (nextDays.length === 1) {
      const parsedNew = parseIsoDate(newIso);
      setCalViewYear(parsedNew.getFullYear());
      setCalViewMonth(parsedNew.getMonth());
      setCalSelectedDate(newIso);
    }
    if (loadedFromArchive) {
      showToast(`Wczytano zapisane loty z archiwum dla ${formatDayHeaderLabel(newIso)}.`, 'info');
    } else if (preservedAvionicsTasks > 0) {
      showToast(
        'Zmieniono datę — zachowano opisy prac Awionika na SP, wyczyszczono nazwiska obsługi.',
        'info'
      );
    } else if (clearedAnyMaintenance) {
      showToast(
        'Zmieniono datę dnia i wyczyszczono obsługę z poprzedniego dnia (obsługa nie przechodzi na inne dni).',
        'info'
      );
    }
  };

  const handleDeleteDay = (dayId: string) => {
    if (state.days.length <= 1) return;
    const nextDays = state.days.filter((d) => d.id !== dayId);
    persistState(
      { ...state, days: nextDays, statuses: resolveStatusesForDays(statusHistory, nextDays) },
      false
    );
    showToast('Usunięto dzień z bieżącego widoku (został w archiwum).', 'info');
  };

  const handleMoveFlight = (dayId: string, index: number, delta: number) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const target = index + delta;
      if (target < 0 || target >= d.flights.length) return d;
      const copy = [...d.flights];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return { ...d, flights: copy };
    });
    persistState({ ...state, days: nextDays }, true);
  };

  const handleSaveFlight = (
    targetDayId: string,
    flightObj: Flight,
    originalDayId: string | null
  ) => {
    let allowEmptyRemoval = false;
    const movedAcrossDays = Boolean(originalDayId && originalDayId !== targetDayId);
    const { flight: finalFlight, hadService: clearedOnDaySwitch } = movedAcrossDays
      ? stripFlightService(flightObj)
      : { flight: flightObj, hadService: false };

    const sourceDay = movedAcrossDays
      ? state.days.find((d) => d.id === originalDayId) ?? null
      : null;
    const originalFlightBeforeMove =
      sourceDay?.flights.find((f) => f.id === finalFlight.id) ?? finalFlight;
    const movedAircraft = movedAcrossDays
      ? collectScheduledAircraftForDay({ flights: [originalFlightBeforeMove] })
      : [];
    const transferredAvionics =
      movedAcrossDays && sourceDay
        ? extractTransferredAvionicsMaintenance(sourceDay, [originalFlightBeforeMove])
        : {};
    const transferredAvionicsCount = Object.keys(transferredAvionics).length;
    const sourceAvionicsColors =
      movedAcrossDays && sourceDay
        ? sanitizeAvionicsAircraftColors(sourceDay.avionicsAircraftColors)
        : {};
    const transferredAvionicsColors: Record<string, HighlightColor> = {};
    for (const spNum of Object.keys(transferredAvionics)) {
      if (sourceAvionicsColors[spNum]) {
        transferredAvionicsColors[spNum] = sourceAvionicsColors[spNum];
      }
    }

    let clearedAnyMaint = clearedOnDaySwitch;

    const nextDays = state.days.map((d) => {
      if (movedAcrossDays) {
        allowEmptyRemoval = true;
        if (d.id === originalDayId) {
          const remaining = d.flights.filter((f) => f.id !== finalFlight.id);
          const remainingAircraft = new Set(collectScheduledAircraftForDay({ flights: remaining }));
          const extraAvionicsSet = new Set(sanitizeExtraAvionicsAircraft(d.extraAvionicsAircraft));
          const nextSourceAircraftMaint = cloneAircraftMaintenance(d.aircraftMaintenance);
          const nextSourceAvionicsMaint = cloneAvionicsMaintenance(d.avionicsMaintenance);
          const nextSourceAvionicsColors = cloneAvionicsAircraftColors(d.avionicsAircraftColors);

          for (const spNum of movedAircraft) {
            if (remainingAircraft.has(spNum)) continue;
            if (nextSourceAircraftMaint[spNum]) {
              clearedAnyMaint = true;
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

          return pruneDayOrphanedAircraftData({
            ...d,
            flights: remaining,
            aircraftMaintenance: nextSourceAircraftMaint,
            avionicsMaintenance: nextSourceAvionicsMaint,
            avionicsAircraftColors: nextSourceAvionicsColors,
          });
        }
        if (d.id === targetDayId) {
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
          return {
            ...d,
            flights: [...d.flights, finalFlight],
            avionicsMaintenance: nextTargetAvionicsMaint,
            avionicsAircraftColors: nextTargetAvionicsColors,
            hiddenAvionicsAircraft: nextTargetHiddenAvionics,
          };
        }
        return d;
      }
      if (d.id === targetDayId) {
        const exists = d.flights.some((f) => f.id === finalFlight.id);
        const updatedFlights = exists
          ? d.flights.map((f) => (f.id === finalFlight.id ? finalFlight : f))
          : [...d.flights, finalFlight];
        return pruneDayOrphanedAircraftData({
          ...d,
          flights: updatedFlights,
        });
      }
      return d;
    });

    setFlightModalCtx(null);
    persistState({ ...state, days: nextDays }, true, allowEmptyRemoval);
    showToast(
      transferredAvionicsCount > 0
        ? 'Przeniesiono lot na inny dzień (zachowano opis prac Awionika, bez nazwisk obsługi).'
        : clearedAnyMaint
          ? 'Przeniesiono lot na inny dzień i wyczyszczono obsługę z poprzedniego dnia.'
          : originalDayId
            ? 'Zapisano zmiany w locie.'
            : 'Dodano nowy lot.',
      'success'
    );
  };

  const handleRequestDeleteFlight = (dayId: string, flightId: string) => {
    const day = state.days.find((d) => d.id === dayId);
    const flight = day?.flights.find((f) => f.id === flightId);
    if (!flight) return;
    setPendingDeleteFlight({
      dayId,
      flightId,
      spLabel: formatSpDisplay(flight.sp, flight.reserveSp),
      routeSummary: (flight.route || '').trim(),
    });
  };

  const handleExecuteDeleteFlight = () => {
    if (!pendingDeleteFlight) return;
    const { dayId, flightId } = pendingDeleteFlight;
    const nextDays = state.days.map((d) =>
      d.id === dayId
        ? pruneDayOrphanedAircraftData({
            ...d,
            flights: d.flights.filter((f) => f.id !== flightId),
          })
        : d
    );
    setPendingDeleteFlight(null);
    setFlightModalCtx(null);
    persistState({ ...state, days: nextDays }, true, true);
    showToast('Usunięto lot.', 'info');
  };

  const handleMoveFlightToDate = (targetDate: string) => {
    if (!moveFlightCtx) return;
    const result = moveFlightBetweenDays(
      state.days,
      archive,
      moveFlightCtx.dayId,
      moveFlightCtx.flightId,
      targetDate
    );
    if (!result) {
      setMoveFlightCtx(null);
      return;
    }

    const nextState: ScheduleState = { ...state, days: result.days };
    setState(nextState);
    safeSetStorage(STORAGE_KEY, JSON.stringify(nextState));
    setArchive(result.archive);
    safeSetStorage(ARCHIVE_STORAGE_KEY, JSON.stringify(result.archive));
    setMoveFlightCtx(null);
    showToast(
      result.transferredAvionicsCount > 0
        ? `Przeniesiono lot ${result.movedFlight.sp} na: ${formatDayHeaderLabel(targetDate)} (zachowano opis prac Awionika, bez nazwisk obsługi).`
        : result.clearedMaintenance
          ? `Przeniesiono lot ${result.movedFlight.sp} na: ${formatDayHeaderLabel(targetDate)} (wyczyszczono obsługę z poprzedniego dnia).`
          : `Przeniesiono lot ${result.movedFlight.sp} na: ${formatDayHeaderLabel(targetDate)}.`,
      'success'
    );
  };

  const handleUpdateAircraftMaintenance = (
    dayId: string,
    sp: string,
    field: AircraftMaintenanceField,
    value: string
  ) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const prevMap = cloneAircraftMaintenance(d.aircraftMaintenance);
      const prevEntry = prevMap[sp] || { pre: '', post: '' };
      const nextEntry = { ...prevEntry, [field]: value };
      if (!hasAircraftMaintenanceContent(nextEntry)) {
        delete prevMap[sp];
      } else {
        prevMap[sp] = nextEntry;
      }
      return { ...d, aircraftMaintenance: prevMap };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateDayMaintenanceShift = (
    dayId: string,
    field: DayMaintenanceShiftField,
    value: string
  ) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const nextShifts = cloneDayMaintenanceShifts(d.maintenanceShifts);
      if (value) {
        nextShifts[field] = value;
      } else {
        delete nextShifts[field];
      }
      return {
        ...d,
        maintenanceShifts: hasDayMaintenanceShiftsContent(nextShifts) ? nextShifts : {},
      };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleRemoveDayMaintenanceShift = (dayId: string, shiftNumber: 3 | 4) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const updated = removeDayMaintenanceShiftSlot(d.maintenanceShifts, shiftNumber);
      return {
        ...d,
        maintenanceShifts: hasDayMaintenanceShiftsContent(updated) ? updated : {},
      };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateDayMaintenanceHeart = (dayId: string, value: string) => {
    const nextDays = state.days.map((d) =>
      d.id === dayId ? { ...d, maintenanceHeart: value } : d
    );
    persistState({ ...state, days: nextDays }, true, true);
  };

  const executeDismissMaintenanceAircraft = (dayId: string, sp: string) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const nextHidden = sanitizeHiddenMaintenanceAircraft([
        ...(d.hiddenMaintenanceAircraft || []),
        sp,
      ]);
      const prevMap = cloneAircraftMaintenance(d.aircraftMaintenance);
      delete prevMap[sp];
      return {
        ...d,
        aircraftMaintenance: prevMap,
        hiddenMaintenanceAircraft: nextHidden,
      };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const executeDismissAvionicsAircraft = (dayId: string, sp: string) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const isScheduled = collectScheduledAircraftForDay(d).includes(sp);
      const nextHidden = isScheduled
        ? sanitizeHiddenAvionicsAircraft([...(d.hiddenAvionicsAircraft || []), sp])
        : sanitizeHiddenAvionicsAircraft(d.hiddenAvionicsAircraft).filter((num) => num !== sp);
      const nextExtra = sanitizeExtraAvionicsAircraft(d.extraAvionicsAircraft).filter(
        (num) => num !== sp
      );
      const prevMap = cloneAvionicsMaintenance(d.avionicsMaintenance);
      delete prevMap[sp];
      const prevColors = cloneAvionicsAircraftColors(d.avionicsAircraftColors);
      delete prevColors[sp];
      return {
        ...d,
        avionicsMaintenance: prevMap,
        avionicsAircraftColors: prevColors,
        hiddenAvionicsAircraft: nextHidden,
        extraAvionicsAircraft: nextExtra,
      };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleRequestDismissMaintenanceAircraft = (dayId: string, sp: string) => {
    const targetDay = state.days.find((d) => d.id === dayId);
    const entry = targetDay?.aircraftMaintenance?.[sp];
    if (hasAircraftMaintenanceContent(entry)) {
      setPendingDismissAircraft({ dayId, sp, scope: 'pis' });
      return;
    }
    executeDismissMaintenanceAircraft(dayId, sp);
  };

  const handleRequestDismissAvionicsAircraft = (dayId: string, sp: string) => {
    const targetDay = state.days.find((d) => d.id === dayId);
    const entry = targetDay?.avionicsMaintenance?.[sp] ?? '';
    if (entry.trim().length > 0) {
      setPendingDismissAircraft({ dayId, sp, scope: 'avionics' });
      return;
    }
    executeDismissAvionicsAircraft(dayId, sp);
  };

  const handleConfirmDismissMaintenanceAircraft = () => {
    if (!pendingDismissAircraft) return;
    const { dayId, sp, scope } = pendingDismissAircraft;
    setPendingDismissAircraft(null);
    if (scope === 'avionics') {
      executeDismissAvionicsAircraft(dayId, sp);
    } else {
      executeDismissMaintenanceAircraft(dayId, sp);
    }
  };

  const handleRestoreMaintenanceAircraft = (dayId: string, sp: string) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const nextHidden = sanitizeHiddenMaintenanceAircraft(d.hiddenMaintenanceAircraft).filter(
        (num) => num !== sp
      );
      return {
        ...d,
        hiddenMaintenanceAircraft: nextHidden,
      };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateAvionicsShift = (dayId: string, index: number, value: string) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const nextShifts = [...(d.avionicsShifts || [])];
      while (nextShifts.length <= index) nextShifts.push('');
      nextShifts[index] = value;
      return { ...d, avionicsShifts: nextShifts };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateAvionicsShiftColor = (dayId: string, index: number, color: HighlightColor) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const nextColors = cloneAvionicsShiftColors(d.avionicsShiftColors);
      while (nextColors.length <= index) nextColors.push('');
      nextColors[index] = color;
      return { ...d, avionicsShiftColors: sanitizeAvionicsShiftColors(nextColors) };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleRemoveAvionicsShift = (dayId: string, index: number) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const padded = [...(d.avionicsShifts || [])];
      while (padded.length <= index) padded.push('');
      const updated = removeAvionicsShiftAt(padded, index);
      const updatedColors = removeAvionicsShiftColorAt(d.avionicsShiftColors || [], index);
      return { ...d, avionicsShifts: updated, avionicsShiftColors: updatedColors };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateAvionicsHeart = (dayId: string, value: string) => {
    const nextDays = state.days.map((d) =>
      d.id === dayId ? { ...d, avionicsHeart: value } : d
    );
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateAvionicsHeartColor = (dayId: string, color: HighlightColor) => {
    const nextColor = sanitizeHighlightColor(color);
    const nextDays = state.days.map((d) =>
      d.id === dayId ? { ...d, avionicsHeartColor: nextColor } : d
    );
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateAvionicsAircraft = (dayId: string, sp: string, value: string) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const prevMap = cloneAvionicsMaintenance(d.avionicsMaintenance);
      if (value.length === 0) {
        delete prevMap[sp];
      } else {
        prevMap[sp] = value;
      }
      return { ...d, avionicsMaintenance: prevMap };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleUpdateAvionicsAircraftColor = (dayId: string, sp: string, color: HighlightColor) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const prevColors = cloneAvionicsAircraftColors(d.avionicsAircraftColors);
      if (!color) {
        delete prevColors[sp];
      } else {
        prevColors[sp] = color;
      }
      return { ...d, avionicsAircraftColors: sanitizeAvionicsAircraftColors(prevColors) };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleRestoreAvionicsAircraft = (dayId: string, sp: string) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const nextHidden = sanitizeHiddenAvionicsAircraft(d.hiddenAvionicsAircraft).filter(
        (num) => num !== sp
      );
      return {
        ...d,
        hiddenAvionicsAircraft: nextHidden,
      };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleAddExtraAvionicsAircraft = (dayId: string, sp: string) => {
    const cleaned = String(sp ?? '').trim();
    if (!cleaned) return;
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const isScheduled = collectScheduledAircraftForDay(d).includes(cleaned);
      const nextHidden = sanitizeHiddenAvionicsAircraft(d.hiddenAvionicsAircraft).filter(
        (num) => num !== cleaned
      );
      const nextExtra = isScheduled
        ? sanitizeExtraAvionicsAircraft(d.extraAvionicsAircraft)
        : sanitizeExtraAvionicsAircraft([...(d.extraAvionicsAircraft || []), cleaned]);
      return {
        ...d,
        hiddenAvionicsAircraft: nextHidden,
        extraAvionicsAircraft: nextExtra,
      };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleAddMaintenanceNote = (dayId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const prevNotes = sanitizeMaintenanceNotes(d.maintenanceNotes);
      return { ...d, maintenanceNotes: [...prevNotes, trimmed] };
    });
    persistState({ ...state, days: nextDays }, true);
  };

  const handleUpdateMaintenanceNote = (dayId: string, idx: number, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const prevNotes = sanitizeMaintenanceNotes(d.maintenanceNotes);
      if (idx < 0 || idx >= prevNotes.length) return d;
      const copy = [...prevNotes];
      copy[idx] = trimmed;
      return { ...d, maintenanceNotes: copy };
    });
    persistState({ ...state, days: nextDays }, true);
  };

  const handleDeleteMaintenanceNote = (dayId: string, idx: number) => {
    const nextDays = state.days.map((d) => {
      if (d.id !== dayId) return d;
      const prevNotes = sanitizeMaintenanceNotes(d.maintenanceNotes);
      if (idx < 0 || idx >= prevNotes.length) return d;
      return { ...d, maintenanceNotes: prevNotes.filter((_, i) => i !== idx) };
    });
    persistState({ ...state, days: nextDays }, true, true);
  };

  const handleAddStatus = (text: string) => {
    const anchorDate = getStatusAnchorDate(state.days);
    if (!anchorDate) return;
    const nextHistory = addStatusFromDate(statusHistory, anchorDate, text);
    persistStatusHistory(nextHistory);
    persistState({ ...state, statuses: resolveStatusesForDays(nextHistory, state.days) }, false);
  };

  const handleUpdateStatus = (idx: number, text: string) => {
    const trimmed = text.trim();
    const anchorDate = getStatusAnchorDate(state.days);
    if (!trimmed || !anchorDate) return;
    const nextHistory = updateStatusFromDate(statusHistory, anchorDate, idx, trimmed);
    persistStatusHistory(nextHistory);
    persistState({ ...state, statuses: resolveStatusesForDays(nextHistory, state.days) }, false);
  };

  const handleDeleteStatus = (idx: number) => {
    const anchorDate = getStatusAnchorDate(state.days);
    if (!anchorDate) return;
    const nextHistory = deleteStatusFromDate(statusHistory, anchorDate, idx);
    persistStatusHistory(nextHistory);
    persistState({ ...state, statuses: resolveStatusesForDays(nextHistory, state.days) }, false);
  };

  const handleExecuteClearAll = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowIso = toIsoDate(tomorrow);
    // Avoid creating a split-brain empty workspace on a date that already has archived flights
    const freeIso = findNextEmptyArchiveDate(tomorrowIso, archive);
    const freeDateObj = parseIsoDate(freeIso);
    const nextDays: ScheduleDay[] = [
      {
        id: createUniqueId('day'),
        date: freeIso,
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
    ];
    persistState(
      {
        showSingleDayHeader: false,
        days: nextDays,
        statuses: resolveStatusesForDays(statusHistory, nextDays),
      },
      false
    );
    setCalViewYear(freeDateObj.getFullYear());
    setCalViewMonth(freeDateObj.getMonth());
    setCalSelectedDate(freeIso);
    setCalMultiMode(false);
    setCalMultiDates([]);
    setCalSelectionPending(false);
    setConfirmClearOpen(false);
    showToast(
      `Wyczyszczono widok roboczy (${formatDayHeaderLabel(freeIso)}). Zapisane dni są w Kalendarzu.`,
      'info'
    );
  };

  const avionicsColorsActive =
    settings.showAvionicsMaintenance && settings.colorAircraftNumbers;

  // Preview & Share handlers
  const ensureRenderedCanvas = (): HTMLCanvasElement => {
    const canvas = canvasRef.current ?? document.createElement('canvas');
    renderScheduleCanvas(canvas, previewState, {
      swapHeaderOrder: settings.swapHeaderOrder,
      pngFormatMode: settings.pngFormatMode,
      showAvionicsMaintenance: settings.showAvionicsMaintenance,
      colorAircraftNumbers: avionicsColorsActive,
    });
    return canvas;
  };

  const handleDownloadPng = () => {
    const canvas = ensureRenderedCanvas();
    const { width, height } = canvas;
    canvas.toBlob((blob) => {
      if (!blob) {
        showToast('Nie udało się wygenerować pliku PNG. Spróbuj ponownie.', 'error');
        return;
      }
      triggerBlobDownload(blob, getPngFilename(state.days));
      showToast(`Zapisano obraz PNG (${width}×${height}).`, 'success');
    }, 'image/png');
  };

  const handleSharePng = () => {
    setShareModalOpen(false);
    const canvas = ensureRenderedCanvas();
    canvas.toBlob(async (blob) => {
      if (!blob) {
        showToast('Nie udało się wygenerować grafiki PNG do udostępnienia.', 'error');
        return;
      }
      const filename = getPngFilename(state.days);
      try {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
          });
          showToast('Udostępniono grafikę PNG.', 'success');
          return;
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
      showToast('Przeglądarka nie obsługuje udostępniania plików — pobieram PNG.', 'info');
      triggerBlobDownload(blob, filename);
    }, 'image/png');
  };

  const getSharePlanOptions = () => ({
    includePisMaintenance: settings.includePisMaintenanceInShare,
    includeAvionicsMaintenance: settings.includeAvionicsMaintenanceInShare,
  });

  const handleDownloadPlanFile = () => {
    const filename = getPlanFilename(state.days);
    triggerBlobDownload(
      new Blob([buildSharePlanText(state, getSharePlanOptions())], {
        type: 'text/plain;charset=utf-8',
      }),
      filename
    );
    setShareModalOpen(false);
    showToast(`Zapisano plik ${filename} — możesz wysłać go na WhatsApp lub Signal.`, 'success');
  };

  const handleSharePlanFile = async () => {
    const filename = getPlanFilename(state.days);
    try {
      const file = new File([buildSharePlanText(state, getSharePlanOptions())], filename, {
        type: 'text/plain;charset=utf-8',
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Plan lotów do edycji',
          text: `Edytowalny harmonogram: ${computeScheduleSubtitle(state.days)}`,
        });
        setShareModalOpen(false);
        showToast('Udostępniono plik z planem lotów.', 'success');
        return;
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }
    handleDownloadPlanFile();
  };

  const handleCopyPlanText = async () => {
    const content = buildSharePlanText(state, getSharePlanOptions());
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        copied = true;
      }
    } catch {
      // Fallback below
    }
    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = content;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, content.length);
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      document.body.removeChild(ta);
    }
    setShareModalOpen(false);
    showToast(
      copied
        ? 'Skopiowano plan! Możesz go wysłać przez WhatsApp lub Signal.'
        : 'Nie udało się skopiować — pobierz plik .txt i wyślij jako załącznik.',
      copied ? 'success' : 'error'
    );
  };

  // Import plan modal handlers
  const getCurrentImportTargetDates = (): string[] => {
    if (activeTab === 'calendar') {
      return calMultiMode
        ? [...new Set(calMultiDates)].sort()
        : calSelectedDate
          ? [calSelectedDate]
          : [];
    }
    return [...new Set(state.days.map((d) => d.date).filter(Boolean))].sort();
  };

  const handleOpenImportPlanModal = () => {
    const targets = getCurrentImportTargetDates();
    if (targets.length === 0) {
      showToast('Najpierw zaznacz w kalendarzu dzień (lub dni), na który chcesz wgrać plan.', 'error');
      return;
    }
    setImportModalOpen(true);
  };

  const handleImportSuccess = (
    days: ScheduleDay[],
    statuses: string[],
    showSingleDayHeader: boolean | undefined,
    includedModules: IncludedMaintenanceModules
  ) => {
    const mergedDaysWithMaintenance: ScheduleDay[] = days.map((importedDay) => {
      const activeMatch = state.days.find((d) => d.date === importedDay.date);
      const localAircraftMaint = cloneAircraftMaintenance(
        activeMatch
          ? activeMatch.aircraftMaintenance
          : archive[importedDay.date]?.aircraftMaintenance
      );
      const localShifts = cloneDayMaintenanceShifts(
        activeMatch ? activeMatch.maintenanceShifts : archive[importedDay.date]?.maintenanceShifts
      );
      const localHeart = sanitizeMaintenanceHeart(
        activeMatch ? activeMatch.maintenanceHeart : archive[importedDay.date]?.maintenanceHeart
      );
      const localNotes = sanitizeMaintenanceNotes(
        activeMatch ? activeMatch.maintenanceNotes : archive[importedDay.date]?.maintenanceNotes
      );
      const localHiddenAircraft = sanitizeHiddenMaintenanceAircraft(
        activeMatch
          ? activeMatch.hiddenMaintenanceAircraft
          : archive[importedDay.date]?.hiddenMaintenanceAircraft
      );
      const localAvionicsShifts = cloneAvionicsShifts(
        activeMatch ? activeMatch.avionicsShifts : archive[importedDay.date]?.avionicsShifts
      );
      const localAvionicsShiftColors = cloneAvionicsShiftColors(
        activeMatch
          ? activeMatch.avionicsShiftColors
          : archive[importedDay.date]?.avionicsShiftColors
      );
      const localAvionicsHeart = sanitizeAvionicsHeart(
        activeMatch ? activeMatch.avionicsHeart : archive[importedDay.date]?.avionicsHeart
      );
      const localAvionicsHeartColor = sanitizeHighlightColor(
        activeMatch
          ? activeMatch.avionicsHeartColor
          : archive[importedDay.date]?.avionicsHeartColor
      );
      const localAvionicsMaint = cloneAvionicsMaintenance(
        activeMatch
          ? activeMatch.avionicsMaintenance
          : archive[importedDay.date]?.avionicsMaintenance
      );
      const localAvionicsAircraftColors = cloneAvionicsAircraftColors(
        activeMatch
          ? activeMatch.avionicsAircraftColors
          : archive[importedDay.date]?.avionicsAircraftColors
      );
      const localHiddenAvionics = sanitizeHiddenAvionicsAircraft(
        activeMatch
          ? activeMatch.hiddenAvionicsAircraft
          : archive[importedDay.date]?.hiddenAvionicsAircraft
      );
      const localExtraAvionics = sanitizeExtraAvionicsAircraft(
        activeMatch
          ? activeMatch.extraAvionicsAircraft
          : archive[importedDay.date]?.extraAvionicsAircraft
      );

      return {
        ...importedDay,
        aircraftMaintenance: includedModules.pis
          ? cloneAircraftMaintenance(importedDay.aircraftMaintenance)
          : localAircraftMaint,
        maintenanceShifts: includedModules.pis
          ? cloneDayMaintenanceShifts(importedDay.maintenanceShifts)
          : localShifts,
        maintenanceHeart: includedModules.pis
          ? sanitizeMaintenanceHeart(importedDay.maintenanceHeart)
          : localHeart,
        maintenanceNotes: includedModules.pis
          ? sanitizeMaintenanceNotes(importedDay.maintenanceNotes)
          : localNotes,
        hiddenMaintenanceAircraft: includedModules.pis
          ? sanitizeHiddenMaintenanceAircraft(importedDay.hiddenMaintenanceAircraft)
          : localHiddenAircraft,
        avionicsShifts: includedModules.avionics
          ? cloneAvionicsShifts(importedDay.avionicsShifts)
          : localAvionicsShifts,
        avionicsShiftColors: includedModules.avionics
          ? cloneAvionicsShiftColors(importedDay.avionicsShiftColors)
          : localAvionicsShiftColors,
        avionicsHeart: includedModules.avionics
          ? sanitizeAvionicsHeart(importedDay.avionicsHeart)
          : localAvionicsHeart,
        avionicsHeartColor: includedModules.avionics
          ? sanitizeHighlightColor(importedDay.avionicsHeartColor)
          : localAvionicsHeartColor,
        avionicsMaintenance: includedModules.avionics
          ? cloneAvionicsMaintenance(importedDay.avionicsMaintenance)
          : localAvionicsMaint,
        avionicsAircraftColors: includedModules.avionics
          ? cloneAvionicsAircraftColors(importedDay.avionicsAircraftColors)
          : localAvionicsAircraftColors,
        hiddenAvionicsAircraft: includedModules.avionics
          ? sanitizeHiddenAvionicsAircraft(importedDay.hiddenAvionicsAircraft)
          : localHiddenAvionics,
        extraAvionicsAircraft: includedModules.avionics
          ? sanitizeExtraAvionicsAircraft(importedDay.extraAvionicsAircraft)
          : localExtraAvionics,
      };
    });

    const anchorDate = getStatusAnchorDate(mergedDaysWithMaintenance);
    const nextHistory = anchorDate
      ? setStatusesSnapshotAtDate(statusHistory, anchorDate, statuses)
      : statusHistory;
    persistStatusHistory(nextHistory);

    const nextState: ScheduleState = {
      showSingleDayHeader:
        typeof showSingleDayHeader === 'boolean' ? showSingleDayHeader : state.showSingleDayHeader,
      days: mergedDaysWithMaintenance,
      statuses: resolveStatusesForDays(nextHistory, mergedDaysWithMaintenance),
    };
    const first = parseIsoDate(mergedDaysWithMaintenance[0].date);
    setCalViewYear(first.getFullYear());
    setCalViewMonth(first.getMonth());
    setCalSelectedDate(mergedDaysWithMaintenance[0].date);
    setCalMultiMode(mergedDaysWithMaintenance.length > 1);
    setCalMultiDates(
      mergedDaysWithMaintenance.length > 1 ? mergedDaysWithMaintenance.map((d) => d.date) : []
    );
    setCalSelectionPending(false);
    setImportModalOpen(false);
    persistState(nextState, true);
    setActiveTab('flights');
    window.scrollTo({ top: 0, behavior: 'instant' });

    const totalFlights = mergedDaysWithMaintenance.reduce((sum, d) => sum + d.flights.length, 0);
    const modulesLabel = formatIncludedModulesLabel(includedModules);
    showToast(
      `Wczytano plan (${pluralizeDays(mergedDaysWithMaintenance.length)}, ${pluralizeFlights(totalFlights)}${modulesLabel ? ` + ${modulesLabel}` : ''}) i zapisano w Kalendarzu.`,
      'success'
    );
  };

  const handleJumpToMismatchedDates = (dates: string[]) => {
    if (dates.length === 0) return;
    const sorted = [...dates].sort();
    const first = parseIsoDate(sorted[0]);
    setCalViewYear(first.getFullYear());
    setCalViewMonth(first.getMonth());
    setCalSelectedDate(sorted[0]);
    setCalMultiDates(sorted.length > 1 ? sorted : []);
    setCalMultiMode(sorted.length > 1);
    setCalSelectionPending(true);
    setImportModalOpen(false);
    setActiveTab('calendar');

    const humanTarget =
      sorted.length === 1
        ? formatDayHeaderLabel(sorted[0])
        : sorted.map(formatDayHeaderLabel).join(' + ');
    const targetOccupied = inspectDatesExistingData(sorted, archive, state.days).some(
      (d) => d.hasAny
    );
    showToast(
      targetOccupied
        ? `Przesunięto kalendarz na: ${humanTarget}. Wyczyść najpierw zapisane dane tego dnia, aby wczytać plik.`
        : `Przesunięto kalendarz na: ${humanTarget}. Możesz teraz bezpiecznie wczytać plik.`,
      'info'
    );
  };

  // Resolve flight being edited
  const activeEditingDay = flightModalCtx
    ? state.days.find((d) => d.id === flightModalCtx.dayId) ?? state.days[0]
    : null;
  const activeEditingFlight =
    activeEditingDay && flightModalCtx?.flightId
      ? activeEditingDay.flights.find((f) => f.id === flightModalCtx.flightId) ?? null
      : null;

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'calendar', label: 'Kalendarz', icon: <Calendar className="w-6 h-6" /> },
    { id: 'flights', label: 'Loty', icon: <List className="w-6 h-6" /> },
    { id: 'preview', label: 'Podgląd', icon: <ImageIcon className="w-6 h-6" /> },
    { id: 'settings', label: 'Ustawienia', icon: <Settings className="w-6 h-6" /> },
  ];

  return (
    <div className="min-h-screen bg-[#0B131E] text-slate-100 flex flex-col">
      {/* Górny pasek aplikacji */}
      <header className="sticky top-0 z-30 bg-[#0B131E]/95 backdrop-blur-md border-b border-slate-800/80 px-4 pb-3 pt-safe">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
              <AirplaneIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight text-white truncate">
                HARMONOGRAM LOTÓW
              </h1>
              <p className="text-xs font-medium text-slate-300 truncate">
                {computeScheduleSubtitle(state.days) || 'Generator 9:16'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="min-h-[46px] px-4 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 active:scale-95 text-rose-200 border border-rose-700/60 text-sm font-bold shrink-0 transition"
            >
              Nowy
            </button>
          </div>
        </div>
      </header>

      {/* Powiadomienie Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-[88px] left-1/2 -translate-x-1/2 z-[70] pointer-events-none w-[92vw] max-w-md px-4 py-3 rounded-2xl shadow-2xl border text-sm font-semibold text-center transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
              : toast.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
                : 'bg-slate-900/95 border-sky-500/40 text-sky-200'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Główna zawartość zakładek */}
      <main className="flex-1 w-full max-w-xl mx-auto px-3.5 pt-4 mb-nav-safe">
        {activeTab === 'calendar' && (
          <CalendarTab
            calViewYear={calViewYear}
            calViewMonth={calViewMonth}
            calSelectedDate={calSelectedDate}
            calMultiMode={calMultiMode}
            calMultiDates={calMultiDates}
            archive={archive}
            activeDays={state.days}
            onShiftMonth={handleShiftMonth}
            onJumpToday={handleJumpToday}
            onSetMultiMode={handleSetMultiMode}
            onDayClick={handleCalendarDayClick}
            onClearMultiSelection={() => {
              setCalMultiDates([]);
              setCalSelectionPending(false);
            }}
            onOpenSelectedMultiDays={handleOpenSelectedMultiDays}
            onOpenSingleDay={handleOpenSingleDay}
            onRequestDeleteArchiveDay={(iso) => setPendingDeleteArchiveDate(iso)}
            onOpenImportPlanModal={handleOpenImportPlanModal}
          />
        )}

        {activeTab === 'flights' && (
          <FlightsTab
            days={state.days}
            statuses={state.statuses}
            swapHeaderOrder={settings.swapHeaderOrder}
            showMaintenance={settings.showMaintenance}
            showAvionicsMaintenance={settings.showAvionicsMaintenance}
            colorAircraftNumbers={settings.colorAircraftNumbers}
            onAddNextDay={handleAddNextDay}
            onOpenFlightModal={(dayId, flightId = null) => {
              const resolvedDayId = dayId || state.days[0]?.id;
              if (resolvedDayId) {
                setFlightModalCtx({ dayId: resolvedDayId, flightId: flightId ?? null });
              }
            }}
            onOpenImportPlanModal={handleOpenImportPlanModal}
            onUpdateDayDate={handleUpdateDayDate}
            onDeleteDay={handleDeleteDay}
            onMoveFlight={handleMoveFlight}
            onOpenMoveFlightModal={(dayId, flightId) => setMoveFlightCtx({ dayId, flightId })}
            onUpdateAircraftMaintenance={handleUpdateAircraftMaintenance}
            onUpdateDayMaintenanceShift={handleUpdateDayMaintenanceShift}
            onRemoveDayMaintenanceShift={handleRemoveDayMaintenanceShift}
            onUpdateDayMaintenanceHeart={handleUpdateDayMaintenanceHeart}
            onDismissMaintenanceAircraft={handleRequestDismissMaintenanceAircraft}
            onRestoreMaintenanceAircraft={handleRestoreMaintenanceAircraft}
            onAddMaintenanceNote={handleAddMaintenanceNote}
            onUpdateMaintenanceNote={handleUpdateMaintenanceNote}
            onDeleteMaintenanceNote={handleDeleteMaintenanceNote}
            onUpdateAvionicsShift={handleUpdateAvionicsShift}
            onUpdateAvionicsShiftColor={handleUpdateAvionicsShiftColor}
            onRemoveAvionicsShift={handleRemoveAvionicsShift}
            onUpdateAvionicsHeart={handleUpdateAvionicsHeart}
            onUpdateAvionicsHeartColor={handleUpdateAvionicsHeartColor}
            onUpdateAvionicsAircraft={handleUpdateAvionicsAircraft}
            onUpdateAvionicsAircraftColor={handleUpdateAvionicsAircraftColor}
            onDismissAvionicsAircraft={handleRequestDismissAvionicsAircraft}
            onRestoreAvionicsAircraft={handleRestoreAvionicsAircraft}
            onAddExtraAvionicsAircraft={handleAddExtraAvionicsAircraft}
            onAddStatus={handleAddStatus}
            onUpdateStatus={handleUpdateStatus}
            onDeleteStatus={handleDeleteStatus}
          />
        )}

        {activeTab === 'preview' && (
          <PreviewTab
            state={previewState}
            swapHeaderOrder={settings.swapHeaderOrder}
            pngFormatMode={settings.pngFormatMode}
            showAvionicsMaintenance={settings.showAvionicsMaintenance}
            colorAircraftNumbers={avionicsColorsActive}
            canvasRef={canvasRef}
            onDownloadPng={handleDownloadPng}
            onOpenShareModal={() => setShareModalOpen(true)}
            onToggleSingleDayHeader={() =>
              persistState({ ...state, showSingleDayHeader: !state.showSingleDayHeader }, false)
            }
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            settings={settings}
            onToggleSetting={handleToggleSetting}
            onChangePngFormatMode={handleChangePngFormatMode}
          />
        )}
      </main>

      {/* Dolna nawigacja */}
      <nav
        aria-label="Nawigacja główna"
        className="fixed bottom-0 inset-x-0 z-30 bg-[#0A111C]/98 backdrop-blur-md border-t border-slate-700/80 pb-safe shadow-2xl"
      >
        <div className="max-w-xl mx-auto grid grid-cols-4 gap-1.5 px-2 pt-2">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => switchTab(item.id)}
                className={`min-h-[60px] rounded-xl flex flex-col items-center justify-center gap-1 transition ${
                  isActive
                    ? 'text-sky-300 bg-sky-500/15 border border-sky-400/35'
                    : 'text-slate-300 hover:text-white border border-transparent'
                }`}
              >
                {item.icon}
                <span className="text-xs font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />

      {/* Modale */}
      <FlightModal
        isOpen={Boolean(flightModalCtx)}
        days={state.days}
        initialDayId={activeEditingDay?.id || state.days[0]?.id || ''}
        editingFlight={activeEditingFlight}
        avionicsMode={settings.showAvionicsMaintenance}
        multiColorMode={avionicsColorsActive}
        onClose={() => setFlightModalCtx(null)}
        onSave={handleSaveFlight}
        onDelete={handleRequestDeleteFlight}
        onValidationError={(msg) => showToast(msg, 'error')}
      />

      {(() => {
        const moveDay = moveFlightCtx
          ? state.days.find((d) => d.id === moveFlightCtx.dayId) || null
          : null;
        const moveFlight =
          moveDay && moveFlightCtx
            ? moveDay.flights.find((f) => f.id === moveFlightCtx.flightId) || null
            : null;
        return (
          <MoveFlightModal
            isOpen={Boolean(moveDay && moveFlight)}
            flight={moveFlight}
            sourceDate={moveDay?.date || state.days[0]?.date || ''}
            openDays={state.days}
            archive={archive}
            onConfirm={handleMoveFlightToDate}
            onClose={() => setMoveFlightCtx(null)}
          />
        );
      })()}

      <ConfirmModal
        isOpen={confirmClearOpen}
        title="Wyczyścić widok roboczy?"
        description={
          <>
            Wyczyści wyłącznie bieżący ekran roboczy i otworzy najbliższy pusty dzień (od jutra).{' '}
            <span className="text-emerald-300 font-semibold">
              Wszystkie zapisane dni pozostają bezpieczne w Kalendarzu (Archiwum).
            </span>
          </>
        }
        confirmLabel="Wyczyść widok"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={handleExecuteClearAll}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteArchiveDate)}
        title="Usunąć cały dzień z archiwum?"
        description={
          pendingDeleteArchiveDate
            ? `Trwale usuniesz zapisane loty oraz wszystkie dane obsług (PiS i Awionika) z dnia ${formatDayHeaderLabel(pendingDeleteArchiveDate)}.`
            : ''
        }
        confirmLabel="Usuń cały dzień"
        onCancel={() => setPendingDeleteArchiveDate(null)}
        onConfirm={handleExecuteDeleteArchiveDay}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteFlight)}
        title={pendingDeleteFlight ? `Usunąć lot ${pendingDeleteFlight.spLabel}?` : 'Usunąć lot?'}
        description={
          pendingDeleteFlight ? (
            <>
              Czy na pewno chcesz trwale usunąć lot{' '}
              <span className="text-white font-bold">{pendingDeleteFlight.spLabel}</span>
              {pendingDeleteFlight.routeSummary ? ` (${pendingDeleteFlight.routeSummary})` : ''} z
              harmonogramu? Tej operacji nie można cofnąć.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Usuń lot"
        onCancel={() => setPendingDeleteFlight(null)}
        onConfirm={handleExecuteDeleteFlight}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDismissAircraft)}
        title={
          pendingDismissAircraft
            ? pendingDismissAircraft.scope === 'avionics'
              ? `Zamknąć okno obsługi awioniki SP ${pendingDismissAircraft.sp}?`
              : `Zamknąć okno obsługi SP ${pendingDismissAircraft.sp}?`
            : 'Zamknąć okno obsługi?'
        }
        description={
          pendingDismissAircraft ? (
            pendingDismissAircraft.scope === 'avionics' ? (
              <>
                Dla samolotu{' '}
                <span className="text-white font-bold">{pendingDismissAircraft.sp}</span> zostały już
                wpisane dane obsługi awioniki. Zamknięcie ukryje wiersz i wyczyści wpisany opis.
              </>
            ) : (
              <>
                Dla samolotu{' '}
                <span className="text-white font-bold">{pendingDismissAircraft.sp}</span> zostały już
                wpisane dane obsługi. Zamknięcie ukryje kartę i wyczyści wpisane nazwiska.
              </>
            )
          ) : (
            ''
          )
        }
        confirmLabel="Zamknij okno"
        onCancel={() => setPendingDismissAircraft(null)}
        onConfirm={handleConfirmDismissMaintenanceAircraft}
      />

      <ShareModal
        isOpen={shareModalOpen}
        state={state}
        includePisMaintenance={settings.includePisMaintenanceInShare}
        includeAvionicsMaintenance={settings.includeAvionicsMaintenanceInShare}
        onToggleIncludePis={() => handleToggleSetting('includePisMaintenanceInShare')}
        onToggleIncludeAvionics={() => handleToggleSetting('includeAvionicsMaintenanceInShare')}
        onClose={() => setShareModalOpen(false)}
        onSharePng={handleSharePng}
        onSharePlanFile={() => void handleSharePlanFile()}
        onDownloadPlanFile={handleDownloadPlanFile}
        onCopyPlanText={() => void handleCopyPlanText()}
      />

      <ImportPlanModal
        isOpen={importModalOpen}
        targetDates={getCurrentImportTargetDates()}
        archive={archive}
        activeDays={state.days}
        onClose={() => setImportModalOpen(false)}
        onImportSuccess={handleImportSuccess}
        onJumpToDates={handleJumpToMismatchedDates}
        onShowToast={showToast}
      />

      <ConfirmModal
        isOpen={confirmExitOpen}
        title="Opuścić aplikację?"
        description="Czy na pewno chcesz opuścić aplikację Harmonogram Lotów? Wszystkie wprowadzone dane są automatycznie zapisane."
        cancelLabel="Zostań"
        confirmLabel="Opuść aplikację"
        onCancel={handleCancelExit}
        onConfirm={handleConfirmExit}
      />
    </div>
  );
}
