import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_SETTINGS,
  M28_AIRCRAFT_NUMBERS,
  extractAircraftNumbers,
  filterScheduleDays,
  filterScheduleState,
  isM28Flight,
  sanitizeAppSettings,
  shouldShowFlight,
} from './aircraftFilter';
import { emptyHighlightTargets } from './schedule';
import type { Flight, ScheduleState } from './types';

function makeFlight(overrides: Partial<Flight> = {}): Flight {
  return {
    id: 'fl_1',
    sp: '015',
    reserveSp: '',
    startTime: '08:00',
    endTime: '14:00',
    route: 'Kraków – Warszawa',
    task: '',
    crew: 'Kowalski',
    highlightColor: '',
    highlightTargets: emptyHighlightTargets(),
    ...overrides,
  };
}

test('extractAircraftNumbers handles Z prefixes, multi-SP lists, and avoids substring collisions', () => {
  assert.deepEqual(extractAircraftNumbers('0218'), ['0218']);
  assert.deepEqual(extractAircraftNumbers('Z 0222'), ['0222']);
  assert.deepEqual(extractAircraftNumbers('Z0225'), ['0225']);
  assert.deepEqual(extractAircraftNumbers('z.0219'), ['0219']);
  assert.deepEqual(extractAircraftNumbers('0221 / Z 0222'), ['0221', '0222']);
  assert.deepEqual(extractAircraftNumbers('(Z:0224) / Z-0225'), ['0224', '0225']);
  assert.deepEqual(extractAircraftNumbers('016, 018, 027'), ['016', '018', '027']);
  assert.deepEqual(extractAircraftNumbers('---'), []);
});

test('isM28Flight matches every M28 number 0218-0225 as primary, reserve (with/without Z), or both, and never matches C295', () => {
  for (const num of M28_AIRCRAFT_NUMBERS) {
    assert.equal(isM28Flight({ sp: num, reserveSp: '' }), true, `Primary ${num} must match M28`);
    assert.equal(isM28Flight({ sp: '015', reserveSp: num }), true, `Reserve ${num} must match M28`);
    assert.equal(
      isM28Flight({ sp: '015', reserveSp: `Z ${num}` }),
      true,
      `Reserve "Z ${num}" must match M28`
    );
    assert.equal(
      isM28Flight({ sp: '015', reserveSp: `Z${num}` }),
      true,
      `Reserve "Z${num}" must match M28`
    );
    assert.equal(
      isM28Flight({ sp: num, reserveSp: 'Z 0225' }),
      true,
      `Both M28 (${num} / Z 0225) must match M28`
    );
  }

  // C295 numbers that share digit substrings with 0218-0225 must NOT false-match
  for (const c295 of ['011', '012', '015', '018', '020', '021', '022', '023', '024', '025', '027']) {
    assert.equal(isM28Flight({ sp: c295, reserveSp: '' }), false, `C295 ${c295} must not match M28`);
    assert.equal(
      isM28Flight({ sp: c295, reserveSp: 'Z 015' }),
      false,
      `C295 ${c295} / Z 015 must not match M28`
    );
  }
});

test('shouldShowFlight implements all 4 combinations of C295 and M28 switches accurately', () => {
  const c295Only = makeFlight({ id: 'c1', sp: '016', reserveSp: '015' });
  const m28PrimaryOnly = makeFlight({ id: 'm1', sp: '0218', reserveSp: '' });
  const m28Both = makeFlight({ id: 'm2', sp: '0221', reserveSp: 'Z 0222' });
  const m28ReserveOnly = makeFlight({ id: 'm3', sp: '015', reserveSp: 'Z 0224' });
  const m28PrimaryC295Reserve = makeFlight({ id: 'm4', sp: '0225', reserveSp: 'Z 012' });

  const all = [c295Only, m28PrimaryOnly, m28Both, m28ReserveOnly, m28PrimaryC295Reserve];

  // 1. Both ON -> all visible
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: true, showM28: true })).map((f) => f.id),
    ['c1', 'm1', 'm2', 'm3', 'm4']
  );

  // 2. Only C295 ON -> hide all flights with 0218-0225 (primary, reserve, or both)
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: true, showM28: false })).map((f) => f.id),
    ['c1']
  );

  // 3. Only M28 ON -> show ONLY flights with 0218-0225 (primary, reserve, or both)
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: false, showM28: true })).map((f) => f.id),
    ['m1', 'm2', 'm3', 'm4']
  );

  // 4. Both OFF -> nothing visible
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: false, showM28: false })).map((f) => f.id),
    []
  );
});

test('filterScheduleState and filterScheduleDays filter preview non-destructively across all switch states', () => {
  const fC295 = makeFlight({ id: 'f_c', sp: '012' });
  const fM28 = makeFlight({ id: 'f_m', sp: '0221', reserveSp: 'Z 0222' });

  const state: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-07',
        flights: [fC295, fM28],
        maintenanceNotes: ['2 zmiana: Kowalski'],
      },
      {
        id: 'd2',
        date: '2026-12-08',
        flights: [fM28],
        maintenanceNotes: [],
      },
    ],
    statuses: ['015 Niemcy'],
  };

  // Only C295 -> hides M28 on both days
  const c295View = filterScheduleState(state, { showC295: true, showM28: false });
  assert.deepEqual(
    c295View.days[0].flights.map((f) => f.id),
    ['f_c']
  );
  assert.deepEqual(c295View.days[1].flights, []);

  // Only M28 -> shows only M28 on both days
  const m28View = filterScheduleState(state, { showC295: false, showM28: true });
  assert.deepEqual(
    m28View.days[0].flights.map((f) => f.id),
    ['f_m']
  );
  assert.deepEqual(
    m28View.days[1].flights.map((f) => f.id),
    ['f_m']
  );

  // Both OFF -> completely empty preview
  const emptyView = filterScheduleState(state, { showC295: false, showM28: false });
  assert.equal(emptyView.days[0].flights.length, 0);
  assert.equal(emptyView.days[0].maintenanceNotes?.length ?? 0, 0);
  assert.equal(emptyView.statuses.length, 0);

  // Original state is untouched
  assert.equal(state.days[0].flights.length, 2);
  assert.equal(state.days[1].flights.length, 1);

  // filterScheduleDays keeps C295 only when M28 is off
  const c295Days = filterScheduleDays(state.days, { showC295: true, showM28: false });
  assert.deepEqual(
    c295Days[0].flights.map((f) => f.id),
    ['f_c']
  );
});

test('sanitizeAppSettings falls back safely to defaults', () => {
  assert.deepEqual(sanitizeAppSettings(null), DEFAULT_APP_SETTINGS);
  assert.deepEqual(sanitizeAppSettings({ showC295: false }), {
    showC295: false,
    showM28: true,
    showMaintenance: true,
  });
  assert.deepEqual(sanitizeAppSettings({ showC295: false, showM28: false, showMaintenance: false }), {
    showC295: false,
    showM28: false,
    showMaintenance: false,
  });
});
