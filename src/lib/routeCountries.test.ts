import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE_COUNTRY_KEYWORDS, tokenizeRouteText } from './routeCountries';

test('tokenizeRouteText highlights country inside parentheses while keeping surrounding punctuation plain', () => {
  const segs = tokenizeRouteText('Kraków – Biarritz (Francja) – Ramstein – Warszawa – Kraków');
  assert.deepEqual(segs, [
    { text: 'Kraków – Biarritz (', isCountry: false },
    { text: 'Francja', isCountry: true },
    { text: ') – Ramstein – Warszawa – Kraków', isCountry: false },
  ]);
});

test('tokenizeRouteText handles Polish diacritics, ASCII variants, islands, and abbreviations case-insensitively', () => {
  const segs = tokenizeRouteText('Kraków – Sybin (Rumunia) – Kreta – Łotwa – bialorus – UK/NL – ZEA');
  const highlighted = segs.filter((s) => s.isCountry).map((s) => s.text);
  assert.deepEqual(highlighted, ['Rumunia', 'Kreta', 'Łotwa', 'bialorus', 'UK', 'NL', 'ZEA']);
});

test('tokenizeRouteText prefers longest multi-word match over shorter substrings', () => {
  const full = 'Kraków – Zjednoczone Królestwo Wielkiej Brytanii i Irlandii Północnej – Arabia Saudyjska';
  const segs = tokenizeRouteText(full);
  const highlighted = segs.filter((s) => s.isCountry).map((s) => s.text);
  assert.deepEqual(highlighted, [
    'Zjednoczone Królestwo Wielkiej Brytanii i Irlandii Północnej',
    'Arabia Saudyjska',
  ]);
});

test('tokenizeRouteText enforces Unicode word boundaries and prevents false positives inside Polish words', () => {
  const segs = tokenizeRouteText('Kraków – Koszalin – Frankfurt – Warszawa – Łask – Kos');
  const highlighted = segs.filter((s) => s.isCountry).map((s) => s.text);
  // Koszalin (Kos), Frankfurt (FR), Warszawa, Łask must NOT match; standalone Kos MUST match
  assert.deepEqual(highlighted, ['Kos']);
});

test('tokenizeRouteText does NOT highlight AS (Akcja Serce) as a country, while keeping Arabia Saudyjska and KSA', () => {
  const segsAs = tokenizeRouteText('AS – Kraków – Gdańsk – AS');
  assert.deepEqual(
    segsAs.filter((s) => s.isCountry),
    []
  );
  assert.equal(ROUTE_COUNTRY_KEYWORDS.includes('AS'), false);

  const segsKsa = tokenizeRouteText('Kraków – Rijad (Arabia Saudyjska) – KSA');
  assert.deepEqual(
    segsKsa.filter((s) => s.isCountry).map((s) => s.text),
    ['Arabia Saudyjska', 'KSA']
  );
});

test('every keyword in ROUTE_COUNTRY_KEYWORDS matches cleanly on its own and inside parentheses', () => {
  assert.ok(ROUTE_COUNTRY_KEYWORDS.length >= 210, `Expected full user list, got ${ROUTE_COUNTRY_KEYWORDS.length}`);
  for (const kw of ROUTE_COUNTRY_KEYWORDS) {
    const segs = tokenizeRouteText(`Kraków (${kw}) – Kraków`);
    const matches = segs.filter((s) => s.isCountry).map((s) => s.text);
    assert.deepEqual(matches, [kw], `Keyword "${kw}" failed to match cleanly`);
  }
});

test('tokenizeRouteText handles NFD-decomposed Polish characters pasted from iOS/macOS', () => {
  const nfdInput = 'Kraków – Białoruś – Włochy – Bośnia i Hercegowina'.normalize('NFD');
  const segs = tokenizeRouteText(nfdInput);
  const matches = segs.filter((s) => s.isCountry).map((s) => s.text);
  assert.deepEqual(matches, ['Białoruś', 'Włochy', 'Bośnia i Hercegowina']);
});

