// Prüflogik für BICs, ohne DOM. `holen` ist austauschbar, damit sich alles ohne Netz testen lässt.
// Die Bankdaten kommen aus dem BIC-Verzeichnis (https://github.com/alexanderwendel8/bic-verzeichnis).

export const SEITE = "https://bic-verzeichnis.wendel.co.at";
export const BASIS = `${SEITE}/api/v1`;

/** Höchstzahl an BICs je Prüfung. */
export const HOECHSTZAHL = 1000;

// ISO 3166-1 Alpha-2 (Stand 2026) und XK (Kosovo, von SWIFT verwendet). Die Stellen 5–6 eines BIC
// müssen einer dieser Ländercodes sein.
const LAENDER = new Set(
  ("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW " +
    "BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ " +
    "FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ " +
    "IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH " +
    "MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL " +
    "PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD " +
    "TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK")
    .split(" "),
);

// Länder, in denen der BIC aus der amtlichen Liste der Stelle stammt, die die Bankcodes vergibt
// oder das Register führt (Nationalbank, Clearing, Bankenverband). Nur dort gilt ein BIC, der
// nicht im Verzeichnis steht, als „nicht gefunden“ (Fehler). In allen anderen Ländern kommen
// die BICs aus der GLEIF-Zuordnung oder die Liste ist abgeleitet bzw. von Hand gepflegt – dort
// bleibt ein unbekannter BIC unklar, mit Hinweis. Ein neues Land des Verzeichnisses ist so
// zunächst immer „unklar“, bis es hier geprüft und eingetragen ist.
// Meldet die API-Übersicht selbst `bic_vollstaendig`, gilt das.
const AMTLICH = new Set([
  "AT", "DE", "CH", "LI", "CZ", "SK", "HU", "SI", "BE", "PL", "LT", "LV", "HR", "CY", "LU", "NO",
]);

/**
 * Zerlegt eingefügten Text in BICs. Trennzeichen sind Zeilenumbruch, Komma, Semikolon, Tabulator
 * und Leerzeichen. Ein Abschnitt mit Leerzeichen, der ohne sie 8 oder 11 Zeichen lang ist
 * („GIBA AT WW XXX“), gilt als ein BIC.
 */
export function zerlegen(text) {
  const teile = [];
  for (const stueck of String(text).split(/[\n\r,;\t]+/)) {
    const roh = stueck.trim();
    if (!roh) continue;
    const ohne = roh.replace(/\s+/g, "");
    if (/\s/.test(roh) && (ohne.length === 8 || ohne.length === 11) && /^[A-Za-z0-9]+$/.test(ohne)) {
      teile.push(roh);
    } else {
      teile.push(...roh.split(/\s+/));
    }
  }
  // Anführungszeichen aus CSV-Dateien entfernen
  return teile.map((t) => t.replace(/^["']+|["']+$/g, "")).filter(Boolean);
}

/** Großbuchstaben, ohne Leerzeichen. */
export const normalisieren = (eingabe) => String(eingabe).replace(/\s+/g, "").toUpperCase();

/**
 * Formale Prüfung nach ISO 9362: 4 Zeichen Institut, 2 Zeichen Land, 2 Zeichen Ort,
 * optional 3 Zeichen Filiale. Liefert { ok, bic, land, fehler?, hinweise[] }.
 */
export function formatPruefen(eingabe) {
  const bic = normalisieren(eingabe);
  const ergebnis = (fehler, hinweise = []) => ({ ok: !fehler, bic, land: bic.slice(4, 6), fehler, hinweise });
  if (bic.length !== 8 && bic.length !== 11) {
    return ergebnis(`${bic.length} Zeichen; ein BIC hat 8 oder 11 Zeichen`);
  }
  if (/[^A-Z0-9]/.test(bic)) return ergebnis("enthält Zeichen außer Buchstaben und Ziffern");
  // Institutscode: seit ISO 9362:2022 sind auch Ziffern erlaubt, in der Praxis fast nur Buchstaben
  if (!/^[A-Z]{2}$/.test(bic.slice(4, 6))) return ergebnis("Stellen 5–6 (Land) müssen Buchstaben sein");
  if (!LAENDER.has(bic.slice(4, 6))) return ergebnis(`${bic.slice(4, 6)} ist kein Ländercode`);
  const hinweise = [];
  if (/[0-9]/.test(bic.slice(0, 4))) hinweise.push("Institutscode mit Ziffern");
  if (bic[7] === "0") hinweise.push("Test-BIC (8. Stelle ist 0)");
  return ergebnis(null, hinweise);
}

/** BIC mit 11 Zeichen (Hauptsitz: XXX ergänzt) – so führt das Verzeichnis gleiche BICs zusammen. */
export const bic11 = (bic) => (bic.length === 8 ? `${bic}XXX` : bic);

/**
 * Ergebnis-Arten einer Zeile, in der Reihenfolge der Zusammenfassung.
 * `stufe`: ok | fehler | unklar | entfaellt | laeuft
 */
export const ARTEN = {
  gueltig: { text: "gültig", stufe: "ok" },
  entfernt: { text: "nicht mehr aktiv", stufe: "fehler" },
  unbekannt: { text: "nicht gefunden", stufe: "fehler" },
  luecke: { text: "nicht gefunden", stufe: "unklar" },
  kein_verzeichnis: { text: "nur Format geprüft", stufe: "entfaellt" },
  format: { text: "Format ungültig", stufe: "fehler" },
  nicht_erreichbar: { text: "nicht geprüft", stufe: "unklar" },
  laeuft: { text: "wird geprüft …", stufe: "laeuft" },
};

const datum = (iso) => (iso ? iso.split("-").reverse().join(".") : "");

/**
 * Erzeugt eine Abfrage mit eigenem Zwischenspeicher (gleiche BICs werden nur einmal abgefragt).
 *
 * `pruefen(eingabe)` liefert eine Zeile
 *   { eingabe, bic, land, art, meldung, treffer[], hinweise[] }
 * und wirft nie; ist das Verzeichnis nicht erreichbar, ist `art` "nicht_erreichbar".
 * `treffer` sind die Einträge der API (aktive zuerst).
 */
export function bicverzeichnis(holen = (url) => fetch(url)) {
  const ablage = new Map(); // URL -> Promise<JSON | null>

  // Fehlgeschlagene Abrufe nicht merken, damit der nächste Versuch neu lädt
  function json(url) {
    if (!ablage.has(url)) {
      const abruf = (async () => {
        const antwort = await holen(url);
        if (antwort.status === 404) return null;
        if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
        return antwort.json();
      })();
      ablage.set(url, abruf);
      abruf.catch(() => ablage.delete(url));
    }
    return ablage.get(url);
  }

  const uebersicht = async () => (await json(`${BASIS}/index.json`))?.laender ?? {};

  async function pruefen(eingabe) {
    const format = formatPruefen(eingabe);
    const zeile = { eingabe: String(eingabe), bic: format.bic, land: format.land, treffer: [], hinweise: [...format.hinweise] };
    if (!format.ok) return { ...zeile, land: "", art: "format", meldung: format.fehler };

    let laender, antwort;
    try {
      laender = await uebersicht();
      if (!laender[format.land]) {
        return { ...zeile, art: "kein_verzeichnis", meldung: `Für ${format.land} gibt es kein Verzeichnis; nur das Format wurde geprüft.` };
      }
      antwort = await json(`${BASIS}/bic/${encodeURIComponent(bic11(format.bic))}.json`);
    } catch (fehler) {
      return { ...zeile, art: "nicht_erreichbar", meldung: `BIC-Verzeichnis nicht erreichbar (${fehler.message}).` };
    }

    if (!antwort) {
      const eintrag = laender[format.land];
      const amtlich = typeof eintrag.bic_vollstaendig === "boolean" ? eintrag.bic_vollstaendig : AMTLICH.has(format.land);
      return amtlich
        ? { ...zeile, art: "unbekannt", meldung: `Steht nicht in der amtlichen Liste für ${format.land}.` }
        : { ...zeile, art: "luecke", meldung: `Steht nicht im Verzeichnis für ${format.land}; die Liste dort ist lückenhaft.` };
    }

    const treffer = antwort.treffer ?? [];
    const aktiv = treffer.filter((t) => t.status !== "entfernt");
    const erster = sortierteTreffer({ land: format.land, treffer })[0];
    const hinweise = [...zeile.hinweise];
    if (erster?.gefunden_in === "filiale" && erster.filiale) {
      const ort = [erster.filiale.plz, erster.filiale.ort].filter(Boolean).join(" ");
      hinweise.push(`BIC einer Filiale${ort ? ` (${ort})` : ""}; für Zahlungen gilt ${erster.bic}`);
    } else if (erster?.gefunden_in === "weitere_bics") {
      hinweise.push(`weiterer BIC des Instituts; Haupt-BIC ${erster.bic}`);
    }
    if (erster?.abgeleitet) hinweise.push("Daten nicht aus amtlicher Liste, sondern abgeleitet");
    if (erster?.loeschung_angekuendigt) hinweise.push("Löschung der Bankleitzahl angekündigt");

    if (!aktiv.length) {
      const seit = erster?.entfernt_am ? ` seit ${datum(erster.entfernt_am)}` : "";
      const nachfolge = erster?.nachfolge_bankleitzahl ? ` Nachfolge-Bankleitzahl: ${erster.nachfolge_bankleitzahl}.` : "";
      return { ...zeile, treffer, hinweise, art: "entfernt", meldung: `Steht${seit} nicht mehr im Verzeichnis.${nachfolge}` };
    }
    return { ...zeile, treffer, hinweise, art: "gueltig", meldung: "Steht im Verzeichnis." };
  }

  /** Pflicht-Quellenangaben je Land aus `laender.json` der Verzeichnis-Webseite (Code -> Angaben). */
  async function quellen() {
    const laender = (await json(`${SEITE}/laender.json`)) ?? {};
    return new Map(
      Object.entries(laender).map(([code, l]) => [
        code,
        {
          land: l.name ?? code,
          name: l.quelle?.name ?? code,
          hinweis: l.quelle?.hinweis ?? `Quelle: ${l.quelle?.name ?? code}`,
          url: l.quelle?.url ?? SEITE,
          bedingungen: l.quelle?.bedingungen ?? null,
          lizenz: l.quelle?.lizenz ?? null,
          bic_hinweis: l.zusatz_hinweis || null,
        },
      ]),
    );
  }

  return { pruefen, quellen, laender: uebersicht };
}

/**
 * Prüft viele BICs mit höchstens `gleichzeitig` Abfragen auf einmal. `fertig(index, zeile)` wird
 * je BIC aufgerufen, sobald sein Ergebnis da ist. Liefert alle Zeilen in Eingabereihenfolge.
 */
export async function allePruefen(verzeichnis, eingaben, fertig = () => {}, gleichzeitig = 6) {
  const zeilen = new Array(eingaben.length);
  let naechste = 0;
  async function arbeiter() {
    while (naechste < eingaben.length) {
      const i = naechste++;
      zeilen[i] = await verzeichnis.pruefen(eingaben[i]);
      fertig(i, zeilen[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(gleichzeitig, eingaben.length) }, arbeiter));
  return zeilen;
}

/** Spalten der Tabelle und der CSV-Datei: [Titel, Wert(zeile, nummer)]. */
export const SPALTEN = [
  ["Nr.", (z, n) => String(n)],
  ["Eingabe", (z) => z.eingabe],
  ["BIC", (z) => z.bic],
  ["Ergebnis", (z) => ARTEN[z.art]?.text ?? z.art],
  ["Land", (z) => z.land],
  ["Bank", (z) => erster(z)?.name ?? ""],
  ["Bankleitzahl", (z) => bankleitzahlen(z)],
  ["Ort", (z) => ort(erster(z))],
  ["Hinweis", (z) => hinweistext(z)],
];

/**
 * Treffer in der Reihenfolge der Anzeige: aktive zuerst, darin die aus dem Land des BIC
 * (die Schweiz führt z. B. auch ausländische Teilnehmer wie die Deutsche Bank Frankfurt).
 */
export function sortierteTreffer(z) {
  const rang = (t) => (t.status === "entfernt" ? 2 : 0) + (t.land === z.land ? 0 : 1);
  return z.treffer.map((t, i) => [t, i]).sort(([a, i], [b, j]) => rang(a) - rang(b) || i - j).map(([t]) => t);
}

export const erster = (z) => sortierteTreffer(z)[0];

export function ort(t) {
  return t ? [t.adresse?.plz, t.adresse?.ort].filter(Boolean).join(" ") : "";
}

/** Bankleitzahlen aller Treffer, die erste zuerst (ein BIC kann zu mehreren gehören). */
export function bankleitzahlen(z, hoechstens = Infinity) {
  const alle = [...new Set(sortierteTreffer(z).map((t) => (t.land === z.land ? "" : `${t.land} `) + t.bankleitzahl))];
  if (alle.length <= hoechstens) return alle.join(", ");
  return `${alle.slice(0, hoechstens).join(", ")} und ${alle.length - hoechstens} weitere`;
}

/** Meldung und Hinweise einer Zeile als ein Text; bei gültigen BICs nur die Hinweise. */
export function hinweistext(z) {
  const teile = z.art === "gueltig" ? [] : [z.meldung];
  const weitere = new Set(z.treffer.map((t) => `${t.land}/${t.bankleitzahl}`)).size - 1;
  if (weitere > 0) teile.push(`${weitere + 1} Bankleitzahlen mit diesem BIC`);
  return [...teile, ...z.hinweise].filter(Boolean).join("; ");
}

/** Zeilen als Liste von Feldern, Kopfzeile zuerst. */
const reihen = (zeilen) => [SPALTEN.map(([titel]) => titel), ...zeilen.map((z, i) => SPALTEN.map(([, wert]) => wert(z, i + 1)))];

/** Text zum Einfügen in Excel: Tabulatoren, Zeilenende LF. `fuss` sind Zeilen für Quellenangaben. */
export function tsv(zeilen, fuss = []) {
  const feld = (wert) => String(wert ?? "").replace(/[\t\r\n]+/g, " ");
  const text = reihen(zeilen).map((r) => r.map(feld).join("\t"));
  if (fuss.length) text.push("", ...fuss.map(feld));
  return `${text.join("\n")}\n`;
}

/** CSV für Excel: Semikolon, UTF-8 mit BOM, Zeilenende CRLF. `fuss` sind Zeilen für Quellenangaben. */
export function csv(zeilen, fuss = []) {
  const feld = (wert) => {
    const s = String(wert ?? "");
    // Apostroph vor =, +, -, @: Excel soll Eingaben nicht als Formel ausführen
    const sicher = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[";\r\n]/.test(sicher) ? `"${sicher.replace(/"/g, '""')}"` : sicher;
  };
  const text = reihen(zeilen).map((r) => r.map(feld).join(";"));
  if (fuss.length) text.push("", ...fuss.map(feld));
  return `﻿${text.join("\r\n")}\r\n`;
}
