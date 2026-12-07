import React from 'react';
import { ArrowLeftRight, Plane, Settings, Wrench } from 'lucide-react';
import type { AppSettings } from '../lib/types';

interface SettingsTabProps {
  settings: AppSettings;
  onToggleSetting: (key: keyof AppSettings) => void;
}

interface ToggleRowConfig {
  key: keyof AppSettings;
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  accent: 'sky' | 'emerald' | 'teal' | 'indigo';
}

const TOGGLE_ROWS: ToggleRowConfig[] = [
  {
    key: 'showC295',
    label: 'C295',
    subtitle: '011–018, 020–027',
    icon: <Plane className="w-5 h-5" />,
    accent: 'sky',
  },
  {
    key: 'showM28',
    label: 'M28',
    subtitle: '0218–0225',
    icon: <Plane className="w-5 h-5" />,
    accent: 'emerald',
  },
  {
    key: 'showMaintenance',
    label: 'Obsługi',
    subtitle: 'Sekcja obsług na dole planu',
    icon: <Wrench className="w-5 h-5" />,
    accent: 'teal',
  },
  {
    key: 'swapHeaderOrder',
    label: 'Godzina po lewej',
    subtitle: 'Zamień miejscami godzinę i nr SP',
    icon: <ArrowLeftRight className="w-5 h-5" />,
    accent: 'indigo',
  },
];

export const SettingsTab: React.FC<SettingsTabProps> = ({ settings, onToggleSetting }) => {
  const bothAircraftOff = !settings.showC295 && !settings.showM28;

  return (
    <section aria-label="Ustawienia" className="space-y-4">
      <div className="bg-[#141F2E] border border-slate-800 rounded-2xl p-4 space-y-4 shadow-md">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold tracking-wide text-white uppercase">
              Ustawienia
            </h2>
            <p className="text-xs text-slate-400">Widoczność i układ kart</p>
          </div>
        </div>

        <div className="space-y-3">
          {TOGGLE_ROWS.map((row) => {
            const isChecked = settings[row.key];
            const iconBoxClass =
              row.accent === 'emerald'
                ? isChecked
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                  : 'bg-slate-800/80 border-slate-700 text-slate-400'
                : row.accent === 'teal'
                  ? isChecked
                    ? 'bg-teal-500/20 border-teal-400/45 text-teal-300'
                    : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  : row.accent === 'indigo'
                    ? isChecked
                      ? 'bg-indigo-500/20 border-indigo-400/45 text-indigo-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                    : isChecked
                      ? 'bg-sky-500/20 border-sky-400/45 text-sky-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400';

            const trackClass =
              row.accent === 'emerald'
                ? isChecked
                  ? 'bg-emerald-500 border-emerald-400'
                  : 'bg-slate-800 border-slate-600'
                : row.accent === 'teal'
                  ? isChecked
                    ? 'bg-teal-500 border-teal-400'
                    : 'bg-slate-800 border-slate-600'
                  : row.accent === 'indigo'
                    ? isChecked
                      ? 'bg-indigo-500 border-indigo-400'
                      : 'bg-slate-800 border-slate-600'
                    : isChecked
                      ? 'bg-sky-500 border-sky-400'
                      : 'bg-slate-800 border-slate-600';

            return (
              <div
                key={row.key}
                className={`rounded-2xl border px-3 py-3.5 flex items-center justify-between gap-2 transition ${
                  isChecked
                    ? 'bg-[#0F1927] border-slate-700/90'
                    : 'bg-[#0B131E]/85 border-slate-800/90'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition ${iconBoxClass}`}
                  >
                    {row.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15px] font-extrabold text-white leading-tight">
                      {row.label}
                    </div>
                    {row.subtitle && (
                      <div className="text-xs font-semibold text-slate-400 mt-0.5 leading-snug">
                        {row.subtitle}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isChecked}
                  aria-label={row.label}
                  onClick={() => onToggleSetting(row.key)}
                  className="min-h-[48px] pl-1 pr-0.5 flex items-center gap-2 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl active:scale-95 transition"
                >
                  <span
                    className={`text-xs font-extrabold uppercase tracking-wider w-9 text-right ${
                      isChecked ? 'text-slate-100' : 'text-slate-500'
                    }`}
                  >
                    {isChecked ? 'Wł.' : 'Wył.'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-8 w-14 items-center rounded-full border transition-colors ${trackClass}`}
                  >
                    <span
                      className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform ${
                        isChecked ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {bothAircraftOff && (
          <div
            role="status"
            className="rounded-xl bg-amber-950/50 border border-amber-500/45 px-3.5 py-2.5 text-xs font-semibold text-amber-200 leading-relaxed"
          >
            Oba filtry samolotów (C295 i M28) są wyłączone — podgląd PNG nie wyświetla żadnych
            lotów. Wszystkie loty pozostają widoczne w zakładce Loty.
          </div>
        )}
      </div>
    </section>
  );
};
