import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectMaintenanceRowsForDay,
  collectMaintenanceSections,
  formatFlightServiceValue,
  hasAnyVisibleMaintenance,
  hasFlightService,
  sanitizeMaintenanceNotes,
  stripFlightService,
} from './maintenance';
import { emptyHighlightTargets } from './schedule';
import type { Flight, ScheduleDay } from './types';

function makeFlight(overrides: Partial<Flight> = {}): Flight {
  return {
    id: 'fl_1',
    sp: '012',
    reserveSp: '',
    startTime: '08:00',
    endTime: '14:00',
    route: 'Kraków – Warszawa',
    task: '',
    crew: 'Kowalski',
    preFlightService: '',
    postFlightService: '',
    highlightColor: '',
    highlightTargets: emptyHighlightTargets(),
    ...overrides,
  };
}

test('formatFlightServiceValue formats both, pre-only, post-only, and empty values clearly', () => {
  assert.equal(formatFlightServiceValue('Grabarczyk', 'Krygier'), 'PRE: Grabarczyk / POST: Krygier');
  assert.equal(formatFlightServiceValue('  Grabarczyk  ', ''), 'PRE: Grabarczyk');
  assert.equal(formatFlightServiceValue('', 'Krygier'), 'POST: Krygier');
  assert.equal(formatFlightServiceValue('   ', undefined), '');
  assert.equal(hasFlightService(makeFlight({ preFlightService: 'Grabarczyk' })), true);
  assert.equal(hasFlightService(makeFlight()), false);
});

test('stripFlightService clears pre/post fields and service highlight while preserving unrelated highlights', () => {
  const onlyServiceHl = makeFlight({
    preFlightService: 'Grabarczyk',
    postFlightService: 'Krygier',
    highlightColor: '#F59E0B',
    highlightTargets: emptyHighlightTargets({ service: true }),
  });

  const res1 = stripFlightService(onlyServiceHl);
  assert.equal(res1.hadService, true);
  assert.equal(res1.flight.preFlightService, '');
  assert.equal(res1.flight.postFlightService, '');
  assert.equal(res1.flight.highlightTargets.service, false);
  assert.equal(res1.flight.highlightColor, '');

  const mixedHl = makeFlight({
    preFlightService: 'Krygier',
    postFlightService: 'Gwiazda',
    highlightColor: '#EF4444',
    highlightTargets: emptyHighlightTargets({ route: true, service: true }),
  });
  const res2 = stripFlightService(mixedHl);
  assert.equal(res2.hadService, true);
  assert.equal(res2.flight.preFlightService, '');
  assert.equal(res2.flight.postFlightService, '');
  assert.equal(res2.flight.highlightTargets.service, false);
  assert.equal(res2.flight.highlightTargets.route, true);
  assert.equal(res2.flight.highlightColor, '#EF4444');
});

test('collectMaintenanceRowsForDay and collectMaintenanceSections aggregate flights and day notes cleanly', () => {
  const day1: ScheduleDay = {
    id: 'd1',
    date: '2026-12-07',
    flights: [
      makeFlight({
        id: 'f1',
        sp: '012',
        preFlightService: 'Grabarczyk',
        postFlightService: 'Krygier',
      }),
      makeFlight({
        id: 'f2',
        sp: '015',
        preFlightService: 'Krygier',
        postFlightService: 'Gwiazda',
        highlightColor: '#F59E0B',
        highlightTargets: emptyHighlightTargets({ service: true }),
      }),
      makeFlight({ id: 'f3', sp: '020' }),
    ],
    maintenanceNotes: ['  2 zmiana: Perełka, Łach  ', '   '],
  };
  const day2: ScheduleDay = {
    id: 'd2',
    date: '2026-12-08',
    flights: [makeFlight({ id: 'f4', sp: '021' })],
    maintenanceNotes: [],
  };

  const rows1 = collectMaintenanceRowsForDay(day1);
  assert.equal(rows1.length, 3);
  assert.deepEqual(rows1[0], {
    kind: 'flight',
    flightId: 'f1',
    spPrefix: '012',
    text: 'PRE: Grabarczyk / POST: Krygier',
    highlightColor: '',
  });
  assert.equal(rows1[1].highlightColor, '#F59E0B');
  assert.equal(rows1[2].kind, 'note');
  assert.equal(rows1[2].text, '2 zmiana: Perełka, Łach');

  const sections = collectMaintenanceSections([day1, day2]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].date, '2026-12-07');
  assert.equal(hasAnyVisibleMaintenance([day2]), false);
  assert.equal(hasAnyVisibleMaintenance([day1, day2]), true);
  assert.deepEqual(sanitizeMaintenanceNotes(['  a ', '', null, 'b']), ['a', 'b']);
});
