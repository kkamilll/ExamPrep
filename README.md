# Exam Prep Hub (INF.03 / E.14 / EE.09)

Lokalny panel z arkuszami CKE, gotowymi rozwiązaniami (`HTML`, `CSS`, `JS`, `PHP`, `SQL`), podglądem kodu i paczkami ZIP do nauki przed egzaminem zawodowym. Zero zewnętrznych zależności (`node_modules` nie jest potrzebne).

## Szybki start

- **Terminal (zalecane):** `npm start` — uruchamia lokalny serwer na `http://localhost:3000` i otwiera przeglądarkę.
- **Windows (1 klik):** uruchom `start.bat`.
- **Bez serwera:** otwórz bezpośrednio `index.html` w przeglądarce.

## Jak uruchamiać zadania

- **HTML / CSS / JS, PDF, podgląd kodu i ZIP** — działają od razu z poziomu panelu.
- **Zadania z PHP i bazą MySQL** — przeglądarka ani wbudowany `server.js` nie wykonują kodu PHP. Kod i kwerendy możesz przeglądać w panelu, a do pełnego uruchomienia użyj **XAMPP**:
  1. Włącz **Apache** i **MySQL** w XAMPP Control Panel.
  2. Skopiuj folder zadania (lub cały katalog `ExamPrep`) do `C:\xampp\htdocs\`.
  3. W `http://localhost/phpmyadmin` utwórz bazę i zaimportuj plik `.sql` z folderu zadania (domyślne dane: host `localhost`, użytkownik `root`, puste hasło).
  4. Otwórz zadanie w przeglądarce pod `http://localhost/<nazwa_folderu>/<plik>.php`.

## Struktura projektu

```text
ExamPrep/
├── index.html, styles.css, app.js  # Interfejs panelu
├── server.js, start.bat            # Lokalny serwer HTTP (Node.js)
├── data.js, build-data.js          # Indeks zadań i jego generator
├── Kwalifikacja_E14/               # Arkusze i rozwiązania E.14
├── Kwalifikacja_EE09/              # Arkusze i rozwiązania EE.09
└── Cwiczenia_i_Zadania/            # Ćwiczenia praktyczne i zadania JS
```

Po dodaniu lub zmianie plików zadań odśwież indeks poleceniem:

```bash
npm run build:data
```

## Licencja

Kod panelu i rozwiązania udostępnione są na licencji [MIT](LICENSE). Oryginalne arkusze egzaminacyjne (`.pdf`) stanowią własność CKE i służą wyłącznie celom edukacyjnym.
