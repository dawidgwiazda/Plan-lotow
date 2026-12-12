import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRCRAFT_COLOR_PALETTE,
  buildAircraftColorMap,
  collectAvionicsRowsForDay,
  collectAvionicsSections,
  collectAvionicsShiftsForDay,
  getAircraftColorMapForDay,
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

test('AIRCRAFT_COLOR_PALETTE has 12 unique non-white colors and strictly excludes amber, yellow, orange, tan, and red-like shades', () => {
  const hexes = AIRCRAFT_COLOR_PALETTE.map((c) => c.hex.toUpperCase());
  assert.ok(hexes.length >= 12, 'Palette should cover at least 12 distinct aircraft');
  assert.equal(new Set(hexes).size, hexes.length, 'All palette colors must be unique');
  for (const forbidden of [
    '#FFFFFF',
    '#F8FAFC',
    '#F1F5F9',
    '#F59E0B',
    '#FDE047',
    '#C8A878',
    '#EF4444',
    '#FB923C',
    '#DC2626',
    '#EA580C',
    '#FDA4AF',
  ]) {
    assert.ok(!hexes.includes(forbidden), `Forbidden white/amber/yellow/red color ${forbidden} must not be used`);
  }
  assert.ok(hexes.includes('#4ADE80'), 'Green (#4ADE80) should be included in the palette');

  const toRgb = (hex: string): [number, number, number] => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const rgbToHue = ([r, g, b]: [number, number, number]): number => {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    if (d === 0) return 0;
    const h =
      max === rn
        ? ((gn - bn) / d) % 6
        : max === gn
          ? (bn - rn) / d + 2
          : (rn - gn) / d + 4;
    return (h * 60 + 360) % 360;
  };

  const amberRgb = toRgb('#F59E0B');
  const redRgb = toRgb('#EF4444');
  for (const hex of hexes) {
    const rgb = toRgb(hex);
    const hue = rgbToHue(rgb);
    assert.ok(
      hue >= 90 && hue <= 336,
      `Palette color ${hex} (hue=${hue.toFixed(1)}°) falls in forbidden amber/yellow/orange/red zone`
    );
    const distFromWhite = Math.hypot(255 - rgb[0], 255 - rgb[1], 255 - rgb[2]);
    assert.ok(
      distFromWhite >= 120,
      `Palette color ${hex} is too close to native white (dist=${distFromWhite.toFixed(1)})`
    );
    const distFromAmber = Math.hypot(amberRgb[0] - rgb[0], amberRgb[1] - rgb[1], amberRgb[2] - rgb[2]);
    assert.ok(
      distFromAmber >= 140,
      `Palette color ${hex} is too close to Amber highlight (dist=${distFromAmber.toFixed(1)})`
    );
    const distFromRed = Math.hypot(redRgb[0] - rgb[0], redRgb[1] - rgb[1], redRgb[2] - rgb[2]);
    assert.ok(
      distFromRed >= 120,
      `Palette color ${hex} is too close to Red highlight (dist=${distFromRed.toFixed(1)})`
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = toRgb(hexes[i]);
    for (let j = i + 1; j < 8; j++) {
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
  assert.notEqual(colorMap.get('014')?.hex, colorMap.get('013')?.hex);
});

test('buildAircraftColorMap ignores orphaned avionicsMaintenance keys so deleted aircraft cannot steal color slots', () => {
  const cleanDay: ScheduleDay = {
    id: 'd1',
    date: '2026-12-12',
    flights: [makeFlight({ id: 'f1', sp: '012' }), makeFlight({ id: 'f2', sp: '015' })],
    avionicsMaintenance: {},
  };
  const withOrphanDay: ScheduleDay = {
    ...cleanDay,
    avionicsMaintenance: {
      '001': 'Stary wpis po usuniętym locie',
      '010': 'Inny nieistniejący SP',
    },
  };

  const cleanMap = buildAircraftColorMap([cleanDay]);
  const orphanMap = buildAircraftColorMap([withOrphanDay]);

  assert.equal(orphanMap.size, 2);
  assert.equal(orphanMap.has('001'), false);
  assert.equal(orphanMap.has('010'), false);
  assert.equal(orphanMap.get('012')?.hex, cleanMap.get('012')?.hex);
  assert.equal(orphanMap.get('015')?.hex, cleanMap.get('015')?.hex);
});

test('avionics shift helpers format Roman numerals, preserve indices, and detect any single character', () => {
  assert.equal(toAvionicsShiftRoman(1), 'I');
  assert.equal(toAvionicsShiftRoman(2), 'II');
  assert.equal(toAvionicsShiftRoman(3), 'III');
  assert.equal(toAvionicsShiftRoman(4), 'IV');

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

test('buildAircraftColorMap removes color when aircraft is closed (X) while keeping open aircraft colors stable, and supports per-day filtering', () => {
  const baseDay: ScheduleDay = {
    id: 'd1',
    date: '2026-12-12',
    flights: [
      makeFlight({ id: 'f1', sp: '012' }),
      makeFlight({ id: 'f2', sp: '014', reserveSp: '013' }),
      makeFlight({ id: 'f3', sp: '015' }),
    ],
    hiddenAvionicsAircraft: [],
  };

  const fullMap = buildAircraftColorMap([baseDay]);
  assert.equal(fullMap.size, 4);
  const color015Before = fullMap.get('015')?.hex;
  const color013Before = fullMap.get('013')?.hex;

  const afterClosingDay: ScheduleDay = {
    ...baseDay,
    hiddenAvionicsAircraft: ['012', '014'],
  };
  const partialMap = buildAircraftColorMap([afterClosingDay]);
  assert.equal(partialMap.has('012'), false, 'Closed 012 must lose its color');
  assert.equal(partialMap.has('014'), false, 'Closed 014 must lose its color');
  assert.equal(partialMap.get('015')?.hex, color015Before, 'Active 015 keeps its stable color');
  assert.equal(partialMap.get('013')?.hex, color013Before, 'Active 013 keeps its stable color');

  // Multi-day: 012 open on day 1, closed on day 2
  const day2: ScheduleDay = {
    id: 'd2',
    date: '2026-12-13',
    flights: [makeFlight({ id: 'f4', sp: '012' })],
    hiddenAvionicsAircraft: ['012'],
  };
  const multiMap = buildAircraftColorMap([baseDay, day2]);
  assert.ok(getAircraftColorMapForDay(baseDay, multiMap)?.has('012'), '012 colored on day 1');
  assert.equal(getAircraftColorMapForDay(day2, multiMap)?.has('012'), false, '012 native white on day 2');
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
