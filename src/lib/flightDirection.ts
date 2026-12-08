export type FlightDirection = 'takeoff' | 'landing';

export interface FlightDirectionStyle {
  badgeBg: string;
  badgeBorder: string;
  arrowColor: string;
  label: string;
}

export const FLIGHT_DIRECTION_STYLES: Record<FlightDirection, FlightDirectionStyle> = {
  takeoff: {
    badgeBg: 'rgba(16, 185, 129, 0.22)',
    badgeBorder: 'rgba(52, 211, 153, 0.78)',
    arrowColor: '#34D399',
    label: 'Start samolotu',
  },
  landing: {
    badgeBg: 'rgba(14, 165, 233, 0.22)',
    badgeBorder: 'rgba(56, 189, 248, 0.78)',
    arrowColor: '#38BDF8',
    label: 'Lądowanie samolotu',
  },
};

/**
 * Exact 45° geometric solid arrows on a 24x24 coordinate grid.
 * Uniform 3.4-unit limb thickness ensures crisp legibility even when
 * the 9:16 PNG is heavily scaled down for dense multi-flight schedules.
 *
 * - Takeoff: bottom-left -> top-right (45° climb)
 * - Landing: top-left -> bottom-right (45° descent)
 */
export const TAKEOFF_ARROW_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [8.6, 4.4],
  [19.6, 4.4],
  [19.6, 15.4],
  [16.0, 15.4],
  [16.0, 10.5],
  [7.3, 19.2],
  [4.8, 16.7],
  [13.5, 8.0],
  [8.6, 8.0],
];

export const LANDING_ARROW_POLYGON: ReadonlyArray<readonly [number, number]> =
  TAKEOFF_ARROW_POLYGON.map(([x, y]) => [x, Number((24 - y).toFixed(2))] as const);

export function polygonToSvgPath(points: ReadonlyArray<readonly [number, number]>): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  return `M${first[0]} ${first[1]}${rest.map(([x, y]) => `L${x} ${y}`).join('')}Z`;
}

export const TAKEOFF_ARROW_SVG_PATH = polygonToSvgPath(TAKEOFF_ARROW_POLYGON);
export const LANDING_ARROW_SVG_PATH = polygonToSvgPath(LANDING_ARROW_POLYGON);
