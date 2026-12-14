import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneAvionicsAircraftColors,
  cloneAvionicsShiftColors,
  collectAvionicsAircraftForDay,
  collectAvionicsRowsForDay,
  collectAvionicsSections,
  collectAvionicsShiftsForDay,
  hasAnyDayAvionicsData,
  hasAnyVisibleAvionics,
  hasAvionicsHeartContent,
  hasAvionicsShiftSlotRawContent,
  removeAvionicsShiftAt,
  removeAvionicsShiftColorAt,
  sanitizeAvionicsAircraftColors,
  sanitizeAvionicsHeart,
  sanitizeAvionicsMaintenance,
  sanitizeAvionicsShiftColors,
  sanitizeAvionicsShifts,
  sanitizeExtraAvionicsAircraft,
  toAvionicsShiftRoman,
} from './avionics';
import { emptyHighlightTargets } from './schedule';
import type { Flight, ScheduleDay } from './types';

function makeFlight(overrides: Partial<Flight> = {}): Flight {
  return {
    id: 'fl_1',
    sp: '015',
    reserveSp: '',
    startTime: '08:00',
    endTime: '12:00',
    route: 'Kraków – Warszawa',
    task: '',
    crew: 'Kowalski',
    highlightColor: '',
    highlightTargets: emptyHighlightTargets(),
    ...overrides,
  };
}

test('avionics shift helpers format Roman numerals, preserve indices, and detect any single character', () => {
  assert.equal(toAvionicsShiftRoman(1), 'I');
  assert.equal(toAvionicsShiftRoman(2), 'II');
  assert.equal(toAvionicsShiftRoman(3), 'III');
  assert.equal(toAvionicsShiftRoman(4), 'IV');
  assert.equal(toAvionicsShiftRoman(10), 'X');
  assert.equal(toAvionicsShiftRoman(11), '11');

  assert.equal(hasAvionicsShiftSlotRawContent(''), false);
  assert.equal(hasAvionicsShiftSlotRawContent('a'), true);
  assert.equal(hasAvionicsShiftSlotRawContent('1'), true);
  assert.equal(hasAvionicsShiftSlotRawContent(' '), true);

  assert.deepEqual(sanitizeAvionicsShifts(['', 'Nowak', '  ']), ['', 'Nowak']);
  assert.deepEqual(sanitizeAvionicsShifts(['  ', '']), []);

  // Removing slot index 1 (II) promotes III -> II; slot index 0 (I) cannot be removed
  assert.deepEqual(removeAvionicsShiftAt(['A', 'B', 'C'], 1), ['A', 'C']);
  assert.deepEqual(removeAvionicsShiftAt(['A', 'B'], 0), ['A', 'B']);
});

test('avionics shift and aircraft color sanitizers validate 5-color palette and keep shift indices aligned on removal', () => {
  assert.deepEqual(sanitizeAvionicsShiftColors(['', '#22C55E', 'invalid', '']), ['', '#22C55E']);
  assert.deepEqual(sanitizeAvionicsShiftColors(['', '']), []);
  assert.deepEqual(cloneAvionicsShiftColors(['#F59E0B', '', '#A855F7']), ['#F59E0B', '', '#A855F7']);

  // Removing shift II (index 1) promotes shift III color to index 1; index 0 cannot be removed
  assert.deepEqual(removeAvionicsShiftColorAt(['#F59E0B', '#22C55E', '#A855F7'], 1), [
    '#F59E0B',
    '#A855F7',
  ]);
  assert.deepEqual(removeAvionicsShiftColorAt(['#F59E0B', '#22C55E'], 0), ['#F59E0B', '#22C55E']);

  assert.deepEqual(
    sanitizeAvionicsAircraftColors({
      'Z 012': '#A855F7',
      ' 015 ': 'green',
      '020': 'bad-color',
    }),
    { '012': '#A855F7', '015': '#22C55E' }
  );
  assert.deepEqual(cloneAvionicsAircraftColors({ '012': '#38BDF8' }), { '012': '#38BDF8' });
});

test('collectAvionicsSections includes active aircraft even without descriptions and omits only closed (X) aircraft', () => {
  const day: ScheduleDay = {
    id: 'd1',
    date: '2026-12-12',
    flights: [
      makeFlight({ id: 'f1', sp: '012' }),
      makeFlight({ id: 'f2', sp: '015' }),
      makeFlight({ id: 'f3', sp: '020' }),
      makeFlight({ id: 'f4', sp: '0218' }),
    ],
    avionicsShifts: ['Kowalski, Nowak', '', 'Zieliński'],
    avionicsMaintenance: {
      '012': 'Sprawdzić radiostację VHF',
      '015': 'Test transpondery IFF',
      // 020 intentionally left empty -> must still be displayed for basic maintenance!
      '0218': 'Kalibracja busoli',
    },
    hiddenAvionicsAircraft: ['015'],
    hiddenMaintenanceAircraft: ['012'], // PiS hidden must NOT hide 012 in Avionics
  };

  assert.equal(hasAnyDayAvionicsData(day), true);
  assert.equal(hasAnyVisibleAvionics([day]), true);
  assert.deepEqual(collectAvionicsShiftsForDay(day), [
    { shiftIndex: 1, roman: 'I', names: 'Kowalski, Nowak', color: '' },
    { shiftIndex: 3, roman: 'III', names: 'Zieliński', color: '' },
  ]);
  assert.deepEqual(collectAvionicsRowsForDay(day), [
    { spPrefix: '012', text: 'Sprawdzić radiostację VHF', color: '' },
    { spPrefix: '020', text: '', color: '' },
    { spPrefix: '0218', text: 'Kalibracja busoli', color: '' },
  ]);

  // Verify explicit shift and aircraft colors propagate cleanly
  const coloredDay: ScheduleDay = {
    ...day,
    avionicsShiftColors: ['', '', '#22C55E'],
    avionicsAircraftColors: { '012': '#A855F7', '020': '#38BDF8' },
  };
  assert.deepEqual(collectAvionicsShiftsForDay(coloredDay), [
    { shiftIndex: 1, roman: 'I', names: 'Kowalski, Nowak', color: '' },
    { shiftIndex: 3, roman: 'III', names: 'Zieliński', color: '#22C55E' },
  ]);
  assert.deepEqual(collectAvionicsRowsForDay(coloredDay), [
    { spPrefix: '012', text: 'Sprawdzić radiostację VHF', color: '#A855F7' },
    { spPrefix: '020', text: '', color: '#38BDF8' },
    { spPrefix: '0218', text: 'Kalibracja busoli', color: '' },
  ]);

  const sections = collectAvionicsSections([day]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].shifts.length, 2);
  assert.equal(sections[0].rows.length, 3);

  // Closing every aircraft with no shifts yields zero sections
  const allClosedDay: ScheduleDay = {
    ...day,
    avionicsShifts: [],
    hiddenAvionicsAircraft: ['012', '015', '020', '0218'],
  };
  assert.deepEqual(collectAvionicsRowsForDay(allClosedDay), []);
  assert.deepEqual(collectAvionicsSections([allClosedDay]), []);
  assert.equal(hasAnyVisibleAvionics([allClosedDay]), false);

  assert.deepEqual(
    sanitizeAvionicsMaintenance({ 'Z 015': '  Sprawdzić GPS  ', '012': '   ' }),
    { '015': 'Sprawdzić GPS' }
  );
});

test('avionics heart helpers sanitize values, detect heart-only days, and propagate heartColor', () => {
  assert.equal(sanitizeAvionicsHeart('  Nowak, Mazur  '), 'Nowak, Mazur');
  assert.equal(sanitizeAvionicsHeart('   '), '');
  assert.equal(hasAvionicsHeartContent('Nowak'), true);
  assert.equal(hasAvionicsHeartContent('   '), false);

  const heartOnlyDay: ScheduleDay = {
    id: 'd_av_heart',
    date: '2026-12-14',
    flights: [],
    avionicsHeart: '  Zieliński, Mazur  ',
    avionicsHeartColor: '#EF4444',
  };

  assert.equal(hasAnyDayAvionicsData(heartOnlyDay), true);
  assert.equal(hasAnyVisibleAvionics([heartOnlyDay]), true);

  const sections = collectAvionicsSections([heartOnlyDay]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].heart, 'Zieliński, Mazur');
  assert.equal(sections[0].heartColor, '#EF4444');
  assert.deepEqual(sections[0].shifts, []);
  assert.deepEqual(sections[0].rows, []);
});

test('extraAvionicsAircraft includes unscheduled C-295 and M-28 aircraft in sorted order and archive detection', () => {
  assert.deepEqual(sanitizeExtraAvionicsAircraft(['0222', '015', '015', '  ']), ['015', '0222']);

  const extraOnlyDay: ScheduleDay = {
    id: 'd_extra',
    date: '2026-12-15',
    flights: [],
    extraAvionicsAircraft: ['0222', '015'],
    avionicsMaintenance: { '015': 'Wgrać bazę danych — Nowak' },
    avionicsAircraftColors: { '015': '#22C55E' },
  };

  assert.equal(hasAnyDayAvionicsData(extraOnlyDay), true);
  assert.equal(hasAnyVisibleAvionics([extraOnlyDay]), true);
  assert.deepEqual(collectAvionicsAircraftForDay(extraOnlyDay), ['015', '0222']);
  assert.deepEqual(collectAvionicsRowsForDay(extraOnlyDay), [
    { spPrefix: '015', text: 'Wgrać bazę danych — Nowak', color: '#22C55E' },
    { spPrefix: '0222', text: '', color: '' },
  ]);

  // Deduplicates when an extra aircraft also appears in flights
  const combinedDay: ScheduleDay = {
    ...extraOnlyDay,
    flights: [makeFlight({ id: 'f_20', sp: '020', reserveSp: '015' })],
  };
  assert.deepEqual(collectAvionicsAircraftForDay(combinedDay), ['015', '020', '0222']);
});
