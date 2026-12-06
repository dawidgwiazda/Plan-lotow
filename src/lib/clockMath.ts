export interface ParsedTimeResult {
  hour: number;
  minute: number;
  suffix: string;
  hasTime: boolean;
}

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Extracts a leading HH:MM (or H:MM) time and optional trailing suffix
 * (e.g. "16:40 ↓" or "16:40 (niedziela)"). Falls back to fallbackHour/Minute
 * when no valid time prefix is present.
 */
export function parseTimeValue(
  raw: string,
  fallbackHour = 12,
  fallbackMinute = 0
): ParsedTimeResult {
  const trimmed = (raw || '').trim();
  const match = trimmed.match(/^([01]?\d|2[0-3]):([0-5]\d)(.*)$/);
  if (match) {
    return {
      hour: Number(match[1]),
      minute: Number(match[2]),
      suffix: match[3] || '',
      hasTime: true,
    };
  }
  return {
    hour: ((Math.floor(fallbackHour) % 24) + 24) % 24,
    minute: ((Math.floor(fallbackMinute) % 60) + 60) % 60,
    suffix: '',
    hasTime: false,
  };
}

export function formatTimeWithSuffix(hour: number, minute: number, suffix = ''): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const m = ((Math.floor(minute) % 60) + 60) % 60;
  return `${pad2(h)}:${pad2(m)}${suffix}`;
}

/**
 * Computes clockwise angle in degrees [0, 360) where 0° is 12 o'clock.
 */
export function vectorToClockwiseDeg(dx: number, dy: number): number {
  const rad = Math.atan2(dx, -dy);
  const deg = (rad * 180) / Math.PI;
  return (deg + 360) % 360;
}

/**
 * Converts pointer coordinates (dx, dy) relative to clock center into a 24h value.
 * Outer ring (>= threshold): 12, 1..11.
 * Inner ring (< threshold): 00, 13..23.
 */
export function pointerToHour(dx: number, dy: number, innerRadiusThreshold: number): number {
  const dist = Math.hypot(dx, dy);
  const deg = vectorToClockwiseDeg(dx, dy);
  const step = Math.round(deg / 30) % 12;
  if (dist < innerRadiusThreshold) {
    return step === 0 ? 0 : step + 12;
  }
  return step === 0 ? 12 : step;
}

/**
 * Converts pointer coordinates (dx, dy) relative to clock center into minutes 0..59.
 */
export function pointerToMinute(dx: number, dy: number): number {
  const deg = vectorToClockwiseDeg(dx, dy);
  return Math.round(deg / 6) % 60;
}

export function isInnerHour(hour: number): boolean {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return h === 0 || h >= 13;
}

export function hourToPosition(
  hour: number,
  outerRadius: number,
  innerRadius: number
): { x: number; y: number; angleDeg: number; isInner: boolean; radius: number } {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const inner = isInnerHour(h);
  const radius = inner ? innerRadius : outerRadius;
  const sector = h % 12; // 0 at 12 o'clock (both 12 and 00)
  const angleDeg = sector * 30;
  const rad = (angleDeg * Math.PI) / 180;
  const x = Math.sin(rad) * radius;
  const y = -Math.cos(rad) * radius;
  return {
    x: Math.abs(x) < 1e-10 ? 0 : x,
    y: Math.abs(y) < 1e-10 ? 0 : y,
    angleDeg,
    isInner: inner,
    radius,
  };
}

export function minuteToPosition(
  minute: number,
  radius: number
): { x: number; y: number; angleDeg: number } {
  const m = ((Math.floor(minute) % 60) + 60) % 60;
  const angleDeg = m * 6;
  const rad = (angleDeg * Math.PI) / 180;
  const x = Math.sin(rad) * radius;
  const y = -Math.cos(rad) * radius;
  return {
    x: Math.abs(x) < 1e-10 ? 0 : x,
    y: Math.abs(y) < 1e-10 ? 0 : y,
    angleDeg,
  };
}
