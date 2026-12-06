import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addStatusFromDate,
  deleteStatusFromDate,
  getStatusAnchorDate,
  resolveStatusesForDate,
  resolveStatusesForDays,
  sanitizeStatusHistory,
  setStatusesSnapshotAtDate,
  updateStatusFromDate,
} from './statusTimeline';
import type { StatusHistoryMap } from './types';

test('adding statuses on Monday propagates to Tuesday+ but NEVER appears backwards on Sunday', () => {
  let history: StatusHistoryMap = {};
  history = addStatusFromDate(history, '2026-12-07', '015 Niemcy do piątku');
  history = addStatusFromDate(history, '2026-12-07', '016 Włochy do soboty');
  history = addStatusFromDate(history, '2026-12-07', '027 Jordania do czwartku');

  // Sunday (day before Monday) must remain empty
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-06'), []);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-01'), []);

  // Monday and following days inherit all 3 statuses
  const expected = ['015 Niemcy do piątku', '016 Włochy do soboty', '027 Jordania do czwartku'];
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-07'), expected);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-08'), expected);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-12'), expected);
});

test('editing or deleting a status on Thursday updates Friday+ without rewriting Monday-Wednesday', () => {
  let history: StatusHistoryMap = {};
  history = addStatusFromDate(history, '2026-12-07', '015 Niemcy do piątku');
  history = addStatusFromDate(history, '2026-12-07', '027 Jordania do czwartku');

  // On Thursday 12-10, 027 returned -> delete it, and edit 015
  history = deleteStatusFromDate(history, '2026-12-10', 1);
  history = updateStatusFromDate(history, '2026-12-10', 0, '015 Powrót jutro');

  // Sunday stays empty
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-06'), []);
  // Monday–Wednesday preserve original historical statuses
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-07'), [
    '015 Niemcy do piątku',
    '027 Jordania do czwartku',
  ]);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-09'), [
    '015 Niemcy do piątku',
    '027 Jordania do czwartku',
  ]);
  // Thursday and future days show updated statuses
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-10'), ['015 Powrót jutro']);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-11'), ['015 Powrót jutro']);

  // Deleting the last status on Friday clears Friday+ while keeping Thursday intact
  history = deleteStatusFromDate(history, '2026-12-11', 0);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-10'), ['015 Powrót jutro']);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-11'), []);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-15'), []);
});

test('adding or editing a status on Monday propagates forward into already-customized Wednesday without touching Sunday', () => {
  let history: StatusHistoryMap = {};
  history = addStatusFromDate(history, '2026-12-07', '015 Niemcy');
  history = addStatusFromDate(history, '2026-12-09', '020 Francja');

  // Go back to Monday and add 027 Jordania + edit 015 Niemcy
  history = addStatusFromDate(history, '2026-12-07', '027 Jordania');
  history = updateStatusFromDate(history, '2026-12-07', 0, '015 Niemcy (Ramstein)');

  assert.deepEqual(resolveStatusesForDate(history, '2026-12-06'), []);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-07'), [
    '015 Niemcy (Ramstein)',
    '027 Jordania',
  ]);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-09'), [
    '015 Niemcy (Ramstein)',
    '020 Francja',
    '027 Jordania',
  ]);
});

test('sanitizeStatusHistory preserves explicit empty snapshots and drops malformed keys', () => {
  const clean = sanitizeStatusHistory({
    '2026-12-07': [' 015 Niemcy ', '', '   '],
    '2026-12-10': [],
    '2026-02-30': ['invalid date'],
    notadate: ['bad'],
    '2026-12-11': 'not-an-array',
  });
  assert.deepEqual(clean, {
    '2026-12-07': ['015 Niemcy'],
    '2026-12-10': [],
  });
});

test('setStatusesSnapshotAtDate and multi-day anchor work consistently', () => {
  let history: StatusHistoryMap = {};
  history = setStatusesSnapshotAtDate(history, '2026-12-07', ['015 Niemcy']);
  history = setStatusesSnapshotAtDate(history, '2026-12-06', []);

  assert.deepEqual(resolveStatusesForDate(history, '2026-12-06'), []);
  assert.deepEqual(resolveStatusesForDate(history, '2026-12-07'), ['015 Niemcy']);

  const days = [
    { id: 'd1', date: '2026-12-06', flights: [] },
    { id: 'd2', date: '2026-12-07', flights: [] },
  ];
  assert.equal(getStatusAnchorDate(days), '2026-12-07');
  assert.deepEqual(resolveStatusesForDays(history, days), ['015 Niemcy']);
});
