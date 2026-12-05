import test from 'node:test';
import assert from 'node:assert/strict';
import {
  build17DayCalendarTable,
  cleanBackupSp,
  computeScheduleSubtitle,
  emptyHighlightTargets,
  formatFlightRouteOnly,
  formatFlightTaskOnly,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getIsoWeekNumber,
  isValidIsoDate,
  mergeDaysByDate,
  normalizeOcrPayload,
  pluralizeDays,
  pluralizeFlights,
  sanitizeHighlightColor,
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
  assert.match(single, /^SOBOTA, 11 KWIETNIA 2026 \/ TYDZIEŃ \d+$/);

  const weekend = computeScheduleSubtitle([
    { id: 'd1', date: '2026-04-11', flights: [] },
    { id: 'd2', date: '2026-04-12', flights: [] },
  ]);
  assert.match(weekend, /^SOBOTA – NIEDZIELA, 11–12 KWIETNIA 2026 \/ TYDZIEŃ \d+$/);

  const crossMonth = computeScheduleSubtitle([
    { id: 'd1', date: '2026-04-30', flights: [] },
    { id: 'd2', date: '2026-05-02', flights: [] },
  ]);
  assert.match(crossMonth, /30 KWIETNIA – 2 MAJA 2026/);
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
