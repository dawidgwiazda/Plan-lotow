import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSharePlanText,
  getPlanFilename,
  getPngFilename,
  parseAndValidateImportedPlan,
} from './planCodec';
import { emptyHighlightTargets } from './schedule';
import type { ScheduleState } from './types';

const sampleState: ScheduleState = {
  showSingleDayHeader: true,
  days: [
    {
      id: 'd1',
      date: '2026-04-11',
      flights: [
        {
          id: 'f1',
          sp: '016, 018, 027',
          reserveSp: '015, 026',
          startTime: '08:20',
          endTime: '16:40 ↓',
          route: 'Kraków – Ramstein – Kraków',
          task: 'Szyk 3 SP\nUwaga na pogodę',
          crew: 'Kowalski, Nowak, Wiśniewski',
          preFlightService: 'Grabarczyk',
          postFlightService: 'Krygier',
          highlightColor: '#EF4444',
          highlightTargets: emptyHighlightTargets({ card: true, sp: true, task: true, service: true }),
        },
      ],
      maintenanceNotes: ['2 zmiana: Perełka, Łach'],
    },
  ],
  statuses: ['SP 020 — Gotowy do lotu'],
};

test('buildSharePlanText strips all aircraft maintenance without mutating sender state', () => {
  const txt = buildSharePlanText(sampleState);
  assert.ok(txt.includes('---DANE-START---'));
  assert.ok(txt.includes('---DANE-KONIEC---'));

  // Exported text must NEVER leak flight technicians or day maintenance notes
  assert.equal(txt.includes('Grabarczyk'), false);
  assert.equal(txt.includes('Krygier'), false);
  assert.equal(txt.includes('Perełka'), false);
  assert.equal(txt.includes('maintenanceNotes'), false);
  assert.equal(txt.includes('preFlightService'), false);
  assert.equal(txt.includes('postFlightService'), false);

  // Sender's local state must remain completely untouched
  assert.equal(sampleState.days[0].flights[0].preFlightService, 'Grabarczyk');
  assert.equal(sampleState.days[0].flights[0].postFlightService, 'Krygier');
  assert.equal(sampleState.days[0].flights[0].highlightTargets.service, true);
  assert.deepEqual(sampleState.days[0].maintenanceNotes, ['2 zmiana: Perełka, Łach']);

  const result = parseAndValidateImportedPlan(txt, ['2026-04-11'], 'rt');
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.days.length, 1);
    assert.equal(result.days[0].flights[0].sp, '016, 018, 027');
    assert.equal(result.days[0].flights[0].reserveSp, '015, 026');
    assert.equal(result.days[0].flights[0].task, 'Szyk 3 SP\nUwaga na pogodę');
    assert.equal(result.days[0].flights[0].preFlightService, '');
    assert.equal(result.days[0].flights[0].postFlightService, '');
    assert.equal(result.days[0].flights[0].highlightColor, '#EF4444');
    assert.equal(result.days[0].flights[0].highlightTargets.task, true);
    assert.equal(result.days[0].flights[0].highlightTargets.service, false);
    assert.deepEqual(result.days[0].maintenanceNotes, []);
    assert.equal(result.statuses[0], 'SP 020 — Gotowy do lotu');
  }
});

test('parseAndValidateImportedPlan strips maintenance even from legacy files that include it', () => {
  const legacyPayload = {
    format: 'HARMONOGRAM_LOTOW_PLAN',
    version: 3,
    showSingleDayHeader: true,
    days: [
      {
        id: 'd1',
        date: '2026-04-11',
        maintenanceNotes: ['2 zmiana: Perełka, Łach'],
        flights: [
          {
            id: 'f1',
            sp: '012',
            reserveSp: '',
            startTime: '08:00',
            endTime: '12:00',
            route: 'Kraków – Warszawa',
            task: 'Lot dyspozycyjny',
            crew: 'Nowak',
            preFlightService: 'Grabarczyk',
            postFlightService: 'Krygier',
            highlightColor: '#F59E0B',
            highlightTargets: {
              card: false,
              sp: false,
              time: false,
              route: false,
              task: false,
              crew: false,
              service: true,
            },
          },
          {
            id: 'f2',
            sp: '015',
            reserveSp: '',
            startTime: '13:00',
            endTime: '15:00',
            route: 'Kraków – Gdańsk',
            task: '',
            crew: 'Kowalski',
            preFlightService: 'Krygier',
            postFlightService: 'Gwiazda',
            highlightColor: '#EF4444',
            highlightTargets: {
              card: false,
              sp: false,
              time: false,
              route: true,
              task: false,
              crew: false,
              service: true,
            },
          },
        ],
      },
    ],
    statuses: ['015 gotowy'],
  };

  const legacyText = `---DANE-START---\n${JSON.stringify(legacyPayload)}\n---DANE-KONIEC---`;
  const result = parseAndValidateImportedPlan(legacyText, ['2026-04-11'], 'leg');
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.days[0].maintenanceNotes, []);

    // Flight 1 had ONLY service highlighted -> service cleared & orphan highlightColor cleared
    assert.equal(result.days[0].flights[0].preFlightService, '');
    assert.equal(result.days[0].flights[0].postFlightService, '');
    assert.equal(result.days[0].flights[0].highlightTargets.service, false);
    assert.equal(result.days[0].flights[0].highlightColor, '');

    // Flight 2 had route + service highlighted -> service cleared, route highlight preserved
    assert.equal(result.days[0].flights[1].preFlightService, '');
    assert.equal(result.days[0].flights[1].postFlightService, '');
    assert.equal(result.days[0].flights[1].highlightTargets.service, false);
    assert.equal(result.days[0].flights[1].highlightTargets.route, true);
    assert.equal(result.days[0].flights[1].highlightColor, '#EF4444');
  }
});

test('parseAndValidateImportedPlan enforces date-lock mismatch and reports exact file dates', () => {
  const txt = buildSharePlanText(sampleState);
  const result = parseAndValidateImportedPlan(txt, ['2026-04-12'], 'mm');
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, 'mismatch');
    if (result.reason === 'mismatch') {
      assert.deepEqual(result.targetDates, ['2026-04-12']);
      assert.deepEqual(result.importedDates, ['2026-04-11']);
    }
  }
});

test('parseAndValidateImportedPlan rejects garbage text safely', () => {
  const result = parseAndValidateImportedPlan('to nie jest plan lotow', ['2026-04-11']);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, 'invalid');
  }
});

test('filename generators handle single-day and multi-day ranges', () => {
  assert.equal(getPlanFilename(sampleState.days), 'plan-lotow-2026-04-11.txt');
  assert.equal(getPngFilename(sampleState.days), 'harmonogram-lotow-2026-04-11.png');
  const twoDays = [
    sampleState.days[0],
    { id: 'd2', date: '2026-04-12', flights: [] },
  ];
  assert.equal(getPlanFilename(twoDays), 'plan-lotow-2026-04-11_2026-04-12.txt');
  assert.equal(getPngFilename(twoDays), 'harmonogram-lotow-2026-04-11_2026-04-12.png');
});

test('buildSharePlanText and parseAndValidateImportedPlan preserve reserveSp-only highlight target independently', () => {
  const reserveOnlyState: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-12',
        flights: [
          {
            id: 'f_res',
            sp: '014',
            reserveSp: '015',
            startTime: '10:00',
            endTime: '14:00',
            route: 'Kraków – Warszawa',
            task: '',
            crew: 'Nowak',
            highlightColor: '#EF4444',
            highlightTargets: emptyHighlightTargets({ reserveSp: true }),
          },
        ],
      },
    ],
    statuses: [],
  };

  const exported = buildSharePlanText(reserveOnlyState);
  const imported = parseAndValidateImportedPlan(exported, ['2026-12-12'], 'res');
  assert.equal(imported.ok, true);
  if (imported.ok) {
    const fl = imported.days[0].flights[0];
    assert.equal(fl.highlightColor, '#EF4444');
    assert.equal(fl.highlightTargets.sp, false);
    assert.equal(fl.highlightTargets.reserveSp, true);
  }
});

