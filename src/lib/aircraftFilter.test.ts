import test from 'node:test';
import assert from 'node:assert/strict';
import {
  C295_AIRCRAFT_NUMBERS,
  DEFAULT_APP_SETTINGS,
  M28_AIRCRAFT_NUMBERS,
  extractAircraftNumbers,
  filterScheduleDays,
  filterScheduleState,
  isC295Flight,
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

test('extractAircraftNumbers handles Z prefixes, dots, multi-SP lists, and avoids substring collisions', () => {
  assert.deepEqual(extractAircraftNumbers('0218'), ['0218']);
  assert.deepEqual(extractAircraftNumbers('Z 0222'), ['0222']);
  assert.deepEqual(extractAircraftNumbers('Z0225'), ['0225']);
  assert.deepEqual(extractAircraftNumbers('z.0219'), ['0219']);
  assert.deepEqual(extractAircraftNumbers('0221 / Z 027'), ['0221', '027']);
  assert.deepEqual(extractAircraftNumbers('011.012.013'), ['011', '012', '013']);
  assert.deepEqual(extractAircraftNumbers('(Z:0224) / Z-0225'), ['0224', '0225']);
  assert.deepEqual(extractAircraftNumbers('016, 018, 027'), ['016', '018', '027']);
  assert.deepEqual(extractAircraftNumbers('---'), []);
});

test('isC295Flight and isM28Flight accurately classify every C295 (011-018, 020-027) and M28 (0218-0225) aircraft', () => {
  assert.equal(C295_AIRCRAFT_NUMBERS.size, 16);
  assert.equal(C295_AIRCRAFT_NUMBERS.has('019'), false);
  assert.equal(M28_AIRCRAFT_NUMBERS.size, 8);

  for (const num of C295_AIRCRAFT_NUMBERS) {
    assert.equal(isC295Flight({ sp: num, reserveSp: '' }), true, `Primary C295 ${num}`);
    assert.equal(isC295Flight({ sp: '0221', reserveSp: `Z ${num}` }), true, `Reserve C295 Z ${num}`);
    assert.equal(isM28Flight({ sp: num, reserveSp: '' }), false, `C295 ${num} must not match M28`);
  }

  for (const num of M28_AIRCRAFT_NUMBERS) {
    assert.equal(isM28Flight({ sp: num, reserveSp: '' }), true, `Primary M28 ${num}`);
    assert.equal(isM28Flight({ sp: '015', reserveSp: `Z ${num}` }), true, `Reserve M28 Z ${num}`);
    assert.equal(isM28Flight({ sp: '015', reserveSp: `Z${num}` }), true, `Reserve M28 Z${num}`);
    assert.equal(isC295Flight({ sp: num, reserveSp: '' }), false, `M28 ${num} must not match C295`);
  }
});

test('shouldShowFlight keeps mixed C295/M28 flights visible whenever either C295 or M28 is enabled', () => {
  const c295Only = makeFlight({ id: 'c1', sp: '016', reserveSp: '015' });
  const c295Single = makeFlight({ id: 'c2', sp: '012', reserveSp: '' });
  const m28Single = makeFlight({ id: 'm1', sp: '0218', reserveSp: '' });
  const m28Both = makeFlight({ id: 'm2', sp: '0221', reserveSp: 'Z 0222' });
  const mixedM28PrimaryC295Reserve = makeFlight({ id: 'mix1', sp: '0221', reserveSp: 'Z 027' });
  const mixedC295PrimaryM28Reserve = makeFlight({ id: 'mix2', sp: '015', reserveSp: 'Z 0225' });

  const all = [
    c295Only,
    c295Single,
    m28Single,
    m28Both,
    mixedM28PrimaryC295Reserve,
    mixedC295PrimaryM28Reserve,
  ];

  // 1. Both ON -> all visible
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: true, showM28: true })).map((f) => f.id),
    ['c1', 'c2', 'm1', 'm2', 'mix1', 'mix2']
  );

  // 2. Only C295 ON -> pure C295 AND mixed flights (0221/Z027, 015/Z0225) visible; pure M28 hidden
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: true, showM28: false })).map((f) => f.id),
    ['c1', 'c2', 'mix1', 'mix2']
  );

  // 3. Only M28 ON -> pure M28 AND mixed flights (0221/Z027, 015/Z0225) visible; pure C295 hidden
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: false, showM28: true })).map((f) => f.id),
    ['m1', 'm2', 'mix1', 'mix2']
  );

  // 4. Both OFF -> nothing visible (including mixed flights)
  assert.deepEqual(
    all.filter((f) => shouldShowFlight(f, { showC295: false, showM28: false })).map((f) => f.id),
    []
  );
});

test('filterScheduleState and filterScheduleDays filter preview non-destructively across all switch states', () => {
  const fC295 = makeFlight({ id: 'f_c', sp: '012' });
  const fM28 = makeFlight({ id: 'f_m', sp: '0221', reserveSp: 'Z 0222' });
  const fMixed = makeFlight({ id: 'f_mix', sp: '0221', reserveSp: 'Z 027' });

  const state: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-07',
        flights: [fC295, fM28, fMixed],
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

  // Only C295 -> keeps pure C295 and mixed 0221/Z027, hides pure M28
  const c295View = filterScheduleState(state, { showC295: true, showM28: false });
  assert.deepEqual(
    c295View.days[0].flights.map((f) => f.id),
    ['f_c', 'f_mix']
  );
  assert.deepEqual(c295View.days[1].flights, []);

  // Only M28 -> keeps pure M28 and mixed 0221/Z027, hides pure C295
  const m28View = filterScheduleState(state, { showC295: false, showM28: true });
  assert.deepEqual(
    m28View.days[0].flights.map((f) => f.id),
    ['f_m', 'f_mix']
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

  // showMaintenance: false -> hides maintenance (including day-wide shifts) while keeping flights
  const stateWithMaint: ScheduleState = {
    ...state,
    days: state.days.map((d, idx) =>
      idx === 0
        ? {
            ...d,
            aircraftMaintenance: { '012': { pre: 'Grabarczyk', post: 'Krygier' } },
            maintenanceShifts: { shift2: 'Perełka, Łach', shift2Time: '14:00' },
            maintenanceHeart: 'Zieliński',
          }
        : d
    ),
  };
  const noMaintView = filterScheduleState(stateWithMaint, {
    showC295: true,
    showM28: true,
    showMaintenance: false,
  });
  assert.equal(noMaintView.days[0].flights.length, 3);
  assert.deepEqual(noMaintView.days[0].aircraftMaintenance, {});
  assert.deepEqual(noMaintView.days[0].maintenanceShifts, {});
  assert.equal(noMaintView.days[0].maintenanceHeart, '');
  assert.deepEqual(noMaintView.days[0].maintenanceNotes, []);
  // Fleet filter with showMaintenance: true preserves combined day-wide shifts and heart
  const c295WithMaintView = filterScheduleState(stateWithMaint, {
    showC295: true,
    showM28: false,
    showMaintenance: true,
  });
  assert.deepEqual(c295WithMaintView.days[0].maintenanceShifts, {
    shift2: 'Perełka, Łach',
    shift2Time: '14:00',
  });
  assert.equal(c295WithMaintView.days[0].maintenanceHeart, 'Zieliński');
  // Both fleets OFF clears combined shifts and heart as well
  const bothOffMaintView = filterScheduleState(stateWithMaint, {
    showC295: false,
    showM28: false,
    showMaintenance: true,
  });
  assert.deepEqual(bothOffMaintView.days[0].maintenanceShifts, {});
  assert.equal(bothOffMaintView.days[0].maintenanceHeart, '');
  // Original state keeps its maintenance untouched
  assert.equal(stateWithMaint.days[0].aircraftMaintenance?.['012']?.pre, 'Grabarczyk');
  assert.equal(stateWithMaint.days[0].maintenanceShifts?.shift2, 'Perełka, Łach');
  assert.equal(stateWithMaint.days[0].maintenanceHeart, 'Zieliński');

  // Original state is untouched
  assert.equal(state.days[0].flights.length, 3);
  assert.equal(state.days[1].flights.length, 1);

  // filterScheduleDays keeps C295 + mixed when M28 is off
  const c295Days = filterScheduleDays(state.days, { showC295: true, showM28: false });
  assert.deepEqual(
    c295Days[0].flights.map((f) => f.id),
    ['f_c', 'f_mix']
  );
});

test('sanitizeAppSettings falls back safely to defaults', () => {
  assert.deepEqual(sanitizeAppSettings(null), DEFAULT_APP_SETTINGS);
  assert.deepEqual(sanitizeAppSettings({ showC295: false }), {
    showC295: false,
    showM28: true,
    showMaintenance: true,
    showAvionicsMaintenance: false,
    colorAircraftNumbers: false,
    swapHeaderOrder: false,
    includePisMaintenanceInShare: false,
    includeAvionicsMaintenanceInShare: false,
    pngFormatMode: 'fit9x16',
  });
  assert.deepEqual(
    sanitizeAppSettings({
      showC295: false,
      showM28: false,
      showMaintenance: false,
      showAvionicsMaintenance: true,
      colorAircraftNumbers: true,
      swapHeaderOrder: true,
      includePisMaintenanceInShare: true,
      includeAvionicsMaintenanceInShare: true,
      pngFormatMode: 'longScroll',
    }),
    {
      showC295: false,
      showM28: false,
      showMaintenance: false,
      showAvionicsMaintenance: true,
      colorAircraftNumbers: true,
      swapHeaderOrder: true,
      includePisMaintenanceInShare: true,
      includeAvionicsMaintenanceInShare: true,
      pngFormatMode: 'longScroll',
    }
  );
  assert.equal(sanitizeAppSettings({ pngFormatMode: 'invalid-mode' }).pngFormatMode, 'fit9x16');
});

test('filterScheduleState respects showAvionicsMaintenance independently of showMaintenance', () => {
  const state: ScheduleState = {
    showSingleDayHeader: false,
    days: [
      {
        id: 'd1',
        date: '2026-12-12',
        flights: [makeFlight({ id: 'f1', sp: '012' })],
        aircraftMaintenance: { '012': { pre: 'Grabarczyk', post: 'Krygier' } },
        avionicsShifts: ['Kowalski', 'Nowak'],
        avionicsHeart: 'Zieliński',
        avionicsHeartColor: '#EF4444',
        avionicsMaintenance: { '012': 'Wymiana transpondera' },
        extraAvionicsAircraft: ['015', '0222'],
      },
    ],
    statuses: [],
  };

  const onlyAvionics = filterScheduleState(state, {
    showC295: true,
    showM28: true,
    showMaintenance: false,
    showAvionicsMaintenance: true,
  });
  assert.deepEqual(onlyAvionics.days[0].aircraftMaintenance, {});
  assert.deepEqual(onlyAvionics.days[0].avionicsShifts, ['Kowalski', 'Nowak']);
  assert.equal(onlyAvionics.days[0].avionicsHeart, 'Zieliński');
  assert.equal(onlyAvionics.days[0].avionicsHeartColor, '#EF4444');
  assert.deepEqual(onlyAvionics.days[0].avionicsMaintenance, { '012': 'Wymiana transpondera' });
  assert.deepEqual(onlyAvionics.days[0].extraAvionicsAircraft, ['015', '0222']);

  // M-28 OFF filters out manually added M-28 aircraft (0222) while keeping C-295 (015)
  const c295OnlyAvionics = filterScheduleState(state, {
    showC295: true,
    showM28: false,
    showMaintenance: false,
    showAvionicsMaintenance: true,
  });
  assert.deepEqual(c295OnlyAvionics.days[0].extraAvionicsAircraft, ['015']);

  const onlyPis = filterScheduleState(state, {
    showC295: true,
    showM28: true,
    showMaintenance: true,
    showAvionicsMaintenance: false,
  });
  assert.equal(onlyPis.days[0].aircraftMaintenance?.['012']?.pre, 'Grabarczyk');
  assert.deepEqual(onlyPis.days[0].avionicsShifts, []);
  assert.equal(onlyPis.days[0].avionicsHeart, '');
  assert.equal(onlyPis.days[0].avionicsHeartColor, '');
  assert.deepEqual(onlyPis.days[0].avionicsMaintenance, {});
  assert.deepEqual(onlyPis.days[0].extraAvionicsAircraft, []);
});

