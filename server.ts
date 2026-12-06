import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  build17DayCalendarTable,
  isValidIsoDate,
  parseIsoDate,
  stripJsonMarkdownFences,
  toIsoDate,
} from './src/lib/schedule.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_OCR_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const MAX_IMAGE_BASE64_LENGTH = 12_000_000;

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.post('/api/ocr', async (req, res) => {
    try {
      const { imageBase64, mimeType, referenceDate, model } = req.body ?? {};
      if (typeof imageBase64 !== 'string') {
        return res.status(400).json({ error: 'Brak poprawnych danych obrazu do analizy.' });
      }
      const normalizedBase64 = imageBase64.replace(/\s+/g, '');
      if (normalizedBase64.length < 20 || normalizedBase64.length > MAX_IMAGE_BASE64_LENGTH) {
        return res.status(400).json({ error: 'Nieprawidłowy rozmiar danych obrazu do analizy.' });
      }

      const ai = createGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'Klucz Gemini API nie jest skonfigurowany w środowisku serwera. Skonfiguruj GEMINI_API_KEY w panelu Settings > Secrets.',
        });
      }

      const safeMime =
        typeof mimeType === 'string' && ALLOWED_IMAGE_MIMES.has(mimeType)
          ? mimeType
          : 'image/jpeg';
      const selectedModel =
        typeof model === 'string' && ALLOWED_OCR_MODELS.has(model) ? model : 'gemini-4-hydrogen';

      const refDateObj = isValidIsoDate(referenceDate) ? parseIsoDate(referenceDate) : new Date();
      const todayIso = toIsoDate(refDateObj);
      const calendarTable = build17DayCalendarTable(refDateObj);

      const systemInstruction = `Jesteś precyzyjnym asystentem OCR dla polskiego harmonogramu lotów wojskowych / lotniczych.
Odczytaj odręczne lub drukowane notatki ze zdjęcia i zwróć wyłącznie poprawny JSON zgodny ze schematem.

TABELA KALENDARZA (17 dni wokół dzisiejszej daty ${todayIso}):
${calendarTable}

ZASADY KRYTYCZNE:
1. ROZDZIELANIE WIELU DNI: Jeśli na jednej kartce są notatki z kilku dni (np. "Sobota" i "Niedziela", albo różne daty), BEZWZGLĘDNIE rozdziel je na osobne obiekty w tablicy "days" z dokładnymi datami YYYY-MM-DD dopasowanymi na podstawie powyższej tabeli kalendarza.
2. ROZDZIELANIE TRASY OD DODATKOWYCH UWAG:
   - Pole "route" zawiera WYŁĄCZNIE trasę przelotu / lotniska (np. "Kraków – Warszawa – Kraków", "EPKK – Ramstein – EPKK").
   - Pole "task" zawiera WYŁĄCZNIE dodatkowe informacje / zadanie / uwagi (np. "Lot szkolny", "Przebazowanie", "Szyk 3 SP", "Ładunek VIP").
   - NIGDY nie mieszaj uwag/zadań z trasą w polu "route"! Jeśli brak dodatkowych uwag, zostaw "task" puste ("").
3. POLSKIE ZNAKI I PISOWNIA: Zachowaj wszystkie polskie znaki diakrytyczne (ą, ć, ę, ł, ń, ó, ś, ź, ż) w trasach, uwagach i nazwiskach załóg. Ujednolicaj nazwy baz (np. "Ramstein" przez jedno "m").
4. STATKI POWIETRZNE (SP) I ZAPASY:
   - Jeśli jest zapas (np. "016 / z 015", "016, 018, 027 / Z 015, 026"), ustaw "sp" jako główne numery (np. "016, 018, 027") oraz "reserveSp" jako numery zapasu BEZ litery Z (np. "015, 026").
5. GODZINY I POWROTY:
   - Dla lotu z jedną godziną przylotu/powrotu (np. "16:40 powrót", "16:40 ↓") ustaw isArrivalOnly=true i startTime="16:40".
   - Jeśli godzina powrotu ma dopisek dnia (np. "Niedziela 16:40"), wpisz go w "endTime".
6. STATUSY SP: Ogólne uwagi o sprawności samolotów lub komunikaty niezwiązane z jednym lotem umieść w tablicy "statuses".`;

      const response = await ai.models.generateContent({
        model: selectedModel,
        contents: {
          parts: [
            {
              text: 'Odczytaj wszystkie dni, loty (osobno trasa i osobno dodatkowe uwagi/zadanie) oraz statusy SP z tego zdjęcia harmonogramu.',
            },
            {
              inlineData: {
                mimeType: safeMime,
                data: normalizedBase64,
              },
            },
          ],
        },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              days: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: {
                      type: Type.STRING,
                      description: 'Dokładna data w formacie YYYY-MM-DD',
                    },
                    flights: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          sp: { type: Type.STRING },
                          reserveSp: { type: Type.STRING },
                          startTime: { type: Type.STRING },
                          endTime: { type: Type.STRING },
                          isArrivalOnly: { type: Type.BOOLEAN },
                          route: {
                            type: Type.STRING,
                            description: 'Wyłącznie trasa przelotu / lotniska',
                          },
                          task: {
                            type: Type.STRING,
                            description: 'Wyłącznie dodatkowe uwagi / zadanie (puste jeśli brak)',
                          },
                          crew: { type: Type.STRING },
                        },
                        required: ['sp', 'startTime', 'route', 'crew'],
                      },
                    },
                  },
                  required: ['date', 'flights'],
                },
              },
              statuses: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['days'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        return res.status(502).json({ error: 'Model nie zwrócił żadnych danych ze zdjęcia.' });
      }

      try {
        const parsed = JSON.parse(stripJsonMarkdownFences(rawText));
        return res.json(parsed);
      } catch {
        return res.status(502).json({
          error: 'Odpowiedź modelu OCR ma nieprawidłowy format JSON. Spróbuj ponownie z wyraźniejszym zdjęciem.',
        });
      }
    } catch (err: unknown) {
      console.error('[OCR] Failed to analyze image:', err);
      const status =
        typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
          ? err.status
          : 500;
      if (status === 429) {
        return res.status(429).json({
          error: 'Przekroczono limit zapytań OCR. Odczekaj chwilę i spróbuj ponownie.',
        });
      }
      return res.status(500).json({
        error: 'Wystąpił błąd podczas analizy zdjęcia po stronie serwera. Spróbuj ponownie.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // HMR WebSocket is disabled behind the Cloud Run reverse proxy; serve a
    // zero-WebSocket Vite client shim that preserves CSS injection and HMR stubs.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Harmonogram Lotów server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
