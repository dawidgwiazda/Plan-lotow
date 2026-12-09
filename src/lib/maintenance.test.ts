import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectMaintenanceRowsForDay,
  collectMaintenanceSections,
  collectMaintenanceShiftsForDay,
  collectScheduledAircraftForDay,
  compareAircraftNumbers,
  formatFlightServiceValue,
  getRequiredDayShiftRowCount,
  hasAircraftMaintenanceContent,
  hasAnyDayMaintenanceData,
  hasAnyVisibleMaintenance,
  hasDayMaintenanceShiftsContent,
  hasFlightService,
  hasMaintenanceHeartContent,
  hasMaintenanceShiftSlotContent,
  removeDayMaintenanceShiftSlot,
  resolveDayMaintenanceShifts,
  sanitizeAircraftMaintenance,
  sanitizeDayMaintenanceShifts,
  sanitizeHiddenMaintenanceAircraft,
  sanitizeMaintenanceHeart,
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

test('sanitizeDayMaintenanceShifts preserves shifts II–IV and times even before names are entered', () => {
  const cleaned = sanitizeDayMaintenanceShifts({
    shift2: ' Perełka, Łach ',
    shift2Time: ' 13:45 ',
    shift3: ' Mazur ',
    shift3Time: ' 20:00 ',
    shift4: ' Zieliński ',
    shift4Time: ' 02:00 ',
  });

  assert.deepEqual(cleaned, {
    shift2: 'Perełka, Łach',
    shift2Time: '13:45',
    shift3: 'Mazur',
    shift3Time: '20:00',
    shift4: 'Zieliński',
    shift4Time: '02:00',
  });

  assert.deepEqual(
    sanitizeDayMaintenanceShifts({ shift2: '', shift2Time: '14:30', shift3Time: '21:15', shift4: '   ' }),
    { shift2Time: '14:30', shift3Time: '21:15' }
  );
  assert.deepEqual(sanitizeDayMaintenanceShifts({ shift2: '  ', shift2Time: ' ' }), {});
});

test('resolveDayMaintenanceShifts migrates legacy per-aircraft shifts only when maintenanceShifts is missing', () => {
  const legacyMap = {
    '015': { pre: '', post: '', shift2: 'Kowalski', shift2Time: '15:00' },
    '012': { pre: 'Grabi', post: '', shift2: 'Perełka', shift2Time: '14:00', shift3: 'Mazur', shift3Time: '20:00' },
  };
  const migrated = resolveDayMaintenanceShifts(undefined, legacyMap);
  assert.deepEqual(migrated, {
    shift2: 'Perełka, Kowalski',
    shift2Time: '14:00',
    shift3: 'Mazur',
    shift3Time: '20:00',
  });

  // Explicit empty object means already migrated -> do not re-extract legacy fields
  assert.deepEqual(resolveDayMaintenanceShifts({}, legacyMap), {});
});

test('collectMaintenanceShiftsForDay and collectMaintenanceSections keep combined shifts independent of flights and dismissed aircraft', () => {
  const dayWithRowsAndShifts: ScheduleDay = {
    id: 'd1',
    date: '2026-12-07',
    flights: [makeFlight({ id: 'f1', sp: '012', reserveSp: 'Z 015' })],
    aircraftMaintenance: {
      '012': { pre: 'Grabi', post: 'Nowak' },
    },
    maintenanceShifts: {
      shift2: 'Perełka, Łach',
      shift2Time: '13:45',
      shift3: 'Kowalski',
      shift3Time: '20:00',
      shift4: 'Zieliński',
      shift4Time: '',
    },
    hiddenMaintenanceAircraft: ['015'],
    maintenanceNotes: [],
  };

  const dayShiftsOnlyNoFlights: ScheduleDay = {
    id: 'd2',
    date: '2026-12-08',
    flights: [],
    aircraftMaintenance: {},
    maintenanceShifts: {
      shift2: 'Krawczyk',
      shift2Time: '14:00',
      shift3: '',
      shift3Time: '22:00',
    },
    maintenanceNotes: [],
  };

  const dayTimeOnlyNoNames: ScheduleDay = {
    id: 'd3',
    date: '2026-12-09',
    flights: [],
    aircraftMaintenance: {},
    maintenanceShifts: {
      shift2: '',
      shift2Time: '16:00',
    },
    maintenanceNotes: [],
  };

  const sections = collectMaintenanceSections([
    dayWithRowsAndShifts,
    dayShiftsOnlyNoFlights,
    dayTimeOnlyNoNames,
  ]);
  assert.equal(sections.length, 2);

  assert.equal(sections[0].rows.length, 1);
  assert.equal(sections[0].rows[0].spPrefix, '012');
  assert.deepEqual(sections[0].shifts, [
    { shiftNumber: 2, roman: 'II', names: 'Perełka, Łach', time: '13:45' },
    { shiftNumber: 3, roman: 'III', names: 'Kowalski', time: '20:00' },
    { shiftNumber: 4, roman: 'IV', names: 'Zieliński' },
  ]);

  // Day 2 has 0 flights yet still shows day-wide combined shifts; time-only shift III is hidden
  assert.equal(sections[1].date, '2026-12-08');
  assert.equal(sections[1].rows.length, 0);
  assert.deepEqual(sections[1].shifts, [
    { shiftNumber: 2, roman: 'II', names: 'Krawczyk', time: '14:00' },
  ]);

  // Day 3 has time-only shift without names: persisted in storage (hasAnyDayMaintenanceData) but not visibly rendered
  assert.deepEqual(collectMaintenanceShiftsForDay(dayTimeOnlyNoNames), []);
  assert.equal(hasAnyDayMaintenanceData(dayTimeOnlyNoNames), true);
  assert.equal(hasAnyVisibleMaintenance([dayTimeOnlyNoNames]), false);
});

test('hasAircraftMaintenanceContent checks PRE/POST and hasMaintenanceShiftSlotContent detects any character or time per shift', () => {
  assert.equal(hasAircraftMaintenanceContent(undefined), false);
  assert.equal(hasAircraftMaintenanceContent({ pre: '', post: '' }), false);
  assert.equal(hasAircraftMaintenanceContent({ pre: '   ', post: ' ' }), false);
  assert.equal(hasAircraftMaintenanceContent({ pre: 'A', post: '' }), true);
  assert.equal(hasAircraftMaintenanceContent({ pre: '', post: 'B' }), true);

  assert.equal(hasDayMaintenanceShiftsContent(undefined), false);
  assert.equal(hasDayMaintenanceShiftsContent({}), false);
  assert.equal(hasDayMaintenanceShiftsContent({ shift2: 'C' }), true);
  assert.equal(hasDayMaintenanceShiftsContent({ shift4Time: '02:00' }), true);

  const shifts = { shift2: 'A', shift3: '', shift3Time: '20:00', shift4: '  ' };
  assert.equal(hasMaintenanceShiftSlotContent(shifts, 2), true);
  assert.equal(hasMaintenanceShiftSlotContent(shifts, 3), true);
  assert.equal(hasMaintenanceShiftSlotContent(shifts, 4), false);
  assert.equal(hasMaintenanceShiftSlotContent({ shift4: 'Z' }, 4), true);
});

test('getRequiredDayShiftRowCount and removeDayMaintenanceShiftSlot keep shift slots sequential', () => {
  assert.equal(getRequiredDayShiftRowCount(undefined), 1);
  assert.equal(getRequiredDayShiftRowCount({ shift2: 'B' }), 1);
  assert.equal(getRequiredDayShiftRowCount({ shift3: 'C' }), 2);
  assert.equal(getRequiredDayShiftRowCount({ shift4Time: '03:00' }), 3);

  const removed4 = removeDayMaintenanceShiftSlot(
    {
      shift2: 'Łach',
      shift2Time: '14:00',
      shift3: 'Nowak',
      shift3Time: '20:00',
      shift4: 'Zieliński',
      shift4Time: '02:00',
    },
    4
  );
  assert.deepEqual(removed4, {
    shift2: 'Łach',
    shift2Time: '14:00',
    shift3: 'Nowak',
    shift3Time: '20:00',
  });

  const removed3 = removeDayMaintenanceShiftSlot(removed4, 3);
  assert.deepEqual(removed3, {
    shift2: 'Łach',
    shift2Time: '14:00',
  });

  const emptied = removeDayMaintenanceShiftSlot({ shift3: 'Only3' }, 3);
  assert.deepEqual(emptied, {});
});

test('maintenanceHeart sanitizes, detects content, and appears in OBSŁUGI sections independently of flights and shifts', () => {
  assert.equal(sanitizeMaintenanceHeart('  Kowalski, Nowak  '), 'Kowalski, Nowak');
  assert.equal(sanitizeMaintenanceHeart('   '), '');
  assert.equal(hasMaintenanceHeartContent('Kowalski'), true);
  assert.equal(hasMaintenanceHeartContent('   '), false);
  assert.equal(hasMaintenanceHeartContent(undefined), false);

  const heartOnlyDay: ScheduleDay = {
    id: 'd_heart',
    date: '2026-12-10',
    flights: [],
    aircraftMaintenance: {},
    maintenanceShifts: {},
    maintenanceHeart: '  Zieliński, Mazur  ',
    maintenanceNotes: [],
  };

  assert.equal(hasAnyDayMaintenanceData(heartOnlyDay), true);
  assert.equal(hasAnyVisibleMaintenance([heartOnlyDay]), true);

  const sections = collectMaintenanceSections([heartOnlyDay]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].date, '2026-12-10');
  assert.equal(sections[0].rows.length, 0);
  assert.equal(sections[0].shifts.length, 0);
  assert.equal(sections[0].heart, 'Zieliński, Mazur');
});



