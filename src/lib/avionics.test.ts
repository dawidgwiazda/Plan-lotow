import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRCRAFT_COLOR_PALETTE,
  buildAircraftColorMap,
  collectAvionicsRowsForDay,
  collectAvionicsSections,
  collectAvionicsShiftsForDay,
  getEditableAvionicsShifts,
  getPrimaryAircraftColor,
  getReserveAircraftColor,
  hasAnyDayAvionicsData,
  hasAvionicsShiftSlotRawContent,
  removeAvionicsShiftAt,
  sanitizeAvionicsMaintenance,
  sanitizeAvionicsShifts,
  toAvionicsShiftRoman,
  tokenizeSpDisplayForColors,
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

test('AIRCRAFT_COLOR_PALETTE has 12 unique, well-separated colors including green and excludes amber and red alerts', () => {
  const hexes = AIRCRAFT_COLOR_PALETTE.map((c) => c.hex.toUpperCase());
  assert.ok(hexes.length >= 12, 'Palette should cover at least 12 distinct aircraft');
  assert.equal(new Set(hexes).size, hexes.length, 'All palette colors must be unique');
  for (const forbidden of ['#F59E0B', '#EF4444', '#FB923C', '#DC2626', '#EA580C']) {
    assert.ok(!hexes.includes(forbidden), `Forbidden amber/red alert color ${forbidden} must not be used`);
  }
  // Confirm green family is included for wide visual diversity across 10+ aircraft
  assert.ok(hexes.includes('#4ADE80'), 'Green (#4ADE80) should be included in the palette');
  // Verify first 10 colors have strong pairwise RGB separation (no near-duplicate violet/pink pairs)
  const toRgb = (hex: string): [number, number, number] => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  for (let i = 0; i < 10; i++) {
    const a = toRgb(hexes[i]);
    for (let j = i + 1; j < 10; j++) {
      const b = toRgb(hexes[j]);
      const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      assert.ok(dist >= 70, `Colors ${hexes[i]} and ${hexes[j]} are too close (RGB dist=${dist.toFixed(1)})`);
    }
  }
});

test('buildAircraftColorMap assigns identical colors to matching aircraft across flights and avionics', () => {
  const days: ScheduleDay[] = [
    {
      id: 'd1',
      date: '2026-12-12',
      flights: [
        makeFlight({ id: 'f1', sp: '012' }),
        makeFlight({ id: 'f2', sp: '014', reserveSp: '013' }),
        makeFlight({ id: 'f3', sp: '015' }),
      ],
      avionicsMaintenance: {
        '015': 'Wymiana radaru',
      },
    },
  ];

  const colorMap = buildAircraftColorMap(days);
  assert.equal(colorMap.size, 4);
  const assignedHexes = ['012', '013', '014', '015'].map((n) => colorMap.get(n)?.hex);
  assert.equal(new Set(assignedHexes).size, 4, 'Each aircraft must receive a distinct color');

  assert.equal(
    getPrimaryAircraftColor(days[0].flights[1], colorMap)?.hex,
    colorMap.get('014')?.hex
  );
  assert.equal(
    getReserveAircraftColor(days[0].flights[1], colorMap)?.hex,
    colorMap.get('013')?.hex
  );
  assert.notEqual(
    getPrimaryAircraftColor(days[0].flights[1], colorMap)?.hex,
    getReserveAircraftColor(days[0].flights[1], colorMap)?.hex
  );
});

test('avionics shift helpers format Roman numerals, preserve indices, and detect any single character', () => {
  assert.equal(toAvionicsShiftRoman(1), 'I');
  assert.equal(toAvionicsShiftRoman(2), 'II');
  assert.equal(toAvionicsShiftRoman(3), 'III');
  assert.equal(toAvionicsShiftRoman(4), 'IV');

  assert.deepEqual(getEditableAvionicsShifts(undefined), ['', '']);
  assert.deepEqual(getEditableAvionicsShifts([]), ['', '']);
  assert.deepEqual(getEditableAvionicsShifts(['Kowalski']), ['Kowalski']);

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

test('collectAvionicsSections respects hiddenAvionicsAircraft independently and collects shifts + descriptions', () => {
  const day: ScheduleDay = {
    id: 'd1',
    date: '2026-12-12',
    flights: [
      makeFlight({ id: 'f1', sp: '012' }),
      makeFlight({ id: 'f2', sp: '015' }),
      makeFlight({ id: 'f3', sp: '0218' }),
    ],
    avionicsShifts: ['Kowalski, Nowak', '', 'Zieliński'],
    avionicsMaintenance: {
      '012': 'Sprawdzić radiostację VHF',
      '015': 'Test transpondery IFF',
      '0218': 'Kalibracja busoli',
    },
    hiddenAvionicsAircraft: ['015'],
    hiddenMaintenanceAircraft: ['012'], // PiS hidden must NOT hide 012 in Avionics
  };

  assert.equal(hasAnyDayAvionicsData(day), true);
  assert.deepEqual(collectAvionicsShiftsForDay(day), [
    { shiftIndex: 1, roman: 'I', names: 'Kowalski, Nowak' },
    { shiftIndex: 3, roman: 'III', names: 'Zieliński' },
  ]);
  assert.deepEqual(collectAvionicsRowsForDay(day), [
    { spPrefix: '012', text: 'Sprawdzić radiostację VHF' },
    { spPrefix: '0218', text: 'Kalibracja busoli' },
  ]);

  const sections = collectAvionicsSections([day]);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].shifts.length, 2);
  assert.equal(sections[0].rows.length, 2);

  assert.deepEqual(
    sanitizeAvionicsMaintenance({ 'Z 015': '  Sprawdzić GPS  ', '012': '   ' }),
    { '015': 'Sprawdzić GPS' }
  );
});

test('tokenizeSpDisplayForColors colors every aircraft digit individually in formation flights and custom entries while leaving Z and separators uncolored', () => {
  const days: ScheduleDay[] = [
    {
      id: 'd1',
      date: '2026-12-12',
      flights: [
        makeFlight({
          id: 'f_form',
          sp: '012, 015, 020',
          reserveSp: '027, 014',
        }),
        makeFlight({
          id: 'f_custom',
          sp: '031.032',
          reserveSp: 'Z0218',
        }),
      ],
    },
  ];

  const colorMap = buildAircraftColorMap(days);
  // All 8 aircraft (5 in formation + 3 custom/reserve) receive distinct colors
  assert.equal(colorMap.size, 8);
  const allColors = ['012', '014', '015', '020', '027', '031', '032', '0218'].map(
    (n) => colorMap.get(n)?.hex
  );
  assert.equal(new Set(allColors).size, 8);

  const formTokens = tokenizeSpDisplayForColors('012, 015, 020 / Z 027, 014', colorMap);
  const coloredNums = formTokens.filter((t) => t.color !== null);
  assert.deepEqual(
    coloredNums.map((t) => [t.text, t.color]),
    [
      ['012', colorMap.get('012')?.hex],
      ['015', colorMap.get('015')?.hex],
      ['020', colorMap.get('020')?.hex],
      ['027', colorMap.get('027')?.hex],
      ['014', colorMap.get('014')?.hex],
    ]
  );
  // Separators and "Z" must stay uncolored
  const uncolored = formTokens.filter((t) => t.color === null);
  assert.ok(uncolored.some((t) => t.text === 'Z' || t.text.includes('Z')));
  assert.ok(uncolored.every((t) => !/\d/.test(t.text)));

  // Attached Z prefix (Z0218) and dot-separated formation (031.032) color only digits
  const attachedTokens = tokenizeSpDisplayForColors('031.032 / Z0218', colorMap);
  assert.deepEqual(
    attachedTokens.filter((t) => t.color !== null).map((t) => [t.text, t.color]),
    [
      ['031', colorMap.get('031')?.hex],
      ['032', colorMap.get('032')?.hex],
      ['0218', colorMap.get('0218')?.hex],
    ]
  );
  // Exact text reconstruction preserves every character
  assert.equal(formTokens.map((t) => t.text).join(''), '012, 015, 020 / Z 027, 014');
  assert.equal(attachedTokens.map((t) => t.text).join(''), '031.032 / Z0218');
});
