import type { TabId } from './types';

export const BACK_GUARD_BASE = 'base';
export const BACK_GUARD_ACTIVE = 'guard';

export interface BackNavHistoryState {
  __hlNav?: typeof BACK_GUARD_BASE | typeof BACK_GUARD_ACTIVE;
}

export interface BackNavSnapshot {
  activeTab: TabId;
  confirmExitOpen: boolean;
  hasPendingDismissAircraft: boolean;
  hasPendingDeleteFlight: boolean;
  hasMoveFlightModal: boolean;
  hasFlightModal: boolean;
  hasShareModal: boolean;
  hasImportModal: boolean;
  hasConfirmClearModal: boolean;
  hasPendingDeleteArchiveModal: boolean;
}

export type CloseableAppModal =
  | 'pendingDismissAircraft'
  | 'pendingDeleteFlight'
  | 'moveFlight'
  | 'flight'
  | 'share'
  | 'import'
  | 'confirmClear'
  | 'pendingDeleteArchive';

export type BackNavAction =
  | { type: 'close-modal'; modal: CloseableAppModal; rearmGuard: true }
  | { type: 'go-calendar'; rearmGuard: true }
  | { type: 'confirm-exit'; rearmGuard: false }
  | { type: 'noop'; rearmGuard: false };

export function isGuardHistoryState(state: unknown): boolean {
  return Boolean(
    state &&
      typeof state === 'object' &&
      (state as BackNavHistoryState).__hlNav === BACK_GUARD_ACTIVE
  );
}

/**
 * Resolves what an Android hardware/gesture Back press (popstate leaving the guard)
 * should do based on the current app UI state.
 *
 * Priority:
 * 1. If the exit confirmation modal is already open, do not trap further.
 * 2. Close the topmost open app modal and re-arm the back guard.
 * 3. From any non-calendar tab (flights, preview, settings), return to Calendar and re-arm.
 * 4. When already on Calendar with no modals open, prompt before exiting (without re-arming,
 *    so confirming exit or pressing Back again leaves the app cleanly).
 */
export function resolveBackNavigation(snapshot: BackNavSnapshot): BackNavAction {
  if (snapshot.confirmExitOpen) {
    return { type: 'noop', rearmGuard: false };
  }
  if (snapshot.hasPendingDismissAircraft) {
    return { type: 'close-modal', modal: 'pendingDismissAircraft', rearmGuard: true };
  }
  if (snapshot.hasPendingDeleteFlight) {
    return { type: 'close-modal', modal: 'pendingDeleteFlight', rearmGuard: true };
  }
  if (snapshot.hasMoveFlightModal) {
    return { type: 'close-modal', modal: 'moveFlight', rearmGuard: true };
  }
  if (snapshot.hasFlightModal) {
    return { type: 'close-modal', modal: 'flight', rearmGuard: true };
  }
  if (snapshot.hasShareModal) {
    return { type: 'close-modal', modal: 'share', rearmGuard: true };
  }
  if (snapshot.hasImportModal) {
    return { type: 'close-modal', modal: 'import', rearmGuard: true };
  }
  if (snapshot.hasConfirmClearModal) {
    return { type: 'close-modal', modal: 'confirmClear', rearmGuard: true };
  }
  if (snapshot.hasPendingDeleteArchiveModal) {
    return { type: 'close-modal', modal: 'pendingDeleteArchive', rearmGuard: true };
  }
  if (snapshot.activeTab !== 'calendar') {
    return { type: 'go-calendar', rearmGuard: true };
  }
  return { type: 'confirm-exit', rearmGuard: false };
}
