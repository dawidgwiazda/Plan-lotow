import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_AVAILABLE_H,
  CANVAS_CONTENT_W,
  computeAutoFitLayout,
  computeCardHeaderMetrics,
  computeLayout,
  wrapCanvasText,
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

test('computeCardHeaderMetrics keeps normal flights on 1 row and stacks extreme 3+2 SP + long time cleanly', () => {
  const m = createMockMeasurer();
  const normal = computeCardHeaderMetrics(m, makeFlight(), 900, 1.0);
  assert.equal(normal.stacked, false);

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

