# bic-pruefung

[Deutsch](README.md) · **English**

Checks a list of BICs in one go, as a static page for GitHub Pages: <https://bic-pruefung.wendel.co.at/> The result is a table with one row per BIC.

- [Web interface](index.html) – paste BICs (one per line, or separated by comma, semicolon or space) or load a text or CSV file
- For each BIC: format according to ISO 9362 (8 or 11 characters, country code), then a lookup in the [BIC directory](https://github.com/alexanderwendel8/bic-verzeichnis) via its API `/api/v1/bic/{bic}.json`
- Columns: no., BIC, result, country, bank, bank code, town, note; sortable, filter “Nur Auffällige” (only conspicuous ones), “Tabelle kopieren” (copy table) and download as CSV (for Excel); select or copy a BIC with one click
- Results: `gültig` (valid), `nicht mehr aktiv` (no longer active), `nicht gefunden` (not found), `nur Format geprüft` (format only, country without directory), `Format ungültig` (invalid format)
- Prefill via the address: `#bics=GIBAATWW,DEUTDEFF`
- [Changelog](CHANGELOG.en.md) by date

Only the BIC is transmitted. The attributions required by the BIC directory are shown in the footer for every country whose bank data are displayed, and at the end of the CSV file.

Run locally: `python3 -m http.server`, then <http://localhost:8000>.
Tests: `node --test web/*.test.mjs`.

GitHub Pages: under Settings → Pages choose “Deploy from a branch”, branch `main`, folder `/ (root)`. The custom domain is in the file `CNAME`.

This README exists in German (`README.md`) and English (`README.en.md`). Both are always changed together; if they differ, the German version applies. The same applies to the changelog (`CHANGELOG.md`, `CHANGELOG.en.md`). The check `.github/workflows/pruefen.yml` fails in a pull request if only one of the two versions was changed or their structure differs.
