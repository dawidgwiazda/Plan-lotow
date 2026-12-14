import {
  CANVAS_CONTENT_W,
  CANVAS_EMPTY_STATE_HEIGHT,
  CANVAS_FONT_STACK,
  CANVAS_HEADER_Y,
  CANVAS_HEIGHT,
  CANVAS_MARGIN_X,
  CANVAS_MAX_LONG_HEIGHT,
  CANVAS_ROMAN_FONT_STACK,
  CANVAS_WIDTH,
  computeAutoFitLayout,
  computeCanvasHeaderLayout,
  computeFittedCanvasHeight,
  computeLongScrollLayout,
  measureStyledRouteLine,
  type AvionicsLayoutBlock,
  type CardLayoutBlock,
  type MaintenanceLayoutBlock,
} from './canvasLayout';
import { hasAnyVisibleAvionics } from './avionics';
import {
  FLIGHT_DIRECTION_STYLES,
  LANDING_ARROW_POLYGON,
  TAKEOFF_ARROW_POLYGON,
  type FlightDirection,
} from './flightDirection';
import {
  getHighlightVisuals,
  resolveFieldHighlightColor,
  type HighlightVisuals,
} from './highlightColors';
import { hasAnyVisibleMaintenance } from './maintenance';
import { ROUTE_COUNTRY_HIGHLIGHT_COLOR } from './routeCountries';
import { cleanBackupSp, computeScheduleSubtitle } from './schedule';
import { CRESCENT_MOON_PATH } from '../components/CrescentMoonIcon';
import { HEART_SVG_PATH } from '../components/HeartIcon';
import type { PngFormatMode, ScheduleState } from './types';

let dotTileCanvas: HTMLCanvasElement | null = null;
let cachedAirplanePath: Path2D | null = null;
let cachedPilotWingsPath: Path2D | null = null;
let cachedCrescentMoonPath: Path2D | null = null;
let cachedHeartPath: Path2D | null = null;
const AIRPLANE_SVG_PATH =
  'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z';
const PILOT_WINGS_SVG_PATH =
  'M1 9.5 L8.8 10.5 C9.3 9.2 10.5 8.5 12 8.5 C13.5 8.5 14.7 9.2 15.2 10.5 L23 9.5 L21.4 12 L15.4 12.6 L20 14.2 L18.4 15.8 L14.5 14.8 C13.9 15.6 13 16 12 16 C11 16 10.1 15.6 9.5 14.8 L5.6 15.8 L4 14.2 L8.6 12.6 L2.6 12 Z';

function getDotGridTileCanvas(): HTMLCanvasElement {
  if (dotTileCanvas) return dotTileCanvas;
  const tile = document.createElement('canvas');
  tile.width = 24;
  tile.height = 24;
  const tctx = tile.getContext('2d');
  if (tctx) {
    tctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
    tctx.beginPath();
    tctx.arc(12, 12, 1.15, 0, Math.PI * 2);
    tctx.fill();
  }
  dotTileCanvas = tile;
  return tile;
}

function drawCanvasBackground(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#09111C');
  grad.addColorStop(0.5, '#111C2D');
  grad.addColorStop(1, '#0B1320');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(180, 120, 10, 180, 120, 620);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.085)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, Math.min(H, 900));

  // Lightweight 24x24 repeating dot pattern — zero extra memory even on 10,000px+ long-scroll PNGs
  const pattern = ctx.createPattern(getDotGridTileCanvas(), 'repeat');
  if (pattern) {
    ctx.save();
    ctx.translate(12, 12);
    ctx.fillStyle = pattern;
    ctx.fillRect(-12, -12, W + 12, H + 12);
    ctx.restore();
  }
}

export interface RenderCanvasOptions {
  swapHeaderOrder?: boolean;
  pngFormatMode?: PngFormatMode;
  showAvionicsMaintenance?: boolean;
  colorAircraftNumbers?: boolean;
}

export function renderScheduleCanvas(
  canvas: HTMLCanvasElement,
  appState: ScheduleState,
  options: RenderCanvasOptions = {}
): { scalePercent: number; totalHeight: number; width: number; height: number } {
  const swapHeaderOrder = Boolean(options.swapHeaderOrder);
  const showAvionicsMaintenance = Boolean(options.showAvionicsMaintenance);
  const multiColorEnabled = showAvionicsMaintenance && Boolean(options.colorAircraftNumbers);
  const pngFormatMode: PngFormatMode = options.pngFormatMode === 'longScroll' ? 'longScroll' : 'fit9x16';
  const maxCanvasHeight = pngFormatMode === 'longScroll' ? CANVAS_MAX_LONG_HEIGHT : CANVAS_HEIGHT;
  const W = CANVAS_WIDTH;
  if (canvas.width !== W) canvas.width = W;
  // Ensure non-zero height before measuring text
  if (canvas.height === 0) canvas.height = CANVAS_EMPTY_STATE_HEIGHT;

  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) return { scalePercent: 100, totalHeight: 0, width: W, height: canvas.height };

  const marginX = CANVAS_MARGIN_X;
  const contentW = CANVAS_CONTENT_W;
  const headerY = CANVAS_HEADER_Y;

  const showDayDividers = appState.days.length > 1 || appState.showSingleDayHeader;
  const totalFlights = appState.days.reduce((sum, d) => sum + d.flights.length, 0);
  const hasVisibleMaintenance = hasAnyVisibleMaintenance(appState.days);
  const hasVisibleAvionics = showAvionicsMaintenance && hasAnyVisibleAvionics(appState.days);
  const hasVisibleStatuses = (appState.statuses || []).some((s) => String(s ?? '').trim().length > 0);
  const isEmpty =
    totalFlights === 0 && !hasVisibleMaintenance && !hasVisibleAvionics && !hasVisibleStatuses;

  const headerDateText = computeScheduleSubtitle(appState.days);
  const headerLayout = computeCanvasHeaderLayout(measureCtx, headerDateText, contentW);

  let scale = 1.0;
  let layoutBlocks: ReturnType<typeof computeAutoFitLayout>['layout']['blocks'] = [];
  let totalHeight = 0;
  let targetHeight = computeFittedCanvasHeight(0, 1.0, headerLayout.contentTopY, maxCanvasHeight);

  if (!isEmpty) {
    const layoutOptions = { showAvionicsMaintenance, multiColorEnabled };
    const fitted =
      pngFormatMode === 'longScroll'
        ? computeLongScrollLayout(
            measureCtx,
            appState,
            contentW,
            headerLayout.contentTopY,
            showDayDividers,
            layoutOptions
          )
        : computeAutoFitLayout(
            measureCtx,
            appState,
            contentW,
            headerLayout.availableH,
            showDayDividers,
            layoutOptions
          );
    scale = fitted.scale;
    layoutBlocks = fitted.layout.blocks;
    totalHeight = fitted.layout.totalHeight;
    targetHeight = computeFittedCanvasHeight(
      totalHeight,
      scale,
      headerLayout.contentTopY,
      maxCanvasHeight
    );
  }

  // Resize canvas height tightly to content BEFORE painting (setting height clears the buffer)
  if (canvas.height !== targetHeight) {
    canvas.height = targetHeight;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return { scalePercent: 100, totalHeight, width: W, height: targetHeight };

  drawCanvasBackground(ctx, W, targetHeight);
  ctx.textAlign = 'left';

  // Top Header — Date directly in place of the removed "HARMONOGRAM LOTÓW" headline
  const isSingleLineHeader = headerLayout.lines.length === 1;
  const iconTopY = isSingleLineHeader
    ? headerY + 4
    : headerY + Math.max(0, Math.round((headerLayout.lineHeight - 62) * 0.4));
  drawAirplaneVector(ctx, marginX, iconTopY, 62, '#38BDF8');

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${headerLayout.fontSize}px ${CANVAS_FONT_STACK}`;
  if (isSingleLineHeader) {
    ctx.textBaseline = 'middle';
    ctx.fillText(headerLayout.lines[0], marginX + 82, iconTopY + 32, contentW - 148);
    ctx.textBaseline = 'top';
  } else {
    ctx.textBaseline = 'top';
    headerLayout.lines.forEach((line, idx) => {
      const maxLineW = idx === 0 ? contentW - 148 : contentW - 82;
      ctx.fillText(line, marginX + 82, headerY + idx * headerLayout.lineHeight + 2, maxLineW);
    });
  }

  drawInfoCircleVector(
    ctx,
    W - marginX - 28,
    iconTopY + 31,
    25,
    '#64748B',
    3
  );

  if (isEmpty) {
    ctx.save();
    roundRectPath(ctx, marginX, headerLayout.contentTopY + 40, contentW, 240, 26);
    ctx.fillStyle = 'rgba(21, 34, 51, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `700 34px ${CANVAS_FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Brak dodanych lotów', W / 2, headerLayout.contentTopY + 135);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 26px ${CANVAS_FONT_STACK}`;
    ctx.fillText('Dodaj loty w zakładce „Loty” lub wczytaj plan z pliku', W / 2, headerLayout.contentTopY + 188);
    ctx.restore();
    return { scalePercent: 100, totalHeight: 0, width: W, height: targetHeight };
  }

  let cursorY = headerLayout.contentTopY;

  for (const block of layoutBlocks) {
    if (block.type === 'dayHeader') {
      cursorY += block.topGap;
      ctx.fillStyle = block.color;
      ctx.font = `800 ${block.fontSize}px ${CANVAS_FONT_STACK}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const midY = cursorY + block.height * 0.48;
      const maxLabelW = contentW - 40;
      ctx.fillText(block.label, marginX, midY, maxLabelW);

      const measuredW = Math.min(ctx.measureText(block.label).width, maxLabelW);
      const lineX = marginX + measuredW + Math.max(12, Math.round(20 * scale));
      if (lineX < W - marginX - 10) {
        ctx.strokeStyle = block.color;
        ctx.lineWidth = Math.max(2, 3.5 * scale);
        ctx.beginPath();
        ctx.moveTo(lineX, midY);
        ctx.lineTo(W - marginX, midY);
        ctx.stroke();
      }
      cursorY += block.height + block.bottomGap;
      continue;
    }

    if (block.type === 'card') {
      drawFlightCard(
        ctx,
        block,
        marginX,
        cursorY,
        contentW,
        scale,
        swapHeaderOrder,
        multiColorEnabled
      );
      cursorY += block.height + block.gapAfter;
      continue;
    }

    if (block.type === 'maintenance') {
      cursorY += block.topGap;
      drawMaintenanceSection(ctx, block, marginX, cursorY, scale);
      cursorY += block.height;
      continue;
    }

    if (block.type === 'avionics') {
      cursorY += block.topGap;
      drawAvionicsSection(ctx, block, marginX, cursorY, scale, multiColorEnabled);
      cursorY += block.height;
      continue;
    }

    if (block.type === 'statuses') {
      cursorY += block.topGap;
      ctx.fillStyle = '#7DD3FC';
      ctx.font = `800 ${block.headerFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText('STATUSY SP / INFORMACJE', marginX, cursorY);
      cursorY += block.headerHeight;

      const r = block.iconRadius;
      const textOffsetX = block.textOffsetX;

      block.items.forEach((item, idx) => {
        drawInfoCircleVector(
          ctx,
          marginX + r + 2,
          cursorY + Math.round(block.itemFontSize * 0.54),
          r,
          '#7DD3FC',
          Math.max(2.0, 2.7 * scale)
        );
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `600 ${block.itemFontSize}px ${CANVAS_FONT_STACK}`;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';

        item.lines.forEach((line, lIdx) => {
          ctx.fillText(line, marginX + textOffsetX, cursorY + lIdx * block.itemLineH);
        });
        cursorY += item.lines.length * block.itemLineH + (idx < block.items.length - 1 ? block.itemGap : 0);
      });
    }
  }

  return {
    scalePercent: Math.round(scale * 100),
    totalHeight,
    width: W,
    height: targetHeight,
  };
}

function drawFlightCard(
  ctx: CanvasRenderingContext2D,
  b: CardLayoutBlock,
  x: number,
  y: number,
  w: number,
  scale: number,
  swapHeaderOrder: boolean,
  multiColorEnabled: boolean
): void {
  const f = b.flight;
  const cardVis = getHighlightVisuals(resolveFieldHighlightColor(f, 'card', multiColorEnabled));
  const accent = cardVis ? cardVis.bar : b.dayColor;

  ctx.save();
  roundRectPath(ctx, x, y, w, b.height, Math.max(10, Math.round(22 * scale)));
  ctx.fillStyle = 'rgba(21, 34, 51, 0.94)';
  ctx.fill();
  ctx.strokeStyle = cardVis ? cardVis.cardBorder : 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = cardVis ? Math.max(2, 2.8 * scale) : Math.max(1.4, 2 * scale);
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, b.stripeW, b.height);
  ctx.restore();

  const leftX = x + b.stripeW + b.padX;
  const rightEdgeX = x + w - b.padX;
  const h = b.header;
  const primarySpText = (f.sp || '').trim() || '---';
  const cleanRes = cleanBackupSp(f.reserveSp);
  const reserveSpText = cleanRes ? `Z ${cleanRes}` : '';
  const primarySpVis = getHighlightVisuals(resolveFieldHighlightColor(f, 'sp', multiColorEnabled));
  const reserveSpVis = reserveSpText
    ? getHighlightVisuals(resolveFieldHighlightColor(f, 'reserveSp', multiColorEnabled))
    : null;
  const unifiedSpVis =
    primarySpVis && (!reserveSpText || (reserveSpVis && reserveSpVis.hex === primarySpVis.hex))
      ? primarySpVis
      : null;
  const bothSplitSp = Boolean(
    primarySpVis && reserveSpVis && primarySpVis.hex !== reserveSpVis.hex && reserveSpText.length > 0
  );
  const splitPrimaryOnlyHl = Boolean(primarySpVis && !reserveSpVis && reserveSpText.length > 0);
  const splitReserveOnlyHl = Boolean(!primarySpVis && reserveSpVis && reserveSpText.length > 0);
  const timeVis = getHighlightVisuals(resolveFieldHighlightColor(f, 'time', multiColorEnabled));

  const timeColor = timeVis ? timeVis.text : '#FFFFFF';
  const timeIconColor = timeVis ? timeVis.text : '#7DD3FC';

  const drawSpHighlightBox = (
    boxX: number,
    boxY: number,
    boxW: number,
    boxH: number,
    radius: number,
    vis: HighlightVisuals
  ) => {
    ctx.save();
    roundRectPath(ctx, boxX, boxY, boxW, boxH, radius);
    ctx.fillStyle = vis.spPillBg;
    ctx.fill();
    ctx.strokeStyle = vis.spPillBorder;
    ctx.lineWidth = Math.max(2, 2.8 * scale);
    ctx.stroke();
    ctx.restore();
  };

  const drawSpLineText = (
    line: string,
    startX: number,
    midY: number,
    vis: HighlightVisuals | null
  ) => {
    if (vis) {
      ctx.save();
      ctx.strokeStyle = 'rgba(8, 14, 24, 0.78)';
      ctx.lineWidth = Math.max(1.8, 2.8 * scale);
      ctx.lineJoin = 'round';
      ctx.strokeText(line, startX, midY);
      ctx.restore();
    }
    ctx.fillStyle = vis ? vis.spText : '#FFFFFF';
    ctx.fillText(line, startX, midY);
  };

  const getSpIconColor = (vis: HighlightVisuals | null) => (vis ? vis.spText : '#7DD3FC');

  ctx.textAlign = 'left';

  const drawTrailingDirection = (dirX: number, centerY: number) => {
    if (h.dirIconSize <= 0) return;
    if (h.timeMode === 'startOnly') {
      drawFlightDirectionVector(
        ctx,
        dirX,
        centerY - h.dirIconSize * 0.5,
        h.dirIconSize,
        'takeoff',
        timeVis ? timeIconColor : undefined
      );
    } else if (h.timeMode === 'endOnly') {
      drawFlightDirectionVector(
        ctx,
        dirX,
        centerY - h.dirIconSize * 0.5,
        h.dirIconSize,
        'landing',
        timeVis ? timeIconColor : undefined
      );
    }
  };

  if (!h.stacked) {
    const topMidY = y + b.padTop + h.headerHeight * 0.5;
    ctx.textBaseline = 'middle';

    const drawSpInline = (anchorX: number, align: 'left' | 'right') => {
      ctx.font = `800 ${h.spFontSize}px ${CANVAS_FONT_STACK}`;
      const pillRadius = Math.max(5, Math.round(12 * scale));
      const pillY = topMidY - h.spFontSize * 0.65;
      const pillH = h.spFontSize * 1.3;
      const splitGap = Math.max(4, Math.round(7 * scale));

      if (bothSplitSp && primarySpVis && reserveSpVis) {
        const primaryTextW = ctx.measureText(primarySpText).width;
        const primaryBoxW = h.planeSize + h.planeGap + primaryTextW + h.spPadX * 2;
        const sepText = ' / ';
        const sepW = ctx.measureText(sepText).width;
        const resW = ctx.measureText(reserveSpText).width;
        const resBoxW = resW + h.spPadX * 2;
        const totalW = primaryBoxW + splitGap + sepW + splitGap + resBoxW;
        const boxLeftX = align === 'left' ? anchorX : anchorX - totalW;

        drawSpHighlightBox(boxLeftX, pillY, primaryBoxW, pillH, pillRadius, primarySpVis);
        const contentX = boxLeftX + h.spPadX;
        drawAirplaneVector(
          ctx,
          contentX,
          topMidY - h.planeSize * 0.5,
          h.planeSize,
          getSpIconColor(primarySpVis)
        );
        drawSpLineText(primarySpText, contentX + h.planeSize + h.planeGap, topMidY, primarySpVis);

        const sepX = boxLeftX + primaryBoxW + splitGap;
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(sepText, sepX, topMidY);

        const resBoxX = sepX + sepW + splitGap;
        drawSpHighlightBox(resBoxX, pillY, resBoxW, pillH, pillRadius, reserveSpVis);
        drawSpLineText(reserveSpText, resBoxX + h.spPadX, topMidY, reserveSpVis);
        return;
      }

      if (splitPrimaryOnlyHl && primarySpVis) {
        const primaryTextW = ctx.measureText(primarySpText).width;
        const primaryContentW = h.planeSize + h.planeGap + primaryTextW;
        const primaryBoxW = primaryContentW + h.spPadX * 2;
        const sepText = ' / ';
        const sepW = ctx.measureText(sepText).width;
        const resW = ctx.measureText(reserveSpText).width;
        const totalW = primaryBoxW + splitGap + sepW + resW;
        const boxLeftX = align === 'left' ? anchorX : anchorX - totalW;

        drawSpHighlightBox(boxLeftX, pillY, primaryBoxW, pillH, pillRadius, primarySpVis);
        const contentX = boxLeftX + h.spPadX;
        drawAirplaneVector(
          ctx,
          contentX,
          topMidY - h.planeSize * 0.5,
          h.planeSize,
          getSpIconColor(primarySpVis)
        );
        drawSpLineText(primarySpText, contentX + h.planeSize + h.planeGap, topMidY, primarySpVis);

        const sepX = boxLeftX + primaryBoxW + splitGap;
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(sepText, sepX, topMidY);
        drawSpLineText(reserveSpText, sepX + sepW, topMidY, null);
        return;
      }

      if (splitReserveOnlyHl && reserveSpVis) {
        const primaryTextW = ctx.measureText(primarySpText).width;
        const sepText = ' / ';
        const sepW = ctx.measureText(sepText).width;
        const resW = ctx.measureText(reserveSpText).width;
        const resBoxW = resW + h.spPadX * 2;
        const prefixW = h.planeSize + h.planeGap + primaryTextW + sepW;
        const totalW = prefixW + splitGap + resBoxW;
        const startX = align === 'left' ? anchorX : anchorX - totalW;

        drawAirplaneVector(
          ctx,
          startX,
          topMidY - h.planeSize * 0.5,
          h.planeSize,
          getSpIconColor(null)
        );
        const primaryDrawX = startX + h.planeSize + h.planeGap;
        drawSpLineText(primarySpText, primaryDrawX, topMidY, null);

        const sepX = primaryDrawX + primaryTextW;
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(sepText, sepX, topMidY);

        const resBoxX = sepX + sepW + splitGap;
        drawSpHighlightBox(resBoxX, pillY, resBoxW, pillH, pillRadius, reserveSpVis);
        drawSpLineText(reserveSpText, resBoxX + h.spPadX, topMidY, reserveSpVis);
        return;
      }

      const spTextW = ctx.measureText(h.spFullText).width;
      const rawSpW = h.planeSize + h.planeGap + spTextW;
      const startX =
        align === 'left'
          ? anchorX + (unifiedSpVis ? h.spPadX : 0)
          : anchorX - rawSpW - (unifiedSpVis ? h.spPadX : 0);

      if (unifiedSpVis) {
        drawSpHighlightBox(
          startX - h.spPadX,
          pillY,
          rawSpW + h.spPadX * 2,
          pillH,
          pillRadius,
          unifiedSpVis
        );
      }

      drawAirplaneVector(
        ctx,
        startX,
        topMidY - h.planeSize * 0.5,
        h.planeSize,
        getSpIconColor(unifiedSpVis)
      );
      drawSpLineText(h.spFullText, startX + h.planeSize + h.planeGap, topMidY, unifiedSpVis);
    };

    const drawTimeInline = (anchorX: number, align: 'left' | 'right') => {
      ctx.font = `800 ${h.timeFontSize}px ${CANVAS_FONT_STACK}`;
      const timeTextW = ctx.measureText(h.timeStr).width;
      const trailingW = h.dirIconSize > 0 ? h.dirIconGap + h.dirIconSize : 0;
      const rawTimeW = h.isDash ? timeTextW : h.clockR * 2 + h.clockGap + timeTextW + trailingW;
      const startX =
        align === 'left'
          ? anchorX + (timeVis ? h.timePadX : 0)
          : anchorX - rawTimeW - (timeVis ? h.timePadX : 0);

      if (timeVis) {
        ctx.save();
        roundRectPath(
          ctx,
          startX - h.timePadX,
          topMidY - h.timeFontSize * 0.65,
          rawTimeW + h.timePadX * 2,
          h.timeFontSize * 1.3,
          Math.max(5, Math.round(12 * scale))
        );
        ctx.fillStyle = timeVis.pillBg;
        ctx.fill();
        ctx.strokeStyle = timeVis.pillBorder;
        ctx.lineWidth = Math.max(1.2, 1.6 * scale);
        ctx.stroke();
        ctx.restore();
      }

      if (!h.isDash) {
        drawClockVector(ctx, startX + h.clockR, topMidY, h.clockR, timeIconColor);
        const textXPos = startX + h.clockR * 2 + h.clockGap;
        ctx.fillStyle = timeColor;
        ctx.fillText(h.timeStr, textXPos, topMidY);
        if (h.dirIconSize > 0) {
          drawTrailingDirection(textXPos + timeTextW + h.dirIconGap, topMidY);
        }
      } else {
        ctx.fillStyle = timeColor;
        ctx.fillText(h.timeStr, startX, topMidY);
      }
    };

    if (swapHeaderOrder) {
      drawTimeInline(leftX, 'left');
      drawSpInline(rightEdgeX, 'right');
    } else {
      drawSpInline(leftX, 'left');
      drawTimeInline(rightEdgeX, 'right');
    }
  } else {
    // Stacked 2-line header for extreme SP + long time combinations (guaranteed zero overlap)
    const spSingleLineH = h.line1H / Math.max(1, h.spLines.length);
    const timeSingleLineH = h.line2H / Math.max(1, h.timeLines.length);
    const spStartY = swapHeaderOrder ? y + b.padTop + h.line2H + h.stackGap : y + b.padTop;
    const timeStartY = swapHeaderOrder ? y + b.padTop : y + b.padTop + h.line1H + h.stackGap;

    ctx.textBaseline = 'middle';

    // SP stacked block (supports independent primary/reserve highlighting across wrapped lines)
    ctx.font = `800 ${h.spFontSize}px ${CANVAS_FONT_STACK}`;
    const spBaseX = leftX + (primarySpVis ? h.spPadX : 0);
    const stackedPillRadius = Math.max(5, Math.round(10 * scale));
    const stackedSplitGap = Math.max(4, Math.round(6 * scale));
    let passedSlash = false;

    h.spLines.forEach((line, idx) => {
      const midY = spStartY + idx * spSingleLineH + spSingleLineH * 0.5;
      const pillY = midY - h.spFontSize * 0.6;
      const pillH = h.spFontSize * 1.2;
      const showPlane = idx === 0;
      const textDrawX = spBaseX + h.planeSize + h.planeGap;

      const slashIdx = !passedSlash && reserveSpText ? line.indexOf('/') : -1;

      if (slashIdx !== -1 && (bothSplitSp || splitPrimaryOnlyHl || splitReserveOnlyHl)) {
        const beforeSlash = line.slice(0, slashIdx).trimEnd();
        const afterSlash = line.slice(slashIdx + 1).trimStart();
        const sepText = beforeSlash ? ' / ' : '/ ';
        passedSlash = true;

        let cursorX = showPlane ? spBaseX : textDrawX;
        if (primarySpVis && beforeSlash) {
          const beforeW = ctx.measureText(beforeSlash).width;
          const partW = (showPlane ? h.planeSize + h.planeGap : 0) + beforeW;
          drawSpHighlightBox(
            cursorX - h.spPadX,
            pillY,
            partW + h.spPadX * 2,
            pillH,
            stackedPillRadius,
            primarySpVis
          );
          if (showPlane) {
            drawAirplaneVector(
              ctx,
              cursorX,
              midY - h.planeSize * 0.5,
              h.planeSize,
              getSpIconColor(primarySpVis)
            );
            cursorX += h.planeSize + h.planeGap;
          }
          drawSpLineText(beforeSlash, cursorX, midY, primarySpVis);
          cursorX += beforeW + h.spPadX + stackedSplitGap;
        } else {
          if (showPlane) {
            drawAirplaneVector(
              ctx,
              cursorX,
              midY - h.planeSize * 0.5,
              h.planeSize,
              getSpIconColor(null)
            );
            cursorX += h.planeSize + h.planeGap;
          }
          if (beforeSlash) {
            drawSpLineText(beforeSlash, cursorX, midY, null);
            cursorX += ctx.measureText(beforeSlash).width;
          }
        }

        ctx.fillStyle = '#94A3B8';
        ctx.fillText(sepText, cursorX, midY);
        cursorX += ctx.measureText(sepText).width;

        if (afterSlash) {
          if (reserveSpVis) {
            const afterW = ctx.measureText(afterSlash).width;
            const boxX = cursorX + stackedSplitGap;
            drawSpHighlightBox(
              boxX,
              pillY,
              afterW + h.spPadX * 2,
              pillH,
              stackedPillRadius,
              reserveSpVis
            );
            drawSpLineText(afterSlash, boxX + h.spPadX, midY, reserveSpVis);
          } else {
            drawSpLineText(afterSlash, cursorX, midY, null);
          }
        }
        return;
      }

      const lineIsReserve = passedSlash;
      const lineVis = unifiedSpVis || (lineIsReserve ? reserveSpVis : primarySpVis);
      const lw = ctx.measureText(line).width;
      const rowW = showPlane ? h.planeSize + h.planeGap + lw : lw;
      const pillX = showPlane ? spBaseX - h.spPadX : textDrawX - h.spPadX;

      if (lineVis) {
        drawSpHighlightBox(pillX, pillY, rowW + h.spPadX * 2, pillH, stackedPillRadius, lineVis);
      }
      if (showPlane) {
        drawAirplaneVector(
          ctx,
          spBaseX,
          midY - h.planeSize * 0.5,
          h.planeSize,
          getSpIconColor(lineVis)
        );
      }
      drawSpLineText(line, textDrawX, midY, lineVis);
    });

    // Time stacked block
    ctx.font = `800 ${h.timeFontSize}px ${CANVAS_FONT_STACK}`;
    const timeBaseX = leftX + (timeVis ? h.timePadX : 0);
    h.timeLines.forEach((line, idx) => {
      const midY = timeStartY + idx * timeSingleLineH + timeSingleLineH * 0.5;
      const lw = ctx.measureText(line).width;
      const showClock = idx === 0 && !h.isDash;
      const showTrailingDir = idx === h.timeLines.length - 1 && h.dirIconSize > 0;
      const trailingW = showTrailingDir ? h.dirIconGap + h.dirIconSize : 0;
      const rowW = (showClock ? h.clockR * 2 + h.clockGap : 0) + lw + trailingW;
      const textDrawX = showClock ? timeBaseX + h.clockR * 2 + h.clockGap : timeBaseX;

      if (timeVis) {
        ctx.save();
        roundRectPath(
          ctx,
          timeBaseX - h.timePadX,
          midY - h.timeFontSize * 0.6,
          rowW + h.timePadX * 2,
          h.timeFontSize * 1.2,
          Math.max(5, Math.round(10 * scale))
        );
        ctx.fillStyle = timeVis.pillBg;
        ctx.fill();
        ctx.strokeStyle = timeVis.pillBorder;
        ctx.lineWidth = Math.max(1.2, 1.5 * scale);
        ctx.stroke();
        ctx.restore();
      }
      if (showClock) {
        drawClockVector(ctx, timeBaseX + h.clockR, midY, h.clockR, timeIconColor);
      }
      ctx.fillStyle = timeColor;
      ctx.fillText(line, textDrawX, midY);
      if (showTrailingDir) {
        drawTrailingDirection(textDrawX + lw + h.dirIconGap, midY);
      }
    });
  }

  // Horizontal divider under header
  const divY = y + b.padTop + h.headerHeight + b.dividerGap;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftX, divY);
  ctx.lineTo(rightEdgeX, divY);
  ctx.stroke();

  const textX = x + b.textStartX;
  const firstLineBoxH = Math.max(b.badgeH, b.lineH);
  const badgeTopOffset = Math.max(0, Math.round((firstLineBoxH - b.badgeH) * 0.5));
  const textTopOffset = Math.max(0, Math.round((firstLineBoxH - b.bodyFontSize) * 0.46));
  const hlPadX = Math.max(4, Math.round(8 * scale));
  const hlPadY = Math.max(2, Math.round(4 * scale));
  const hlRadius = Math.max(4, Math.round(8 * scale));

  // ROW 1: TRASA (strictly route only)
  const routeTopY = divY + b.dividerGap;
  const routeVis = getHighlightVisuals(resolveFieldHighlightColor(f, 'route', multiColorEnabled));
  drawLabeledBadge(
    ctx,
    leftX,
    routeTopY + badgeTopOffset,
    b.badgeW,
    b.badgeH,
    'TRASA',
    'route',
    routeVis,
    scale
  );
  ctx.textBaseline = 'top';
  const routeBaseFont = `${routeVis ? '700' : '600'} ${b.bodyFontSize}px ${CANVAS_FONT_STACK}`;
  const routeCountryFont = `800 ${b.bodyFontSize}px ${CANVAS_FONT_STACK}`;
  const routeDefaultColor = routeVis ? routeVis.text : '#F1F5F9';

  b.wrappedRouteStyledLines.forEach((segments, lIdx) => {
    const ly = routeTopY + textTopOffset + lIdx * b.lineH;
    if (routeVis) {
      const totalLineW = measureStyledRouteLine(ctx, segments, routeBaseFont, routeCountryFont);
      roundRectPath(
        ctx,
        textX - hlPadX,
        ly - hlPadY,
        totalLineW + hlPadX * 2,
        b.bodyFontSize + hlPadY * 2 + 2,
        hlRadius
      );
      ctx.fillStyle = routeVis.pillBg;
      ctx.fill();
    }
    let cursorX = textX;
    for (const seg of segments) {
      ctx.font = seg.isCountry ? routeCountryFont : routeBaseFont;
      ctx.fillStyle = seg.isCountry ? ROUTE_COUNTRY_HIGHLIGHT_COLOR : routeDefaultColor;
      ctx.fillText(seg.text, cursorX, ly);
      cursorX += ctx.measureText(seg.text).width;
    }
  });

  // Separator between TRASA & ZAŁOGA
  const sep1Y = routeTopY + b.routeBlockH + Math.round(b.rowGap * 0.5);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftX, sep1Y);
  ctx.lineTo(rightEdgeX, sep1Y);
  ctx.stroke();

  // ROW 2: ZAŁOGA (bold weight for crisp mobile readability)
  const crewTopY = routeTopY + b.routeBlockH + b.rowGap;
  const crewVis = getHighlightVisuals(resolveFieldHighlightColor(f, 'crew', multiColorEnabled));
  drawLabeledBadge(
    ctx,
    leftX,
    crewTopY + badgeTopOffset,
    b.badgeW,
    b.badgeH,
    'ZAŁOGA',
    'crew',
    crewVis,
    scale
  );
  ctx.textBaseline = 'top';
  ctx.font = `700 ${b.bodyFontSize}px ${CANVAS_FONT_STACK}`;
  b.wrappedCrewLines.forEach((line, lIdx) => {
    const ly = crewTopY + textTopOffset + lIdx * b.lineH;
    if (crewVis) {
      roundRectPath(
        ctx,
        textX - hlPadX,
        ly - hlPadY,
        ctx.measureText(line).width + hlPadX * 2,
        b.bodyFontSize + hlPadY * 2 + 2,
        hlRadius
      );
      ctx.fillStyle = crewVis.pillBg;
      ctx.fill();
    }
    ctx.fillStyle = crewVis ? crewVis.text : '#FFFFFF';
    ctx.fillText(line, textX, ly);
  });

  // ROW 3 (OPTIONAL): INFO (1 or multiple separately-colored sections)
  const prevRowBottomY = crewTopY + b.crewBlockH;
  if (b.hasInfo && b.wrappedInfoSections.length > 0) {
    const sep2Y = prevRowBottomY + Math.round(b.rowGap * 0.5);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX, sep2Y);
    ctx.lineTo(rightEdgeX, sep2Y);
    ctx.stroke();

    const infoTopY = prevRowBottomY + b.rowGap;
    const singleInfoVis =
      b.wrappedInfoSections.length === 1
        ? getHighlightVisuals(b.wrappedInfoSections[0].color)
        : null;
    const infoFirstBoxH = Math.max(b.infoBadgeH, b.infoLineH);
    const infoBadgeOffset = Math.max(0, Math.round((infoFirstBoxH - b.infoBadgeH) * 0.5));
    const infoTextOffset = Math.max(0, Math.round((infoFirstBoxH - b.infoFontSize) * 0.46));

    drawLabeledBadge(
      ctx,
      leftX,
      infoTopY + infoBadgeOffset,
      b.badgeW,
      b.infoBadgeH,
      'INFO',
      'info',
      singleInfoVis,
      scale
    );

    ctx.textBaseline = 'top';
    let secCursorY = infoTopY + infoTextOffset;
    b.wrappedInfoSections.forEach((sec, secIdx) => {
      const secVis = getHighlightVisuals(sec.color);
      ctx.font = `${secVis ? '700' : '600'} ${b.infoFontSize}px ${CANVAS_FONT_STACK}`;
      sec.lines.forEach((line, lIdx) => {
        const ly = secCursorY + lIdx * b.infoLineH;
        if (secVis) {
          roundRectPath(
            ctx,
            textX - hlPadX,
            ly - hlPadY,
            ctx.measureText(line).width + hlPadX * 2,
            b.infoFontSize + hlPadY * 2 + 2,
            hlRadius
          );
          ctx.fillStyle = secVis.pillBg;
          ctx.fill();
        }
        ctx.fillStyle = secVis ? secVis.text : '#F1F5F9';
        ctx.fillText(line, textX, ly);
      });
      secCursorY +=
        sec.lines.length * b.infoLineH +
        (secIdx < b.wrappedInfoSections.length - 1 ? b.infoSectionGap : 0);
    });
  }
}

function drawLabeledBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  iconType: 'route' | 'crew' | 'info',
  palette: HighlightVisuals | null,
  scale: number
): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, Math.max(5, Math.round(10 * scale)));
  ctx.fillStyle = palette
    ? palette.pillBg
    : iconType === 'info'
      ? 'rgba(56, 189, 248, 0.12)'
      : 'rgba(148, 163, 184, 0.14)';
  ctx.fill();
  ctx.strokeStyle = palette
    ? palette.pillBorder
    : iconType === 'info'
      ? 'rgba(56, 189, 248, 0.36)'
      : 'rgba(148, 163, 184, 0.34)';
  ctx.lineWidth = Math.max(1.1, 1.6 * scale);
  ctx.stroke();

  const fgColor = palette
    ? palette.text
    : iconType === 'info'
      ? '#BAE6FD'
      : '#E2E8F0';
  const iconSize = Math.max(10, Math.round(21 * scale));
  const padLeft = Math.max(5, Math.round(11 * scale));
  const iconGap = Math.max(4, Math.round(8 * scale));
  const iconY = y + Math.round((h - iconSize) * 0.5);

  if (iconType === 'route') {
    drawRoutePathVector(ctx, x + padLeft, iconY, iconSize, fgColor);
  } else if (iconType === 'crew') {
    drawPilotWingsVector(ctx, x + padLeft, iconY, iconSize, fgColor);
  } else {
    drawNoteVector(ctx, x + padLeft, iconY, iconSize, fgColor);
  }

  ctx.fillStyle = fgColor;
  ctx.font = `800 ${Math.max(9, Math.round(19 * scale))}px ${CANVAS_FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const maxLabelW = Math.max(20, w - padLeft * 2 - iconSize - iconGap);
  ctx.fillText(label, x + padLeft + iconSize + iconGap, y + h * 0.52, maxLabelW);
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawAirplaneVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x + size * 0.5, y + size * 0.5);
  ctx.rotate(Math.PI / 4);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.translate(-12, -12);
  ctx.fillStyle = color;
  if (!cachedAirplanePath) {
    cachedAirplanePath = new Path2D(AIRPLANE_SVG_PATH);
  }
  ctx.fill(cachedAirplanePath);
  ctx.restore();
}

function drawInfoCircleVector(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  lw: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `700 ${Math.round(r * 1.25)}px ${CANVAS_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('i', cx, cy + 1);
  ctx.restore();
}

function drawClockVector(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.6, r * 0.18);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.55);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + r * 0.45, cy + r * 0.25);
  ctx.stroke();
  ctx.restore();
}

function drawArrowPolygon(
  ctx: CanvasRenderingContext2D,
  polygon: ReadonlyArray<readonly [number, number]>
): void {
  if (polygon.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(polygon[0][0], polygon[0][1]);
  for (let i = 1; i < polygon.length; i++) {
    ctx.lineTo(polygon[i][0], polygon[i][1]);
  }
  ctx.closePath();
  ctx.fill();
}

function drawFlightDirectionVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  direction: FlightDirection,
  overrideColor?: string
): void {
  const palette = FLIGHT_DIRECTION_STYLES[direction];
  const polygon = direction === 'takeoff' ? TAKEOFF_ARROW_POLYGON : LANDING_ARROW_POLYGON;

  ctx.save();
  if (overrideColor) {
    // Inside a time highlight pill: draw a bold 45° solid arrow directly without double-boxing
    const s = size / 18;
    ctx.translate(x - 3 * s, y - 3 * s);
    ctx.scale(s, s);
    ctx.fillStyle = overrideColor;
    drawArrowPolygon(ctx, polygon);
  } else {
    const radius = Math.max(3, size * 0.26);
    roundRectPath(ctx, x, y, size, size, radius);
    ctx.fillStyle = palette.badgeBg;
    ctx.fill();
    ctx.strokeStyle = palette.badgeBorder;
    ctx.lineWidth = Math.max(1.3, size * 0.068);
    ctx.stroke();

    ctx.translate(x, y);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = palette.arrowColor;
    drawArrowPolygon(ctx, polygon);
  }
  ctx.restore();
}

function drawRoutePathVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.4, size * 0.11);
  ctx.lineCap = 'round';
  const r = size * 0.14;
  const sx = x + size * 0.22;
  const sy = y + size * 0.78;
  const ex = x + size * 0.78;
  const ey = y + size * 0.22;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ex, ey, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(sx + r, sy);
  ctx.bezierCurveTo(x + size * 0.65, sy, x + size * 0.35, ey, ex - r, ey);
  ctx.stroke();
  ctx.restore();
}

function drawPilotWingsVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  if (!cachedPilotWingsPath) {
    cachedPilotWingsPath = new Path2D(PILOT_WINGS_SVG_PATH);
  }
  ctx.fill(cachedPilotWingsPath);
  ctx.restore();
}

function drawNoteVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.4, size * 0.1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const s = size / 24;
  ctx.translate(x, y);
  ctx.scale(s, s);
  // Document outline with folded corner
  ctx.beginPath();
  ctx.moveTo(6, 3);
  ctx.lineTo(14.5, 3);
  ctx.lineTo(19, 7.5);
  ctx.lineTo(19, 21);
  ctx.lineTo(6, 21);
  ctx.closePath();
  ctx.stroke();
  // Text lines
  ctx.beginPath();
  ctx.moveTo(9, 11);
  ctx.lineTo(16, 11);
  ctx.moveTo(9, 15);
  ctx.lineTo(16, 15);
  ctx.moveTo(9, 18.5);
  ctx.lineTo(13.5, 18.5);
  ctx.stroke();
  ctx.restore();
}

function drawMaintenanceSection(
  ctx: CanvasRenderingContext2D,
  b: MaintenanceLayoutBlock,
  x: number,
  y: number,
  scale: number
): void {
  // Borderless bold uppercase header — exact visual match with STATUSY SP / INFORMACJE
  ctx.fillStyle = '#7DD3FC';
  ctx.font = `800 ${b.headerFontSize}px ${CANVAS_FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(b.title || 'OBSŁUGI', x, y);

  let rowY = y + b.headerHeight;
  const textX = x + b.textOffsetX;
  const iconSize = b.iconRadius * 2;
  const hlPadX = Math.max(5, Math.round(10 * scale));
  const hlPadY = Math.max(2, Math.round(4 * scale));
  const hlRadius = Math.max(4, Math.round(8 * scale));

  b.sections.forEach((sec, sIdx) => {
    if (sIdx > 0) {
      rowY += b.sectionGap;
    }

    if (sec.dayLabel) {
      ctx.fillStyle = sec.dayColor;
      ctx.font = `800 ${b.dayLabelFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(sec.dayLabel, x, rowY);
      rowY += b.dayLabelHeight + b.dayLabelGap;
    }

    sec.rows.forEach((row, rIdx) => {
      const palette = getHighlightVisuals(row.highlightColor);
      const iconCenterY = rowY + Math.round(b.rowFontSize * 0.54);
      drawMaintenanceGearVector(
        ctx,
        x + 2,
        iconCenterY - b.iconRadius,
        iconSize,
        palette ? palette.text : '#7DD3FC'
      );

      ctx.font = `${palette ? '700' : '600'} ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      row.lines.forEach((line, lIdx) => {
        const ly = rowY + lIdx * b.rowLineH;

        if (palette) {
          const lineW = ctx.measureText(line).width;
          roundRectPath(
            ctx,
            textX - hlPadX,
            ly - hlPadY,
            lineW + hlPadX * 2,
            b.rowFontSize + hlPadY * 2 + 2,
            hlRadius
          );
          ctx.fillStyle = palette.pillBg;
          ctx.fill();
          ctx.fillStyle = palette.text;
          ctx.fillText(line, textX, ly);
          return;
        }

        // First line of a flight row: accent SP prefix ("027 – ") in matching sky-300
        if (row.kind === 'flight' && lIdx === 0 && row.spPrefix) {
          const prefixToken = `${row.spPrefix} – `;
          if (line.startsWith(prefixToken)) {
            const rest = line.slice(prefixToken.length);
            ctx.font = `700 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
            ctx.fillStyle = '#7DD3FC';
            ctx.fillText(prefixToken, textX, ly);
            const prefixW = ctx.measureText(prefixToken).width;
            ctx.font = `600 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText(rest, textX + prefixW, ly);
            return;
          }
        }

        // Note row with label prefix like "2 zmiana:" on any line of a multi-line note
        if (row.kind === 'note') {
          const colonIdx = line.indexOf(':');
          if (colonIdx > 0 && colonIdx <= 24) {
            const labelPart = line.slice(0, colonIdx + 1);
            const restPart = line.slice(colonIdx + 1);
            ctx.font = `700 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
            ctx.fillStyle = '#7DD3FC';
            ctx.fillText(labelPart, textX, ly);
            if (restPart) {
              const labelW = ctx.measureText(labelPart).width;
              ctx.font = `600 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
              ctx.fillStyle = '#F8FAFC';
              ctx.fillText(restPart, textX + labelW, ly);
            }
            return;
          }
        }

        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(line, textX, ly);
      });

      rowY += row.lines.length * b.rowLineH + (rIdx < sec.rows.length - 1 ? b.rowGap : 0);
    });

    if (sec.shifts.length > 0) {
      if (sec.rows.length > 0) {
        rowY += b.rowGap;
      }

      sec.shifts.forEach((sh, shIdx) => {
        const badge = sh.badge;

        // Gear-sized crescent moon aligned directly in the left icon column (independent of aircraft)
        const moonCenterY = rowY + Math.round(b.rowFontSize * 0.54);
        drawCrescentMoonVector(
          ctx,
          x + 2,
          moonCenterY - b.iconRadius,
          badge.moonSize,
          '#7DD3FC'
        );

        // Bold serif Roman numeral (II, III, IV) aligned with aircraft text column
        ctx.font = `700 ${b.rowFontSize}px ${CANVAS_ROMAN_FONT_STACK}`;
        ctx.fillStyle = '#BAE6FD';
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillText(badge.roman, textX, rowY);

        let afterRomanX = textX + badge.romanW;

        // Crisp vertical hairline divider separating Roman numeral from clock time
        if (badge.hasTime) {
          const sepX = afterRomanX + badge.sepGapBefore + badge.sepW * 0.5;
          const sepH = Math.round(b.rowFontSize * 0.68);
          const sepTopY = moonCenterY - sepH * 0.5;
          ctx.save();
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
          ctx.lineWidth = badge.sepW;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sepX, sepTopY);
          ctx.lineTo(sepX, sepTopY + sepH);
          ctx.stroke();
          ctx.restore();
          afterRomanX += badge.sepGapBefore + badge.sepW + badge.sepGapAfter;
        }

        // Bold time + dash ("14:00 – ") or dash (" – ") in identical typography & color as aircraft SP number
        ctx.font = `700 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
        ctx.fillStyle = '#7DD3FC';
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillText(badge.prefixText, afterRomanX, rowY);

        // Surnames in crisp white matching PRE/POST text
        ctx.font = `600 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
        ctx.fillStyle = '#F8FAFC';
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';

        const namesFirstLineX = textX + badge.totalPrefixW;
        sh.lines.forEach((sLine, sLineIdx) => {
          const drawX = sLineIdx === 0 ? namesFirstLineX : textX;
          ctx.fillText(sLine, drawX, rowY + sLineIdx * b.rowLineH);
        });

        rowY += sh.lines.length * b.rowLineH + (shIdx < sec.shifts.length - 1 ? b.shiftRowGap : 0);
      });
    }

    if (sec.heartLines && sec.heartLines.length > 0) {
      if (sec.rows.length > 0 || sec.shifts.length > 0) {
        rowY += b.rowGap;
      }

      const heartCenterY = rowY + Math.round(b.rowFontSize * 0.54);
      drawHeartVector(ctx, x + 2, heartCenterY - b.iconRadius, iconSize, '#7DD3FC');

      ctx.font = `600 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.fillStyle = '#F8FAFC';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      sec.heartLines.forEach((hLine, hLineIdx) => {
        ctx.fillText(hLine, textX, rowY + hLineIdx * b.rowLineH);
      });

      rowY += sec.heartLines.length * b.rowLineH;
    }
  });
}

function drawAvionicsSection(
  ctx: CanvasRenderingContext2D,
  b: AvionicsLayoutBlock,
  x: number,
  y: number,
  scale: number,
  multiColorEnabled: boolean
): void {
  ctx.fillStyle = '#7DD3FC';
  ctx.font = `800 ${b.headerFontSize}px ${CANVAS_FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('OBSŁUGI AWIONIKA', x, y);

  let rowY = y + b.headerHeight;
  const textX = x + b.textOffsetX;
  const iconSize = b.iconRadius * 2;
  const hlPadX = Math.max(5, Math.round(10 * scale));
  const hlPadY = Math.max(2, Math.round(4 * scale));
  const hlRadius = Math.max(4, Math.round(8 * scale));

  b.sections.forEach((sec, sIdx) => {
    if (sIdx > 0) {
      rowY += b.sectionGap;
    }

    if (sec.dayLabel) {
      ctx.fillStyle = sec.dayColor;
      ctx.font = `800 ${b.dayLabelFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(sec.dayLabel, x, rowY);
      rowY += b.dayLabelHeight + b.dayLabelGap;
    }

    // 1) Shifts (I, II, III...) — individually highlightable in multi-color mode
    sec.shifts.forEach((sh, shIdx) => {
      const shVis = multiColorEnabled ? getHighlightVisuals(sh.color) : null;
      const iconCenterY = rowY + Math.round(b.rowFontSize * 0.54);
      drawUserIconVector(
        ctx,
        x + 2,
        iconCenterY - b.iconRadius,
        iconSize,
        shVis ? shVis.hex : '#7DD3FC'
      );

      const namesFirstLineX = textX + sh.totalPrefixW;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      if (shVis) {
        sh.lines.forEach((sLine, lIdx) => {
          const ly = rowY + lIdx * b.rowLineH;
          ctx.font = `700 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
          const lineW =
            lIdx === 0
              ? sh.totalPrefixW + ctx.measureText(sLine).width
              : ctx.measureText(sLine).width;
          roundRectPath(
            ctx,
            textX - hlPadX,
            ly - hlPadY,
            lineW + hlPadX * 2,
            b.rowFontSize + hlPadY * 2 + 2,
            hlRadius
          );
          ctx.fillStyle = shVis.pillBg;
          ctx.fill();
        });
      }

      ctx.font = `700 ${b.rowFontSize}px ${CANVAS_ROMAN_FONT_STACK}`;
      ctx.fillStyle = shVis ? shVis.text : '#BAE6FD';
      ctx.fillText(sh.roman, textX, rowY);

      ctx.font = `700 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.fillStyle = shVis ? shVis.hex : '#7DD3FC';
      ctx.fillText(sh.prefixText, textX + sh.romanW, rowY);

      ctx.font = `${shVis ? '700' : '600'} ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.fillStyle = shVis ? shVis.text : '#F8FAFC';
      sh.lines.forEach((sLine, lIdx) => {
        const drawX = lIdx === 0 ? namesFirstLineX : textX;
        ctx.fillText(sLine, drawX, rowY + lIdx * b.rowLineH);
      });

      rowY += sh.lines.length * b.rowLineH + (shIdx < sec.shifts.length - 1 ? b.shiftRowGap : 0);
    });

    if (sec.rows.length > 0 && sec.shifts.length > 0) {
      rowY += b.rowGap;
    }

    // 2) Aircraft work rows — individually highlightable in multi-color mode
    sec.rows.forEach((row, rIdx) => {
      const rowVis = multiColorEnabled ? getHighlightVisuals(row.color) : null;
      const iconCenterY = rowY + Math.round(b.rowFontSize * 0.54);
      drawAirplaneVector(
        ctx,
        x + 2,
        iconCenterY - b.iconRadius,
        iconSize,
        rowVis ? rowVis.hex : '#7DD3FC'
      );

      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      row.lines.forEach((line, lIdx) => {
        const ly = rowY + lIdx * b.rowLineH;
        const prefixToken = `${row.spPrefix} – `;

        if (rowVis) {
          let lineW = 0;
          if (lIdx === 0 && line.startsWith(prefixToken)) {
            const rest = line.slice(prefixToken.length);
            ctx.font = `800 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
            const pW = ctx.measureText(prefixToken).width;
            ctx.font = `700 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
            lineW = pW + ctx.measureText(rest).width;
          } else {
            ctx.font = `${lIdx === 0 && line === row.spPrefix ? '800' : '700'} ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
            lineW = ctx.measureText(line).width;
          }
          roundRectPath(
            ctx,
            textX - hlPadX,
            ly - hlPadY,
            lineW + hlPadX * 2,
            b.rowFontSize + hlPadY * 2 + 2,
            hlRadius
          );
          ctx.fillStyle = rowVis.pillBg;
          ctx.fill();
        }

        if (lIdx === 0 && line.startsWith(prefixToken)) {
          const rest = line.slice(prefixToken.length);
          ctx.font = `800 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
          ctx.fillStyle = rowVis ? rowVis.hex : '#7DD3FC';
          ctx.fillText(prefixToken, textX, ly);
          const prefixW = ctx.measureText(prefixToken).width;
          ctx.font = `${rowVis ? '700' : '600'} ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
          ctx.fillStyle = rowVis ? rowVis.text : '#F8FAFC';
          ctx.fillText(rest, textX + prefixW, ly);
        } else if (lIdx === 0 && line === row.spPrefix) {
          ctx.font = `800 ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
          ctx.fillStyle = rowVis ? rowVis.hex : '#7DD3FC';
          ctx.fillText(line, textX, ly);
        } else {
          ctx.font = `${rowVis ? '700' : '600'} ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
          ctx.fillStyle = rowVis ? rowVis.text : '#F8FAFC';
          ctx.fillText(line, textX, ly);
        }
      });

      rowY += row.lines.length * b.rowLineH + (rIdx < sec.rows.length - 1 ? b.rowGap : 0);
    });

    if (sec.heartLines && sec.heartLines.length > 0) {
      if (sec.shifts.length > 0 || sec.rows.length > 0) {
        rowY += b.rowGap;
      }

      const heartVis = multiColorEnabled ? getHighlightVisuals(sec.heartColor) : null;
      const heartCenterY = rowY + Math.round(b.rowFontSize * 0.54);
      drawHeartVector(
        ctx,
        x + 2,
        heartCenterY - b.iconRadius,
        iconSize,
        heartVis ? heartVis.hex : '#7DD3FC'
      );

      ctx.font = `${heartVis ? '700' : '600'} ${b.rowFontSize}px ${CANVAS_FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      if (heartVis) {
        sec.heartLines.forEach((hLine, hLineIdx) => {
          const ly = rowY + hLineIdx * b.rowLineH;
          const lineW = ctx.measureText(hLine).width;
          roundRectPath(
            ctx,
            textX - hlPadX,
            ly - hlPadY,
            lineW + hlPadX * 2,
            b.rowFontSize + hlPadY * 2 + 2,
            hlRadius
          );
          ctx.fillStyle = heartVis.pillBg;
          ctx.fill();
        });
      }

      ctx.fillStyle = heartVis ? heartVis.text : '#F8FAFC';
      sec.heartLines.forEach((hLine, hLineIdx) => {
        ctx.fillText(hLine, textX, rowY + hLineIdx * b.rowLineH);
      });

      rowY += sec.heartLines.length * b.rowLineH;
    }
  });
}

function drawUserIconVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  // Head
  ctx.beginPath();
  ctx.arc(12, 7.5, 4.2, 0, Math.PI * 2);
  ctx.fill();
  // Shoulders
  ctx.beginPath();
  ctx.moveTo(4.2, 20.5);
  ctx.quadraticCurveTo(4.2, 13.8, 12, 13.8);
  ctx.quadraticCurveTo(19.8, 13.8, 19.8, 20.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCrescentMoonVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  if (!cachedCrescentMoonPath) {
    cachedCrescentMoonPath = new Path2D(CRESCENT_MOON_PATH);
  }
  ctx.fill(cachedCrescentMoonPath);
  ctx.restore();
}

function drawHeartVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  if (!cachedHeartPath) {
    cachedHeartPath = new Path2D(HEART_SVG_PATH);
  }
  ctx.fill(cachedHeartPath);
  ctx.restore();
}

function drawMaintenanceGearVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  const cx = x + size * 0.5;
  const cy = y + size * 0.5;
  const teeth = 8;
  const outerR = size * 0.48;
  const innerR = size * 0.34;
  const holeR = size * 0.16;

  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const baseAngle = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const a1 = baseAngle - step * 0.24;
    const a2 = baseAngle + step * 0.24;
    const a3 = baseAngle + step * 0.36;
    const a4 = baseAngle + step * 0.64;

    if (i === 0) {
      ctx.moveTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    } else {
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    }
    ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
  }
  ctx.closePath();
  // Cut out center ring using even-odd fill rule
  ctx.moveTo(holeR, 0);
  ctx.arc(0, 0, holeR, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.restore();
}
