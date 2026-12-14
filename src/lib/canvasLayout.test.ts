import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_AVAILABLE_H,
  CANVAS_CONTENT_W,
  CANVAS_EMPTY_STATE_HEIGHT,
  CANVAS_HEIGHT,
  CANVAS_MAX_LONG_HEIGHT,
  computeAutoFitLayout,
  computeCanvasHeaderLayout,
  computeCardHeaderMetrics,
  computeFittedCanvasHeight,
  computeLayout,
  computeLongScrollLayout,
  wrapCanvasText,
  wrapStyledRouteText,
  type CardLayoutBlock,
  type StatusesLayoutBlock,
  type TextMeasurer,
} from './canvasLayout';
import { emptyHighlightTargets } from './schedule';
import type { Flight, ScheduleState } from './types';

function createMockMeasurer(): TextMeasurer {
  return {
    font: '600 32px sans-serif',
    measureText(text: string) {
      const match = this.font.match(/(\d+(?:\.\d+)?)px/);
      const px = match ? Number(match[1]) : 32;
      const isBold = /\b(700|800|900)\b/.test(this.font);
      const factor = isBold ? 0.62 : 0.56;
      return { width: text.length * px * factor };
    },
  };
}

function makeFlight(overrides: Partial<Flight> = {}): Flight {
  return {
    id: 'fl_1',
    sp: '016',
    reserveSp: '015',
    startTime: '08:20',
    endTime: '14:45',
    route: 'Kraków – Warszawa – Kraków',
    task: '',
    crew: 'Kowalski, Nowak',
    highlightColor: '',
    highlightTargets: emptyHighlightTargets(),
    ...overrides,
  };
}

test('wrapCanvasText preserves explicit newlines and wraps long unbroken strings', () => {
  const m = createMockMeasurer();
  m.font = '600 30px sans-serif';

  const multi = wrapCanvasText(m, 'Linia pierwsza\nLinia druga\nLinia trzecia', 600);
  assert.deepEqual(multi, ['Linia pierwsza', 'Linia druga', 'Linia trzecia']);

  const unbroken = wrapCanvasText(m, 'EPKK-EPWA-EDAR-LIRA-EPKK-LOTSPECJALNY-BEZSPACJI-1234567890', 300);
  assert.ok(unbroken.length >= 3, 'Unbroken string must split across multiple lines');
  for (const line of unbroken) {
    assert.ok(m.measureText(line).width <= 300, `Line "${line}" exceeded maxW`);
  }
});

test('computeCardHeaderMetrics keeps normal flights on 1 row with equal SP/time font sizes and stacks extreme 3+2 SP + long time cleanly', () => {
  const m = createMockMeasurer();
  const normal = computeCardHeaderMetrics(m, makeFlight(), 900, 1.0);
  assert.equal(normal.stacked, false);
  assert.equal(normal.spFontSize, normal.timeFontSize, 'SP and time must share identical font size');
  assert.ok(normal.planeSize > 0 && normal.planeGap > 0);
  assert.equal(normal.spFullText.startsWith('LOT'), false);

  const extremeFlight = makeFlight({
    sp: '016, 018, 027',
    reserveSp: '015, 026',
    startTime: 'Sobota 08:20',
    endTime: 'Niedziela 16:40 ↓',
    highlightColor: '#EF4444',
    highlightTargets: emptyHighlightTargets({ sp: true, time: true }),
  });

  const extreme = computeCardHeaderMetrics(m, extremeFlight, 900, 1.0);
  assert.equal(extreme.stacked, true, 'Extreme 3+2 SP with long multi-day times must promote to stacked 2-line header');
  assert.equal(extreme.spFontSize, extreme.timeFontSize, 'Stacked SP and time must also share identical font size');
  assert.ok(extreme.headerHeight > normal.headerHeight);
  assert.ok(extreme.spLines.length >= 1);
  assert.ok(extreme.timeLines.length >= 1);
});

test('computeAutoFitLayout keeps 1–3 flights at 100% scale and fits 10 heavy flights strictly inside availableH', () => {
  const m = createMockMeasurer();

  const lightState: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-04-11',
        flights: [makeFlight(), makeFlight({ id: 'fl_2', sp: '020', task: 'Przebazowanie' })],
      },
    ],
    statuses: ['SP 021 — Gotowy do lotu'],
  };

  const lightRes = computeAutoFitLayout(m, lightState, CANVAS_CONTENT_W, CANVAS_AVAILABLE_H, false);
  assert.equal(lightRes.scale, 1.0);
  assert.ok(lightRes.layout.totalHeight <= CANVAS_AVAILABLE_H);

  // Verify separate INFO row exists ONLY on flight with task
  const cards = lightRes.layout.blocks.filter((b): b is CardLayoutBlock => b.type === 'card');
  assert.equal(cards[0].hasInfo, false);
  assert.equal(cards[1].hasInfo, true);
  assert.deepEqual(cards[1].wrappedInfoLines, ['Przebazowanie']);

  // Stress test: 2 days, 10 detailed flights + long multi-line statuses
  const heavyFlights = Array.from({ length: 5 }, (_, idx) =>
    makeFlight({
      id: `hf_${idx}`,
      sp: idx === 0 ? '016, 018, 027' : `02${idx}`,
      reserveSp: idx === 0 ? '015, 026' : '014',
      startTime: '07:30',
      endTime: idx === 0 ? 'Niedziela 19:45 ↓' : '15:10',
      route: 'Kraków (EPKK) – Warszawa (EPWA) – Ramstein (ETAR) – Kraków (EPKK)',
      task: idx % 2 === 0 ? 'Lot w szyku 3 SP\nUwaga: zmiana slotu odlotu +15 min' : '',
      crew: 'Kowalski, Nowak, Wiśniewski, Zieliński, Lewandowski',
      highlightColor: idx === 0 ? '#EF4444' : '#F59E0B',
      highlightTargets: emptyHighlightTargets({ card: true, sp: true, crew: true, task: true }),
    })
  );

  const heavyState: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      { id: 'd1', date: '2026-04-11', flights: heavyFlights },
      { id: 'd2', date: '2026-04-12', flights: heavyFlights.map((f, i) => ({ ...f, id: `hf2_${i}` })) },
    ],
    statuses: [
      'SP 020 — Sprawny, przygotowany do lotu od 06:00 lokalnego czasu po przeglądzie przedlotowym, tankowaniu oraz weryfikacji dokumentacji pokładowej i zapasu tlenu dla załogi oraz pasażerów VIP',
      'SP 024 — Obsługa okresowa do poniedziałku godz. 12:00',
    ],
  };

  const heavyRes = computeAutoFitLayout(m, heavyState, CANVAS_CONTENT_W, CANVAS_AVAILABLE_H, true);
  assert.ok(heavyRes.scale < 1.0 && heavyRes.scale >= 0.22, `Unexpected scale: ${heavyRes.scale}`);
  assert.ok(
    heavyRes.layout.totalHeight <= CANVAS_AVAILABLE_H,
    `Heavy layout overflowed: ${heavyRes.layout.totalHeight} > ${CANVAS_AVAILABLE_H}`
  );

  const statusBlock = heavyRes.layout.blocks.find(
    (b): b is StatusesLayoutBlock => b.type === 'statuses'
  );
  assert.ok(statusBlock, 'Statuses block should be present');
  assert.ok(statusBlock.items[0].lines.length >= 2, 'Ultra-long status line should wrap instead of squishing');

  // Verify badgeW increases smoothly across the former 0.72 threshold without step jumps
  const l71 = computeLayout(m, heavyState, CANVAS_CONTENT_W, true, 0.71, 0.7);
  const l73 = computeLayout(m, heavyState, CANVAS_CONTENT_W, true, 0.73, 0.7);
  const c71 = l71.blocks.find((b): b is CardLayoutBlock => b.type === 'card')!;
  const c73 = l73.blocks.find((b): b is CardLayoutBlock => b.type === 'card')!;
  assert.ok(c73.badgeW >= c71.badgeW && c73.badgeW - c71.badgeW <= 6, `Smooth badgeW expected, got ${c71.badgeW} -> ${c73.badgeW}`);
});

test('computeLayout omits whitespace-only statuses and measures highlighted routes in bold weight', () => {
  const m = createMockMeasurer();
  const baseRoute = 'Kraków – Warszawa – Gdańsk – Wrocław – Katowice';
  const normalState: ScheduleState = {
    showSingleDayHeader: false,
    days: [{ id: 'd1', date: '2026-12-07', flights: [makeFlight({ route: baseRoute })] }],
    statuses: ['   ', ''],
  };
  const boldState: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-07',
        flights: [
          makeFlight({
            route: baseRoute,
            highlightColor: '#F59E0B',
            highlightTargets: emptyHighlightTargets({ route: true }),
          }),
        ],
      },
    ],
    statuses: ['   ', 'SP 020 — Sprawny'],
  };

  const normalLayout = computeLayout(m, normalState, CANVAS_CONTENT_W, false, 1.0, 1.0);
  const boldLayout = computeLayout(m, boldState, CANVAS_CONTENT_W, false, 1.0, 1.0);

  assert.equal(
    normalLayout.blocks.some((b) => b.type === 'statuses'),
    false,
    'Whitespace-only statuses must not produce a statuses block'
  );
  const boldStatus = boldLayout.blocks.find((b): b is StatusesLayoutBlock => b.type === 'statuses');
  assert.ok(boldStatus);
  assert.equal(boldStatus.items.length, 1);

  const normalCard = normalLayout.blocks.find((b): b is CardLayoutBlock => b.type === 'card')!;
  const boldCard = boldLayout.blocks.find((b): b is CardLayoutBlock => b.type === 'card')!;
  assert.ok(boldCard.wrappedRouteLines.length >= normalCard.wrappedRouteLines.length);
});

test('computeFittedCanvasHeight crops tightly for 1-4 flights and caps heavy plans at CANVAS_HEIGHT', () => {
  const m = createMockMeasurer();
  assert.equal(computeFittedCanvasHeight(0, 1.0), CANVAS_EMPTY_STATE_HEIGHT);

  const oneFlightState: ScheduleState = {
    showSingleDayHeader: false,
    days: [{ id: 'd1', date: '2026-12-06', flights: [makeFlight()] }],
    statuses: [],
  };
  const oneFit = computeAutoFitLayout(m, oneFlightState, CANVAS_CONTENT_W, CANVAS_AVAILABLE_H, false);
  const oneH = computeFittedCanvasHeight(oneFit.layout.totalHeight, oneFit.scale);
  assert.ok(oneH >= 480 && oneH <= 680, `1-flight PNG height should be tightly cropped, got ${oneH}`);
  assert.equal(oneH % 2, 0, 'Height should be even');

  const fourFlightsState: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-06',
        flights: [
          makeFlight({ id: 'f1' }),
          makeFlight({ id: 'f2', sp: '016' }),
          makeFlight({ id: 'f3', sp: '015' }),
          makeFlight({ id: 'f4', sp: '0221', task: 'Przebazowanie przed Rygą' }),
        ],
      },
    ],
    statuses: [],
  };
  const fourFit = computeAutoFitLayout(m, fourFlightsState, CANVAS_CONTENT_W, CANVAS_AVAILABLE_H, false);
  const fourH = computeFittedCanvasHeight(fourFit.layout.totalHeight, fourFit.scale);
  assert.ok(fourH > oneH && fourH < 1650, `4-flight PNG height should crop below cards, got ${fourH}`);

  // Extreme overflow must remain capped at 1920
  assert.equal(computeFittedCanvasHeight(5000, 0.5), CANVAS_HEIGHT);
});

test('wrapStyledRouteText keeps parentheses attached and preserves multi-word country highlighting across wrapped lines', () => {
  const m = createMockMeasurer();
  const baseFont = '600 35px sans-serif';
  const boldFont = '800 35px sans-serif';

  const lines = wrapStyledRouteText(
    m,
    'Kraków – Biarritz (Francja) – Zjednoczone Emiraty Arabskie – Kraków',
    520,
    baseFont,
    boldFont
  );

  assert.ok(lines.length >= 2, 'Long foreign route should wrap across multiple lines');
  const highlightedText = lines
    .flatMap((line) => line.filter((s) => s.isCountry).map((s) => s.text))
    .join(' ');
  assert.ok(highlightedText.includes('Francja'));
  assert.ok(highlightedText.includes('Zjednoczone'));
  assert.ok(highlightedText.includes('Emiraty'));
  assert.ok(highlightedText.includes('Arabskie'));

  // Ensure "(" is never orphaned at the end of a line without "Francja)"
  for (const line of lines) {
    const joined = line.map((s) => s.text).join('');
    assert.equal(joined.endsWith('('), false, `Orphaned "(" on line: ${joined}`);
  }
});

test('computeCanvasHeaderLayout renders single-day and multi-day date headers in large bold typography', () => {
  const m = createMockMeasurer();
  const single = computeCanvasHeaderLayout(m, 'PONIEDZIAŁEK, 7 GRUDNIA 2026', CANVAS_CONTENT_W);
  assert.deepEqual(single.lines, ['PONIEDZIAŁEK, 7 GRUDNIA 2026']);
  assert.ok(single.fontSize >= 44 && single.fontSize <= 56, `Expected large single-line headline font, got ${single.fontSize}`);
  assert.ok(single.availableH > 1500);

  const multi = computeCanvasHeaderLayout(
    m,
    'SOBOTA – NIEDZIELA, 12–13 GRUDNIA 2026',
    CANVAS_CONTENT_W
  );
  assert.ok(multi.lines.length <= 2, 'Multi-day date header should fit within 2 clean lines');
  assert.ok(multi.fontSize >= 32);
});

test('computeLayout builds unified OBSŁUGI block only when day-level maintenance exists and never adds per-flight service rows', () => {
  const m = createMockMeasurer();
  const withoutMaint: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-07',
        flights: [makeFlight({ sp: '012', preFlightService: 'LegacyIgnored' })],
        aircraftMaintenance: {},
        maintenanceNotes: [],
      },
    ],
    statuses: [],
  };
  const withMaint: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-07',
        flights: [
          makeFlight({ id: 'f1', sp: '0218', reserveSp: 'Z 012' }),
          makeFlight({ id: 'f2', sp: '015', reserveSp: '' }),
        ],
        aircraftMaintenance: {
          '0218': { pre: 'Krygier', post: 'Gwiazda' },
          '012': { pre: 'Grabarczyk', post: 'Krygier' },
        },
        maintenanceNotes: ['2 zmiana:\nPerełka, Łach\nDyżur hangar'],
      },
    ],
    statuses: ['015 Niemcy do piątku'],
  };

  const emptyLayout = computeLayout(m, withoutMaint, CANVAS_CONTENT_W, false, 1.0, 1.0);
  assert.equal(
    emptyLayout.blocks.some((b) => b.type === 'maintenance'),
    false,
    'Empty bottom maintenance must not render an OBSŁUGI block'
  );

  const maintFit = computeAutoFitLayout(m, withMaint, CANVAS_CONTENT_W, CANVAS_AVAILABLE_H, false);
  const maintIdx = maintFit.layout.blocks.findIndex((b) => b.type === 'maintenance');
  const statusIdx = maintFit.layout.blocks.findIndex((b) => b.type === 'statuses');
  assert.ok(maintIdx >= 0, 'OBSŁUGI block should be generated');
  assert.ok(statusIdx > maintIdx, 'OBSŁUGI block should appear before STATUSY SP / INFORMACJE');

  const maintBlock = maintFit.layout.blocks[maintIdx];
  assert.equal(maintBlock.type, 'maintenance');
  if (maintBlock.type === 'maintenance') {
    assert.equal(maintBlock.hasFlightRows, true);
    assert.equal(maintBlock.sections.length, 1);
    assert.equal(maintBlock.sections[0].rows.length, 3);
    assert.equal(maintBlock.sections[0].rows[0].lines[0], '012 – PRE: Grabarczyk / POST: Krygier');
    assert.equal(maintBlock.sections[0].rows[1].lines[0], '0218 – PRE: Krygier / POST: Gwiazda');
    assert.deepEqual(maintBlock.sections[0].rows[2].lines, [
      '2 zmiana:',
      'Perełka, Łach',
      'Dyżur hangar',
    ]);
  }
});

test('computeLayout omits dangling dayHeader blocks on multi-day views when a day has 0 visible flights', () => {
  const m = createMockMeasurer();
  const multiDayFiltered: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      { id: 'd1', date: '2026-12-07', flights: [] },
      { id: 'd2', date: '2026-12-08', flights: [makeFlight({ id: 'fl_1', sp: '012' })] },
    ],
    statuses: [],
  };

  const layout = computeLayout(m, multiDayFiltered, CANVAS_CONTENT_W, true, 1.0, 1.0);
  const headers = layout.blocks.filter((b) => b.type === 'dayHeader');
  assert.equal(headers.length, 1, 'Empty first day must not render an orphaned day header');
  if (headers[0].type === 'dayHeader') {
    assert.equal(headers[0].topGap, 0, 'First rendered day header must have topGap=0');
    assert.ok(headers[0].label.includes('8 GRUDNIA 2026'));
  }
});

test('computeLayout renders day-wide combined shifts (II, III, IV) at the bottom of OBSŁUGI with aligned columns', () => {
  const m = createMockMeasurer();
  const state: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-07',
        flights: [makeFlight({ id: 'f1', sp: '012', reserveSp: 'Z 015' })],
        aircraftMaintenance: {
          '012': { pre: 'Grabi, Krygier', post: 'Nowak' },
        },
        maintenanceShifts: {
          shift2: 'Perełka, Łach, Kowalski, Wiśniewski, Zieliński, Lewandowski, Kamiński',
          shift2Time: '13:45',
          shift3: 'Krawczyk',
          shift3Time: '20:00',
          shift4: 'Wójcik',
          shift4Time: '',
        },
        maintenanceNotes: [],
      },
      {
        id: 'd2',
        date: '2026-12-08',
        flights: [],
        aircraftMaintenance: {},
        maintenanceShifts: {
          shift2: 'Krawczyk, Mazur',
          shift2Time: '15:30',
          shift3: 'Bąk',
          shift3Time: '22:00',
        },
        maintenanceNotes: [],
      },
    ],
    statuses: [],
  };

  const layout = computeLayout(m, state, CANVAS_CONTENT_W, true, 1.0, 1.0);
  const maintBlock = layout.blocks.find((b) => b.type === 'maintenance');
  assert.ok(maintBlock && maintBlock.type === 'maintenance');
  if (maintBlock && maintBlock.type === 'maintenance') {
    assert.equal(maintBlock.sections.length, 2);

    // Day 1 has PRE/POST row for 012 + combined shifts II, III, IV at section bottom
    const sec1 = maintBlock.sections[0];
    assert.equal(sec1.rows.length, 1);
    assert.equal(sec1.rows[0].spPrefix, '012');
    assert.equal(sec1.rows[0].lines.length, 1);
    assert.equal(sec1.shifts.length, 3);

    const [s2, s3, s4] = sec1.shifts;
    assert.equal(s2.roman, 'II');
    assert.equal(s2.time, '13:45');
    assert.equal(s2.badge.moonSize, maintBlock.iconRadius * 2);
    assert.equal(s2.badge.hasTime, true);
    assert.ok(s2.badge.sepW > 0 && s2.badge.sepGapBefore > 0 && s2.badge.sepGapAfter > 0);
    assert.equal(s2.badge.prefixText, '13:45 – ');
    assert.ok(s2.lines.length >= 2);

    assert.equal(s3.roman, 'III');
    assert.equal(s3.badge.romanW, s2.badge.romanW, 'Multi-shift Roman column must align across rows');
    assert.equal(s3.badge.prefixText, '20:00 – ');

    assert.equal(s4.roman, 'IV');
    assert.equal(s4.badge.hasTime, false);
    assert.equal(s4.badge.sepW, 0);
    assert.equal(s4.badge.prefixText, ' – ');
    assert.deepEqual(s4.lines, ['Wójcik']);

    // Day 2 has 0 flights / 0 PRE-POST rows yet still renders combined shifts II & III
    const sec2 = maintBlock.sections[1];
    assert.equal(sec2.rows.length, 0);
    assert.equal(sec2.shifts.length, 2);
    assert.equal(sec2.shifts[0].roman, 'II');
    assert.equal(sec2.shifts[0].badge.prefixText, '15:30 – ');
    assert.deepEqual(sec2.shifts[0].lines, ['Krawczyk, Mazur']);
    assert.equal(sec2.shifts[1].roman, 'III');
    assert.equal(sec2.shifts[1].badge.prefixText, '22:00 – ');
    assert.deepEqual(sec2.shifts[1].lines, ['Bąk']);
  }
});

test('computeCardHeaderMetrics keeps clock always for non-empty times and reserves trailing arrow for startOnly/endOnly', () => {
  const m = createMockMeasurer();

  const both = computeCardHeaderMetrics(m, makeFlight({ startTime: '08:00', endTime: '14:00' }), 900, 1.0);
  const startOnly = computeCardHeaderMetrics(m, makeFlight({ startTime: '09:30', endTime: '' }), 900, 1.0);
  const endOnly = computeCardHeaderMetrics(m, makeFlight({ startTime: '', endTime: '18:45' }), 900, 1.0);
  const empty = computeCardHeaderMetrics(m, makeFlight({ startTime: '', endTime: '' }), 900, 1.0);

  assert.equal(both.timeMode, 'both');
  assert.equal(both.isDash, false);
  assert.ok(both.clockR > 0);
  assert.equal(both.dirIconSize, 0);
  assert.equal(both.dirIconGap, 0);

  assert.equal(startOnly.timeMode, 'startOnly');
  assert.equal(startOnly.isDash, false);
  assert.ok(startOnly.clockR > 0);
  assert.ok(startOnly.dirIconSize > startOnly.clockR * 2, 'Takeoff arrow badge should be prominent for legibility');
  assert.ok(startOnly.dirIconGap > 0);
  assert.equal(startOnly.timeStr, '09:30');

  assert.equal(endOnly.timeMode, 'endOnly');
  assert.equal(endOnly.isDash, false);
  assert.ok(endOnly.clockR > 0);
  assert.equal(endOnly.dirIconSize, startOnly.dirIconSize);
  assert.equal(endOnly.dirIconGap, startOnly.dirIconGap);
  assert.equal(endOnly.timeStr, '18:45');

  assert.equal(empty.timeMode, 'empty');
  assert.equal(empty.isDash, true);
  assert.equal(empty.dirIconSize, 0);
  assert.equal(empty.dirIconGap, 0);

  // Even at heavily compressed dense-schedule scale (0.45), trailing directional badge keeps >= 12px floor
  const denseStart = computeCardHeaderMetrics(m, makeFlight({ startTime: '09:30', endTime: '' }), 900, 0.45);
  assert.equal(denseStart.timeMode, 'startOnly');
  assert.ok(denseStart.dirIconSize >= 12, `Expected >= 12px icon at 0.45 scale, got ${denseStart.dirIconSize}`);
});

test('computeLongScrollLayout keeps 30 flights + Obsługi + Statusy at 100% scale with tall scrollable height', () => {
  const m = createMockMeasurer();
  const thirtyFlights = Array.from({ length: 30 }, (_, idx) =>
    makeFlight({
      id: `fl30_${idx}`,
      sp: String(11 + (idx % 16)).padStart(3, '0'),
      reserveSp: idx % 3 === 0 ? '020' : '',
      startTime: '08:00',
      endTime: '14:30',
      route: 'Kraków – Warszawa – Gdańsk – Kraków',
      task: idx % 4 === 0 ? 'Lot szkolny z załadunkiem' : '',
      crew: 'Kowalski, Nowak, Wiśniewski',
    })
  );

  const bigState: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-08',
        flights: thirtyFlights,
        aircraftMaintenance: {
          '012': { pre: 'Grabarczyk', post: 'Krygier' },
          '015': { pre: 'Nowak', post: 'Gwiazda' },
        },
        maintenanceShifts: {
          shift2: 'Perełka, Łach',
          shift2Time: '14:00',
          shift3: 'Kowalski, Mazur',
          shift3Time: '20:00',
        },
        maintenanceNotes: ['Dyżur techniczny na płycie'],
      },
    ],
    statuses: ['015 Niemcy do piątku', '020 Obsługa okresowa'],
  };

  const header = computeCanvasHeaderLayout(m, 'WTOREK, 8 GRUDNIA 2026', CANVAS_CONTENT_W);

  // Compare 9:16 fit mode vs longScroll mode on the exact same 30-flight schedule
  const fit9x16 = computeAutoFitLayout(m, bigState, CANVAS_CONTENT_W, header.availableH, false);
  const fit9x16H = computeFittedCanvasHeight(
    fit9x16.layout.totalHeight,
    fit9x16.scale,
    header.contentTopY,
    CANVAS_HEIGHT
  );
  assert.ok(fit9x16.scale < 0.4, `30 flights in 9:16 mode must shrink below 0.4, got ${fit9x16.scale}`);
  assert.ok(fit9x16H <= CANVAS_HEIGHT);

  const longScroll = computeLongScrollLayout(
    m,
    bigState,
    CANVAS_CONTENT_W,
    header.contentTopY,
    false
  );
  const longScrollH = computeFittedCanvasHeight(
    longScroll.layout.totalHeight,
    longScroll.scale,
    header.contentTopY,
    CANVAS_MAX_LONG_HEIGHT
  );

  assert.equal(longScroll.scale, 1.0, '30 flights in longScroll mode must stay at 100% scale');
  assert.equal(longScroll.spacingScale, 1.0);
  assert.ok(
    longScrollH > 6000 && longScrollH <= CANVAS_MAX_LONG_HEIGHT,
    `Expected tall scrollable PNG height in (6000, ${CANVAS_MAX_LONG_HEIGHT}], got ${longScrollH}`
  );
  assert.equal(longScrollH % 2, 0, 'Height must be even for clean messenger encoding');
  assert.equal(
    longScroll.layout.blocks.filter((b) => b.type === 'card').length,
    30,
    'All 30 flight cards must be rendered'
  );
  assert.ok(longScroll.layout.blocks.some((b) => b.type === 'maintenance'));
  assert.ok(longScroll.layout.blocks.some((b) => b.type === 'statuses'));

  // Extreme stress (80 flights) must still remain safely clamped <= CANVAS_MAX_LONG_HEIGHT
  const eightyState: ScheduleState = {
    ...bigState,
    days: [
      {
        ...bigState.days[0],
        flights: Array.from({ length: 80 }, (_, idx) =>
          makeFlight({ id: `fl80_${idx}`, task: 'Dodatkowe info' })
        ),
      },
    ],
  };
  const eightyRes = computeLongScrollLayout(
    m,
    eightyState,
    CANVAS_CONTENT_W,
    header.contentTopY,
    false
  );
  const eightyH = computeFittedCanvasHeight(
    eightyRes.layout.totalHeight,
    eightyRes.scale,
    header.contentTopY,
    CANVAS_MAX_LONG_HEIGHT
  );
  assert.ok(eightyH <= CANVAS_MAX_LONG_HEIGHT);
});

test('computeLayout includes heartLines below shifts in OBSŁUGI with matching text column width and exact height accounting', () => {
  const m = createMockMeasurer();
  const baseDay = {
    id: 'd1',
    date: '2026-12-10',
    flights: [makeFlight({ id: 'f1', sp: '012' })],
    aircraftMaintenance: { '012': { pre: 'Grabarczyk', post: 'Krygier' } },
    maintenanceShifts: { shift2: 'Krycie', shift2Time: '15:00' },
    maintenanceNotes: [],
  };

  const withoutHeart = computeLayout(
    m,
    { showSingleDayHeader: false, days: [baseDay], statuses: [] },
    CANVAS_CONTENT_W,
    false,
    1.0,
    1.0
  );
  const withHeart = computeLayout(
    m,
    {
      showSingleDayHeader: false,
      days: [{ ...baseDay, maintenanceHeart: 'Kowalski, Zieliński' }],
      statuses: [],
    },
    CANVAS_CONTENT_W,
    false,
    1.0,
    1.0
  );

  const maintWithout = withoutHeart.blocks.find((b) => b.type === 'maintenance');
  const maintWith = withHeart.blocks.find((b) => b.type === 'maintenance');
  assert.ok(maintWithout && maintWithout.type === 'maintenance');
  assert.ok(maintWith && maintWith.type === 'maintenance');
  if (maintWithout && maintWithout.type === 'maintenance' && maintWith && maintWith.type === 'maintenance') {
    assert.equal(maintWithout.sections[0].heartLines, undefined);
    assert.deepEqual(maintWith.sections[0].heartLines, ['Kowalski, Zieliński']);
    assert.equal(
      maintWith.height - maintWithout.height,
      maintWith.rowGap + maintWith.rowLineH,
      'Heart row must add exactly rowGap + rowLineH when following shifts'
    );
  }

  // Heart-only day (no flights, no shifts) still produces a clean OBSŁUGI block
  const heartOnly = computeLayout(
    m,
    {
      showSingleDayHeader: false,
      days: [
        {
          id: 'd2',
          date: '2026-12-11',
          flights: [],
          maintenanceHeart: 'Nowak\nMazur',
        },
      ],
      statuses: [],
    },
    CANVAS_CONTENT_W,
    false,
    1.0,
    1.0
  );
  const heartOnlyBlock = heartOnly.blocks.find((b) => b.type === 'maintenance');
  assert.ok(heartOnlyBlock && heartOnlyBlock.type === 'maintenance');
  if (heartOnlyBlock && heartOnlyBlock.type === 'maintenance') {
    assert.deepEqual(heartOnlyBlock.sections[0].heartLines, ['Nowak', 'Mazur']);
    assert.equal(
      heartOnlyBlock.height,
      heartOnlyBlock.headerHeight + 2 * heartOnlyBlock.rowLineH
    );
  }
});

test('OBSŁUGI and STATUSY SP / INFORMACJE use enlarged body typography matching flight cards', () => {
  const m = createMockMeasurer();
  const layout = computeLayout(
    m,
    {
      showSingleDayHeader: false,
      days: [
        {
          id: 'd1',
          date: '2026-12-12',
          flights: [
            makeFlight({
              id: 'f1',
              sp: '014',
              reserveSp: '013',
              startTime: '12:00',
              endTime: '15:00',
              route: 'Kraków - Warszawa - Kraków',
              crew: 'Wasilewski, Andrzejewski',
              task: 'Przy bazowanie i powrót',
            }),
          ],
          aircraftMaintenance: { '015': { pre: 'Gwiazda', post: 'Polniak' } },
          maintenanceNotes: ['Lol marcin o to', 'Zlać oleje'],
          maintenanceShifts: {
            shift2: 'Krygier',
            shift2Time: '19:26',
            shift3: 'Polniak',
            shift3Time: '21:00',
            shift4: 'Ktoś tam',
            shift4Time: '23:29',
          },
          maintenanceHeart: 'Nowak',
        },
      ],
      statuses: ['015 Niemcy do piątku', '016 Włochy do soboty', '027 Jordania do czwartku'],
    },
    CANVAS_CONTENT_W,
    false,
    1.0,
    1.0
  );

  const cardBlock = layout.blocks.find((b) => b.type === 'card');
  const maintBlock = layout.blocks.find((b) => b.type === 'maintenance');
  const statusBlock = layout.blocks.find((b) => b.type === 'statuses');

  assert.ok(cardBlock && cardBlock.type === 'card');
  assert.ok(maintBlock && maintBlock.type === 'maintenance');
  assert.ok(statusBlock && statusBlock.type === 'statuses');

  if (
    cardBlock && cardBlock.type === 'card' &&
    maintBlock && maintBlock.type === 'maintenance' &&
    statusBlock && statusBlock.type === 'statuses'
  ) {
    assert.equal(maintBlock.rowFontSize, cardBlock.bodyFontSize);
    assert.equal(statusBlock.itemFontSize, cardBlock.bodyFontSize);
    assert.equal(maintBlock.rowLineH, cardBlock.lineH);
    assert.equal(statusBlock.itemLineH, cardBlock.lineH);
    assert.ok(maintBlock.headerFontSize >= 32, 'OBSŁUGI header should be enlarged');
    assert.ok(statusBlock.headerFontSize >= 32, 'STATUSY header should be enlarged');
    assert.equal(maintBlock.iconRadius, statusBlock.iconRadius);
    assert.equal(maintBlock.textOffsetX, statusBlock.textOffsetX);
  }
});

test('computeLayout generates OBSŁUGI AWIONIKA block with Roman shifts, active empty-description rows, hides closed aircraft, and omits block when disabled', () => {
  const m = createMockMeasurer();
  const state: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-12',
        flights: [
          makeFlight({ id: 'f1', sp: '012', reserveSp: '' }),
          makeFlight({ id: 'f2', sp: '015', reserveSp: 'Z 020' }),
          makeFlight({ id: 'f3', sp: '027', reserveSp: '' }),
        ],
        aircraftMaintenance: { '012': { pre: 'Gwiazda', post: 'Polniak' } },
        avionicsShifts: ['Kowalski', 'Nowak', 'Zieliński'],
        avionicsMaintenance: {
          '012': 'Sprawdzić instalację radiową VHF1 i zaktualizować bazę GPS',
          '015': 'Test radaru pogodowego przed wylotem',
          // 020 left empty on purpose -> must still render cleanly as "020"
        },
        hiddenAvionicsAircraft: ['027'], // closed with X -> omitted from OBSŁUGI AWIONIKA
      },
    ],
    statuses: ['015 Niemcy do piątku'],
  };

  // When showAvionicsMaintenance is false, OBSŁUGI AWIONIKA must NOT appear
  const disabledLayout = computeLayout(m, state, CANVAS_CONTENT_W, false, 1.0, 1.0, {
    showAvionicsMaintenance: false,
  });
  assert.equal(
    disabledLayout.blocks.some((b) => b.type === 'avionics'),
    false,
    'Avionics block must be omitted when showAvionicsMaintenance is false'
  );
  const pisOnlyMaint = disabledLayout.blocks.find((b) => b.type === 'maintenance');
  assert.equal(pisOnlyMaint?.type === 'maintenance' ? pisOnlyMaint.title : '', 'OBSŁUGI');

  const layout = computeLayout(m, state, CANVAS_CONTENT_W, false, 1.0, 1.0, {
    showAvionicsMaintenance: true,
  });

  const maintIdx = layout.blocks.findIndex((b) => b.type === 'maintenance');
  const avionicsIdx = layout.blocks.findIndex((b) => b.type === 'avionics');
  const statusIdx = layout.blocks.findIndex((b) => b.type === 'statuses');

  assert.ok(maintIdx >= 0, 'Maintenance block should exist');
  assert.ok(avionicsIdx > maintIdx, 'Avionics block should appear after Maintenance');
  assert.ok(statusIdx > avionicsIdx, 'Statuses block should appear after Avionics');

  const maintBlock = layout.blocks[maintIdx];
  const avionicsBlock = layout.blocks[avionicsIdx];
  assert.equal(maintBlock.type, 'maintenance');
  assert.equal(avionicsBlock.type, 'avionics');
  if (maintBlock.type === 'maintenance' && avionicsBlock.type === 'avionics') {
    assert.equal(maintBlock.title, 'OBSŁUGI PiS');
    assert.equal(avionicsBlock.sections.length, 1);
    const sec = avionicsBlock.sections[0];
    assert.equal(sec.shifts.length, 3);
    assert.equal(sec.shifts[0].roman, 'I');
    assert.equal(sec.shifts[1].roman, 'II');
    assert.equal(sec.shifts[2].roman, 'III');
    assert.equal(sec.shifts[0].romanW, sec.shifts[2].romanW, 'Shift Roman column must align');
    // 012 (with text), 015 (with text), 020 (empty description -> still shown!), 027 (closed -> omitted!)
    assert.equal(sec.rows.length, 3);
    assert.equal(sec.rows[0].spPrefix, '012');
    assert.equal(sec.rows[1].spPrefix, '015');
    assert.equal(sec.rows[2].spPrefix, '020');
    assert.deepEqual(sec.rows[2].lines, ['020']);
    assert.ok(sec.rows[0].lines.length >= 1);
  }

  const plainMetrics = computeCardHeaderMetrics(m, makeFlight({ sp: '012', reserveSp: '' }), 900, 1.0);
  const manualHlMetrics = computeCardHeaderMetrics(
    m,
    makeFlight({
      sp: '012',
      reserveSp: '',
      highlightColor: '#F59E0B',
      highlightTargets: emptyHighlightTargets({ sp: true }),
    }),
    900,
    1.0
  );
  assert.equal(plainMetrics.spPadX, 0, 'Unframed SP digits must not reserve a pill frame');
  assert.ok(manualHlMetrics.spPadX > 0, 'Manual Amber/Red SP highlight must still reserve pill padding');
});

test('computeCardHeaderMetrics reserves highlight box padding independently for primary SP, reserve SP, and unified both', () => {
  const m = createMockMeasurer();

  const reserveOnlyWithBackup = computeCardHeaderMetrics(
    m,
    makeFlight({
      sp: '012',
      reserveSp: '013',
      highlightColor: '#EF4444',
      highlightTargets: emptyHighlightTargets({ reserveSp: true }),
    }),
    900,
    1.0
  );
  assert.ok(reserveOnlyWithBackup.spPadX > 0, 'Reserve-only highlight must reserve box padding when reserveSp is present');
  assert.equal(reserveOnlyWithBackup.stacked, false);

  const reserveOnlyWithoutBackup = computeCardHeaderMetrics(
    m,
    makeFlight({
      sp: '012',
      reserveSp: '',
      highlightColor: '#EF4444',
      highlightTargets: emptyHighlightTargets({ reserveSp: true }),
    }),
    900,
    1.0
  );
  assert.equal(
    reserveOnlyWithoutBackup.spPadX,
    0,
    'Reserve-only highlight must not reserve padding when reserveSp is empty'
  );

  const primaryOnlyWithBackup = computeCardHeaderMetrics(
    m,
    makeFlight({
      sp: '012',
      reserveSp: '013',
      highlightColor: '#F59E0B',
      highlightTargets: emptyHighlightTargets({ sp: true }),
    }),
    900,
    1.0
  );
  assert.ok(primaryOnlyWithBackup.spPadX > 0);
  assert.equal(primaryOnlyWithBackup.stacked, false);

  const bothHighlighted = computeCardHeaderMetrics(
    m,
    makeFlight({
      sp: '012',
      reserveSp: '013',
      highlightColor: '#F59E0B',
      highlightTargets: emptyHighlightTargets({ sp: true, reserveSp: true }),
    }),
    900,
    1.0
  );
  assert.ok(bothHighlighted.spPadX > 0);
  assert.equal(bothHighlighted.stacked, false);
});

test('computeLayout resolves multi-section colored INFO and Avionics shift/row colors only in Avionics multi-color mode', () => {
  const m = createMockMeasurer();
  const state: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-12',
        flights: [
          makeFlight({
            id: 'f_multi',
            sp: '012',
            reserveSp: '013',
            task: 'Zapas msd.\nNagrać bazę Anglię',
            infoSections: [
              { text: 'Zapas msd.', color: '' },
              { text: 'Nagrać bazę Anglię', color: '#A855F7' },
            ],
            highlightColor: '#F59E0B',
            highlightTargets: emptyHighlightTargets({ sp: true, reserveSp: true, time: true }),
            highlightTargetColors: {
              sp: '#F59E0B',
              reserveSp: '#22C55E',
              time: '#EF4444',
            },
          }),
        ],
        avionicsShifts: ['Kowalski', 'Nowak, Zieliński'],
        avionicsShiftColors: ['', '#22C55E'],
        avionicsMaintenance: { '012': 'Baza Anglia' },
        avionicsAircraftColors: { '012': '#38BDF8' },
      },
    ],
    statuses: [],
  };

  const multiLayout = computeLayout(m, state, CANVAS_CONTENT_W, false, 1.0, 1.0, {
    showAvionicsMaintenance: true,
    multiColorEnabled: true,
  });
  const multiCard = multiLayout.blocks.find((b) => b.type === 'card');
  const multiAvionics = multiLayout.blocks.find((b) => b.type === 'avionics');
  assert.ok(multiCard && multiCard.type === 'card');
  assert.ok(multiAvionics && multiAvionics.type === 'avionics');
  if (multiCard && multiCard.type === 'card' && multiAvionics && multiAvionics.type === 'avionics') {
    assert.equal(multiCard.wrappedInfoSections.length, 2);
    assert.equal(multiCard.wrappedInfoSections[0].color, '');
    assert.equal(multiCard.wrappedInfoSections[1].color, '#A855F7');
    assert.equal(multiAvionics.sections[0].shifts[0].color, '');
    assert.equal(multiAvionics.sections[0].shifts[1].color, '#22C55E');
    assert.equal(multiAvionics.sections[0].rows[0].color, '#38BDF8');
  }

  // Strict PiS-only mode: merges INFO into 1 classic uncolored section and omits Avionics block
  const pisLayout = computeLayout(m, state, CANVAS_CONTENT_W, false, 1.0, 1.0, {
    showAvionicsMaintenance: false,
    multiColorEnabled: true,
  });
  const pisCard = pisLayout.blocks.find((b) => b.type === 'card');
  assert.ok(pisCard && pisCard.type === 'card');
  assert.equal(pisLayout.blocks.some((b) => b.type === 'avionics'), false);
  if (pisCard && pisCard.type === 'card') {
    assert.equal(pisCard.wrappedInfoSections.length, 1);
    assert.equal(pisCard.wrappedInfoSections[0].color, '');
    assert.deepEqual(pisCard.wrappedInfoLines, ['Zapas msd.', 'Nagrać bazę Anglię']);
  }
});

test('computeLayout includes heartLines and heartColor in OBSŁUGI AWIONIKA with exact height accounting', () => {
  const m = createMockMeasurer();
  const baseDay = {
    id: 'd_av1',
    date: '2026-12-14',
    flights: [makeFlight({ id: 'f1', sp: '012' })],
    avionicsShifts: ['Kowalski'],
    avionicsMaintenance: { '012': 'Nagrać bazę' },
  };

  const withoutHeart = computeLayout(
    m,
    { showSingleDayHeader: false, days: [baseDay], statuses: [] },
    CANVAS_CONTENT_W,
    false,
    1.0,
    1.0,
    { showAvionicsMaintenance: true, multiColorEnabled: true }
  );
  const withHeart = computeLayout(
    m,
    {
      showSingleDayHeader: false,
      days: [{ ...baseDay, avionicsHeart: 'Nowak, Mazur', avionicsHeartColor: '#EF4444' }],
      statuses: [],
    },
    CANVAS_CONTENT_W,
    false,
    1.0,
    1.0,
    { showAvionicsMaintenance: true, multiColorEnabled: true }
  );

  const avWithout = withoutHeart.blocks.find((b) => b.type === 'avionics');
  const avWith = withHeart.blocks.find((b) => b.type === 'avionics');
  assert.ok(avWithout && avWithout.type === 'avionics');
  assert.ok(avWith && avWith.type === 'avionics');
  if (avWithout && avWithout.type === 'avionics' && avWith && avWith.type === 'avionics') {
    assert.equal(avWithout.sections[0].heartLines, undefined);
    assert.deepEqual(avWith.sections[0].heartLines, ['Nowak, Mazur']);
    assert.equal(avWith.sections[0].heartColor, '#EF4444');
    assert.equal(
      avWith.height - avWithout.height,
      avWith.rowGap + avWith.rowLineH,
      'Avionics heart row must add exactly rowGap + rowLineH when following rows'
    );
  }

  // Heart-only day with multiColorEnabled=false strips heartColor and still produces an avionics block
  const heartOnly = computeLayout(
    m,
    {
      showSingleDayHeader: false,
      days: [
        {
          id: 'd_av2',
          date: '2026-12-15',
          flights: [],
          avionicsHeart: 'Zieliński\nWiśniewski',
          avionicsHeartColor: '#EF4444',
        },
      ],
      statuses: [],
    },
    CANVAS_CONTENT_W,
    false,
    1.0,
    1.0,
    { showAvionicsMaintenance: true, multiColorEnabled: false }
  );
  const avHeartOnly = heartOnly.blocks.find((b) => b.type === 'avionics');
  assert.ok(avHeartOnly && avHeartOnly.type === 'avionics');
  if (avHeartOnly && avHeartOnly.type === 'avionics') {
    assert.deepEqual(avHeartOnly.sections[0].heartLines, ['Zieliński', 'Wiśniewski']);
    assert.equal(avHeartOnly.sections[0].heartColor, '');
    assert.equal(avHeartOnly.height, avHeartOnly.headerHeight + 2 * avHeartOnly.rowLineH);
  }
});





