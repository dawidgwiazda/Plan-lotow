import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTimeWithSuffix,
  hourToPosition,
  isInnerHour,
  minuteToPosition,
  parseTimeValue,
  pointerToHour,
  pointerToMinute,
} from './clockMath';

test('parseTimeValue extracts HH:MM and preserves optional suffixes', () => {
  assert.deepEqual(parseTimeValue('08:20'), {
    hour: 8,
    minute: 20,
    suffix: '',
    hasTime: true,
  });
  assert.deepEqual(parseTimeValue('16:40 ↓'), {
    hour: 16,
    minute: 40,
    suffix: ' ↓',
    hasTime: true,
  });
  assert.deepEqual(parseTimeValue('9:05 (niedziela)'), {
    hour: 9,
    minute: 5,
    suffix: ' (niedziela)',
    hasTime: true,
  });
  assert.deepEqual(parseTimeValue('Niedziela', 14, 30), {
    hour: 14,
    minute: 30,
    suffix: '',
    hasTime: false,
  });
});

test('formatTimeWithSuffix zero-pads hours/minutes and appends suffix', () => {
  assert.equal(formatTimeWithSuffix(8, 5), '08:05');
  assert.equal(formatTimeWithSuffix(0, 0), '00:00');
  assert.equal(formatTimeWithSuffix(17, 45, ' ↓'), '17:45 ↓');
});

test('pointerToHour maps outer ring to 12,1..11 and inner ring to 00,13..23', () => {
  const threshold = 76;
  // Top (12 o'clock): outer = 12, inner = 0
  assert.equal(pointerToHour(0, -95, threshold), 12);
  assert.equal(pointerToHour(0, -55, threshold), 0);
  // Right (3 o'clock): outer = 3, inner = 15
  assert.equal(pointerToHour(95, 0, threshold), 3);
  assert.equal(pointerToHour(55, 0, threshold), 15);
  // Bottom (6 o'clock): outer = 6, inner = 18
  assert.equal(pointerToHour(0, 95, threshold), 6);
  assert.equal(pointerToHour(0, 55, threshold), 18);
  // Left (9 o'clock): outer = 9, inner = 21
  assert.equal(pointerToHour(-95, 0, threshold), 9);
  assert.equal(pointerToHour(-55, 0, threshold), 21);
});

test('pointerToMinute maps 12 oclock, 3 oclock, 6 oclock, 9 oclock accurately', () => {
  assert.equal(pointerToMinute(0, -90), 0);
  assert.equal(pointerToMinute(90, 0), 15);
  assert.equal(pointerToMinute(0, 90), 30);
  assert.equal(pointerToMinute(-90, 0), 45);
});

test('hourToPosition and minuteToPosition return symmetric dial coordinates', () => {
  assert.equal(isInnerHour(12), false);
  assert.equal(isInnerHour(0), true);
  assert.equal(isInnerHour(17), true);
  const pos12 = hourToPosition(12, 92, 58);
  assert.equal(Math.round(pos12.x), 0);
  assert.equal(Math.round(pos12.y), -92);
  assert.equal(pos12.isInner, false);

  const pos00 = hourToPosition(0, 92, 58);
  assert.equal(Math.round(pos00.x), 0);
  assert.equal(Math.round(pos00.y), -58);
  assert.equal(pos00.isInner, true);

  const pos15m = minuteToPosition(15, 92);
  assert.equal(Math.round(pos15m.x), 92);
  assert.equal(Math.round(pos15m.y), 0);
});
