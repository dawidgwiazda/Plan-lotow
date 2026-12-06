export interface RouteTextSegment {
  text: string;
  isCountry: boolean;
}

/**
 * High-contrast vivid green for foreign countries/abbreviations/islands in TRASA
 * on dark navy cards (#152233 -> ~9.9:1 contrast ratio, Signal/WhatsApp JPEG-safe).
 */
export const ROUTE_COUNTRY_HIGHLIGHT_COLOR = '#4ADE80';

/**
 * Complete user-defined list of countries, abbreviations, ASCII variants,
 * official names, and major European islands highlighted in TRASA on PNG preview/export.
 */
export const ROUTE_COUNTRY_KEYWORDS: readonly string[] = [
  'Albania',
  'Andora',
  'Anglia',
  'Arabia Saudyjska',
  'Arabska Republika Egiptu',
  'AS',
  'Austria',
  'Azory',
  'Bahrajn',
  'Belgia',
  'Bialorus',
  'Białoruś',
  'BiH',
  'Bosnia i Hercegowina',
  'Bośnia i Hercegowina',
  'Bulgaria',
  'Bułgaria',
  'Chios',
  'Chorwacja',
  'Cypr',
  'Czarnogora',
  'Czarnogóra',
  'Czechy',
  'Dania',
  'Egipt',
  'Estonia',
  'Federacja Rosyjska',
  'Finlandia',
  'FR',
  'Francja',
  'Fuerteventura',
  'Gibraltar',
  'Gran Canaria',
  'Grecja',
  'Guernsey',
  'Hiszpania',
  'Holandia',
  'Ibiza',
  'Irak',
  'Iran',
  'Irlandia',
  'Irlandia Polnocna',
  'Irlandia Północna',
  'Islandia',
  'Islamska Republika Iranu',
  'Izrael',
  'Jemen',
  'Jersey',
  'Jordania',
  'Jordanskie Krolestwo Haszymidzkie',
  'Jordańskie Królestwo Haszymidzkie',
  'Katar',
  'Kazachstan',
  'Kefalonia',
  'Konfederacja Szwajcarska',
  'Korfu',
  'Korsyka',
  'Kos',
  'Kreta',
  'Krolestwo Arabii Saudyjskiej',
  'Królestwo Arabii Saudyjskiej',
  'Krolestwo Bahrajnu',
  'Królestwo Bahrajnu',
  'Krolestwo Belgii',
  'Królestwo Belgii',
  'Krolestwo Danii',
  'Królestwo Danii',
  'Krolestwo Hiszpanii',
  'Królestwo Hiszpanii',
  'Krolestwo Niderlandow',
  'Królestwo Niderlandów',
  'Krolestwo Norwegii',
  'Królestwo Norwegii',
  'Krolestwo Szwecji',
  'Królestwo Szwecji',
  'KSA',
  'Ksiestwo Andory',
  'Księstwo Andory',
  'Ksiestwo Liechtensteinu',
  'Księstwo Liechtensteinu',
  'Ksiestwo Monako',
  'Księstwo Monako',
  'Kuwejt',
  'Lanzarote',
  'Lesbos',
  'Liban',
  'Liechtenstein',
  'Limnos',
  'Litwa',
  'Lotwa',
  'Luksemburg',
  'Łotwa',
  'Macedonia Polnocna',
  'Macedonia Północna',
  'Madera',
  'Majorka',
  'Malta',
  'Minorka',
  'Moldawia',
  'Mołdawia',
  'Monako',
  'Mykonos',
  'Niderlandy',
  'Niemcy',
  'NL',
  'Norwegia',
  'Oman',
  'Palestyna',
  'Panstwo Izrael',
  'Państwo Izrael',
  'Panstwo Katar',
  'Państwo Katar',
  'Panstwo Kuwejt',
  'Państwo Kuwejt',
  'Panstwo Palestyna',
  'Państwo Palestyna',
  'Panstwo Watykanskie',
  'Państwo Watykańskie',
  'Polska',
  'Portugalia',
  'Republika Albanii',
  'Republika Austrii',
  'Republika Bialorusi',
  'Republika Białorusi',
  'Republika Bulgarii',
  'Republika Bułgarii',
  'Republika Chorwacji',
  'Republika Cypryjska',
  'Republika Czeska',
  'Republika Estonska',
  'Republika Estońska',
  'Republika Federalna Niemiec',
  'Republika Finlandii',
  'Republika Francuska',
  'Republika Grecka',
  'Republika Iraku',
  'Republika Irlandii',
  'Republika Islandii',
  'Republika Jemenska',
  'Republika Jemeńska',
  'Republika Kazachstanu',
  'Republika Libanska',
  'Republika Libańska',
  'Republika Litewska',
  'Republika Lotewska',
  'Republika Łotewska',
  'Republika Macedonii Polnocnej',
  'Republika Macedonii Północnej',
  'Republika Malty',
  'Republika Moldawii',
  'Republika Mołdawii',
  'Republika Portugalska',
  'Republika San Marino',
  'Republika Serbii',
  'Republika Slowacka',
  'Republika Słowacka',
  'Republika Slowenii',
  'Republika Słowenii',
  'Republika Turcji',
  'Republika Wloska',
  'Republika Włoska',
  'RFN',
  'Rodos',
  'Rosja',
  'RP',
  'Rumunia',
  'Rzeczpospolita Polska',
  'Samos',
  'San Marino',
  'Santorini',
  'Sardynia',
  'Serbia',
  'Slowacja',
  'Slowenia',
  'Słowacja',
  'Słowenia',
  'Stolica Apostolska',
  'Sultanat Omanu',
  'Sułtanat Omanu',
  'Sycylia',
  'Syria',
  'Syryjska Republika Arabska',
  'Szkocja',
  'Szwajcaria',
  'Szwecja',
  'Teneryfa',
  'Turcja',
  'UA',
  'UAE',
  'UK',
  'Ukraina',
  'Walia',
  'Watykan',
  'WB',
  'Wegry',
  'Węgry',
  'Wielka Brytania',
  'Wielkie Ksiestwo Luksemburga',
  'Wielkie Księstwo Luksemburga',
  'Wlochy',
  'Włochy',
  'Wyspa Man',
  'Wyspy Alandzkie',
  'Wyspy Owcze',
  'Zakintos',
  'ZEA',
  'Zjednoczone Emiraty Arabskie',
  'Zjednoczone Krolestwo',
  'Zjednoczone Królestwo',
  'Zjednoczone Krolestwo Wielkiej Brytanii i Irlandii Polnocnej',
  'Zjednoczone Królestwo Wielkiej Brytanii i Irlandii Północnej',
];

const UNICODE_WORD_CHAR_RE = /[\p{L}\p{N}\p{M}]/u;

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCountryRegex(keywords: readonly string[]): RegExp {
  const uniqueSorted = Array.from(
    new Set(keywords.map((k) => k.trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  const pattern = uniqueSorted
    .map((term) => escapeRegexLiteral(term).replace(/\s+/g, '\\s+'))
    .join('|');

  // Avoid lookbehind for broad iOS Safari compatibility; boundaries are validated explicitly below.
  return new RegExp(pattern, 'giu');
}

const ROUTE_COUNTRY_REGEX = buildCountryRegex(ROUTE_COUNTRY_KEYWORDS);

function isUnicodeWordChar(ch: string | undefined): boolean {
  return Boolean(ch && UNICODE_WORD_CHAR_RE.test(ch));
}

function pushMergedSegment(target: RouteTextSegment[], text: string, isCountry: boolean): void {
  if (!text) return;
  const last = target[target.length - 1];
  if (last && last.isCountry === isCountry) {
    last.text += text;
  } else {
    target.push({ text, isCountry });
  }
}

/**
 * Splits a route string into ordered plain and country-highlighted segments.
 * Uses Unicode-aware word boundaries so Polish diacritics (Łotwa, Włochy, Białoruś)
 * match cleanly without false positives inside unrelated words (e.g. Kos vs Koszalin,
 * AS vs Warszawa, FR vs Frankfurt).
 */
export function tokenizeRouteText(text: string): RouteTextSegment[] {
  const raw = String(text ?? '').normalize('NFC');
  if (!raw) return [];

  const segments: RouteTextSegment[] = [];
  ROUTE_COUNTRY_REGEX.lastIndex = 0;

  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = ROUTE_COUNTRY_REGEX.exec(raw)) !== null) {
    const start = match.index;
    const matchedText = match[0];
    const end = start + matchedText.length;

    const prevChar = start > 0 ? raw[start - 1] : undefined;
    const nextChar = end < raw.length ? raw[end] : undefined;

    if (isUnicodeWordChar(prevChar) || isUnicodeWordChar(nextChar)) {
      // Partial match inside a longer word — advance by 1 so overlapping valid matches aren't skipped
      ROUTE_COUNTRY_REGEX.lastIndex = start + 1;
      continue;
    }

    if (start > cursor) {
      pushMergedSegment(segments, raw.slice(cursor, start), false);
    }
    pushMergedSegment(segments, matchedText, true);
    cursor = end;
  }

  if (cursor < raw.length) {
    pushMergedSegment(segments, raw.slice(cursor), false);
  }

  return segments;
}
