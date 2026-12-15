# bic-pruefung

Deutsch · [English](README.en.md)

Prüft eine Liste von BICs auf einmal, als statische Seite für GitHub Pages: <https://bic-pruefung.wendel.co.at/> Das Ergebnis ist eine Tabelle mit einer Zeile je BIC.

- [Weboberfläche](index.html) – BICs einfügen (eine je Zeile, oder getrennt durch Komma, Semikolon oder Leerzeichen) oder eine Text- bzw. CSV-Datei laden
- Je BIC: Format nach ISO 9362 (8 oder 11 Zeichen, Ländercode), dann Abfrage im [BIC-Verzeichnis](https://github.com/alexanderwendel8/bic-verzeichnis) über dessen API `/api/v1/bic/{bic}.json`
- Spalten: Nr., BIC, Ergebnis, Land, Bank, Bankleitzahl, Ort, Hinweis; sortierbar, Filter „Nur Auffällige“, „Tabelle kopieren“ und Download als CSV (für Excel); BIC mit einem Klick markieren oder kopieren
- Ergebnisse: `gültig`, `nicht mehr aktiv`, `nicht gefunden`, `nur Format geprüft` (Land ohne Verzeichnis), `Format ungültig`
- Vorbelegen über die Adresse: `#bics=GIBAATWW,DEUTDEFF`
- [Änderungsprotokoll](CHANGELOG.md) nach Datum

Übertragen wird nur der BIC. Die Quellenangaben, die das BIC-Verzeichnis verlangt, stehen in der Fußzeile für jedes Land, aus dem Bankdaten angezeigt werden, und am Ende der CSV-Datei.

Lokal starten: `python3 -m http.server`, dann <http://localhost:8000>.
Tests: `node --test web/*.test.mjs`.

GitHub Pages: unter Settings → Pages „Deploy from a branch“ wählen, Branch `main`, Ordner `/ (root)`. Die eigene Domain steht in der Datei `CNAME`.

Diese README gibt es auf Deutsch (`README.md`) und Englisch (`README.en.md`). Beide werden immer gemeinsam geändert; bei Abweichungen gilt die deutsche Fassung. Dasselbe gilt für das Änderungsprotokoll (`CHANGELOG.md`, `CHANGELOG.en.md`). Die Prüfung `.github/workflows/pruefen.yml` schlägt im Pull Request fehl, wenn nur eine der beiden Fassungen geändert wurde oder ihr Aufbau abweicht.
