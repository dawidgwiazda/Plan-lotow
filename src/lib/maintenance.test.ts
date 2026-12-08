import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectMaintenanceRowsForDay,
  collectMaintenanceSections,
  collectScheduledAircraftForDay,
  compareAircraftNumbers,
  formatFlightServiceValue,
  hasAnyDayMaintenanceData,
  hasAnyVisibleMaintenance,
  hasFlightService,
  sanitizeAircraftMaintenance,
  sanitizeHiddenMaintenanceAircraft,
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

test('collectScheduledAircraftForDay deduplicates primary + reserve without Z and sorts C295 asc then M28 asc', () => {
  const day: ScheduleDay = {
    id: 'd1',
    date: '2026-12-07',
    flights: [
      makeFlight({ id: 'f1', sp: '020', reserveSp: '' }),
      makeFlight({ id: 'f2', sp: '027', reserveSp: 'Z 012' }),
      makeFlight({ id: 'f3', sp: '020', reserveSp: 'Z015' }),
      makeFlight({ id: 'f4', sp: '0221', reserveSp: 'Z 0222' }),
      makeFlight({ id: 'f5', sp: '0218', reserveSp: '' }),
      makeFlight({ id: 'f6', sp: '015', reserveSp: 'Z 020' }),
      makeFlight({ id: 'f7', sp: '0221', reserveSp: 'Z 027' }),
    ],
  };

  assert.deepEqual(collectScheduledAircraftForDay(day), [
    '012',
    '015',
    '020',
    '027',
    '0218',
    '0221',
    '0222',
  ]);
  assert.ok(compareAircraftNumbers('027', '0218') < 0, 'C295 must come before M28');
  assert.ok(compareAircraftNumbers('011', '020') < 0, 'C295 sorted ascending');
  assert.ok(compareAircraftNumbers('0218', '0225') < 0, 'M28 sorted ascending');
});

test('sanitizeAircraftMaintenance strips Z prefix, trims values, and drops empty entries', () => {
  const cleaned = sanitizeAircraftMaintenance({
    'Z 012': { pre: ' Grabarczyk ', post: ' Krygier ' },
    '0218': { pre: '  ', post: 'Gwiazda' },
    '0220': { pre: '   ', post: '' },
  });
  assert.deepEqual(cleaned, {
    '012': { pre: 'Grabarczyk', post: 'Krygier' },
    '0218': { pre: '', post: 'Gwiazda' },
  });
});

test('stripFlightService clears legacy per-flight pre/post fields while preserving unrelated highlights', () => {
  const mixedHl = makeFlight({
    preFlightService: 'Krygier',
    postFlightService: 'Gwiazda',
    highlightColor: '#EF4444',
    highlightTargets: emptyHighlightTargets({ route: true, service: true }),
  });
  const res = stripFlightService(mixedHl);
  assert.equal(res.hadService, true);
  assert.equal(res.flight.preFlightService, '');
  assert.equal(res.flight.postFlightService, '');
  assert.equal(res.flight.highlightTargets.service, false);
  assert.equal(res.flight.highlightTargets.route, true);
  assert.equal(res.flight.highlightColor, '#EF4444');
});

test('collectMaintenanceRowsForDay reads only bottom aircraftMaintenance (C295 -> M28) + day notes and ignores legacy per-flight service', () => {
  const day1: ScheduleDay = {
    id: 'd1',
    date: '2026-12-07',
    flights: [
      makeFlight({
        id: 'f1',
        sp: '0218',
        reserveSp: 'Z 0221',
        preFlightService: 'IGNORED_LEGACY',
        postFlightService: 'IGNORED_LEGACY',
      }),
      makeFlight({
        id: 'f2',
        sp: '027',
        reserveSp: 'Z 012',
      }),
      makeFlight({ id: 'f3', sp: '020' }),
    ],
    aircraftMaintenance: {
      '0218': { pre: 'Nowak', post: '' },
      '012': { pre: 'Grabarczyk', post: 'Krygier' },
      '020': { pre: '   ', post: '' },
      '099': { pre: 'Unscheduled', post: '' },
    },
    maintenanceNotes: ['  2 zmiana: Perełka, Łach  ', '   '],
  };
  const day2: ScheduleDay = {
    id: 'd2',
    date: '2026-12-08',
    flights: [makeFlight({ id: 'f4', sp: '021', preFlightService: 'LegacyOnly' })],
    aircraftMaintenance: {},
    maintenanceNotes: [],
  };

  const rows1 = collectMaintenanceRowsForDay(day1);
  assert.equal(rows1.length, 3);
  assert.deepEqual(rows1[0], {
    kind: 'flight',
    spPrefix: '012',
    text: 'PRE: Grabarczyk / POST: Krygier',
    highlightColor: '',
  });
  assert.deepEqual(rows1[1], {
    kind: 'flight',
    spPrefix: '0218',
    text: 'PRE: Nowak',
    highlightColor: '',
  });
  assert.deepEqual(rows1[2], {
    kind: 'note',
    text: '2 zmiana: Perełka, Łach',
    highlightColor: '',
  });

  const sections = collectMaintenanceSections([day1, day2]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].date, '2026-12-07');
  assert.equal(hasAnyVisibleMaintenance([day2]), false);
  assert.equal(hasAnyVisibleMaintenance([day1, day2]), true);
  assert.equal(hasAnyDayMaintenanceData(day1), true);
  assert.equal(hasAnyDayMaintenanceData(day2), false);
  assert.deepEqual(sanitizeMaintenanceNotes(['  a ', '', null, 'b']), ['a', 'b']);
});

test('sanitizeHiddenMaintenanceAircraft strips Z prefix, deduplicates, and sorts C295 -> M28', () => {
  assert.deepEqual(
    sanitizeHiddenMaintenanceAircraft(['0221', 'Z 015', '015', '  ', '027', 'z0218', null]),
    ['015', '027', '0218', '0221']
  );
  assert.deepEqual(sanitizeHiddenMaintenanceAircraft(undefined), []);
});

test('collectMaintenanceRowsForDay omits dismissed aircraft even when aircraftMaintenance has an entry', () => {
  const day: ScheduleDay = {
    id: 'd1',
    date: '2026-12-07',
    flights: [
      makeFlight({ id: 'f1', sp: '012', reserveSp: 'Z 015' }),
      makeFlight({ id: 'f2', sp: '020', reserveSp: '' }),
    ],
    aircraftMaintenance: {
      '012': { pre: 'Grabarczyk', post: '' },
      '015': { pre: 'Krygier', post: 'Nowak' },
      '020': { pre: '', post: 'Gwiazda' },
    },
    hiddenMaintenanceAircraft: ['015'],
    maintenanceNotes: [],
  };

  const rows = collectMaintenanceRowsForDay(day);
  assert.deepEqual(
    rows.map((r) => r.spPrefix),
    ['012', '020']
  );
});

test('sanitizeAircraftMaintenance preserves shift2 and shift2Time even before names are entered', () => {
  const cleaned = sanitizeAircraftMaintenance({
    '012': { pre: 'Grabi', post: 'Nowak', shift2: ' Perełka, Łach ', shift2Time: ' 13:45 ' },
    '015': { pre: '', post: '', shift2: '', shift2Time: '14:30' },
    '017': { pre: '', post: '', shift2: '   ', shift2Time: '  ' },
  });

  assert.deepEqual(cleaned, {
    '012': { pre: 'Grabi', post: 'Nowak', shift2: 'Perełka, Łach', shift2Time: '13:45' },
    '015': { pre: '', post: '', shift2Time: '14:30' },
  });
});

test('collectMaintenanceRowsForDay supports PRE/POST+shift2, shift2-only, and hides time-only entries without names', () => {
  const day: ScheduleDay = {
    id: 'd1',
    date: '2026-12-07',
    flights: [
      makeFlight({ id: 'f1', sp: '012', reserveSp: 'Z 015' }),
      makeFlight({ id: 'f2', sp: '017', reserveSp: 'Z 020' }),
    ],
    aircraftMaintenance: {
      '012': { pre: 'Grabi', post: 'Nowak', shift2: 'Perełka, Łach', shift2Time: '13:45' },
      '015': { pre: '', post: '', shift2: 'Kowalski', shift2Time: '15:30' },
      '017': { pre: '', post: '', shift2: '', shift2Time: '16:00' },
      '020': { pre: '', post: '', shift2: 'Krawczyk', shift2Time: '' },
    },
    hiddenMaintenanceAircraft: [],
    maintenanceNotes: [],
  };

  const rows = collectMaintenanceRowsForDay(day);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    kind: 'flight',
    spPrefix: '012',
    text: 'PRE: Grabi / POST: Nowak',
    shift2Text: 'Perełka, Łach',
    shift2Time: '13:45',
    highlightColor: '',
  });
  assert.deepEqual(rows[1], {
    kind: 'flight',
    spPrefix: '015',
    text: '',
    shift2Text: 'Kowalski',
    shift2Time: '15:30',
    highlightColor: '',
  });
  assert.deepEqual(rows[2], {
    kind: 'flight',
    spPrefix: '020',
    text: '',
    shift2Text: 'Krawczyk',
    highlightColor: '',
  });
});

