import {
  collectAvionicsSections,
  type AvionicsDaySection,
} from './avionics';
import {
  resolveFieldHighlightColor,
  resolveFlightInfoSections,
} from './highlightColors';
import {
  collectMaintenanceSections,
  type MaintenanceDaySection,
  type MaintenanceRowItem,
} from './maintenance';
import {
  cleanBackupSp,
  formatDayHeaderFull,
  formatDayHeaderLabel,
  formatFlightRouteOnly,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getAutoDayColor,
  getFlightTimeMode,
  type FlightTimeMode,
} from './schedule';
import { tokenizeRouteText, type RouteTextSegment } from './routeCountries';
import type {
  Flight,
  HighlightColor,
  MaintenanceShiftNumber,
  MaintenanceShiftRoman,
  ScheduleState,
} from './types';

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;
/**
 * Upper pixel ceiling for long-scroll PNG exports (1080 × 15000 = 16.2M px),
 * kept safely under iOS Safari's 16.77M px canvas buffer limit so 30–45+ flights
 * render at 100% scale without ever failing canvas.toBlob().
 */
export const CANVAS_MAX_LONG_HEIGHT = 15000;
export const CANVAS_MARGIN_X = 48;
export const CANVAS_CONTENT_W = CANVAS_WIDTH - CANVAS_MARGIN_X * 2;
export const CANVAS_HEADER_Y = 66;
export const CANVAS_CONTENT_TOP_Y = CANVAS_HEADER_Y + 148;
export const CANVAS_BOTTOM_MARGIN = 44;
export const CANVAS_CROPPED_BOTTOM_PAD = 56;
export const CANVAS_EMPTY_STATE_HEIGHT = CANVAS_CONTENT_TOP_Y + 40 + 240 + CANVAS_CROPPED_BOTTOM_PAD;
export const CANVAS_AVAILABLE_H = CANVAS_HEIGHT - CANVAS_CONTENT_TOP_Y - CANVAS_BOTTOM_MARGIN;

export const CANVAS_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
export const CANVAS_ROMAN_FONT_STACK = 'Georgia, "Times New Roman", Times, serif';

export interface TextMeasurer {
  font: string;
  measureText(text: string): { width: number };
}

export interface CanvasHeaderLayout {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  contentTopY: number;
  availableH: number;
}

export interface CardHeaderMetrics {
  stacked: boolean;
  spFontSize: number;
  timeFontSize: number;
  spFullText: string;
  spLines: string[];
  timeStr: string;
  timeLines: string[];
  timeMode: FlightTimeMode;
  isDash: boolean;
  planeSize: number;
  planeGap: number;
  clockR: number;
  clockGap: number;
  dirIconSize: number;
  dirIconGap: number;
  spPadX: number;
  timePadX: number;
  headerHeight: number;
  line1H: number;
  line2H: number;
  stackGap: number;
}

export interface DayHeaderBlock {
  type: 'dayHeader';
  label: string;
  color: string;
  fontSize: number;
  topGap: number;
  height: number;
  bottomGap: number;
}

export interface WrappedFlightInfoSection {
  lines: string[];
  color: HighlightColor;
}

export interface CardLayoutBlock {
  type: 'card';
  flight: Flight;
  dayColor: string;
  height: number;
  gapAfter: number;
  padX: number;
  padTop: number;
  padBottom: number;
  stripeW: number;
  header: CardHeaderMetrics;
  dividerGap: number;
  bodyFontSize: number;
  lineH: number;
  infoFontSize: number;
  infoLineH: number;
  infoSectionGap: number;
  badgeW: number;
  badgeH: number;
  infoBadgeH: number;
  rowGap: number;
  textStartX: number;
  routeBlockH: number;
  crewBlockH: number;
  infoBlockH: number;
  hasInfo: boolean;
  wrappedRouteLines: string[];
  wrappedRouteStyledLines: RouteTextSegment[][];
  wrappedCrewLines: string[];
  wrappedInfoLines: string[];
  wrappedInfoSections: WrappedFlightInfoSection[];
}

export interface MaintenanceShiftBadgeMetrics {
  moonSize: number;
  roman: MaintenanceShiftRoman;
  romanW: number;
  hasTime: boolean;
  sepGapBefore: number;
  sepW: number;
  sepGapAfter: number;
  prefixText: string;
  prefixW: number;
  totalPrefixW: number;
}

export interface MaintenanceWrappedShift {
  shiftNumber: MaintenanceShiftNumber;
  roman: MaintenanceShiftRoman;
  time?: string;
  lines: string[];
  badge: MaintenanceShiftBadgeMetrics;
}

export interface MaintenanceWrappedRow {
  kind: MaintenanceRowItem['kind'];
  spPrefix?: string;
  lines: string[];
  highlightColor: HighlightColor;
}

export interface MaintenanceWrappedSection {
  dayLabel?: string;
  dayColor: string;
  rows: MaintenanceWrappedRow[];
  shifts: MaintenanceWrappedShift[];
  heartLines?: string[];
}

export interface MaintenanceLayoutBlock {
  type: 'maintenance';
  title: string;
  topGap: number;
  height: number;
  headerHeight: number;
  headerFontSize: number;
  hasFlightRows: boolean;
  dayLabelFontSize: number;
  dayLabelHeight: number;
  dayLabelGap: number;
  rowFontSize: number;
  rowLineH: number;
  shiftRowGap: number;
  rowGap: number;
  sectionGap: number;
  iconRadius: number;
  textOffsetX: number;
  sections: MaintenanceWrappedSection[];
}

export interface AvionicsWrappedShift {
  roman: string;
  romanW: number;
  prefixText: string;
  totalPrefixW: number;
  lines: string[];
  color: HighlightColor;
}

export interface AvionicsWrappedRow {
  spPrefix: string;
  lines: string[];
  color: HighlightColor;
}

export interface AvionicsWrappedSection {
  dayLabel?: string;
  dayColor: string;
  shifts: AvionicsWrappedShift[];
  rows: AvionicsWrappedRow[];
  heartLines?: string[];
  heartColor?: HighlightColor;
}

export interface AvionicsLayoutBlock {
  type: 'avionics';
  topGap: number;
  height: number;
  headerHeight: number;
  headerFontSize: number;
  dayLabelFontSize: number;
  dayLabelHeight: number;
  dayLabelGap: number;
  rowFontSize: number;
  rowLineH: number;
  shiftRowGap: number;
  rowGap: number;
  sectionGap: number;
  iconRadius: number;
  textOffsetX: number;
  sections: AvionicsWrappedSection[];
}

export interface StatusWrappedItem {
  lines: string[];
}

export interface StatusesLayoutBlock {
  type: 'statuses';
  topGap: number;
  headerFontSize: number;
  headerHeight: number;
  itemFontSize: number;
  itemLineH: number;
  itemGap: number;
  iconRadius: number;
  textOffsetX: number;
  items: StatusWrappedItem[];
}

export type LayoutBlock =
  | DayHeaderBlock
  | CardLayoutBlock
  | MaintenanceLayoutBlock
  | AvionicsLayoutBlock
  | StatusesLayoutBlock;

export interface ComputedLayout {
  blocks: LayoutBlock[];
  totalHeight: number;
}

export interface AutoFitResult {
  scale: number;
  spacingScale: number;
  layout: ComputedLayout;
}

/**
 * Wraps text onto multiple lines while preserving explicit line breaks (\n)
 * and safely breaking ultra-long unbroken tokens character-by-character.
 */
export function wrapCanvasText(
  measurer: TextMeasurer,
  text: string,
  maxW: number,
  emptyFallback = '—'
): string[] {
  const safeMaxW = Math.max(40, maxW);
  const raw = String(text ?? '');
  if (!raw.trim()) return [emptyFallback];

  const paragraphs = raw.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      continue;
    }
    let current = '';

    for (const token of words) {
      if (measurer.measureText(token).width <= safeMaxW) {
        const test = current ? `${current} ${token}` : token;
        if (measurer.measureText(test).width > safeMaxW && current) {
          lines.push(current);
          current = token;
        } else {
          current = test;
        }
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        let chunk = '';
        for (const ch of Array.from(token)) {
          if (measurer.measureText(chunk + ch).width > safeMaxW && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [emptyFallback];
}

export function measureShiftBadgeMetrics(
  measurer: TextMeasurer,
  roman: MaintenanceShiftRoman,
  shiftTime: string | undefined,
  rowFontSize: number,
  iconRadius: number,
  scale: number,
  minRomanW = 0
): MaintenanceShiftBadgeMetrics {
  const cleanTime = (shiftTime || '').trim();
  const hasTime = cleanTime.length > 0;
  const moonSize = iconRadius * 2;

  measurer.font = `700 ${rowFontSize}px ${CANVAS_ROMAN_FONT_STACK}`;
  const measuredRomanW = measurer.measureText(roman).width;
  const romanW = Math.max(minRomanW, measuredRomanW);

  const sepGapBefore = hasTime ? Math.max(10, Math.round(15 * scale)) : 0;
  const sepW = hasTime ? Math.max(1.8, Math.round(2.4 * scale)) : 0;
  const sepGapAfter = hasTime ? Math.max(10, Math.round(15 * scale)) : 0;
  const prefixText = hasTime ? `${cleanTime} – ` : ' – ';

  measurer.font = `700 ${rowFontSize}px ${CANVAS_FONT_STACK}`;
  const prefixW = measurer.measureText(prefixText).width;

  return {
    moonSize,
    roman,
    romanW,
    hasTime,
    sepGapBefore,
    sepW,
    sepGapAfter,
    prefixText,
    prefixW,
    totalPrefixW: Math.ceil(romanW + sepGapBefore + sepW + sepGapAfter + prefixW),
  };
}

function wrapCanvasTextWithFirstLineWidth(
  measurer: TextMeasurer,
  text: string,
  firstLineMaxW: number,
  continuationMaxW: number
): string[] {
  const safeFirstW = Math.max(40, firstLineMaxW);
  const safeContW = Math.max(40, continuationMaxW);
  const raw = String(text ?? '');
  if (!raw.trim()) return [];

  const paragraphs = raw.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';

    for (const token of words) {
      const activeMaxW = lines.length === 0 ? safeFirstW : safeContW;
      if (measurer.measureText(token).width <= activeMaxW) {
        const test = current ? `${current} ${token}` : token;
        if (measurer.measureText(test).width > activeMaxW && current) {
          lines.push(current);
          current = token;
        } else {
          current = test;
        }
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        const splitMaxW = lines.length === 0 ? safeFirstW : safeContW;
        let chunk = '';
        for (const ch of Array.from(token)) {
          if (measurer.measureText(chunk + ch).width > splitMaxW && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

/**
 * Computes bold headline metrics for the top date header (replaces the old static
 * "HARMONOGRAM LOTÓW" title). Uses large bold typography (~46–56px) and splits
 * cleanly at " / " onto 2 lines when a single line would shrink too much.
 */
export function computeCanvasHeaderLayout(
  measurer: TextMeasurer,
  rawTitle: string,
  contentW: number = CANVAS_CONTENT_W
): CanvasHeaderLayout {
  const title = String(rawTitle ?? '').trim() || 'HARMONOGRAM';
  const leftOffset = 82;
  const rightReserve = 66;
  const line1MaxW = Math.max(240, contentW - leftOffset - rightReserve);
  const line2MaxW = Math.max(240, contentW - leftOffset);

  const measureBold = (text: string, px: number): number => {
    measurer.font = `800 ${px}px ${CANVAS_FONT_STACK}`;
    return measurer.measureText(text).width;
  };

  // 1. Prefer a single bold line if it fits at >= 40px (fits all single-day Polish dates cleanly)
  for (let px = 56; px >= 40; px -= 1) {
    if (measureBold(title, px) <= line1MaxW) {
      const lineHeight = Math.round(px * 1.22);
      const contentTopY = CANVAS_HEADER_Y + Math.max(76, lineHeight) + 28;
      return {
        lines: [title],
        fontSize: px,
        lineHeight,
        contentTopY,
        availableH: CANVAS_HEIGHT - contentTopY - CANVAS_BOTTOM_MARGIN,
      };
    }
  }

  // 2. If formatted with " / " (e.g. "PONIEDZIAŁEK, 7 GRUDNIA 2026 / TYDZIEŃ 50"),
  // keep the date on line 1 with the slash and week on line 2 at maximum bold legibility
  const slashIdx = title.indexOf(' / ');
  if (slashIdx !== -1) {
    const part1 = `${title.slice(0, slashIdx).trim()} /`;
    const part2 = title.slice(slashIdx + 3).trim();
    for (let px = 56; px >= 36; px -= 1) {
      if (measureBold(part1, px) <= line1MaxW && measureBold(part2, px) <= line2MaxW) {
        const lineHeight = Math.round(px * 1.22);
        const contentTopY = CANVAS_HEADER_Y + lineHeight * 2 + 30;
        return {
          lines: [part1, part2],
          fontSize: px,
          lineHeight,
          contentTopY,
          availableH: CANVAS_HEIGHT - contentTopY - CANVAS_BOTTOM_MARGIN,
        };
      }
    }
  }

  // 3. Fallback for ultra-long multi-day ranges: natural 2-line wrap at maximum fitting bold size
  for (let px = 48; px >= 22; px -= 1) {
    measurer.font = `800 ${px}px ${CANVAS_FONT_STACK}`;
    const wrapped = wrapCanvasText(measurer, title, line1MaxW, title);
    if (wrapped.length <= 2) {
      const lineHeight = Math.round(px * 1.22);
      const contentTopY = CANVAS_HEADER_Y + Math.max(76, lineHeight * wrapped.length) + 30;
      return {
        lines: wrapped,
        fontSize: px,
        lineHeight,
        contentTopY,
        availableH: CANVAS_HEIGHT - contentTopY - CANVAS_BOTTOM_MARGIN,
      };
    }
  }

  const fallbackPx = 22;
  measurer.font = `800 ${fallbackPx}px ${CANVAS_FONT_STACK}`;
  const wrapped = wrapCanvasText(measurer, title, line1MaxW, title);
  const lineHeight = Math.round(fallbackPx * 1.22);
  const contentTopY = CANVAS_HEADER_Y + lineHeight * wrapped.length + 30;
  return {
    lines: wrapped,
    fontSize: fallbackPx,
    lineHeight,
    contentTopY,
    availableH: CANVAS_HEIGHT - contentTopY - CANVAS_BOTTOM_MARGIN,
  };
}

function mergeStyledSegments(segments: RouteTextSegment[]): RouteTextSegment[] {
  const merged: RouteTextSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.isCountry === seg.isCountry) {
      prev.text += seg.text;
    } else {
      merged.push({ text: seg.text, isCountry: seg.isCountry });
    }
  }
  return merged;
}

/**
 * Measures the combined width of styled route segments using exact per-segment font weights.
 */
export function measureStyledRouteLine(
  measurer: TextMeasurer,
  segments: readonly RouteTextSegment[],
  baseFont: string,
  countryFont: string
): number {
  let width = 0;
  for (const seg of segments) {
    measurer.font = seg.isCountry ? countryFont : baseFont;
    width += measurer.measureText(seg.text).width;
  }
  return width;
}

/**
 * Wraps route text while preserving country/island highlight spans across line breaks,
 * keeping punctuation like "(Francja)" attached to its word and measuring each span
 * in its exact rendered font weight.
 */
export function wrapStyledRouteText(
  measurer: TextMeasurer,
  text: string,
  maxW: number,
  baseFont: string,
  countryFont: string,
  emptyFallback = '—'
): RouteTextSegment[][] {
  const safeMaxW = Math.max(40, maxW);
  const raw = String(text ?? '');
  if (!raw.trim()) return [[{ text: emptyFallback, isCountry: false }]];

  const paragraphs = raw.split(/\r?\n/);
  const lines: RouteTextSegment[][] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    const rawSegments = tokenizeRouteText(trimmed);
    const wordTokens: RouteTextSegment[][] = [];
    let currentToken: RouteTextSegment[] = [];

    for (const seg of rawSegments) {
      const parts = seg.text.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          if (currentToken.length > 0) {
            wordTokens.push(mergeStyledSegments(currentToken));
            currentToken = [];
          }
        } else {
          currentToken.push({ text: part, isCountry: seg.isCountry });
        }
      }
    }
    if (currentToken.length > 0) {
      wordTokens.push(mergeStyledSegments(currentToken));
    }

    let currentLine: RouteTextSegment[] = [];

    for (const token of wordTokens) {
      const tokenW = measureStyledRouteLine(measurer, token, baseFont, countryFont);
      if (tokenW <= safeMaxW) {
        if (currentLine.length === 0) {
          currentLine = mergeStyledSegments(token);
        } else {
          const spaceIsCountry =
            currentLine[currentLine.length - 1].isCountry && token[0].isCountry;
          const candidate = mergeStyledSegments([
            ...currentLine,
            { text: ' ', isCountry: spaceIsCountry },
            ...token,
          ]);
          if (measureStyledRouteLine(measurer, candidate, baseFont, countryFont) > safeMaxW) {
            lines.push(mergeStyledSegments(currentLine));
            currentLine = mergeStyledSegments(token);
          } else {
            currentLine = candidate;
          }
        }
      } else {
        if (currentLine.length > 0) {
          lines.push(mergeStyledSegments(currentLine));
          currentLine = [];
        }
        let chunk: RouteTextSegment[] = [];
        for (const seg of token) {
          for (const ch of Array.from(seg.text)) {
            const candidate = mergeStyledSegments([
              ...chunk,
              { text: ch, isCountry: seg.isCountry },
            ]);
            if (
              measureStyledRouteLine(measurer, candidate, baseFont, countryFont) > safeMaxW &&
              chunk.length > 0
            ) {
              lines.push(mergeStyledSegments(chunk));
              chunk = [{ text: ch, isCountry: seg.isCountry }];
            } else {
              chunk = candidate;
            }
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine.length > 0) {
      lines.push(mergeStyledSegments(currentLine));
    }
  }

  return lines.length > 0 ? lines : [[{ text: emptyFallback, isCountry: false }]];
}

/**
 * Computes non-overlapping metrics for a card header (Airplane <SP> + Clock/Direction <Time>).
 * Keeps SP and time in identical font, size, and bold weight, shrinking them together when needed,
 * and cleanly stacks onto 2 lines for extreme combinations so text NEVER collides.
 */
export function computeCardHeaderMetrics(
  measurer: TextMeasurer,
  flight: Flight,
  innerW: number,
  scale: number,
  multiColorEnabled = false
): CardHeaderMetrics {
  const cleanRes = cleanBackupSp(flight.reserveSp);
  const primarySpColor = resolveFieldHighlightColor(flight, 'sp', multiColorEnabled);
  const reserveSpColor =
    cleanRes.length > 0 ? resolveFieldHighlightColor(flight, 'reserveSp', multiColorEnabled) : '';
  const hasPrimarySpHl = Boolean(primarySpColor);
  const hasReserveSpHl = Boolean(reserveSpColor);
  const hasSpHl = hasPrimarySpHl || hasReserveSpHl;
  const isBothSplitSpHl = Boolean(
    primarySpColor && reserveSpColor && primarySpColor !== reserveSpColor
  );
  const isSingleSplitSpHl =
    hasSpHl && cleanRes.length > 0 && !(hasPrimarySpHl && hasReserveSpHl);
  const hasTimeHl = Boolean(resolveFieldHighlightColor(flight, 'time', multiColorEnabled));

  const spFullText = formatSpDisplay(flight.sp, flight.reserveSp);
  const timeStr = formatFlightTimeDisplay(flight);
  const timeMode = getFlightTimeMode(flight);
  const isDash = timeMode === 'empty';
  const isDirectionalTime = timeMode === 'startOnly' || timeMode === 'endOnly';

  const baseHeaderFont = Math.max(13, Math.round(42 * scale));
  const minSingleFont = Math.max(11, Math.round(32 * scale));
  const spPadX = hasSpHl ? Math.max(6, Math.round(13 * scale)) : 0;
  const spSplitGap = isBothSplitSpHl || isSingleSplitSpHl ? Math.max(4, Math.round(8 * scale)) : 0;
  const spExtraW = isBothSplitSpHl
    ? spPadX * 4 + spSplitGap * 2
    : isSingleSplitSpHl
      ? spPadX * 2 + spSplitGap
      : hasSpHl
        ? spPadX * 2
        : 0;
  const timePadX = hasTimeHl ? Math.max(5, Math.round(12 * scale)) : 0;
  const minCenterGap = Math.max(14, Math.round(26 * scale));

  const measureSpMetrics = (fontSize: number) => {
    const planeSize = Math.max(10, Math.round(fontSize * 0.84));
    const planeGap = Math.max(4, Math.round(fontSize * 0.25));
    measurer.font = `800 ${fontSize}px ${CANVAS_FONT_STACK}`;
    const textW = measurer.measureText(spFullText).width;
    const rawW = planeSize + planeGap + textW;
    return { planeSize, planeGap, totalW: rawW + spExtraW };
  };

  const measureTimeMetrics = (fontSize: number) => {
    const clockR = Math.max(5, Math.round(fontSize * 0.39));
    const clockGap = Math.max(4, Math.round(fontSize * 0.25));
    const dirIconSize = isDirectionalTime ? Math.max(12, Math.round(fontSize * 0.94)) : 0;
    const dirIconGap = isDirectionalTime ? Math.max(5, Math.round(fontSize * 0.26)) : 0;
    measurer.font = `800 ${fontSize}px ${CANVAS_FONT_STACK}`;
    const textW = measurer.measureText(timeStr).width;
    const rawW = isDash
      ? textW
      : clockR * 2 + clockGap + textW + (isDirectionalTime ? dirIconGap + dirIconSize : 0);
    return {
      clockR,
      clockGap,
      dirIconSize,
      dirIconGap,
      totalW: rawW + (hasTimeHl ? timePadX * 2 : 0),
    };
  };

  let headerFontSize = baseHeaderFont;
  let spM = measureSpMetrics(headerFontSize);
  let timeM = measureTimeMetrics(headerFontSize);

  // Shrink SP and Time together so both always share the exact same font size and bold weight
  while (spM.totalW + minCenterGap + timeM.totalW > innerW && headerFontSize > minSingleFont) {
    headerFontSize -= 1;
    spM = measureSpMetrics(headerFontSize);
    timeM = measureTimeMetrics(headerFontSize);
  }

  if (spM.totalW + minCenterGap + timeM.totalW <= innerW) {
    const singleH = Math.max(Math.round(52 * scale), Math.round(headerFontSize * 1.28));
    return {
      stacked: false,
      spFontSize: headerFontSize,
      timeFontSize: headerFontSize,
      spFullText,
      spLines: [spFullText],
      timeStr,
      timeLines: [timeStr],
      timeMode,
      isDash,
      planeSize: spM.planeSize,
      planeGap: spM.planeGap,
      clockR: timeM.clockR,
      clockGap: timeM.clockGap,
      dirIconSize: timeM.dirIconSize,
      dirIconGap: timeM.dirIconGap,
      spPadX,
      timePadX,
      headerHeight: singleH,
      line1H: singleH,
      line2H: 0,
      stackGap: 0,
    };
  }

  // Promote to a clean 2-line stacked header when combined content is too wide for 1 row
  let stackFont = Math.max(12, Math.round(36 * scale));
  const minStackFont = Math.max(11, Math.round(23 * scale));
  let stackSpM = measureSpMetrics(stackFont);
  let stackTimeM = measureTimeMetrics(stackFont);
  while (
    (stackSpM.totalW > innerW || stackTimeM.totalW > innerW) &&
    stackFont > minStackFont
  ) {
    stackFont -= 1;
    stackSpM = measureSpMetrics(stackFont);
    stackTimeM = measureTimeMetrics(stackFont);
  }

  measurer.font = `800 ${stackFont}px ${CANVAS_FONT_STACK}`;
  const availSpLineW = Math.max(
    80,
    innerW - stackSpM.planeSize - stackSpM.planeGap - spExtraW
  );
  const spLines = wrapCanvasText(measurer, spFullText, availSpLineW, '---');

  const availTimeLineW = Math.max(
    80,
    innerW -
      (isDash ? 0 : stackTimeM.clockR * 2 + stackTimeM.clockGap) -
      (isDirectionalTime ? stackTimeM.dirIconGap + stackTimeM.dirIconSize : 0) -
      (hasTimeHl ? timePadX * 2 : 0)
  );
  const timeLines = wrapCanvasText(measurer, timeStr, availTimeLineW, '--:--');

  const singleLineH = Math.max(16, Math.round(stackFont * 1.24));
  const line1H = spLines.length * singleLineH;
  const line2H = timeLines.length * singleLineH;
  const stackGap = Math.max(4, Math.round(10 * scale));

  return {
    stacked: true,
    spFontSize: stackFont,
    timeFontSize: stackFont,
    spFullText,
    spLines,
    timeStr,
    timeLines,
    timeMode,
    isDash,
    planeSize: stackSpM.planeSize,
    planeGap: stackSpM.planeGap,
    clockR: stackTimeM.clockR,
    clockGap: stackTimeM.clockGap,
    dirIconSize: stackTimeM.dirIconSize,
    dirIconGap: stackTimeM.dirIconGap,
    spPadX,
    timePadX,
    headerHeight: line1H + stackGap + line2H,
    line1H,
    line2H,
    stackGap,
  };
}

export interface ComputeLayoutOptions {
  showAvionicsMaintenance?: boolean;
  multiColorEnabled?: boolean;
}

interface PrecomputedLayoutData {
  maintenanceSections: MaintenanceDaySection[];
  avionicsSections: AvionicsDaySection[];
  cleanStatuses: string[];
  dayIndexByDate: Map<string, number>;
}

function prepareLayoutData(
  appState: ScheduleState,
  showAvionics: boolean
): PrecomputedLayoutData {
  const dayIndexByDate = new Map<string, number>();
  appState.days.forEach((d, idx) => {
    if (!dayIndexByDate.has(d.date)) dayIndexByDate.set(d.date, idx);
  });
  return {
    maintenanceSections: collectMaintenanceSections(appState.days),
    avionicsSections: showAvionics ? collectAvionicsSections(appState.days) : [],
    cleanStatuses: (appState.statuses || [])
      .map((s) => String(s ?? '').trim())
      .filter(Boolean),
    dayIndexByDate,
  };
}

export function computeLayout(
  measurer: TextMeasurer,
  appState: ScheduleState,
  contentW: number,
  showDayDividers: boolean,
  scale: number,
  spacingScale = 1.0,
  options: ComputeLayoutOptions = {},
  precomputed?: PrecomputedLayoutData
): ComputedLayout {
  const blocks: LayoutBlock[] = [];
  let totalHeight = 0;
  const showAvionics = options.showAvionicsMaintenance === true;
  const multiColor = showAvionics && options.multiColorEnabled === true;
  const { maintenanceSections, avionicsSections, cleanStatuses, dayIndexByDate } =
    precomputed ?? prepareLayoutData(appState, showAvionics);

  const cardGap = Math.max(6, Math.round(22 * scale * spacingScale));
  const dayGapTop = Math.max(8, Math.round(26 * scale * spacingScale));
  const dayHeaderH = Math.max(18, Math.round(46 * scale));
  const dayGapBottom = Math.max(5, Math.round(16 * scale * spacingScale));

  const padX = Math.max(12, Math.round(26 * scale));
  const padTop = Math.max(6, Math.round(20 * scale * spacingScale));
  const padBottom = Math.max(6, Math.round(20 * scale * spacingScale));
  const stripeW = Math.max(8, Math.round(18 * scale));
  const dividerGap = Math.max(4, Math.round(13 * scale * spacingScale));

  // Crisp, Signal/WhatsApp-resilient typography sizes
  const bodyFontSize = Math.max(11, Math.round(35 * scale));
  const lineH = Math.max(14, Math.round(46 * scale));
  const infoFontSize = Math.max(10, Math.round(32 * scale));
  const infoLineH = Math.max(13, Math.round(42 * scale));

  // Smoothly interpolate badge column width so layout height stays strictly monotonic for binary search
  const badgeT = Math.min(1, Math.max(0, (scale - 0.55) / 0.45));
  const badgeWidthBase = 150 + 14 * badgeT;
  const badgeW = Math.max(68, Math.round(badgeWidthBase * scale));
  const badgeH = Math.max(16, Math.round(40 * scale));
  const infoBadgeH = Math.max(15, Math.round(37 * scale));
  const badgeGap = Math.max(8, Math.round(16 * scale));
  const rowGap = Math.max(5, Math.round(15 * scale * spacingScale));

  const innerW = Math.max(160, contentW - stripeW - padX * 2);
  const textStartX = stripeW + padX + badgeW + badgeGap;
  const maxTextW = Math.max(140, contentW - textStartX - padX);
  const totalDays = appState.days.length;

  let renderedDayHeaders = 0;
  appState.days.forEach((day, dIdx) => {
    const fCount = day.flights.length;
    if (totalDays > 1 && fCount === 0) return;

    const dayAccent = getAutoDayColor(dIdx, totalDays);

    if (showDayDividers) {
      const topGap = renderedDayHeaders === 0 ? 0 : dayGapTop;
      renderedDayHeaders += 1;
      blocks.push({
        type: 'dayHeader',
        label: formatDayHeaderFull(day.date),
        color: dayAccent,
        fontSize: Math.max(13, Math.round(30 * scale)),
        topGap,
        height: dayHeaderH,
        bottomGap: dayGapBottom,
      });
      totalHeight += topGap + dayHeaderH + dayGapBottom;
    }

    day.flights.forEach((f, fIdx) => {
      const header = computeCardHeaderMetrics(measurer, f, innerW, scale, multiColor);

      const routeHl = Boolean(resolveFieldHighlightColor(f, 'route', multiColor));
      const routeBaseFont = `${routeHl ? '700' : '600'} ${bodyFontSize}px ${CANVAS_FONT_STACK}`;
      const routeCountryFont = `800 ${bodyFontSize}px ${CANVAS_FONT_STACK}`;
      const wrappedRouteStyledLines = wrapStyledRouteText(
        measurer,
        formatFlightRouteOnly(f),
        maxTextW,
        routeBaseFont,
        routeCountryFont,
        '—'
      );
      const wrappedRouteLines = wrappedRouteStyledLines.map((segs) =>
        segs.map((seg) => seg.text).join('')
      );

      measurer.font = `700 ${bodyFontSize}px ${CANVAS_FONT_STACK}`;
      const wrappedCrewLines = wrapCanvasText(measurer, (f.crew || '').trim(), maxTextW, '–');

      const resolvedInfoSections = resolveFlightInfoSections(f, {
        allowMultiSections: showAvionics,
        multiColorEnabled: multiColor,
      });
      const hasInfo = resolvedInfoSections.length > 0;
      const infoSectionGap = Math.max(4, Math.round(9 * scale * spacingScale));
      const wrappedInfoSections: WrappedFlightInfoSection[] = resolvedInfoSections.map((sec) => {
        const secHl = Boolean(sec.color);
        measurer.font = `${secHl ? '700' : '600'} ${infoFontSize}px ${CANVAS_FONT_STACK}`;
        return {
          lines: wrapCanvasText(measurer, sec.text, maxTextW, ''),
          color: sec.color,
        };
      });
      const wrappedInfoLines = wrappedInfoSections.flatMap((sec) => sec.lines);
      const infoContentH = wrappedInfoSections.reduce(
        (sum, sec, idx) =>
          sum +
          sec.lines.length * infoLineH +
          (idx < wrappedInfoSections.length - 1 ? infoSectionGap : 0),
        0
      );

      const routeBlockH = Math.max(badgeH, wrappedRouteLines.length * lineH);
      const crewBlockH = Math.max(badgeH, wrappedCrewLines.length * lineH);
      const infoBlockH = hasInfo ? Math.max(infoBadgeH, infoContentH) : 0;

      const bodyRowsH = routeBlockH + rowGap + crewBlockH + (hasInfo ? rowGap + infoBlockH : 0);
      const cardH = padTop + header.headerHeight + dividerGap * 2 + bodyRowsH + padBottom;
      const gapAfter = fIdx < fCount - 1 ? cardGap : 0;

      blocks.push({
        type: 'card',
        flight: f,
        dayColor: dayAccent,
        height: cardH,
        gapAfter,
        padX,
        padTop,
        padBottom,
        stripeW,
        header,
        dividerGap,
        bodyFontSize,
        lineH,
        infoFontSize,
        infoLineH,
        infoSectionGap,
        badgeW,
        badgeH,
        infoBadgeH,
        rowGap,
        textStartX,
        routeBlockH,
        crewBlockH,
        infoBlockH,
        hasInfo,
        wrappedRouteLines,
        wrappedRouteStyledLines,
        wrappedCrewLines,
        wrappedInfoLines,
        wrappedInfoSections,
      });
      totalHeight += cardH + gapAfter;
    });
  });

  if (maintenanceSections.length > 0) {
    const topGap = blocks.length > 0 ? Math.max(12, Math.round(28 * scale * spacingScale)) : 0;
    const mHeaderFontSize = Math.max(15, Math.round(33 * scale));
    const mHeaderHeight = Math.max(22, Math.round(52 * scale));
    const mDayLabelFontSize = Math.max(12, Math.round(28 * scale));
    const mDayLabelHeight = Math.max(18, Math.round(38 * scale));
    const mDayLabelGap = Math.max(4, Math.round(8 * scale));
    const mRowFontSize = Math.max(16, Math.round(35 * scale));
    const mRowLineH = Math.max(21, Math.round(46 * scale));
    const mShiftRowGap = Math.max(4, Math.round(8 * scale * spacingScale));
    const mRowGap = Math.max(5, Math.round(12 * scale * spacingScale));
    const mSectionGap = Math.max(10, Math.round(18 * scale * spacingScale));
    const mIconRadius = Math.max(8, Math.round(15 * scale));
    const mTextOffsetX = mIconRadius * 2 + Math.max(14, Math.round(20 * scale));
    const mTextMaxW = Math.max(140, contentW - mTextOffsetX);

    const showDayLabels = totalDays > 1;
    let hasFlightRows = false;
    const wrappedSections: MaintenanceWrappedSection[] = [];
    let bodyH = 0;

    maintenanceSections.forEach((sec, sIdx) => {
      const dayIdx = dayIndexByDate.get(sec.date) ?? sIdx;
      const dayColor = getAutoDayColor(dayIdx, totalDays);
      const wrappedRows: MaintenanceWrappedRow[] = [];

      if (sIdx > 0) {
        bodyH += mSectionGap;
      }
      if (showDayLabels) {
        bodyH += mDayLabelHeight + mDayLabelGap;
      }

      sec.rows.forEach((row, rIdx) => {
        if (row.kind === 'flight') hasFlightRows = true;
        const fullText =
          row.kind === 'flight' && row.spPrefix ? `${row.spPrefix} – ${row.text}` : row.text;
        measurer.font = `600 ${mRowFontSize}px ${CANVAS_FONT_STACK}`;
        const lines = wrapCanvasText(measurer, fullText, mTextMaxW, '');

        wrappedRows.push({
          kind: row.kind,
          spPrefix: row.spPrefix,
          lines,
          highlightColor: row.highlightColor,
        });

        bodyH += lines.length * mRowLineH;
        if (rIdx < sec.rows.length - 1) {
          bodyH += mRowGap;
        }
      });

      const wrappedShifts: MaintenanceWrappedShift[] = [];
      if (sec.shifts.length > 0) {
        if (wrappedRows.length > 0) {
          bodyH += mRowGap;
        }

        // Align Roman numerals vertically across multiple shifts (II, III, IV)
        let maxRomanW = 0;
        if (sec.shifts.length > 1) {
          measurer.font = `700 ${mRowFontSize}px ${CANVAS_ROMAN_FONT_STACK}`;
          for (const sh of sec.shifts) {
            maxRomanW = Math.max(maxRomanW, measurer.measureText(sh.roman).width);
          }
        }

        sec.shifts.forEach((sh, shIdx) => {
          const badge = measureShiftBadgeMetrics(
            measurer,
            sh.roman,
            sh.time,
            mRowFontSize,
            mIconRadius,
            scale,
            maxRomanW
          );
          const firstLineMaxW = Math.max(80, mTextMaxW - badge.totalPrefixW);
          measurer.font = `600 ${mRowFontSize}px ${CANVAS_FONT_STACK}`;
          const sLines = wrapCanvasTextWithFirstLineWidth(
            measurer,
            sh.names,
            firstLineMaxW,
            mTextMaxW
          );
          wrappedShifts.push({
            shiftNumber: sh.shiftNumber,
            roman: sh.roman,
            time: sh.time,
            lines: sLines,
            badge,
          });
          bodyH += sLines.length * mRowLineH;
          if (shIdx < sec.shifts.length - 1) {
            bodyH += mShiftRowGap;
          }
        });
      }

      let wrappedHeartLines: string[] | undefined;
      if (sec.heart) {
        if (wrappedRows.length > 0 || wrappedShifts.length > 0) {
          bodyH += mRowGap;
        }
        measurer.font = `600 ${mRowFontSize}px ${CANVAS_FONT_STACK}`;
        wrappedHeartLines = wrapCanvasText(measurer, sec.heart, mTextMaxW, '');
        bodyH += wrappedHeartLines.length * mRowLineH;
      }

      wrappedSections.push({
        dayLabel: showDayLabels ? formatDayHeaderLabel(sec.date) : undefined,
        dayColor,
        rows: wrappedRows,
        shifts: wrappedShifts,
        heartLines: wrappedHeartLines,
      });
    });

    const sectionTotalH = mHeaderHeight + bodyH;
    blocks.push({
      type: 'maintenance',
      title: avionicsSections.length > 0 ? 'OBSŁUGI PiS' : 'OBSŁUGI',
      topGap,
      height: sectionTotalH,
      headerHeight: mHeaderHeight,
      headerFontSize: mHeaderFontSize,
      hasFlightRows,
      dayLabelFontSize: mDayLabelFontSize,
      dayLabelHeight: mDayLabelHeight,
      dayLabelGap: mDayLabelGap,
      rowFontSize: mRowFontSize,
      rowLineH: mRowLineH,
      shiftRowGap: mShiftRowGap,
      rowGap: mRowGap,
      sectionGap: mSectionGap,
      iconRadius: mIconRadius,
      textOffsetX: mTextOffsetX,
      sections: wrappedSections,
    });
    totalHeight += topGap + sectionTotalH;
  }

  if (avionicsSections.length > 0) {
    const topGap = blocks.length > 0 ? Math.max(12, Math.round(28 * scale * spacingScale)) : 0;
    const aHeaderFontSize = Math.max(15, Math.round(33 * scale));
    const aHeaderHeight = Math.max(22, Math.round(52 * scale));
    const aDayLabelFontSize = Math.max(12, Math.round(28 * scale));
    const aDayLabelHeight = Math.max(18, Math.round(38 * scale));
    const aDayLabelGap = Math.max(4, Math.round(8 * scale));
    const aRowFontSize = Math.max(16, Math.round(35 * scale));
    const aRowLineH = Math.max(21, Math.round(46 * scale));
    const aShiftRowGap = Math.max(4, Math.round(8 * scale * spacingScale));
    const aRowGap = Math.max(5, Math.round(12 * scale * spacingScale));
    const aSectionGap = Math.max(10, Math.round(18 * scale * spacingScale));
    const aIconRadius = Math.max(8, Math.round(15 * scale));
    const aTextOffsetX = aIconRadius * 2 + Math.max(14, Math.round(20 * scale));
    const aTextMaxW = Math.max(140, contentW - aTextOffsetX);

    const showDayLabels = totalDays > 1;
    const wrappedSections: AvionicsWrappedSection[] = [];
    let bodyH = 0;

    avionicsSections.forEach((sec, sIdx) => {
      const dayIdx = dayIndexByDate.get(sec.date) ?? sIdx;
      const dayColor = getAutoDayColor(dayIdx, totalDays);

      if (sIdx > 0) {
        bodyH += aSectionGap;
      }
      if (showDayLabels) {
        bodyH += aDayLabelHeight + aDayLabelGap;
      }

      const wrappedShifts: AvionicsWrappedShift[] = [];
      if (sec.shifts.length > 0) {
        let maxRomanW = 0;
        measurer.font = `700 ${aRowFontSize}px ${CANVAS_ROMAN_FONT_STACK}`;
        for (const sh of sec.shifts) {
          maxRomanW = Math.max(maxRomanW, measurer.measureText(sh.roman).width);
        }
        const prefixText = ' – ';
        measurer.font = `700 ${aRowFontSize}px ${CANVAS_FONT_STACK}`;
        const dashW = measurer.measureText(prefixText).width;

        sec.shifts.forEach((sh, shIdx) => {
          const totalPrefixW = Math.ceil(maxRomanW + dashW);
          const firstLineMaxW = Math.max(80, aTextMaxW - totalPrefixW);
          measurer.font = `600 ${aRowFontSize}px ${CANVAS_FONT_STACK}`;
          const sLines = wrapCanvasTextWithFirstLineWidth(
            measurer,
            sh.names,
            firstLineMaxW,
            aTextMaxW
          );
          wrappedShifts.push({
            roman: sh.roman,
            romanW: maxRomanW,
            prefixText,
            totalPrefixW,
            lines: sLines,
            color: multiColor ? sh.color : '',
          });
          bodyH += sLines.length * aRowLineH;
          if (shIdx < sec.shifts.length - 1) {
            bodyH += aShiftRowGap;
          }
        });
      }

      const wrappedRows: AvionicsWrappedRow[] = [];
      if (sec.rows.length > 0) {
        if (wrappedShifts.length > 0) {
          bodyH += aRowGap;
        }
        sec.rows.forEach((row, rIdx) => {
          const fullText = row.text ? `${row.spPrefix} – ${row.text}` : row.spPrefix;
          measurer.font = `600 ${aRowFontSize}px ${CANVAS_FONT_STACK}`;
          const lines = wrapCanvasText(measurer, fullText, aTextMaxW, row.spPrefix);
          wrappedRows.push({
            spPrefix: row.spPrefix,
            lines,
            color: multiColor ? row.color : '',
          });
          bodyH += lines.length * aRowLineH;
          if (rIdx < sec.rows.length - 1) {
            bodyH += aRowGap;
          }
        });
      }

      let wrappedHeartLines: string[] | undefined;
      if (sec.heart) {
        if (wrappedShifts.length > 0 || wrappedRows.length > 0) {
          bodyH += aRowGap;
        }
        measurer.font = `600 ${aRowFontSize}px ${CANVAS_FONT_STACK}`;
        wrappedHeartLines = wrapCanvasText(measurer, sec.heart, aTextMaxW, '');
        bodyH += wrappedHeartLines.length * aRowLineH;
      }

      wrappedSections.push({
        dayLabel: showDayLabels ? formatDayHeaderLabel(sec.date) : undefined,
        dayColor,
        shifts: wrappedShifts,
        rows: wrappedRows,
        heartLines: wrappedHeartLines,
        heartColor: multiColor ? sec.heartColor || '' : '',
      });
    });

    const sectionTotalH = aHeaderHeight + bodyH;
    blocks.push({
      type: 'avionics',
      topGap,
      height: sectionTotalH,
      headerHeight: aHeaderHeight,
      headerFontSize: aHeaderFontSize,
      dayLabelFontSize: aDayLabelFontSize,
      dayLabelHeight: aDayLabelHeight,
      dayLabelGap: aDayLabelGap,
      rowFontSize: aRowFontSize,
      rowLineH: aRowLineH,
      shiftRowGap: aShiftRowGap,
      rowGap: aRowGap,
      sectionGap: aSectionGap,
      iconRadius: aIconRadius,
      textOffsetX: aTextOffsetX,
      sections: wrappedSections,
    });
    totalHeight += topGap + sectionTotalH;
  }

  if (cleanStatuses.length > 0) {
    const topGap = Math.max(12, Math.round(28 * scale * spacingScale));
    const headerFontSize = Math.max(15, Math.round(33 * scale));
    const headerHeight = Math.max(22, Math.round(52 * scale));
    const itemFontSize = Math.max(16, Math.round(35 * scale));
    const itemLineH = Math.max(21, Math.round(46 * scale));
    const itemGap = Math.max(5, Math.round(12 * scale * spacingScale));
    const r = Math.max(8, Math.round(15 * scale));
    const textOffsetX = r * 2 + Math.max(14, Math.round(20 * scale));
    const statusTextMaxW = Math.max(140, contentW - textOffsetX);

    measurer.font = `600 ${itemFontSize}px ${CANVAS_FONT_STACK}`;
    const wrappedItems: StatusWrappedItem[] = cleanStatuses.map((st) => ({
      lines: wrapCanvasText(measurer, st, statusTextMaxW, ''),
    }));

    const itemsTotalH = wrappedItems.reduce(
      (sum, item, idx) => sum + item.lines.length * itemLineH + (idx < wrappedItems.length - 1 ? itemGap : 0),
      0
    );

    blocks.push({
      type: 'statuses',
      topGap,
      headerFontSize,
      headerHeight,
      itemFontSize,
      itemLineH,
      itemGap,
      iconRadius: r,
      textOffsetX,
      items: wrappedItems,
    });
    totalHeight += topGap + headerHeight + itemsTotalH;
  }

  return { blocks, totalHeight };
}

/**
 * Binary-search Auto-Fit engine:
 * 1) Full 100% font & generous spacing for 1–4 flights.
 * 2) If slightly overflowing, binary-search spacingScale in [0.78, 1.0] while keeping 100% fonts.
 * 3) Otherwise, binary-search font/card scale in [0.22, 1.0] (14 iterations) for maximum legibility
 *    fitting strictly inside availableH without clipping.
 * 4) Emergency fallback binary search [0.14, 0.22] for extreme 18+ flight plans.
 */
export function computeAutoFitLayout(
  measurer: TextMeasurer,
  appState: ScheduleState,
  contentW: number,
  availableH: number,
  showDayDividers: boolean,
  options: ComputeLayoutOptions = {}
): AutoFitResult {
  const precomputed = prepareLayoutData(appState, options.showAvionicsMaintenance === true);
  const full = computeLayout(
    measurer,
    appState,
    contentW,
    showDayDividers,
    1.0,
    1.0,
    options,
    precomputed
  );
  if (full.totalHeight <= availableH) {
    return { scale: 1.0, spacingScale: 1.0, layout: full };
  }

  // Phase 2: Try spacing compression only (maintains 100% font size)
  const minSpacingOnly = 0.78;
  const tightSpacing = computeLayout(
    measurer,
    appState,
    contentW,
    showDayDividers,
    1.0,
    minSpacingOnly,
    options,
    precomputed
  );
  if (tightSpacing.totalHeight <= availableH) {
    let lo = minSpacingOnly;
    let hi = 1.0;
    let bestSpacing = minSpacingOnly;
    let bestLayout = tightSpacing;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      const cand = computeLayout(
        measurer,
        appState,
        contentW,
        showDayDividers,
        1.0,
        mid,
        options,
        precomputed
      );
      if (cand.totalHeight <= availableH) {
        bestSpacing = mid;
        bestLayout = cand;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return { scale: 1.0, spacingScale: bestSpacing, layout: bestLayout };
  }

  // Phase 3: Binary search scale in [0.22, 1.0]
  const spacingForScale = (s: number) => Math.max(0.46, 0.78 - (1.0 - s) * 0.45);
  const minNormalScale = 0.22;
  const atMinNormal = computeLayout(
    measurer,
    appState,
    contentW,
    showDayDividers,
    minNormalScale,
    spacingForScale(minNormalScale),
    options,
    precomputed
  );

  if (atMinNormal.totalHeight <= availableH) {
    let lo = minNormalScale;
    let hi = 1.0;
    let bestScale = minNormalScale;
    let bestSpacing = spacingForScale(minNormalScale);
    let bestLayout = atMinNormal;

    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      const sp = spacingForScale(mid);
      const cand = computeLayout(
        measurer,
        appState,
        contentW,
        showDayDividers,
        mid,
        sp,
        options,
        precomputed
      );
      if (cand.totalHeight <= availableH) {
        bestScale = mid;
        bestSpacing = sp;
        bestLayout = cand;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return { scale: bestScale, spacingScale: bestSpacing, layout: bestLayout };
  }

  // Phase 4: Emergency compression [0.14, 0.22]
  const emergencySpacing = (s: number) => Math.max(0.32, 0.46 - (0.22 - s) * 1.6);
  let lo = 0.14;
  let hi = 0.22;
  let bestScale = lo;
  let bestSpacing = emergencySpacing(lo);
  let bestLayout = computeLayout(
    measurer,
    appState,
    contentW,
    showDayDividers,
    lo,
    bestSpacing,
    options,
    precomputed
  );

  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    const sp = emergencySpacing(mid);
    const cand = computeLayout(
      measurer,
      appState,
      contentW,
      showDayDividers,
      mid,
      sp,
      options,
      precomputed
    );
    if (cand.totalHeight <= availableH) {
      bestScale = mid;
      bestSpacing = sp;
      bestLayout = cand;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return { scale: bestScale, spacingScale: bestSpacing, layout: bestLayout };
}

/**
 * Computes a full-legibility scrollable PNG layout (100% scale, zero font compression)
 * where canvas height grows naturally with the number of flights, maintenance rows, and statuses.
 * Only if an extraordinarily huge schedule exceeds CANVAS_MAX_LONG_HEIGHT does it gracefully
 * auto-fit inside the safe mobile canvas buffer ceiling.
 */
export function computeLongScrollLayout(
  measurer: TextMeasurer,
  appState: ScheduleState,
  contentW: number,
  contentTopY: number,
  showDayDividers: boolean,
  options: ComputeLayoutOptions = {}
): AutoFitResult {
  const maxContentH = Math.max(
    CANVAS_AVAILABLE_H,
    CANVAS_MAX_LONG_HEIGHT - contentTopY - CANVAS_CROPPED_BOTTOM_PAD
  );
  const full = computeLayout(measurer, appState, contentW, showDayDividers, 1.0, 1.0, options);
  if (full.totalHeight <= maxContentH) {
    return { scale: 1.0, spacingScale: 1.0, layout: full };
  }
  return computeAutoFitLayout(measurer, appState, contentW, maxContentH, showDayDividers, options);
}

/**
 * Computes the exact tightly-cropped PNG height so short schedules (1–5 flights)
 * never export empty dark background below the last card/status, while heavy plans
 * remain capped at maxHeight (CANVAS_HEIGHT = 1920 px for 9:16 mode, or
 * CANVAS_MAX_LONG_HEIGHT = 15000 px for long-scroll mode).
 */
export function computeFittedCanvasHeight(
  contentHeight: number,
  scale = 1.0,
  contentTopY: number = CANVAS_CONTENT_TOP_Y,
  maxHeight: number = CANVAS_HEIGHT
): number {
  if (!Number.isFinite(contentHeight) || contentHeight <= 0) {
    return contentTopY + 40 + 240 + CANVAS_CROPPED_BOTTOM_PAD;
  }
  const bottomPad =
    scale >= 0.99
      ? CANVAS_CROPPED_BOTTOM_PAD
      : Math.max(CANVAS_BOTTOM_MARGIN, Math.round(CANVAS_CROPPED_BOTTOM_PAD * scale));
  const raw = Math.ceil(contentTopY + contentHeight + bottomPad);
  const clamped = Math.min(maxHeight, Math.max(contentTopY + 120, raw));
  // Keep even pixel height for clean messenger compression
  return clamped % 2 === 0 ? clamped : Math.min(maxHeight, clamped + 1);
}


