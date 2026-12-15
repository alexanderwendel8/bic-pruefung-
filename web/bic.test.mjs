// node --test web/bic.test.mjs – Prüflogik ohne Netz; die API wird durch `holen` ersetzt.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BASIS, SEITE, allePruefen, bankleitzahlen, bicverzeichnis, csv, erster, tsv, formatPruefen, hinweistext, zerlegen,
} from "./bic.js";

const antwort = (status, daten) => ({ status, ok: status >= 200 && status < 300, json: async () => daten });

const ERSTE = {
  gefunden_in: "bic", land: "AT", bankleitzahl: "20111", bic: "GIBAATWWXXX", status: "aktiv",
  name: "Erste Bank der oesterreichischen Sparkassen AG", adresse: { plz: "1100", ort: "Wien" },
};
const API = {
  [`${BASIS}/index.json`]: { laender: { AT: { name: "Österreich" }, DE: { name: "Deutschland" }, IT: { name: "Italien" } } },
  [`${BASIS}/bic/GIBAATWWXXX.json`]: { bic: "GIBAATWWXXX", anzahl: 1, treffer: [ERSTE] },
  [`${BASIS}/bic/DEUTDEBB171.json`]: {
    bic: "DEUTDEBB171", anzahl: 1, treffer: [{
      gefunden_in: "filiale", land: "DE", bankleitzahl: "12070000", bic: "DEUTDEBB160", status: "aktiv", name: "Deutsche Bank",
      adresse: { plz: "14405", ort: "Potsdam" }, filiale: { plz: "16278", ort: "Angermünde", bic: "DEUTDEBB171" },
    }],
  },
  [`${BASIS}/bic/ALTEDEFFXXX.json`]: {
    bic: "ALTEDEFFXXX", anzahl: 1, treffer: [{
      gefunden_in: "bic", land: "DE", bankleitzahl: "10000001", bic: "ALTEDEFFXXX", status: "entfernt",
      entfernt_am: "2026-09-07", nachfolge_bankleitzahl: "10000002", name: "Alte Bank",
    }],
  },
  [`${SEITE}/laender.json`]: {
    AT: { name: "Österreich", quelle: { name: "OeNB – Verzeichnis", hinweis: "Quelle: OeNB", url: "https://oenb.example" } },
    IT: { name: "Italien", quelle: { name: "Banca d'Italia", hinweis: "Fonte: Banca d'Italia", url: "https://bi.example" }, zusatz_hinweis: "SWIFT ©" },
  },
};

function falscheApi() {
  const abrufe = [];
  const holen = async (url) => {
    abrufe.push(url);
    return url in API ? antwort(200, API[url]) : antwort(404, null);
  };
  return { verzeichnis: bicverzeichnis(holen), abrufe };
}

test("zerlegen: Zeilen, Komma, Semikolon, Leerzeichen und BICs mit Leerzeichen", () => {
  assert.deepEqual(zerlegen("GIBAATWWXXX\nDEUTDEFF, BKAUATWW;COBADEFFXXX\r\n\n  rzbaatww  "),
    ["GIBAATWWXXX", "DEUTDEFF", "BKAUATWW", "COBADEFFXXX", "rzbaatww"]);
  assert.deepEqual(zerlegen("GIBA AT WW XXX\nGIBAATWW DEUTDEFF"), ["GIBA AT WW XXX", "GIBAATWW", "DEUTDEFF"]);
  assert.deepEqual(zerlegen('"GIBAATWW";"DEUTDEFF"\t\'BKAUATWW\''), ["GIBAATWW", "DEUTDEFF", "BKAUATWW"]);
  assert.deepEqual(zerlegen("  \n , ; "), []);
});

test("formatPruefen: gültige Formate", () => {
  for (const bic of ["GIBAATWW", "GIBAATWWXXX", "deutdeff500", "BARCGB22", "UBSWCHZH80A"]) {
    assert.equal(formatPruefen(bic).ok, true, bic);
  }
  assert.equal(formatPruefen("gibaatww").bic, "GIBAATWW");
  assert.equal(formatPruefen("GIBAATWW").land, "AT");
  assert.deepEqual(formatPruefen("DEUTDEF0").hinweise, ["Test-BIC (8. Stelle ist 0)"]);
});

test("formatPruefen: ungültige Formate", () => {
  for (const bic of ["", "GIBAAT", "GIBAATWWX", "GIBAATWWXXXX", "GIBA-TWW", "GIBA12WW", "ABCDQQ12", "GIBAATWWÄXX"]) {
    const ergebnis = formatPruefen(bic);
    assert.equal(ergebnis.ok, false, bic);
    assert.ok(ergebnis.fehler, bic);
  }
});

test("pruefen: gültiger BIC, auch mit 8 Zeichen und Leerzeichen", async () => {
  const { verzeichnis, abrufe } = falscheApi();
  for (const eingabe of ["GIBAATWWXXX", "gibaatww", "GIBA AT WW XXX"]) {
    const z = await verzeichnis.pruefen(eingabe);
    assert.equal(z.art, "gueltig", eingabe);
    assert.equal(z.treffer[0].bankleitzahl, "20111");
    assert.equal(z.land, "AT");
  }
  // Übersicht und BIC je nur einmal abgefragt
  assert.equal(abrufe.filter((u) => u.endsWith("GIBAATWWXXX.json")).length, 1);
  assert.equal(abrufe.filter((u) => u.endsWith("/index.json")).length, 1);
});

test("pruefen: BIC einer Filiale ist gültig, mit Hinweis auf den BIC für Zahlungen", async () => {
  const z = await falscheApi().verzeichnis.pruefen("DEUTDEBB171");
  assert.equal(z.art, "gueltig");
  assert.match(hinweistext(z), /Filiale \(16278 Angermünde\).*DEUTDEBB160/);
});

test("pruefen: nur entfernte Einträge -> nicht mehr aktiv, mit Datum und Nachfolger", async () => {
  const z = await falscheApi().verzeichnis.pruefen("ALTEDEFF");
  assert.equal(z.art, "entfernt");
  assert.match(z.meldung, /seit 07\.09\.2026/);
  assert.match(z.meldung, /10000002/);
});

test("pruefen: unbekannt in amtlicher Liste = Fehler, in lückenhafter = unklar", async () => {
  const { verzeichnis } = falscheApi();
  assert.equal((await verzeichnis.pruefen("NIXXATWW")).art, "unbekannt");
  assert.equal((await verzeichnis.pruefen("NIXXITMM")).art, "luecke");
});

test("pruefen: Land ohne Verzeichnis und ungültiges Format fragen keinen BIC ab", async () => {
  const { verzeichnis, abrufe } = falscheApi();
  assert.equal((await verzeichnis.pruefen("BARCGB22")).art, "kein_verzeichnis");
  assert.equal((await verzeichnis.pruefen("KAPUTT")).art, "format");
  assert.equal(abrufe.filter((u) => u.includes("/bic/")).length, 0);
});

test("pruefen: Verzeichnis nicht erreichbar, danach neuer Versuch", async () => {
  let kaputt = true;
  const verzeichnis = bicverzeichnis(async (url) => {
    if (kaputt) throw new Error("offline");
    return url in API ? antwort(200, API[url]) : antwort(404, null);
  });
  const z = await verzeichnis.pruefen("GIBAATWW");
  assert.equal(z.art, "nicht_erreichbar");
  kaputt = false;
  assert.equal((await verzeichnis.pruefen("GIBAATWW")).art, "gueltig");
});

test("pruefen: HTTP-Fehler außer 404 gilt als nicht erreichbar", async () => {
  const verzeichnis = bicverzeichnis(async (url) => (url.endsWith("/index.json") ? antwort(200, API[url]) : antwort(500, null)));
  assert.equal((await verzeichnis.pruefen("GIBAATWW")).art, "nicht_erreichbar");
});

test("allePruefen: Reihenfolge bleibt, jede Zeile wird gemeldet", async () => {
  const { verzeichnis } = falscheApi();
  const gemeldet = [];
  const zeilen = await allePruefen(verzeichnis, ["GIBAATWW", "KAPUTT", "DEUTDEBB171", "BARCGB22"], (i) => gemeldet.push(i), 2);
  assert.deepEqual(zeilen.map((z) => z.art), ["gueltig", "format", "gueltig", "kein_verzeichnis"]);
  assert.deepEqual(gemeldet.sort(), [0, 1, 2, 3]);
});

test("quellen: Wortlaut und SWIFT-Hinweis aus laender.json", async () => {
  const quellen = await falscheApi().verzeichnis.quellen();
  assert.equal(quellen.get("AT").hinweis, "Quelle: OeNB");
  assert.equal(quellen.get("AT").bic_hinweis, null);
  assert.equal(quellen.get("IT").bic_hinweis, "SWIFT ©");
});

test("csv: Semikolon, BOM, Anführungszeichen, keine Formeln, Quellen am Ende", async () => {
  const { verzeichnis } = falscheApi();
  const zeilen = await allePruefen(verzeichnis, ["GIBAATWW", "=1+1", 'A"B;C']);
  const text = csv(zeilen, ["Quelle: OeNB"]);
  assert.ok(text.startsWith("﻿Nr.;Eingabe;BIC;Ergebnis;Land;Bank;Bankleitzahl;Ort;Hinweis\r\n"));
  assert.match(text, /\r\n1;GIBAATWW;GIBAATWW;gültig;AT;Erste Bank der oesterreichischen Sparkassen AG;20111;1100 Wien;\r\n/);
  assert.match(text, /\r\n2;'=1\+1;'=1\+1;Format ungültig;/);
  assert.match(text, /\r\n3;"A""B;C";"A""B;C";Format ungültig;/);
  assert.ok(text.endsWith("\r\n\r\nQuelle: OeNB\r\n"));
});

test("Treffer: aktive aus dem Land des BIC zuerst, andere Länder mit Ländercode", () => {
  const z = {
    land: "DE",
    treffer: [
      { land: "CH", bankleitzahl: "89022", status: "aktiv", name: "Deutsche Bank AG" },
      { land: "DE", bankleitzahl: "50070099", status: "entfernt", name: "alt" },
      { land: "DE", bankleitzahl: "50070010", status: "aktiv", name: "Deutsche Bank" },
      { land: "DE", bankleitzahl: "50070050", status: "aktiv", name: "Deutsche Bank" },
    ],
  };
  assert.equal(erster(z).bankleitzahl, "50070010");
  assert.equal(bankleitzahlen(z), "50070010, 50070050, CH 89022, 50070099");
  assert.equal(bankleitzahlen(z, 2), "50070010, 50070050 und 2 weitere");
});

test("tsv: Tabulatoren zum Einfügen in Excel, Quellen am Ende", async () => {
  const { verzeichnis } = falscheApi();
  const zeilen = await allePruefen(verzeichnis, ["GIBAATWW", "A\tB"]);
  const text = tsv(zeilen, ["Quelle: OeNB"]);
  const reihen = text.split("\n");
  assert.equal(reihen[0], "Nr.\tEingabe\tBIC\tErgebnis\tLand\tBank\tBankleitzahl\tOrt\tHinweis");
  assert.equal(reihen[1], "1\tGIBAATWW\tGIBAATWW\tgültig\tAT\tErste Bank der oesterreichischen Sparkassen AG\t20111\t1100 Wien\t");
  assert.equal(reihen[2].split("\t").length, 9);
  assert.ok(text.endsWith("\n\nQuelle: OeNB\n"));
});
