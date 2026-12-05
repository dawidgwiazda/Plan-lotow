import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Upload } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { normalizeOcrPayload, toIsoDate, type RawOcrPayload } from '../lib/schedule';
import type { ScheduleDay } from '../lib/types';

interface OcrTabProps {
  onApplyOcrResult: (
    days: ScheduleDay[],
    statuses: string[],
    mode: 'replace' | 'append'
  ) => void;
  onShowToast: (msg: string, type: 'info' | 'success' | 'error') => void;
}

type OcrModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

function resizeImageFile(file: File, maxDim: number): Promise<{ dataUrl: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = c.toDataURL('image/jpeg', 0.9);
        resolve({ dataUrl, base64: dataUrl.split(',')[1] });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

export const OcrTab: React.FC<OcrTabProps> = ({ onApplyOcrResult, onShowToast }) => {
  const isOnline = useOnlineStatus();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [selectedModel, setSelectedModel] = useState<OcrModelId>('gemini-4-hydrogen');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so retaking a photo with the same filename always triggers onChange
    e.target.value = '';
    if (!file) return;
    try {
      // Scale locally up to 2048 px JPEG for sharp handwriting OCR
      const { dataUrl, base64 } = await resizeImageFile(file, 2048);
      setPreviewUrl(dataUrl);
      setImageBase64(base64);
      setErrorMsg(null);
    } catch {
      onShowToast('Nie udało się wczytać wybranego zdjęcia.', 'error');
    }
  };

  const handleRunOcr = async () => {
    if (!imageBase64) {
      onShowToast('Najpierw wybierz zdjęcie notatki.', 'error');
      return;
    }

    if (!isOnline) {
      setErrorMsg(
        'Brak połączenia z internetem. Edycja lotów, kalendarz i generowanie PNG działają w 100% offline — do skanera AI OCR włącz na chwilę internet.'
      );
      onShowToast('Skaner OCR wymaga połączenia z internetem.', 'error');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const todayIso = toIsoDate(new Date());
      const res = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64,
          mimeType: 'image/jpeg',
          referenceDate: todayIso,
          model: selectedModel,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      let data: (RawOcrPayload & { error?: string }) | null = null;
      if (contentType.includes('application/json')) {
        try {
          data = (await res.json()) as RawOcrPayload & { error?: string };
        } catch {
          data = null;
        }
      }

      if (!res.ok || !data || data.error) {
        if ((res.status === 404 || res.status === 405) && !data) {
          throw new Error(
            'Skaner OCR wymaga serwera backendowego. Na statycznym hostingu GitHub Pages działają w 100% wszystkie funkcje offline (Kalendarz, Loty, Podgląd 9:16 PNG, Udostępnianie i Import).'
          );
        }
        throw new Error(data?.error || `Błąd serwera OCR (HTTP ${res.status}). Spróbuj ponownie.`);
      }

      const normalized = normalizeOcrPayload(data, todayIso);
      if (normalized.days.length === 0) {
        throw new Error('Nie znaleziono żadnych lotów na zdjęciu.');
      }

      onApplyOcrResult(normalized.days, normalized.statuses, importMode);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('Przekroczono czas oczekiwania na odpowiedź serwera OCR (45 s). Spróbuj ponownie.');
      } else {
        const message = err instanceof Error ? err.message : 'Nieznany błąd podczas analizy zdjęcia.';
        setErrorMsg(`Błąd odczytu: ${message}`);
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  return (
    <section aria-label="Skaner OCR notatek" className="space-y-4">
      <div className="bg-[#141F2E] border border-slate-800 rounded-2xl p-4 space-y-4 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Camera className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Skaner notatek (OCR)</h2>
            <p className="text-xs text-slate-400">
              Rozpoznaje wiele dni z jednej kartki (17-dniowy kalendarz) i rozdziela trasę od uwag
            </p>
          </div>
        </div>

        <label
          htmlFor="ocrFileInput"
          className="flex flex-col items-center justify-center gap-2.5 w-full min-h-[124px] p-5 rounded-2xl border-2 border-dashed border-sky-500/40 bg-[#0B131E]/80 hover:border-sky-400 active:scale-[0.99] cursor-pointer transition text-center"
        >
          <Upload className="w-8 h-8 text-sky-400" />
          <span className="text-sm font-bold text-sky-300">Wybierz zdjęcie lub zrób aparatem</span>
          <span className="text-xs text-slate-400">
            Skalowane lokalnie do 2048 px JPEG (JPG, PNG, HEIC)
          </span>
        </label>
        <input
          id="ocrFileInput"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="space-y-1.5">
          <label htmlFor="ocrModelSelect" className="block text-xs font-bold text-slate-300">
            Model rozpoznawania pisma
          </label>
          <select
            id="ocrModelSelect"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as OcrModelId)}
            className="w-full min-h-[48px] bg-[#0B131E] border border-slate-700 rounded-xl px-3.5 text-white text-sm font-semibold focus:outline-none focus:border-sky-400"
          >
            <option value="gemini-4-hydrogen">Gemini 4 Flash (zalecany)</option>
            <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (szybki)</option>
          </select>
        </div>

        {previewUrl && (
          <div className="space-y-3">
            <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-black/40 max-h-64 flex items-center justify-center">
              <img src={previewUrl} alt="Podgląd notatki" className="max-h-64 w-auto object-contain" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition ${
                  importMode === 'replace'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-[#0B131E] border-slate-700 text-slate-400'
                }`}
              >
                Zastąp obecny plan
              </button>
              <button
                type="button"
                onClick={() => setImportMode('append')}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition ${
                  importMode === 'append'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-[#0B131E] border-slate-700 text-slate-400'
                }`}
              >
                Dopisz do planu
              </button>
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleRunOcr()}
              className="w-full min-h-[52px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition"
            >
              {isLoading && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>
                {isLoading
                  ? 'Analizuję zdjęcie przez Gemini AI...'
                  : 'Odczytaj harmonogram ze zdjęcia (AI)'}
              </span>
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl text-xs font-semibold bg-rose-950/70 border border-rose-500/40 text-rose-200"
          >
            {errorMsg}
          </div>
        )}
      </div>
    </section>
  );
};
