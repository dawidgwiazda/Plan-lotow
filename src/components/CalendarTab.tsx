import React, { useMemo } from 'react';
import { AirplaneIcon } from './AirplaneIcon';
import { FlightDirectionIcon } from './FlightDirectionIcon';
import { formatOccupancyDetails, inspectDatesExistingData } from '../lib/planCodec';
import {
  formatDayHeaderFull,
  formatDayHeaderLabel,
  formatFlightSummaryCompact,
  formatFlightTimeDisplay,
  formatSpDisplay,
  getAutoDayColor,
  getFlightTimeMode,
  pluralizeFlights,
  toIsoDate,
} from '../lib/schedule';
import { PL_MONTHS_NOM, type ArchiveMap, type ScheduleDay } from '../lib/types';

interface CalendarTabProps {
  calViewYear: number;
  calViewMonth: number;
  calSelectedDate: string;
  calMultiMode: boolean;
  calMultiDates: string[];
  archive: ArchiveMap;
  activeDays: ScheduleDay[];
  onShiftMonth: (delta: number) => void;
  onJumpToday: () => void;
  onSetMultiMode: (isMulti: boolean) => void;
  onDayClick: (isoDate: string) => void;
  onClearMultiSelection: () => void;
  onOpenSelectedMultiDays: () => void;
  onOpenSingleDay: (isoDate: string, targetTab: 'flights' | 'preview') => void;
  onRequestDeleteArchiveDay: (isoDate: string) => void;
  onOpenImportPlanModal: () => void;
}

export const CalendarTab: React.FC<CalendarTabProps> = React.memo(({
  calViewYear,
  calViewMonth,
  calSelectedDate,
  calMultiMode,
  calMultiDates,
  archive,
  activeDays,
  onShiftMonth,
  onJumpToday,
  onSetMultiMode,
  onDayClick,
  onClearMultiSelection,
  onOpenSelectedMultiDays,
  onOpenSingleDay,
  onRequestDeleteArchiveDay,
  onOpenImportPlanModal,
}) => {
  const archivedDaysCount = useMemo(
    () =>
      inspectDatesExistingData(Object.keys(archive), archive).filter((entry) => entry.hasAny)
        .length,
    [archive]
  );

  const todayIso = toIsoDate(new Date());
  const activeDayDates = useMemo(() => new Set(activeDays.map((d) => d.date)), [activeDays]);
  const firstOfMonth = new Date(calViewYear, calViewMonth, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();

  const selSaved = archive[calSelectedDate]?.flights ?? [];
  const count = selSaved.length;
  const selOccupancy = inspectDatesExistingData([calSelectedDate], archive, activeDays)[0];
  const selHasAnyData = Boolean(selOccupancy?.hasAny);

  return (
    <section aria-label="Kalendarz i Archiwum" className="space-y-4">
      <div className="bg-[#141F2E] border border-slate-800 rounded-2xl p-3.5 space-y-3 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Poprzedni miesiąc"
            onClick={() => onShiftMonth(-1)}
            className="min-h-[46px] min-w-[46px] rounded-xl bg-[#0B131E] border border-slate-700 text-slate-100 font-bold text-base active:scale-95 transition hover:border-sky-500/50"
          >
            ◀
          </button>

          <div className="text-center min-w-0">
            <h2 className="text-base font-extrabold tracking-wide uppercase text-white truncate">
              {PL_MONTHS_NOM[calViewMonth]} {calViewYear}
            </h2>
            <p className="text-xs text-slate-300">
              Zapisane dni:{' '}
              <span className="text-sky-400 font-bold" data-testid="archive-total-count">
                {archivedDaysCount}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onJumpToday}
              className="min-h-[46px] px-3 rounded-xl bg-sky-500/15 border border-sky-500/40 text-sky-300 font-bold text-xs active:scale-95 transition hover:bg-sky-500/25"
            >
              Dziś
            </button>
            <button
              type="button"
              aria-label="Następny miesiąc"
              onClick={() => onShiftMonth(1)}
              className="min-h-[46px] min-w-[46px] rounded-xl bg-[#0B131E] border border-slate-700 text-slate-100 font-bold text-base active:scale-95 transition hover:border-sky-500/50"
            >
              ▶
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 bg-[#0B131E] p-1.5 rounded-xl border border-slate-700/80">
          <button
            type="button"
            onClick={() => onSetMultiMode(false)}
            className={`min-h-[44px] rounded-lg text-sm font-bold transition ${
              !calMultiMode
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-300 border border-transparent hover:text-white'
            }`}
          >
            Wybierz 1 dzień
          </button>
          <button
            type="button"
            onClick={() => onSetMultiMode(true)}
            className={`min-h-[44px] rounded-lg text-sm font-bold transition ${
              calMultiMode
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-300 border border-transparent hover:text-white'
            }`}
          >
            Weekend / kilka dni
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase text-slate-300 pt-1">
          <div>Pn</div>
          <div>Wt</div>
          <div>Śr</div>
          <div>Cz</div>
          <div>Pt</div>
          <div className="text-sky-400">So</div>
          <div className="text-emerald-400">Nd</div>
        </div>

        <div className="grid grid-cols-7 gap-1.5" data-testid="calendar-grid">
          {Array.from({ length: startOffset }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[50px]" />
          ))}

          {Array.from({ length: daysInMonth }, (_, idx) => {
            const d = idx + 1;
            const iso = `${calViewYear}-${String(calViewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const savedCount = archive[iso]?.flights?.length ?? 0;
            const dayOcc = inspectDatesExistingData([iso], archive, activeDays)[0];
            const hasMaintOnly = savedCount === 0 && Boolean(dayOcc?.hasPis || dayOcc?.hasAvionics);
            const multiIdx = calMultiDates.indexOf(iso);
            const isSelected = calMultiMode ? multiIdx !== -1 : iso === calSelectedDate;

            let bgClass = 'bg-[#0B131E] border-slate-800 text-slate-200 hover:bg-slate-800/70';
            let customStyle: React.CSSProperties | undefined;

            if (isSelected) {
              if (calMultiMode) {
                const col = getAutoDayColor(multiIdx, Math.max(2, calMultiDates.length));
                customStyle = {
                  backgroundColor: `${col}28`,
                  borderColor: col,
                  color: '#FFFFFF',
                };
                bgClass = 'font-extrabold border-2';
              } else {
                bgClass = 'bg-sky-500/25 border-2 border-sky-400 text-white font-extrabold';
              }
            } else if (savedCount > 0) {
              bgClass = 'bg-slate-800/80 border-sky-500/45 text-white font-bold';
            } else if (hasMaintOnly) {
              bgClass = 'bg-teal-950/55 border-teal-500/45 text-teal-100 font-bold';
            }

            const todayRing = iso === todayIso && !isSelected ? 'ring-2 ring-amber-400/75' : '';

            return (
              <button
                key={iso}
                type="button"
                aria-label={`${formatDayHeaderLabel(iso)}${savedCount ? `, ${pluralizeFlights(savedCount)}` : hasMaintOnly ? ', zapisane obsługi' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onDayClick(iso)}
                style={customStyle}
                className={`relative min-h-[50px] rounded-xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${bgClass} ${todayRing}`}
              >
                <span className="text-sm leading-none">{d}</span>
                {savedCount > 0 ? (
                  <span className="text-[10px] leading-none font-extrabold px-1.5 py-0.5 rounded-full bg-sky-500/25 text-sky-200">
                    {savedCount}
                  </span>
                ) : hasMaintOnly ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
                ) : activeDayDates.has(iso) ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                ) : (
                  <span className="h-[13px]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {calMultiMode ? (
        <div className="bg-[#141F2E] border border-sky-500/35 rounded-2xl p-3.5 space-y-3 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-200">Wybrane dni na jedną grafikę:</span>
            <button
              type="button"
              onClick={onClearMultiSelection}
              className="text-xs font-bold text-slate-400 hover:text-white px-2 py-1"
            >
              Wyczyść wybór
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {calMultiDates.length === 0 ? (
              <span className="text-xs text-slate-400">
                Dotknij dni w kalendarzu (np. sobotę, niedzielę i poniedziałek).
              </span>
            ) : (
              calMultiDates.map((iso, idx) => {
                const col = getAutoDayColor(idx, Math.max(2, calMultiDates.length));
                const cnt = archive[iso]?.flights?.length ?? 0;
                return (
                  <span
                    key={iso}
                    style={{
                      backgroundColor: `${col}22`,
                      borderColor: `${col}66`,
                      color: col,
                    }}
                    className="px-2.5 py-1 rounded-lg border text-xs font-bold"
                  >
                    {formatDayHeaderLabel(iso)} ({cnt})
                  </span>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSelectedMultiDays}
            className="w-full min-h-[48px] rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-extrabold text-sm transition"
          >
            Otwórz wybrane dni w edytorze
          </button>

          {calMultiDates.length > 0 && (
            <button
              type="button"
              onClick={onOpenImportPlanModal}
              className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B131E] hover:bg-slate-800 active:scale-95 border border-emerald-500/45 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <span>Wczytaj plan z pliku (na wybrane dni)</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-[#141F2E] border border-slate-800 rounded-2xl p-4 space-y-3 shadow-md">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-sky-300 uppercase tracking-wide">
                {formatDayHeaderFull(calSelectedDate)}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {selHasAnyData && selOccupancy ? (
                  <>
                    Zapisane w archiwum:{' '}
                    <span className="text-white font-bold">
                      {formatOccupancyDetails(selOccupancy)}
                    </span>
                  </>
                ) : (
                  'Pusty dzień — gotowy do ułożenia lub wczytania planu'
                )}
              </p>
            </div>

            {selHasAnyData && (
              <button
                type="button"
                onClick={() => onRequestDeleteArchiveDay(calSelectedDate)}
                className="min-h-[38px] px-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-700/60 text-rose-200 text-xs font-bold shrink-0 active:scale-95 transition"
              >
                Usuń
              </button>
            )}
          </div>

          {count === 0 ? (
            <p className="text-xs text-slate-400">
              {selHasAnyData
                ? 'Brak lotów — zapisane wyłącznie dane obsług na ten dzień.'
                : 'Brak zapisanych lotów w archiwum dla tego dnia.'}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
              {selSaved.map((f) => {
                const timeMode = getFlightTimeMode(f);
                return (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 bg-[#0B131E] border border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1 font-extrabold text-white shrink-0">
                      <AirplaneIcon className="w-3.5 h-3.5 shrink-0 rotate-45 text-sky-300" />
                      <span>{formatSpDisplay(f.sp, f.reserveSp)}</span>
                    </span>
                    <span className="text-slate-300 truncate flex-1">
                      {formatFlightSummaryCompact(f)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-sky-300 shrink-0">
                      <span>{formatFlightTimeDisplay(f)}</span>
                      {timeMode === 'startOnly' && (
                        <FlightDirectionIcon direction="takeoff" size="xs" />
                      )}
                      {timeMode === 'endOnly' && (
                        <FlightDirectionIcon direction="landing" size="xs" />
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenSingleDay(calSelectedDate, 'flights')}
              className="min-h-[48px] px-3 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 font-extrabold text-xs transition"
            >
              Otwórz / Edytuj
            </button>
            {count > 0 ? (
              <button
                type="button"
                onClick={() => onOpenSingleDay(calSelectedDate, 'preview')}
                className="min-h-[48px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-extrabold text-xs transition"
              >
                Podgląd PNG
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenImportPlanModal}
                className="min-h-[48px] px-3 rounded-xl bg-[#0B131E] hover:bg-slate-800 active:scale-95 border border-emerald-500/45 text-emerald-300 font-bold text-xs flex items-center justify-center transition"
              >
                Wczytaj plan z pliku
              </button>
            )}
          </div>

          {count > 0 && (
            <button
              type="button"
              onClick={onOpenImportPlanModal}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B131E] hover:bg-slate-800 active:scale-95 border border-emerald-500/45 text-emerald-300 font-bold text-xs flex items-center justify-center transition"
            >
              Wczytaj plan z pliku
            </button>
          )}
        </div>
      )}
    </section>
  );
});
