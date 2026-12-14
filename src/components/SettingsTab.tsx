import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Image as ImageIcon,
  Info,
  Palette,
  Plane,
  ScrollText,
  Settings,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';
import {
  MULTI_HIGHLIGHT_COLORS,
  type AppSettings,
  type BooleanSettingKey,
  type PngFormatMode,
} from '../lib/types';

interface SettingsTabProps {
  settings: AppSettings;
  onToggleSetting: (key: BooleanSettingKey) => void;
  onChangePngFormatMode: (mode: PngFormatMode) => void;
}

interface ToggleRowConfig {
  key: BooleanSettingKey;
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
    label: 'Obsługi PiS',
    subtitle: 'Sekcja obsług na dole planu',
    icon: <Wrench className="w-5 h-5" />,
    accent: 'teal',
  },
  {
    key: 'showAvionicsMaintenance',
    label: 'Obsługi Awionika',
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

const ACCENT_STYLES: Record<
  ToggleRowConfig['accent'],
  { iconOn: string; trackOn: string }
> = {
  sky: {
    iconOn: 'bg-sky-500/20 border-sky-400/45 text-sky-300',
    trackOn: 'bg-sky-500 border-sky-400',
  },
  emerald: {
    iconOn: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300',
    trackOn: 'bg-emerald-500 border-emerald-400',
  },
  teal: {
    iconOn: 'bg-teal-500/20 border-teal-400/45 text-teal-300',
    trackOn: 'bg-teal-500 border-teal-400',
  },
  indigo: {
    iconOn: 'bg-indigo-500/20 border-indigo-400/45 text-indigo-300',
    trackOn: 'bg-indigo-500 border-indigo-400',
  },
};

interface PngFormatOption {
  mode: PngFormatMode;
  title: string;
  specLabel: string;
  description: string;
  icon: React.ReactNode;
  activeBorder: string;
  activeBg: string;
  activeIcon: string;
  activeRing: string;
  activeDot: string;
  activeSpec: string;
}

const PNG_FORMAT_OPTIONS: PngFormatOption[] = [
  {
    mode: 'fit9x16',
    title: 'Ekran telefonu (maks. 9:16)',
    specLabel: '1080 × maks. 1920 px',
    description:
      'Cały grafik mieści się na jednym ekranie telefonu. Przy mniejszej liczbie lotów pusty dół jest automatycznie przycinany, a przy większej tekst dopasowuje rozmiar.',
    icon: <Smartphone className="w-5 h-5" />,
    activeBorder: 'border-sky-400/80',
    activeBg: 'bg-sky-500/10',
    activeIcon: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
    activeRing: 'border-sky-400 bg-sky-500/20',
    activeDot: 'bg-sky-300',
    activeSpec: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
  },
  {
    mode: 'longScroll',
    title: 'Długi zrzut przewijany (100% czytelności)',
    specLabel: '1080 px • pełna czcionka',
    description:
      'Szerokość ekranu smartfona z wysokością rosnącą w dół do przewijania palcem. Nawet przy 20–30 lotach, obsługach i statusach litery nie są pomniejszane ani ściskane.',
    icon: <ScrollText className="w-5 h-5" />,
    activeBorder: 'border-emerald-400/80',
    activeBg: 'bg-emerald-500/10',
    activeIcon: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
    activeRing: 'border-emerald-400 bg-emerald-500/20',
    activeDot: 'bg-emerald-300',
    activeSpec: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200',
  },
];

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onToggleSetting,
  onChangePngFormatMode,
}) => {
  const [formatInfoOpen, setFormatInfoOpen] = useState(false);
  const bothAircraftOff = !settings.showC295 && !settings.showM28;

  useEffect(() => {
    if (!formatInfoOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setFormatInfoOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [formatInfoOpen]);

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
            const accentStyle = ACCENT_STYLES[row.accent];
            const iconBoxClass = isChecked
              ? accentStyle.iconOn
              : 'bg-slate-800/80 border-slate-700 text-slate-400';
            const trackClass = isChecked
              ? accentStyle.trackOn
              : 'bg-slate-800 border-slate-600';

            const isAvionicsRow = row.key === 'showAvionicsMaintenance';
            const colorsChecked = settings.colorAircraftNumbers;
            const colorsActive = isChecked && colorsChecked;

            return (
              <div
                key={row.key}
                className={`rounded-2xl border px-3 py-3.5 transition ${
                  isChecked
                    ? 'bg-[#0F1927] border-slate-700/90'
                    : 'bg-[#0B131E]/85 border-slate-800/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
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

                {isAvionicsRow && (
                  <div
                    data-testid="setting-color-aircraft-numbers-row"
                    className={`mt-3 pt-3 border-t border-slate-800/90 pl-2 flex items-center justify-between gap-2 transition ${
                      isChecked ? 'opacity-100' : 'opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition ${
                          colorsActive
                            ? 'bg-purple-500/20 border-purple-400/50 text-purple-300'
                            : colorsChecked
                              ? 'bg-purple-500/10 border-purple-400/30 text-purple-300/75'
                              : 'bg-slate-800/80 border-slate-700 text-slate-400'
                        }`}
                      >
                        <Palette className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-extrabold text-white leading-tight">
                          Włącz wiele kolorów
                        </div>
                        <div className="text-[11px] font-semibold text-slate-400 mt-0.5 leading-snug">
                          {isChecked
                            ? '5 kolorów dla pól lotu, sekcji INFO i zmian awioniki'
                            : 'Dotyczy wyłącznie trybu Obsługi Awionika'}
                        </div>
                        <div
                          aria-hidden="true"
                          className="flex items-center gap-1.5 mt-1.5"
                        >
                          {MULTI_HIGHLIGHT_COLORS.filter((c) => c.hex).map((c) => (
                            <span
                              key={c.hex}
                              className="w-2.5 h-2.5 rounded-full border border-white/25"
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={colorsChecked}
                      aria-label="Włącz wiele kolorów"
                      data-testid="setting-color-aircraft-numbers"
                      onClick={() => onToggleSetting('colorAircraftNumbers')}
                      className="min-h-[44px] pl-1 pr-0.5 flex items-center gap-2 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 rounded-xl active:scale-95 transition"
                    >
                      <span
                        className={`text-xs font-extrabold uppercase tracking-wider w-9 text-right ${
                          colorsChecked ? 'text-purple-200' : 'text-slate-500'
                        }`}
                      >
                        {colorsChecked ? 'Wł.' : 'Wył.'}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${
                          colorsChecked
                            ? 'bg-purple-500 border-purple-400'
                            : 'bg-slate-800 border-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                            colorsChecked ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                )}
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

      {/* Sekcja: Format obrazu PNG */}
      <div
        data-testid="png-format-settings-card"
        className="bg-[#141F2E] border border-slate-800 rounded-2xl p-4 space-y-3.5 shadow-md"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold tracking-wide text-white uppercase truncate">
                Format obrazu PNG
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Rozmiar eksportu i czytelność tekstu
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="png-format-info-btn"
            aria-label="Informacje o formatach obrazu PNG i udostępnianiu"
            onClick={() => setFormatInfoOpen(true)}
            className="min-h-[38px] px-2.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 active:scale-95 border border-sky-400/40 text-sky-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition"
          >
            <Info className="w-4 h-4 text-sky-300 shrink-0" />
            <span>Informacje</span>
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label="Format obrazu PNG"
          className="space-y-2.5"
        >
          {PNG_FORMAT_OPTIONS.map((opt) => {
            const isSelected = settings.pngFormatMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`png-format-option-${opt.mode}`}
                onClick={() => onChangePngFormatMode(opt.mode)}
                className={`w-full text-left rounded-2xl border p-3.5 transition active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  isSelected
                    ? `${opt.activeBg} ${opt.activeBorder} shadow-sm`
                    : 'bg-[#0B131E]/85 border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 transition ${
                      isSelected
                        ? opt.activeIcon
                        : 'bg-slate-800/80 border-slate-700 text-slate-400'
                    }`}
                  >
                    {opt.icon}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white leading-snug">
                          {opt.title}
                        </div>
                        <span
                          className={`inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                            isSelected
                              ? opt.activeSpec
                              : 'bg-slate-800/75 border-slate-700/80 text-slate-400'
                          }`}
                        >
                          {opt.specLabel}
                        </span>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition ${
                          isSelected
                            ? opt.activeRing
                            : 'border-slate-600 bg-transparent'
                        }`}
                      >
                        {isSelected && (
                          <span className={`w-2.5 h-2.5 rounded-full ${opt.activeDot}`} />
                        )}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300/90 leading-relaxed">
                      {opt.description}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modal informacyjny: tryby PNG, generowanie i wysyłanie */}
      {formatInfoOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setFormatInfoOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="png-format-info-title"
            data-testid="png-format-info-modal"
            className="w-full max-w-md max-h-[85vh] overflow-y-auto bg-[#131E2E] border border-slate-700 rounded-2xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                  <Info className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h3
                    id="png-format-info-title"
                    className="text-base font-extrabold text-white leading-tight"
                  >
                    Formaty PNG i udostępnianie
                  </h3>
                  <p className="text-xs text-slate-400">
                    Jak wybrać widok i wysłać czytelny grafik
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Zamknij informacje"
                onClick={() => setFormatInfoOpen(false)}
                className="w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 flex items-center justify-center shrink-0 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <div className="rounded-xl bg-[#0D1624] border border-sky-500/30 p-3 space-y-1">
                <div className="text-xs font-extrabold text-sky-300">
                  1. Ekran telefonu (maks. 9:16)
                </div>
                <p>
                  Najlepszy dla standardowej liczby lotów (np. 1–7 zadań). Obraz ma szerokość
                  1080 px i nigdy nie przekracza wysokości ekranu telefonu (1920 px). Gdy lotów
                  jest mniej, pusty dół jest przycinany automatycznie; przy dużej liście tekst
                  zmniejsza się, aby zmieścić całość na jednym ekranie.
                </p>
              </div>

              <div className="rounded-xl bg-[#0D1624] border border-emerald-500/30 p-3 space-y-1">
                <div className="text-xs font-extrabold text-emerald-300">
                  2. Długi zrzut przewijany (100% czytelności)
                </div>
                <p>
                  Stworzony do bardzo dużych harmonogramów (np. 15–30 lotów, rozbudowane
                  obsługi i statusy). Zachowuje szerokość telefonu (1080 px), ale nie pomniejsza
                  czcionki — zamiast ściskać tekst, wydłuża obraz w dół. Odbiorca po prostu
                  przewija grafikę palcem bez żadnej utraty ostrości liter.
                </p>
              </div>

              <div className="rounded-xl bg-[#0D1624] border border-slate-700/80 p-3 space-y-1.5">
                <div className="text-xs font-extrabold text-white">
                  3. Zapis PNG i wysyłanie na WhatsApp / Signal
                </div>
                <p>
                  Przyciski <span className="font-bold text-slate-100">Zapisz PNG</span> oraz{' '}
                  <span className="font-bold text-slate-100">Udostępnij</span> generują dokładnie
                  ten sam plik (<span className="font-semibold text-slate-200">harmonogram-lotow-RRRR-MM-DD.png</span>)
                  i wysyłają sam obrazek bez dodatkowego tekstu czy daty pod spodem.
                </p>
                <p className="text-amber-200/95 bg-amber-950/40 border border-amber-500/30 rounded-lg px-2.5 py-2">
                  <span className="font-extrabold">Wskazówka:</span> przy bardzo długich
                  grafikach (kilkanaście–30 lotów) komunikatory potrafią mocniej kompresować
                  zwykłe zdjęcia — na WhatsAppie lub Signalu wybierz wtedy jakość{' '}
                  <span className="font-bold">HD</span> albo wyślij zapisany PNG jako{' '}
                  <span className="font-bold">Dokument / Plik</span>, aby zachować 100% ostrości.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFormatInfoOpen(false)}
              className="w-full min-h-[46px] rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm transition"
            >
              Rozumiem
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
