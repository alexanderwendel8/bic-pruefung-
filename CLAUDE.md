# bic-pruefung

Statische Seite für GitHub Pages (Wurzelverzeichnis, ohne Build), die eine Liste von BICs prüft: eine Tabellenzeile je BIC.

- Adresse: `https://bic-pruefung.wendel.co.at/` (Datei `CNAME`, nicht löschen oder ändern). Überall diese Adresse verwenden, nie `alexanderwendel8.github.io`.

- `index.html`, `web/app.js`, `web/style.css` – Oberfläche. Aufbau und Aussehen wie IBAN-Prüfung und BIC-Verzeichnis (1100px breit, Kopfband, Fußzeile „Quellen und rechtliche Hinweise“). Das Menü kommt von `https://iban-pruefung.wendel.co.at/web/menue.js` (dort gepflegt, hier nicht ändern).
- `web/favicon.svg` – Logo und Favicon: Bankgebäude wie im BIC-Verzeichnis mit Prüfsiegel, Grün `#17703f`. Ändert es sich, das Zeichen im Menü (`web/menue.js` in `iban-pruefung`) nachziehen, sobald die BIC-Prüfung dort einen Eintrag hat.
- `web/bic.js` – Prüflogik ohne DOM: `zerlegen`, `formatPruefen` (ISO 9362, Ländercode nach ISO 3166), `bicverzeichnis(holen)` mit `pruefen`, `allePruefen` (höchstens 6 Abfragen gleichzeitig), `csv`. API: `https://bic-verzeichnis.wendel.co.at/api/v1/bic/{BIC11}.json` (404 = unbekannt), Länder aus `/api/v1/index.json`.
- `AMTLICH` in `web/bic.js`: Länder, deren BICs aus der amtlichen Liste kommen; nur dort ist ein unbekannter BIC ein Fehler, sonst „unklar“. Neue Länder erst nach Lektüre der README von `bic-verzeichnis` eintragen.
- Pflicht-Quellenangaben: Wortlaut und Links aus `https://bic-verzeichnis.wendel.co.at/laender.json`, angezeigt für jedes Land mit Treffern (plus SWIFT-Hinweis, wo vorhanden) und am Ende der CSV-Datei. Nicht entfernen.
- Übertragen wird nur der BIC.
- Tests: `node --test web/*.test.mjs` (ohne Netz). Lokal: `python3 -m http.server`.
- README und CHANGELOG gibt es auf Deutsch und Englisch; immer beide gemeinsam ändern (`web/readme.test.mjs`, `.github/workflows/pruefen.yml`). Jede Änderung bekommt einen Changelog-Eintrag. Commit-Nachrichten auf Deutsch.
