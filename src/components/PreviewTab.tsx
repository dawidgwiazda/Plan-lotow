import React, { useEffect, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { CANVAS_EMPTY_STATE_HEIGHT, CANVAS_WIDTH } from '../lib/canvasLayout';
import { renderScheduleCanvas } from '../lib/canvasRenderer';
import type { PngFormatMode, ScheduleState } from '../lib/types';

interface PreviewTabProps {
  state: ScheduleState;
  swapHeaderOrder: boolean;
  pngFormatMode: PngFormatMode;
  showAvionicsMaintenance: boolean;
  colorAircraftNumbers: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onDownloadPng: () => void;
  onOpenShareModal: () => void;
  onToggleSingleDayHeader: () => void;
}

export const PreviewTab: React.FC<PreviewTabProps> = ({
  state,
  swapHeaderOrder,
  pngFormatMode,
  showAvionicsMaintenance,
  colorAircraftNumbers,
  canvasRef,
  onDownloadPng,
  onOpenShareModal,
  onToggleSingleDayHeader,
}) => {
  const [scalePercent, setScalePercent] = useState(100);
  const [canvasDims, setCanvasDims] = useState({
    width: CANVAS_WIDTH,
    height: CANVAS_EMPTY_STATE_HEIGHT,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { scalePercent: pct, width, height } = renderScheduleCanvas(canvas, state, {
      swapHeaderOrder,
      pngFormatMode,
      showAvionicsMaintenance,
      colorAircraftNumbers,
    });
    setScalePercent(pct);
    setCanvasDims({ width, height });
  }, [state, swapHeaderOrder, pngFormatMode, showAvionicsMaintenance, colorAircraftNumbers, canvasRef]);

  const isMultiDay = state.days.length > 1;
  const visibleFlightCount = state.days.reduce((sum, d) => sum + d.flights.length, 0);

  return (
    <section aria-label="Podgląd grafiki PNG" className="space-y-3">
      <div className="bg-[#141F2E] border border-slate-800 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onDownloadPng}
            className="min-h-[42px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-sm transition"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Zapisz PNG</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="min-h-[42px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-sm transition"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>Udostępnij</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            data-testid="canvas-scale-badge"
            className="text-xs font-bold text-slate-300 px-2 py-1 rounded-lg bg-[#0B131E] border border-slate-700/80"
          >
            {scalePercent}%{pngFormatMode === 'longScroll' ? ' • Przewijany' : ''}
          </span>

          <button
            type="button"
            disabled={isMultiDay}
            onClick={onToggleSingleDayHeader}
            className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-bold transition ${
              isMultiDay
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300 opacity-75 cursor-default'
                : state.showSingleDayHeader
                  ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                  : 'border-slate-700 bg-[#0B131E] text-slate-300 hover:text-white'
            }`}
          >
            {isMultiDay
              ? 'Paski dni: Auto'
              : state.showSingleDayHeader
                ? 'Pasek: Wł.'
                : 'Pasek: Ukryty'}
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[390px] rounded-2xl overflow-hidden border border-slate-700/80 shadow-2xl bg-[#0A121D]">
        <canvas
          ref={canvasRef}
          data-testid="schedule-canvas"
          data-scale={scalePercent}
          data-width={canvasDims.width}
          data-height={canvasDims.height}
          data-visible-flights={visibleFlightCount}
          data-swap-header={swapHeaderOrder ? 'true' : 'false'}
          data-format-mode={pngFormatMode}
          data-color-aircraft={colorAircraftNumbers ? 'true' : 'false'}
          className="w-full h-auto block"
        />
      </div>
    </section>
  );
};
