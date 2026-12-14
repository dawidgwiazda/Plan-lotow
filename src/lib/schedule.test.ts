import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArchiveEntryFromDay,
  cleanBackupSp,
  computeScheduleSubtitle,
  createScheduleDayFromArchive,
  createUniqueId,
  diffIsoDays,
  emptyHighlightTargets,
  extractTransferredAvionicsMaintenance,
  findNextEmptyArchiveDate,
  formatDayOffsetLabel,
  formatFlightRouteOnly,
  formatFlightTaskOnly,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getFlightTimeMode,
  hasActiveHighlights,
  isValidIsoDate,
  mergeDaysByDate,
  mergeTransferredAvionicsMaintenance,
  moveFlightBetweenDays,
  pluralizeDays,
  pluralizeFlights,
  pruneDayOrphanedAircraftData,
  sanitizeArchiveMap,
  sanitizeHighlightColor,
  shiftIsoDate,
} from './schedule';

test('Polish pluralization handles 0, 1, 2-4, 5-21, 22-24 accurately', () => {
  assert.equal(pluralizeFlights(0), '0 lotów');
  assert.equal(pluralizeFlights(1), '1 lot');
  assert.equal(pluralizeFlights(2), '2 loty');
  assert.equal(pluralizeFlights(4), '4 loty');
  assert.equal(pluralizeFlights(5), '5 lotów');
  assert.equal(pluralizeFlights(12), '12 lotów');
  assert.equal(pluralizeFlights(14), '14 lotów');
  assert.equal(pluralizeFlights(22), '22 loty');
  assert.equal(pluralizeDays(1), '1 dzień');
  assert.equal(pluralizeDays(2), '2 dni');
});

test('ISO date validation rejects invalid calendar dates like Feb 30', () => {
  assert.equal(isValidIsoDate('2026-04-12'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidIsoDate('invalid'), false);
});

test('Schedule subtitles compute correctly for single and multi-day ranges', () => {
  const single = computeScheduleSubtitle([{ id: 'd1', date: '2026-04-11', flights: [] }]);
  assert.equal(single, 'SOBOTA, 11 KWIETNIA 2026');

  const weekend = computeScheduleSubtitle([
    { id: 'd1', date: '2026-04-11', flights: [] },
    { id: 'd2', date: '2026-04-12', flights: [] },
  ]);
  assert.equal(weekend, 'SOBOTA – NIEDZIELA, 11–12 KWIETNIA 2026');

  const crossMonth = computeScheduleSubtitle([
    { id: 'd1', date: '2026-04-30', flights: [] },
    { id: 'd2', date: '2026-05-02', flights: [] },
  ]);
  assert.equal(crossMonth, 'CZWARTEK – SOBOTA, 30 KWIETNIA – 2 MAJA 2026');
});

test('cleanBackupSp and formatSpDisplay never double-prefix Z and handle 3+2 aircraft', () => {
  assert.equal(cleanBackupSp('Z 015, 026'), '015, 026');
  assert.equal(cleanBackupSp('z 026'), '026');
  assert.equal(formatSpDisplay('016, 018, 027', 'Z 015, 026'), '016, 018, 027 / Z 015, 026');
  assert.equal(formatSpDisplay('021', ''), '021');
});

test('route and task stay strictly separated', () => {
  const f = { route: 'Kraków – Warszawa – Kraków', task: 'Lot szkolny, próba łączności' };
  assert.equal(formatFlightRouteOnly(f), 'Kraków – Warszawa – Kraków');
  assert.equal(formatFlightTaskOnly(f), 'Lot szkolny, próba łączności');
  assert.equal(formatFlightRouteOnly({ route: '   ' }), '—');
  assert.equal(formatFlightTaskOnly({ task: '   ' }), '');
});

test('formatFlightTimeDisplay supports single arrival arrows and custom text', () => {
  assert.equal(formatFlightTimeDisplay({ startTime: '', endTime: '' }), '--:--');
  assert.equal(formatFlightTimeDisplay({ startTime: '08:20', endTime: '14:45' }), '08:20 – 14:45');
  assert.equal(formatFlightTimeDisplay({ startTime: '', endTime: '16:40 ↓' }), '16:40 ↓');
  assert.equal(
    formatFlightTimeDisplay({ startTime: '08:20', endTime: 'Niedziela 16:40 ↓' }),
    '08:20 – Niedziela 16:40 ↓'
  );
});

test('getFlightTimeMode distinguishes empty, both, takeoff-only (startOnly), and landing-only (endOnly)', () => {
  assert.equal(getFlightTimeMode({ startTime: '', endTime: '' }), 'empty');
  assert.equal(getFlightTimeMode({ startTime: '   ', endTime: '\t' }), 'empty');
  assert.equal(getFlightTimeMode({ startTime: '08:20', endTime: '14:45' }), 'both');
  assert.equal(getFlightTimeMode({ startTime: '09:30', endTime: '' }), 'startOnly');
  assert.equal(getFlightTimeMode({ startTime: '09:30', endTime: '   ' }), 'startOnly');
  assert.equal(getFlightTimeMode({ startTime: '', endTime: '18:45' }), 'endOnly');
  assert.equal(getFlightTimeMode({ startTime: '  ', endTime: 'Niedziela 16:40' }), 'endOnly');
});

test('mergeDaysByDate deduplicates days and preserves flight order', () => {
  const merged = mergeDaysByDate([
    {
      id: 'd2',
      date: '2026-04-12',
      flights: [
        {
          id: 'f2',
          sp: '022',
          reserveSp: '',
          startTime: '10:00',
          endTime: '12:00',
          route: 'EPKK-EPWA',
          task: '',
          crew: 'Nowak',
          highlightColor: '',
          highlightTargets: emptyHighlightTargets(),
        },
      ],
    },
    {
      id: 'd1',
      date: '2026-04-11',
      flights: [],
    },
    {
      id: 'd2b',
      date: '2026-04-12',
      flights: [
        {
          id: 'f3',
          sp: '023',
          reserveSp: '',
          startTime: '14:00',
          endTime: '16:00',
          route: 'EPWA-EPKK',
          task: 'Uwaga',
          crew: 'Kowalski',
          highlightColor: '#F59E0B',
          highlightTargets: emptyHighlightTargets({ task: true }),
        },
      ],
    },
  ]);

  assert.equal(merged.length, 2);
  assert.equal(merged[0].date, '2026-04-11');
  assert.equal(merged[1].date, '2026-04-12');
  assert.equal(merged[1].flights.length, 2);
  assert.equal(merged[1].flights[1].highlightTargets.task, true);
});

test('sanitizeHighlightColor accepts canonical hex and case-insensitive aliases safely', () => {
  assert.equal(sanitizeHighlightColor('#F59E0B'), '#F59E0B');
  assert.equal(sanitizeHighlightColor('#EF4444'), '#EF4444');
  assert.equal(sanitizeHighlightColor('amber'), '#F59E0B');
  assert.equal(sanitizeHighlightColor('RED'), '#EF4444');
  assert.equal(sanitizeHighlightColor('invalid'), '');
  assert.equal(sanitizeHighlightColor(null), '');
});

test('shiftIsoDate, diffIsoDays, and formatDayOffsetLabel handle month/year rollovers cleanly', () => {
  assert.equal(shiftIsoDate('2026-12-07', 1), '2026-12-08');
  assert.equal(shiftIsoDate('2026-12-07', -1), '2026-12-06');
  assert.equal(shiftIsoDate('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftIsoDate('2027-01-01', -1), '2026-12-31');
  assert.equal(diffIsoDays('2026-12-07', '2026-12-08'), 1);
  assert.equal(diffIsoDays('2026-12-07', '2026-12-05'), -2);
  assert.equal(formatDayOffsetLabel(0), 'Ten sam dzień');
  assert.equal(formatDayOffsetLabel(1), '+1 dzień (dzień później)');
  assert.equal(formatDayOffsetLabel(-1), '−1 dzień (dzień wcześniej)');
  assert.equal(formatDayOffsetLabel(3), '+3 dni później');
});

test('moveFlightBetweenDays moves to an unopened archived day and preserves existing archived flights', () => {
  const f1 = {
    id: 'fl_1',
    sp: '027',
    reserveSp: '012',
    startTime: '14:00',
    endTime: '18:00',
    route: 'Kraków – Wrocław',
    task: 'Przebazowanie',
    crew: 'Jaworski',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  };
  const existingOnTue = {
    ...f1,
    id: 'fl_tue',
    sp: '020',
    route: 'Kraków – Warszawa',
  };
  const days = [{ id: 'd_mon', date: '2026-12-07', flights: [f1] }];
  const archive = {
    '2026-12-07': { date: '2026-12-07', flights: [f1], updatedAt: 1 },
    '2026-12-08': { date: '2026-12-08', flights: [existingOnTue], updatedAt: 1 },
  };

  // Same day should return null
  assert.equal(moveFlightBetweenDays(days, archive, 'd_mon', 'fl_1', '2026-12-07'), null);

  const res = moveFlightBetweenDays(days, archive, 'd_mon', 'fl_1', '2026-12-08', 999);
  assert.ok(res);
  assert.equal(res.days[0].flights.length, 0);
  // Source archive cleaned up because 0 flights remain
  assert.equal(res.archive['2026-12-07'], undefined);
  // Target archive preserved existing flight and appended moved flight
  assert.equal(res.archive['2026-12-08'].flights.length, 2);
  assert.equal(res.archive['2026-12-08'].flights[0].id, 'fl_tue');
  assert.equal(res.archive['2026-12-08'].flights[1].id, 'fl_1');
});

test('moveFlightBetweenDays moves directly between two days currently open in multi-day view', () => {
  const f1 = {
    id: 'fl_1',
    sp: '027',
    reserveSp: '',
    startTime: '09:00',
    endTime: '12:00',
    route: 'EPKK – EPWA',
    task: '',
    crew: 'Kowalski',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  };
  const f2 = { ...f1, id: 'fl_2', sp: '021' };
  const days = [
    { id: 'd_mon', date: '2026-12-07', flights: [f1, f2] },
    { id: 'd_tue', date: '2026-12-08', flights: [] },
  ];
  const archive = {
    '2026-12-07': { date: '2026-12-07', flights: [f1, f2], updatedAt: 1 },
  };

  const res = moveFlightBetweenDays(days, archive, 'd_mon', 'fl_1', '2026-12-08', 999);
  assert.ok(res);
  assert.equal(res.days[0].flights.length, 1);
  assert.equal(res.days[0].flights[0].id, 'fl_2');
  assert.equal(res.days[1].flights.length, 1);
  assert.equal(res.days[1].flights[0].id, 'fl_1');
  assert.equal(res.archive['2026-12-07'].flights.length, 1);
  assert.equal(res.archive['2026-12-08'].flights.length, 1);
});

test('createUniqueId never collides on back-to-back calls within the same millisecond', () => {
  const ids = new Set(Array.from({ length: 50 }, () => createUniqueId('day')));
  assert.equal(ids.size, 50);
});

test('sanitizeArchiveMap strips malformed keys/entries and fills missing flight fields safely', () => {
  const cleaned = sanitizeArchiveMap({
    'not-a-date': { date: 'not-a-date', flights: [{ id: 'x', sp: '011' }], updatedAt: 1 },
    '2026-02-30': { date: '2026-02-30', flights: [{ id: 'y', sp: '012' }], updatedAt: 1 },
    '2026-12-07': { date: '2026-12-07', flights: [], updatedAt: 1 },
    '2026-12-08': {
      date: '2026-12-08',
      flights: [null, { sp: '027', reserveSp: 'Z 012', highlightColor: 'red' }],
      updatedAt: 'bad',
    },
  });

  assert.deepEqual(Object.keys(cleaned), ['2026-12-08']);
  assert.equal(cleaned['2026-12-08'].flights.length, 1);
  assert.equal(cleaned['2026-12-08'].flights[0].sp, '027');
  assert.equal(cleaned['2026-12-08'].flights[0].reserveSp, '012');
  assert.equal(cleaned['2026-12-08'].flights[0].highlightColor, '#EF4444');
  assert.ok(cleaned['2026-12-08'].flights[0].id.startsWith('fl_'));
});

test('findNextEmptyArchiveDate skips occupied dates to prevent overwriting archive', () => {
  const dummyFlight = {
    id: 'fl_1',
    sp: '020',
    reserveSp: '',
    startTime: '08:00',
    endTime: '10:00',
    route: 'EPKK – EPWA',
    task: '',
    crew: 'Kowalski',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  };
  const archive = {
    '2026-12-07': { date: '2026-12-07', flights: [dummyFlight], updatedAt: 1 },
    '2026-12-08': { date: '2026-12-08', flights: [dummyFlight], updatedAt: 1 },
  };

  assert.equal(findNextEmptyArchiveDate('2026-12-07', archive), '2026-12-09');
  assert.equal(findNextEmptyArchiveDate('2026-12-09', archive), '2026-12-09');
});

test('moveFlightBetweenDays categorically clears flight maintenance and never transfers day maintenanceNotes', () => {
  const f1 = {
    id: 'fl_1',
    sp: '012',
    reserveSp: '',
    startTime: '08:00',
    endTime: '14:00',
    route: 'Kraków – Warszawa',
    task: '',
    crew: 'Kowalski',
    preFlightService: 'Grabarczyk',
    postFlightService: 'Krygier',
    highlightColor: '#F59E0B' as const,
    highlightTargets: emptyHighlightTargets({ service: true }),
  };
  const days = [
    {
      id: 'd_mon',
      date: '2026-12-07',
      flights: [f1],
      maintenanceNotes: ['2 zmiana: Perełka, Łach'],
    },
  ];
  const archive = {
    '2026-12-07': {
      date: '2026-12-07',
      flights: [f1],
      maintenanceNotes: ['2 zmiana: Perełka, Łach'],
      updatedAt: 1,
    },
  };

  const res = moveFlightBetweenDays(days, archive, 'd_mon', 'fl_1', '2026-12-08', 999);
  assert.ok(res);
  assert.equal(res.clearedMaintenance, true);
  assert.equal(res.movedFlight.preFlightService, '');
  assert.equal(res.movedFlight.postFlightService, '');
  assert.equal(res.movedFlight.highlightTargets.service, false);
  assert.equal(res.movedFlight.highlightColor, '');
  assert.deepEqual(res.archive['2026-12-07']?.maintenanceNotes, ['2 zmiana: Perełka, Łach']);
  assert.deepEqual(res.archive['2026-12-08']?.maintenanceNotes, []);
  assert.equal(res.archive['2026-12-08']?.flights[0].preFlightService, '');
  assert.equal(res.archive['2026-12-08']?.flights[0].postFlightService, '');
});

test('createScheduleDayFromArchive and buildArchiveEntryFromDay round-trip flights, maintenance, and hidden aircraft', () => {
  const sampleFlight = {
    id: 'fl_rt',
    sp: '015',
    reserveSp: '017',
    startTime: '08:30',
    endTime: '11:30',
    route: 'Kraków – Gdańsk',
    task: 'Lot treningowy',
    crew: 'Kowalski, Nowak',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  };

  const entry = buildArchiveEntryFromDay(
    {
      date: '2026-12-10',
      flights: [sampleFlight],
      aircraftMaintenance: { '015': { pre: 'Grabi', post: 'Krygier' } },
      maintenanceNotes: ['  2 zmiana  ', ''],
      hiddenMaintenanceAircraft: ['017', '017', ' '],
    },
    12345
  );
  assert.ok(entry);
  assert.equal(entry.updatedAt, 12345);
  assert.deepEqual(entry.maintenanceNotes, ['2 zmiana']);
  assert.deepEqual(entry.hiddenMaintenanceAircraft, ['017']);

  // Empty day returns null so archive stays clean
  assert.equal(
    buildArchiveEntryFromDay({
      date: '2026-12-10',
      flights: [],
      aircraftMaintenance: {},
      maintenanceNotes: [],
      hiddenMaintenanceAircraft: ['017'],
    }),
    null
  );

  // Invalid date returns null
  assert.equal(
    buildArchiveEntryFromDay({
      date: '2026-02-30',
      flights: [sampleFlight],
    }),
    null
  );

  // Recreate day from archive as independent clone
  const archive = { '2026-12-10': entry };
  const reopened = createScheduleDayFromArchive('2026-12-10', archive);
  assert.equal(reopened.date, '2026-12-10');
  assert.equal(reopened.flights.length, 1);
  assert.deepEqual(reopened.aircraftMaintenance, { '015': { pre: 'Grabi', post: 'Krygier' } });
  assert.deepEqual(reopened.maintenanceNotes, ['2 zmiana']);
  assert.deepEqual(reopened.hiddenMaintenanceAircraft, ['017']);

  // Mutating reopened copy never mutates archive
  reopened.flights[0].sp = '999';
  assert.equal(archive['2026-12-10'].flights[0].sp, '015');
});

test('mergeDaysByDate safely ignores null and malformed day entries from corrupted storage', () => {
  const malformed = [null, undefined, 'bad', 42] as unknown as Parameters<typeof mergeDaysByDate>[0];
  assert.deepEqual(mergeDaysByDate(malformed), []);

  const mixed = [
    null,
    { id: 'd_ok', date: '2026-12-11', flights: [], hiddenMaintenanceAircraft: ['020'] },
    undefined,
  ] as unknown as Parameters<typeof mergeDaysByDate>[0];
  const merged = mergeDaysByDate(mixed);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].date, '2026-12-11');
  assert.deepEqual(merged[0].hiddenMaintenanceAircraft, ['020']);
});

test('sanitizeArchiveMap and mergeDaysByDate seamlessly migrate legacy pre-update storage payloads', () => {
  const legacyArchive = sanitizeArchiveMap({
    '2026-12-01': {
      date: '2026-12-01',
      flights: [
        {
          id: 'fl_legacy',
          sp: '027',
          startTime: '08:00',
          endTime: '14:00',
          route: 'Kraków – Warszawa',
          crew: 'Kowalski',
        },
      ],
      aircraftMaintenance: {
        '027': {
          pre: 'Grabarczyk',
          post: 'Krygier',
          shift2: 'Perełka',
          shift2Time: '14:00',
          shift3: 'Łach',
          shift3Time: '22:00',
        },
      },
      updatedAt: 1700000000000,
    },
  });

  const dayEntry = legacyArchive['2026-12-01'];
  assert.ok(dayEntry);
  assert.equal(dayEntry.flights.length, 1);
  assert.deepEqual(dayEntry.aircraftMaintenance, {
    '027': { pre: 'Grabarczyk', post: 'Krygier' },
  });
  assert.deepEqual(dayEntry.maintenanceShifts, {
    shift2: 'Perełka',
    shift2Time: '14:00',
    shift3: 'Łach',
    shift3Time: '22:00',
  });
});

test('archive persistence preserves maintenanceHeart even on a day without flights', () => {
  const entry = buildArchiveEntryFromDay({
    date: '2026-12-10',
    flights: [],
    aircraftMaintenance: {},
    maintenanceShifts: {},
    maintenanceHeart: '  Kowalski, Nowak  ',
    maintenanceNotes: [],
    hiddenMaintenanceAircraft: [],
  });
  assert.ok(entry);
  assert.equal(entry.maintenanceHeart, 'Kowalski, Nowak');

  const sanitized = sanitizeArchiveMap({ '2026-12-10': entry });
  assert.equal(sanitized['2026-12-10']?.maintenanceHeart, 'Kowalski, Nowak');

  const reopened = createScheduleDayFromArchive('2026-12-10', sanitized);
  assert.equal(reopened.maintenanceHeart, 'Kowalski, Nowak');
});

test('moveFlightBetweenDays preserves avionicsShifts, avionicsMaintenance, and hiddenAvionicsAircraft on unopened archived target day', () => {
  const movedFlight = {
    id: 'fl_move',
    sp: '012',
    reserveSp: '',
    startTime: '08:00',
    endTime: '11:00',
    route: 'Kraków – Warszawa',
    task: '',
    crew: 'Kowalski',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  };
  const targetFlight = {
    ...movedFlight,
    id: 'fl_target',
    sp: '020',
  };
  const days = [{ id: 'd_mon', date: '2026-12-07', flights: [movedFlight] }];
  const archive = {
    '2026-12-07': { date: '2026-12-07', flights: [movedFlight], updatedAt: 1 },
    '2026-12-08': {
      date: '2026-12-08',
      flights: [targetFlight],
      avionicsShifts: ['Kowalski, Nowak', 'Zieliński'],
      avionicsMaintenance: { '020': 'Sprawdzić radiostację VHF' },
      hiddenAvionicsAircraft: ['015'],
      updatedAt: 1,
    },
  };

  const res = moveFlightBetweenDays(days, archive, 'd_mon', 'fl_move', '2026-12-08', 999);
  assert.ok(res);
  const targetArchive = res.archive['2026-12-08'];
  assert.ok(targetArchive);
  assert.equal(targetArchive.flights.length, 2);
  assert.deepEqual(targetArchive.avionicsShifts, ['Kowalski, Nowak', 'Zieliński']);
  assert.deepEqual(targetArchive.avionicsMaintenance, { '020': 'Sprawdzić radiostację VHF' });
  assert.deepEqual(targetArchive.hiddenAvionicsAircraft, ['015']);
});

test('moveFlightBetweenDays moves forward/backward with NO PiS data or Avionics shift names, keeping ONLY per-aircraft Avionics work descriptions', () => {
  const flightA = {
    id: 'fl_a',
    sp: '012',
    reserveSp: '015',
    startTime: '08:00',
    endTime: '12:00',
    route: 'Kraków – Londyn',
    task: '',
    crew: 'Kowalski',
    preFlightService: 'LegacyPre',
    postFlightService: 'LegacyPost',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  };
  const flightB = {
    id: 'fl_b',
    sp: '015',
    reserveSp: '',
    startTime: '14:00',
    endTime: '16:00',
    route: 'Kraków – Warszawa',
    task: '',
    crew: 'Nowak',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  };

  const sourceDay = {
    id: 'd_mon',
    date: '2026-12-07',
    flights: [flightA, flightB],
    aircraftMaintenance: {
      '012': { pre: 'Grabarczyk', post: 'Krygier' },
      '015': { pre: 'Gwiazda', post: 'Polniak' },
    },
    maintenanceShifts: { shift2: 'Perełka, Łach', shift2Time: '14:00' },
    maintenanceHeart: 'Mazur',
    maintenanceNotes: ['Dyżur hangar'],
    avionicsShifts: ['Kowalski, Nowak', 'Zieliński'],
    avionicsMaintenance: {
      '012': 'Sprawdzić VHF1 i zaktualizować bazę GPS',
      '015': 'Kalibracja radaru pogodowego',
    },
    hiddenAvionicsAircraft: [] as string[],
  };

  // Move flightA forward (+1 day) to an empty day
  const resForward = moveFlightBetweenDays([sourceDay], {}, 'd_mon', 'fl_a', '2026-12-08', 1000);
  assert.ok(resForward);
  assert.equal(resForward.clearedMaintenance, true);
  assert.equal(resForward.transferredAvionicsCount, 2);

  const tue = resForward.archive['2026-12-08'];
  assert.ok(tue);
  assert.equal(tue.flights.length, 1);
  assert.equal(tue.flights[0].preFlightService, '');
  assert.equal(tue.flights[0].postFlightService, '');
  // Zero PiS people/shifts/notes/heart on target day
  assert.deepEqual(tue.aircraftMaintenance, {});
  assert.deepEqual(tue.maintenanceShifts, {});
  assert.equal(tue.maintenanceHeart, '');
  assert.deepEqual(tue.maintenanceNotes, []);
  // Zero Avionics shift names transferred!
  assert.deepEqual(tue.avionicsShifts, []);
  // ONLY per-aircraft Avionics work descriptions for 012 & 015 transferred!
  assert.deepEqual(tue.avionicsMaintenance, {
    '012': 'Sprawdzić VHF1 i zaktualizować bazę GPS',
    '015': 'Kalibracja radaru pogodowego',
  });

  // On source day: 012 is no longer flying so its PiS & Avionics entries are cleaned up,
  // while 015 STILL flies on flightB so 015 remains intact on Monday!
  assert.equal(resForward.days[0].aircraftMaintenance?.['012'], undefined);
  assert.equal(resForward.days[0].avionicsMaintenance?.['012'], undefined);
  assert.deepEqual(resForward.days[0].aircraftMaintenance?.['015'], {
    pre: 'Gwiazda',
    post: 'Polniak',
  });
  assert.equal(resForward.days[0].avionicsMaintenance?.['015'], 'Kalibracja radaru pogodowego');

  // Move flightA backward (-1 day) when 015 is closed (X) in Obsługi Awionika -> skip closed 015!
  const withHidden015 = { ...sourceDay, hiddenAvionicsAircraft: ['015'] };
  const resBackward = moveFlightBetweenDays(
    [withHidden015],
    {},
    'd_mon',
    'fl_a',
    '2026-12-06',
    2000
  );
  assert.ok(resBackward);
  assert.equal(resBackward.transferredAvionicsCount, 1);
  const sun = resBackward.archive['2026-12-06'];
  assert.ok(sun);
  assert.deepEqual(sun.avionicsShifts, []);
  assert.deepEqual(sun.aircraftMaintenance, {});
  assert.deepEqual(sun.avionicsMaintenance, {
    '012': 'Sprawdzić VHF1 i zaktualizować bazę GPS',
  });

  // Verify helper merging avoids duplicate descriptions and preserves distinct ones
  const extracted = extractTransferredAvionicsMaintenance(sourceDay, [flightA]);
  assert.deepEqual(extracted, {
    '012': 'Sprawdzić VHF1 i zaktualizować bazę GPS',
    '015': 'Kalibracja radaru pogodowego',
  });
  assert.deepEqual(
    mergeTransferredAvionicsMaintenance(
      { '012': 'Sprawdzić VHF1 i zaktualizować bazę GPS', '020': 'Inna praca' },
      extracted
    ),
    {
      '012': 'Sprawdzić VHF1 i zaktualizować bazę GPS',
      '015': 'Kalibracja radaru pogodowego',
      '020': 'Inna praca',
    }
  );
});

test('emptyHighlightTargets and hasActiveHighlights support independent primary SP and reserve SP targets', () => {
  const none = emptyHighlightTargets();
  assert.equal(none.sp, false);
  assert.equal(none.reserveSp, false);
  assert.equal(hasActiveHighlights({ highlightColor: '#F59E0B', highlightTargets: none }), false);

  const reserveOnly = emptyHighlightTargets({ reserveSp: true });
  assert.equal(reserveOnly.sp, false);
  assert.equal(reserveOnly.reserveSp, true);
  assert.equal(
    hasActiveHighlights({ highlightColor: '#EF4444', highlightTargets: reserveOnly }),
    true
  );
  assert.equal(
    hasActiveHighlights({ highlightColor: '', highlightTargets: reserveOnly }),
    false
  );

  const primaryOnly = emptyHighlightTargets({ sp: true });
  assert.equal(primaryOnly.sp, true);
  assert.equal(primaryOnly.reserveSp, false);
  assert.equal(
    hasActiveHighlights({ highlightColor: '#F59E0B', highlightTargets: primaryOnly }),
    true
  );
});

test('pruneDayOrphanedAircraftData clears ghost PiS/Avionics entries while preserving scheduled and extra (+++) Avionics aircraft', () => {
  const cleaned = pruneDayOrphanedAircraftData({
    id: 'd_clean',
    date: '2026-12-15',
    flights: [],
    aircraftMaintenance: {
      '020': { pre: 'Kowalski', post: 'Nowak' },
    },
    hiddenMaintenanceAircraft: ['020'],
    avionicsMaintenance: {
      '020': 'Zaktualizować bazę',
      '0222': 'Wgrać bazę Anglia (dodany przez +++)',
    },
    avionicsAircraftColors: {
      '020': '#22C55E',
      '0222': '#38BDF8',
    },
    hiddenAvionicsAircraft: ['020'],
    extraAvionicsAircraft: ['0222'],
  });

  // Ghost entries for removed flight SP 020 are completely gone
  assert.deepEqual(cleaned.aircraftMaintenance, {});
  assert.deepEqual(cleaned.hiddenMaintenanceAircraft, []);
  assert.equal(cleaned.avionicsMaintenance?.['020'], undefined);
  assert.equal(cleaned.avionicsAircraftColors?.['020'], undefined);
  assert.deepEqual(cleaned.hiddenAvionicsAircraft, []);

  // Extra unscheduled aircraft 0222 added via +++ is fully preserved
  assert.deepEqual(cleaned.extraAvionicsAircraft, ['0222']);
  assert.deepEqual(cleaned.avionicsMaintenance, {
    '0222': 'Wgrać bazę Anglia (dodany przez +++)',
  });
  assert.deepEqual(cleaned.avionicsAircraftColors, {
    '0222': '#38BDF8',
  });

  // When a day has zero flights, zero extra aircraft, and zero day-level maintenance,
  // pruning ensures buildArchiveEntryFromDay returns null (no invisible ghost blocking imports!)
  const emptyAfterDelete = pruneDayOrphanedAircraftData({
    id: 'd_empty',
    date: '2026-12-16',
    flights: [],
    aircraftMaintenance: { '015': { pre: 'Kowalski', post: '' } },
    avionicsMaintenance: { '015': 'Test radaru' },
    avionicsAircraftColors: { '015': '#EF4444' },
    hiddenMaintenanceAircraft: ['015'],
    hiddenAvionicsAircraft: ['015'],
  });
  assert.equal(buildArchiveEntryFromDay(emptyAfterDelete), null);
});







