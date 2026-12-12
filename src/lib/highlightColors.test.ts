import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  collectActiveHighlightColors,
  getHighlightVisuals,
  isClassicHighlightColor,
  resolveFieldHighlightColor,
  resolveFlightInfoSections,
  sanitizeFlightInfoSections,
  sanitizeHighlightColor,
  sanitizeHighlightTargetColors,
} from './highlightColors';
import { MULTI_HIGHLIGHT_COLORS, type Flight } from './types';

function makeFlight(overrides: Partial<Flight> = {}): Flight {
  return {
    id: 'f1',
    sp: '012',
    reserveSp: '013',
    startTime: '10:00',
    endTime: '14:00',
    route: 'Kraków – Londyn',
    crew: 'Kowalski, Nowak',
    task: 'Zapas msd.',
    highlightColor: '',
    highlightTargets: {
      card: false,
      sp: false,
      reserveSp: false,
      time: false,
      route: false,
      crew: false,
      task: false,
      service: false,
    },
    ...overrides,
  };
}

describe('highlightColors palette and sanitizers', () => {
  it('supports all 5 multi-color highlight shades with complete visuals', () => {
    const nonEmptyColors = MULTI_HIGHLIGHT_COLORS.filter((c) => c.hex !== '');
    assert.equal(nonEmptyColors.length, 5);
    for (const item of nonEmptyColors) {
      assert.equal(sanitizeHighlightColor(item.hex), item.hex);
      const vis = getHighlightVisuals(item.hex);
      assert.ok(vis, `Expected visuals for ${item.hex}`);
      assert.equal(vis.hex, item.hex);
      assert.ok(vis.text.startsWith('#'));
      assert.ok(vis.spPillBg.startsWith('rgba('));
    }
    assert.equal(getHighlightVisuals(''), null);
    assert.equal(sanitizeHighlightColor('green'), '#22C55E');
    assert.equal(sanitizeHighlightColor('blue'), '#38BDF8');
    assert.equal(sanitizeHighlightColor('purple'), '#A855F7');
    assert.equal(sanitizeHighlightColor('invalid'), '');
  });

  it('distinguishes classic PiS colors (Amber/Red) from extended Avionics colors', () => {
    assert.equal(isClassicHighlightColor(''), true);
    assert.equal(isClassicHighlightColor('#F59E0B'), true);
    assert.equal(isClassicHighlightColor('#EF4444'), true);
    assert.equal(isClassicHighlightColor('#22C55E'), false);
    assert.equal(isClassicHighlightColor('#38BDF8'), false);
    assert.equal(isClassicHighlightColor('#A855F7'), false);
  });

  it('sanitizes per-field highlight target colors and INFO sections cleanly', () => {
    const cleaned = sanitizeHighlightTargetColors({
      sp: '#F59E0B',
      time: 'red',
      crew: '#38BDF8',
      unknown: '#22C55E',
      route: 'not-a-color',
    });
    assert.deepEqual(cleaned, {
      sp: '#F59E0B',
      time: '#EF4444',
      crew: '#38BDF8',
    });

    const sections = sanitizeFlightInfoSections([
      { text: '  Zapas msd.  ', color: '' },
      { text: '   ', color: '#22C55E' },
      { text: 'Nagrać bazę Anglię', color: 'purple' },
      { text: 'Sekcja 3', color: '#38BDF8' },
      { text: 'Sekcja 4', color: '#EF4444' },
      { text: 'Sekcja 5 (over limit)', color: '#F59E0B' },
    ]);
    assert.deepEqual(sections, [
      { text: 'Zapas msd.' },
      { text: 'Nagrać bazę Anglię', color: '#A855F7' },
      { text: 'Sekcja 3', color: '#38BDF8' },
      { text: 'Sekcja 4', color: '#EF4444' },
    ]);
  });
});

describe('resolveFieldHighlightColor strict PiS vs Avionics multi-color gating', () => {
  it('resolves independent colors per field when multiColorEnabled is true', () => {
    const flight = makeFlight({
      highlightColor: '#F59E0B',
      highlightTargets: {
        card: false,
        sp: true,
        reserveSp: true,
        time: true,
        route: false,
        crew: true,
        task: false,
        service: false,
      },
      highlightTargetColors: {
        sp: '#F59E0B',
        reserveSp: '#22C55E',
        time: '#EF4444',
        crew: '#38BDF8',
      },
    });

    assert.equal(resolveFieldHighlightColor(flight, 'sp', true), '#F59E0B');
    assert.equal(resolveFieldHighlightColor(flight, 'reserveSp', true), '#22C55E');
    assert.equal(resolveFieldHighlightColor(flight, 'time', true), '#EF4444');
    assert.equal(resolveFieldHighlightColor(flight, 'crew', true), '#38BDF8');
    assert.equal(resolveFieldHighlightColor(flight, 'route', true), '');
  });

  it('strictly falls back to classic Amber/Red single-color behavior when multiColorEnabled is false', () => {
    const flight = makeFlight({
      highlightColor: '#F59E0B',
      highlightTargets: {
        card: false,
        sp: true,
        reserveSp: false,
        time: true,
        route: false,
        crew: false,
        task: false,
        service: false,
      },
      highlightTargetColors: {
        sp: '#22C55E',
        time: '#A855F7',
        crew: '#38BDF8',
      },
    });

    // In PiS-only / classic mode, ignores per-field extended colors and uses classic highlightColor + targets
    assert.equal(resolveFieldHighlightColor(flight, 'sp', false), '#F59E0B');
    assert.equal(resolveFieldHighlightColor(flight, 'time', false), '#F59E0B');
    assert.equal(resolveFieldHighlightColor(flight, 'crew', false), '');

    // If highlightColor itself was an extended color, classic mode returns ''
    const extendedOnlyFlight = makeFlight({
      highlightColor: '#A855F7',
      highlightTargets: {
        card: true,
        sp: true,
        reserveSp: false,
        time: false,
        route: false,
        crew: false,
        task: false,
        service: false,
      },
    });
    assert.equal(resolveFieldHighlightColor(extendedOnlyFlight, 'sp', false), '');
    assert.equal(resolveFieldHighlightColor(extendedOnlyFlight, 'sp', true), '#A855F7');
  });
});

describe('resolveFlightInfoSections & collectActiveHighlightColors', () => {
  it('keeps separate colored INFO sections in Avionics multi-color mode and merges cleanly in PiS-only mode', () => {
    const flight = makeFlight({
      task: 'Zapas msd.\nNagrać bazę Anglię',
      infoSections: [
        { text: 'Zapas msd.', color: '' },
        { text: 'Nagrać bazę Anglię', color: '#A855F7' },
      ],
      highlightColor: '#F59E0B',
      highlightTargets: {
        card: false,
        sp: true,
        reserveSp: false,
        time: false,
        route: false,
        crew: false,
        task: false,
        service: false,
      },
      highlightTargetColors: {
        sp: '#F59E0B',
      },
    });

    const avionicsMulti = resolveFlightInfoSections(flight, {
      allowMultiSections: true,
      multiColorEnabled: true,
    });
    assert.deepEqual(avionicsMulti, [
      { text: 'Zapas msd.', color: '' },
      { text: 'Nagrać bazę Anglię', color: '#A855F7' },
    ]);

    const avionicsNoMulti = resolveFlightInfoSections(flight, {
      allowMultiSections: true,
      multiColorEnabled: false,
    });
    assert.deepEqual(avionicsNoMulti, [
      { text: 'Zapas msd.', color: '' },
      { text: 'Nagrać bazę Anglię', color: '' },
    ]);

    const pisOnly = resolveFlightInfoSections(flight, {
      allowMultiSections: false,
      multiColorEnabled: false,
    });
    assert.deepEqual(pisOnly, [{ text: 'Zapas msd.\nNagrać bazę Anglię', color: '' }]);

    const activeMulti = collectActiveHighlightColors(flight, true);
    assert.deepEqual(activeMulti, ['#F59E0B', '#A855F7']);

    const activeClassic = collectActiveHighlightColors(flight, false);
    assert.deepEqual(activeClassic, ['#F59E0B']);
  });

  it('never leaks flight highlightColor onto an uncolored INFO 1 when multiple INFO sections exist', () => {
    const flight = makeFlight({
      task: 'Zapas msd.\nNagrać bazę Anglię',
      infoSections: [
        { text: 'Zapas msd.' },
        { text: 'Nagrać bazę Anglię', color: '#A855F7' },
      ],
      highlightColor: '#F59E0B',
      highlightTargets: {
        card: false,
        sp: true,
        reserveSp: false,
        time: false,
        route: false,
        crew: false,
        task: true,
        service: false,
      },
      highlightTargetColors: {
        sp: '#F59E0B',
      },
    });

    const resolved = resolveFlightInfoSections(flight, {
      allowMultiSections: true,
      multiColorEnabled: true,
    });
    assert.deepEqual(resolved, [
      { text: 'Zapas msd.', color: '' },
      { text: 'Nagrać bazę Anglię', color: '#A855F7' },
    ]);
  });
});
