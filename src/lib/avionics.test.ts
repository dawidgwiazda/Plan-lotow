import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneAvionicsAircraftColors,
  cloneAvionicsShiftColors,
  collectAvionicsRowsForDay,
  collectAvionicsSections,
  collectAvionicsShiftsForDay,
  hasAnyDayAvionicsData,
  hasAnyVisibleAvionics,
  hasAvionicsShiftSlotRawContent,
  removeAvionicsShiftAt,
  removeAvionicsShiftColorAt,
  sanitizeAvionicsAircraftColors,
  sanitizeAvionicsMaintenance,
  sanitizeAvionicsShiftColors,
  sanitizeAvionicsShifts,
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
