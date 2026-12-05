# Harmonogram Lotów — Generator 9:16 (PWA)

Offline-first aplikacja webowa (PWA) do układania harmonogramów lotów, prowadzenia lokalnego archiwum w kalendarzu oraz generowania czytelnych grafik 9:16 (`1080×1920 PNG`) gotowych do wysłania na Signal lub WhatsApp.

## Publikacja na GitHub Pages (darmowy link dla każdego)

Repozytorium zawiera gotowy plik `.github/workflows/deploy.yml`, który automatycznie buduje aplikację i publikuje ją na GitHub Pages.

1. Wypchnij (push) cały projekt na swoją gałąź `main` (lub `master`) na GitHubie.
2. W repozytorium na GitHubie wejdź w **Settings** → **Pages**.
3. W sekcji **Build and deployment** zmień **Source** na **GitHub Actions**.
4. Po około minucie w zakładce **Actions** pojawi się zielony znacznik, a aplikacja będzie dostępna pod adresem:
   `https://<twoja-nazwa-uzytkownika>.github.io/<nazwa-repozytorium>/`

## Instalacja na telefonie (Dodaj do ekranu głównego)

Aplikacja działa w 100% w przeglądarce bez dodatkowych wtyczek i zachowuje się jak natywna aplikacja offline:

- **Android (Chrome)**: Otwórz link i kliknij przycisk **Zainstaluj** w górnym pasku aplikacji (lub menu `⋮` → **Zainstaluj aplikację** / **Dodaj do ekranu głównego**).
- **iPhone / iPad (Safari)**: Otwórz link w Safari, stuknij ikonę **Udostępnij** na dole ekranu i wybierz **Do ekranu początkowego**.

## Funkcje offline vs. Skaner OCR

- **100% offline na GitHub Pages**: Kalendarz i archiwum (`localStorage`), edytor lotów (Trasa / Załoga / Info / Statusy SP), generator grafik 9:16 PNG, udostępnianie oraz import/eksport planów `.txt` działają całkowicie lokalnie bez internetu i bez serwera.
- **Skaner OCR**: Rozpoznawanie zdjęć notatek wymaga serwera Node.js (`/api/ocr` + `GEMINI_API_KEY`). Na statycznym hostingu GitHub Pages aplikacja poinformuje o tym czytelnym komunikatem, a wszystkie pozostałe funkcje działają bez ograniczeń.
