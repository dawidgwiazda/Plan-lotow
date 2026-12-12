import {
  HIGHLIGHT_TARGETS,
  MAX_FLIGHT_INFO_SECTIONS,
  type ClassicHighlightColor,
  type Flight,
  type FlightInfoSection,
  type HighlightColor,
  type HighlightTargetColors,
  type HighlightTargetKey,
} from './types';

export interface HighlightVisuals {
  hex: Exclude<HighlightColor, ''>;
  bar: string;
  text: string;
  spText: string;
  spPillBg: string;
  spPillBorder: string;
  pillBg: string;
  pillBorder: string;
  cardBorder: string;
  softRowBg: string;
  softRowBorder: string;
}

const HIGHLIGHT_VISUALS_MAP: Record<Exclude<HighlightColor, ''>, HighlightVisuals> = {
  '#F59E0B': {
    hex: '#F59E0B',
    bar: '#F59E0B',
    text: '#FCD34D',
    spText: '#FEF3C7',
    spPillBg: 'rgba(245, 158, 11, 0.44)',
    spPillBorder: '#F59E0B',
    pillBg: 'rgba(245, 158, 11, 0.22)',
    pillBorder: 'rgba(252, 211, 77, 0.68)',
    cardBorder: 'rgba(251, 191, 36, 0.72)',
    softRowBg: 'rgba(245, 158, 11, 0.16)',
    softRowBorder: 'rgba(245, 158, 11, 0.58)',
  },
  '#EF4444': {
    hex: '#EF4444',
    bar: '#EF4444',
    text: '#FCA5A5',
    spText: '#FEE2E2',
    spPillBg: 'rgba(239, 68, 68, 0.48)',
    spPillBorder: '#EF4444',
    pillBg: 'rgba(239, 68, 68, 0.22)',
    pillBorder: 'rgba(252, 165, 165, 0.68)',
    cardBorder: 'rgba(248, 113, 113, 0.72)',
    softRowBg: 'rgba(239, 68, 68, 0.16)',
    softRowBorder: 'rgba(239, 68, 68, 0.58)',
  },
  '#22C55E': {
    hex: '#22C55E',
    bar: '#22C55E',
    text: '#86EFAC',
    spText: '#DCFCE7',
    spPillBg: 'rgba(34, 197, 94, 0.42)',
    spPillBorder: '#22C55E',
    pillBg: 'rgba(34, 197, 94, 0.22)',
    pillBorder: 'rgba(134, 239, 172, 0.68)',
    cardBorder: 'rgba(74, 222, 128, 0.72)',
    softRowBg: 'rgba(34, 197, 94, 0.16)',
    softRowBorder: 'rgba(34, 197, 94, 0.58)',
  },
  '#38BDF8': {
    hex: '#38BDF8',
    bar: '#38BDF8',
    text: '#7DD3FC',
    spText: '#E0F2FE',
    spPillBg: 'rgba(56, 189, 248, 0.42)',
    spPillBorder: '#38BDF8',
    pillBg: 'rgba(56, 189, 248, 0.22)',
    pillBorder: 'rgba(125, 211, 252, 0.68)',
    cardBorder: 'rgba(56, 189, 248, 0.72)',
    softRowBg: 'rgba(56, 189, 248, 0.16)',
    softRowBorder: 'rgba(56, 189, 248, 0.58)',
  },
  '#A855F7': {
    hex: '#A855F7',
    bar: '#A855F7',
    text: '#D8B4FE',
    spText: '#F3E8FF',
    spPillBg: 'rgba(168, 85, 247, 0.46)',
    spPillBorder: '#A855F7',
    pillBg: 'rgba(168, 85, 247, 0.24)',
    pillBorder: 'rgba(216, 180, 254, 0.72)',
    cardBorder: 'rgba(192, 132, 252, 0.76)',
    softRowBg: 'rgba(168, 85, 247, 0.18)',
    softRowBorder: 'rgba(168, 85, 247, 0.62)',
  },
};

export function isClassicHighlightColor(val: unknown): val is ClassicHighlightColor {
  return val === '' || val === '#F59E0B' || val === '#EF4444';
}

export function sanitizeHighlightColor(val: unknown): HighlightColor {
  if (
    val === '#F59E0B' ||
    val === '#EF4444' ||
    val === '#22C55E' ||
    val === '#38BDF8' ||
    val === '#A855F7'
  ) {
    return val;
  }
  if (typeof val === 'string') {
    const norm = val.trim().toLowerCase();
    if (norm === '#f59e0b' || norm === 'amber' || norm === 'yellow') return '#F59E0B';
    if (norm === '#ef4444' || norm === 'red') return '#EF4444';
    if (norm === '#22c55e' || norm === 'green' || norm === 'emerald') return '#22C55E';
    if (norm === '#38bdf8' || norm === 'blue' || norm === 'sky') return '#38BDF8';
    if (norm === '#a855f7' || norm === 'purple' || norm === 'violet') return '#A855F7';
  }
  return '';
}

export function getHighlightVisuals(color: HighlightColor | undefined | null): HighlightVisuals | null {
  if (!color) return null;
  const clean = sanitizeHighlightColor(color);
  if (!clean) return null;
  return HIGHLIGHT_VISUALS_MAP[clean] ?? null;
}

const VALID_TARGET_KEYS = new Set<HighlightTargetKey>([
  'card',
  'sp',
  'reserveSp',
  'time',
  'route',
  'crew',
  'task',
  'service',
]);

export function sanitizeHighlightTargetColors(raw: unknown): HighlightTargetColors {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: HighlightTargetColors = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_TARGET_KEYS.has(k as HighlightTargetKey)) continue;
    const clean = sanitizeHighlightColor(v);
    if (clean) {
      result[k as HighlightTargetKey] = clean;
    }
  }
  return result;
}

export function sanitizeFlightInfoSections(raw: unknown): FlightInfoSection[] {
  if (!Array.isArray(raw)) return [];
  const result: FlightInfoSection[] = [];
  for (const item of raw) {
    if (result.length >= MAX_FLIGHT_INFO_SECTIONS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as { text?: unknown; color?: unknown };
    const text = String(rec.text ?? '').trim();
    if (!text) continue;
    const color = sanitizeHighlightColor(rec.color);
    result.push(color ? { text, color } : { text });
  }
  return result;
}

/**
 * Resolves the effective highlight color for a specific flight field.
 * - When `multiColorEnabled` is false (PiS-only or multi-color switch OFF):
 *   strictly preserves classic single-color Amber/Red behavior ("po staremu").
 * - When `multiColorEnabled` is true (Obsługi Awionika + Włącz wiele kolorów):
 *   prefers the per-field color in `highlightTargetColors`, falling back to `highlightColor`
 *   when `highlightTargets[key]` is enabled.
 */
export function resolveFieldHighlightColor(
  flight: Pick<Flight, 'highlightColor' | 'highlightTargets' | 'highlightTargetColors'>,
  key: HighlightTargetKey,
  multiColorEnabled: boolean
): HighlightColor {
  if (multiColorEnabled) {
    const perField = sanitizeHighlightColor(flight.highlightTargetColors?.[key]);
    if (perField) return perField;
    if (flight.highlightTargets?.[key]) {
      return sanitizeHighlightColor(flight.highlightColor);
    }
    return '';
  }

  // Classic PiS / non-multi-color mode: strictly Amber or Red via highlightTargets
  if (!flight.highlightTargets?.[key]) return '';
  const classic = sanitizeHighlightColor(flight.highlightColor);
  return isClassicHighlightColor(classic) ? classic : '';
}

export interface ResolvedFlightInfoSection {
  text: string;
  color: HighlightColor;
}

/**
 * Resolves the list of INFO sections for rendering in Flight cards and PNG Canvas.
 * - When `multiColorEnabled` is false AND `allowMultiSections` is false (PiS-only mode):
 *   returns at most 1 unified section (classic single INFO row "po staremu").
 * - When `allowMultiSections` is true (Avionics mode):
 *   preserves all 1..4 separate sections; applies per-section colors only when `multiColorEnabled` is true.
 */
export function resolveFlightInfoSections(
  flight: Pick<
    Flight,
    'task' | 'infoSections' | 'highlightColor' | 'highlightTargets' | 'highlightTargetColors'
  >,
  options: { allowMultiSections?: boolean; multiColorEnabled?: boolean } = {}
): ResolvedFlightInfoSection[] {
  const allowMultiSections = Boolean(options.allowMultiSections);
  const multiColorEnabled = Boolean(options.multiColorEnabled);
  const fallbackTaskColor = resolveFieldHighlightColor(flight, 'task', multiColorEnabled);
  const stored = sanitizeFlightInfoSections(flight.infoSections);

  if (stored.length > 0) {
    if (!allowMultiSections) {
      const merged = stored.map((s) => s.text).join('\n');
      return merged ? [{ text: merged, color: fallbackTaskColor }] : [];
    }
    return stored.map((sec, idx) => {
      if (!multiColorEnabled) {
        return { text: sec.text, color: fallbackTaskColor };
      }
      const ownColor = sanitizeHighlightColor(sec.color);
      if (stored.length > 1) {
        return { text: sec.text, color: ownColor };
      }
      return {
        text: sec.text,
        color: ownColor || (idx === 0 ? fallbackTaskColor : ''),
      };
    });
  }

  const trimmed = (flight.task || '').trim();
  if (!trimmed) return [];
  return [{ text: trimmed, color: fallbackTaskColor }];
}

/**
 * Collects all distinct active highlight colors used anywhere on a flight (fields + INFO sections).
 */
export function collectActiveHighlightColors(
  flight: Pick<
    Flight,
    'task' | 'infoSections' | 'highlightColor' | 'highlightTargets' | 'highlightTargetColors'
  >,
  multiColorEnabled: boolean
): Array<Exclude<HighlightColor, ''>> {
  const seen = new Set<Exclude<HighlightColor, ''>>();
  for (const item of HIGHLIGHT_TARGETS) {
    const col = resolveFieldHighlightColor(flight, item.key, multiColorEnabled);
    if (col) seen.add(col);
  }
  if (multiColorEnabled) {
    for (const sec of sanitizeFlightInfoSections(flight.infoSections)) {
      const col = sanitizeHighlightColor(sec.color);
      if (col) seen.add(col);
    }
  }
  return Array.from(seen);
}
