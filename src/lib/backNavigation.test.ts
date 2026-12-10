import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACK_GUARD_ACTIVE,
  BACK_GUARD_BASE,
  isGuardHistoryState,
  resolveBackNavigation,
  type BackNavSnapshot,
} from './backNavigation';

function baseSnapshot(overrides: Partial<BackNavSnapshot> = {}): BackNavSnapshot {
  return {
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
    ...overrides,
  };
}

test('isGuardHistoryState detects only active guard entries', () => {
  assert.equal(isGuardHistoryState({ __hlNav: BACK_GUARD_ACTIVE }), true);
  assert.equal(isGuardHistoryState({ __hlNav: BACK_GUARD_BASE }), false);
  assert.equal(isGuardHistoryState(null), false);
  assert.equal(isGuardHistoryState(undefined), false);
  assert.equal(isGuardHistoryState({}), false);
});

test('resolveBackNavigation returns to calendar from flights, preview, and settings tabs', () => {
  for (const tab of ['flights', 'preview', 'settings'] as const) {
    assert.deepEqual(resolveBackNavigation(baseSnapshot({ activeTab: tab })), {
      type: 'go-calendar',
      rearmGuard: true,
    });
  }
});

test('resolveBackNavigation prompts for exit confirmation when already on calendar with no modals open', () => {
  assert.deepEqual(resolveBackNavigation(baseSnapshot({ activeTab: 'calendar' })), {
    type: 'confirm-exit',
    rearmGuard: false,
  });
});

test('resolveBackNavigation closes topmost open modal before switching tabs', () => {
  assert.deepEqual(
    resolveBackNavigation(
      baseSnapshot({
        activeTab: 'flights',
        hasFlightModal: true,
        hasPendingDeleteFlight: true,
      })
    ),
    {
      type: 'close-modal',
      modal: 'pendingDeleteFlight',
      rearmGuard: true,
    }
  );

  assert.deepEqual(
    resolveBackNavigation(
      baseSnapshot({
        activeTab: 'preview',
        hasShareModal: true,
      })
    ),
    {
      type: 'close-modal',
      modal: 'share',
      rearmGuard: true,
    }
  );
});

test('resolveBackNavigation does not trap further when exit confirmation modal is already open', () => {
  assert.deepEqual(
    resolveBackNavigation(baseSnapshot({ activeTab: 'calendar', confirmExitOpen: true })),
    {
      type: 'noop',
      rearmGuard: false,
    }
  );
});
