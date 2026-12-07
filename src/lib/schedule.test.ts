import test from 'node:test';
import assert from 'node:assert/strict';
import {
  build17DayCalendarTable,
  cleanBackupSp,
  computeScheduleSubtitle,
  createUniqueId,
  diffIsoDays,
  emptyHighlightTargets,
  findNextEmptyArchiveDate,
  formatDayOffsetLabel,
  formatFlightRouteOnly,
  formatFlightTaskOnly,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getIsoWeekNumber,
  isValidIsoDate,
  mergeDaysByDate,
  mergeOcrAppendWithArchive,
  moveFlightBetweenDays,
  normalizeOcrPayload,
  pluralizeDays,
  pluralizeFlights,
  sanitizeArchiveMap,
  sanitizeHighlightColor,
  shiftIsoDate,
  stripJsonMarkdownFences,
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

test('ISO week number and subtitles compute correctly for single and multi-day ranges', () => {
  assert.equal(getIsoWeekNumber(new Date(2026, 0, 1)), 1);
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

test('17-day calendar reference table spans -4 to +12 days with exact labels', () => {
  const table = build17DayCalendarTable(new Date(2026, 3, 10));
  const lines = table.split('\n');
  assert.equal(lines.length, 17);
  assert.ok(lines[0].startsWith('2026-04-06 | PONIEDZIAŁEK'));
  assert.ok(lines[4].includes('2026-04-10') && lines[4].includes('(DZIŚ)'));
  assert.ok(lines[5].includes('2026-04-11') && lines[5].includes('(JUTRO)'));
  assert.ok(lines[16].startsWith('2026-04-22'));
});

test('normalizeOcrPayload separates route/task, handles arrival-only, and merges duplicate dates', () => {
  const normalized = normalizeOcrPayload(
    {
      days: [
        {
          date: '2026-04-11',
          flights: [
            {
              sp: '016, 018, 027',
              reserveSp: 'Z 015, 026',
              startTime: '08:00',
              endTime: '14:30',
              route: 'Kraków – Ramstein – Kraków',
              task: 'Szyk 3 SP, ładunek priorytetowy',
              crew: 'Kowalski, Nowak',
            },
          ],
        },
        {
          date: '2026-04-11',
          flights: [
            {
              sp: '020',
              startTime: '16:40',
              isArrivalOnly: true,
              route: 'Warszawa – Kraków',
              task: 'Powrót z przebazowania',
              crew: 'Zieliński',
            },
          ],
        },
      ],
      statuses: ['SP 021 — Sprawny', 'SP 021 — Sprawny'],
    },
    '2026-04-11',
    'test'
  );

  assert.equal(normalized.days.length, 1);
  assert.equal(normalized.days[0].flights.length, 2);
  assert.equal(normalized.days[0].flights[0].reserveSp, '015, 026');
  assert.equal(normalized.days[0].flights[1].startTime, '');
  assert.equal(normalized.days[0].flights[1].endTime, '16:40 ↓');
  assert.equal(normalized.statuses.length, 1);
});

test('stripJsonMarkdownFences cleans accidental markdown code blocks', () => {
  assert.equal(stripJsonMarkdownFences('```json\n{"days":[]}\n```'), '{"days":[]}');
  assert.equal(stripJsonMarkdownFences('{"days":[]}'), '{"days":[]}');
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

test('mergeOcrAppendWithArchive preserves archived flights on unopened target dates', () => {
  const makeF = (id: string, sp: string) => ({
    id,
    sp,
    reserveSp: '',
    startTime: '08:00',
    endTime: '10:00',
    route: 'EPKK – EPWA',
    task: '',
    crew: 'Kowalski',
    highlightColor: '' as const,
    highlightTargets: emptyHighlightTargets(),
  });

  const openDays = [{ id: 'd_mon', date: '2026-12-07', flights: [makeF('fl_mon', '011')] }];
  const archive = {
    '2026-12-07': { date: '2026-12-07', flights: [makeF('fl_mon', '011')], updatedAt: 1 },
    '2026-12-08': { date: '2026-12-08', flights: [makeF('fl_tue_old', '020')], updatedAt: 1 },
  };
  const ocrDays = [{ id: 'd_ocr', date: '2026-12-08', flights: [makeF('fl_tue_new', '027')] }];

  const merged = mergeOcrAppendWithArchive(openDays, archive, ocrDays);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].date, '2026-12-07');
  assert.equal(merged[1].date, '2026-12-08');
  assert.deepEqual(
    merged[1].flights.map((f) => f.id),
    ['fl_tue_old', 'fl_tue_new']
  );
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


