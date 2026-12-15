import {
  ARTEN, HOECHSTZAHL, SEITE, SPALTEN, allePruefen, bankleitzahlen, bicverzeichnis, csv, erster, hinweistext, ort, tsv, zerlegen,
} from "./bic.js";
import { ladeMitWiederholung } from "./wiederholen.js";

const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const verzeichnis = bicverzeichnis();
const landName = (() => {
  try {
    const namen = new Intl.DisplayNames(["de"], { type: "region" });
    return (cc) => { try { return namen.of(cc) ?? cc; } catch { return cc; } };
  } catch {
    return (cc) => cc;
  }
})();

const BEISPIEL = [
  "GIBAATWWXXX", "BKAUATWW", "DEUTDEFF", "DEUTDEBB171", "COBADEFFXXX", "UBSWCHZH80A", "BCITITMM",
  "RZBAATWW", "DEUTDE5M", "GIBA AT WW XXX", "BARCGB22", "INVALID", "ABCDXY12",
].join("\n");

// Zustand der aktuellen Prüfung
const stand = { zeilen: [], sortierung: { spalte: 0, auf: true }, quellen: null, lauf: 0 };

/* ---------- Tabelle ---------- */

const SORTIERBAR = new Set(["Nr.", "BIC", "Ergebnis", "Land", "Bank", "Bankleitzahl", "Ort"]);
const RANG = Object.fromEntries(Object.keys(ARTEN).map((art, i) => [art, i]));

function kopfBauen() {
  $("#kopfzeile").innerHTML = SPALTEN.filter(([titel]) => titel !== "Eingabe")
    .map(([titel]) => {
      const i = SPALTEN.findIndex(([t]) => t === titel);
      const klasse = titel === "Ort" || titel === "Hinweis" ? ' class="breit"' : "";
      return SORTIERBAR.has(titel)
        ? `<th scope="col"${klasse} aria-sort="none"><button type="button" data-spalte="${i}">${esc(titel)}</button></th>`
        : `<th scope="col"${klasse}>${esc(titel)}</th>`;
    })
    .join("");
}

function sortierschluessel(z, nummer, spalte) {
  const titel = SPALTEN[spalte][0];
  if (titel === "Nr.") return nummer;
  if (titel === "Ergebnis") return RANG[z.art] ?? 99;
  return SPALTEN[spalte][1](z, nummer).toLocaleLowerCase("de");
}

function flagge(cc) {
  if (!cc) return "";
  return `<img class="flagge" src="web/flaggen/${esc(cc.toLowerCase())}.svg" alt="" width="20" height="15" loading="lazy">`;
}

function zelleBank(z) {
  const t = erster(z);
  if (!t) return "";
  const link = `${SEITE}/#land=${encodeURIComponent(t.land)}&q=${encodeURIComponent(t.bankleitzahl)}`;
  const latein = t.name_englisch && t.name_englisch !== t.name ? ` <span class="leise">(${esc(t.name_englisch)})</span>` : "";
  // Name als Text (markierbar), der Link zum Verzeichnis daneben
  return `${esc(t.name)}${latein} <a class="verweis" href="${esc(link)}" title="Im BIC-Verzeichnis ansehen"
    aria-label="${esc(t.name)} im BIC-Verzeichnis ansehen">${SYMBOL_LINK}</a>`;
}

const SYMBOL_LINK = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 3H3v10h10v-3M9 2h5v5M14 2L7 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SYMBOL_KOPIEREN = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.5 3.5V3a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const SYMBOL_OK = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// BIC mit einem Klick ganz markierbar (user-select: all) und mit Knopf zum Kopieren
function zelleBic(z) {
  if (!z.bic) return "–";
  return `<span class="wert">${esc(z.bic)}</span><button type="button" class="kopieren" data-kopieren="${esc(z.bic)}"
    title="BIC kopieren" aria-label="BIC ${esc(z.bic)} kopieren">${SYMBOL_KOPIEREN}</button>`;
}

async function kopieren(text, knopf) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ohne Clipboard-API (z. B. ältere Browser): über eine unsichtbare Textfläche
    const feld = Object.assign(document.createElement("textarea"), { value: text });
    feld.style.cssText = "position:fixed;opacity:0";
    document.body.append(feld);
    feld.select();
    document.execCommand("copy");
    feld.remove();
  }
  if (!knopf) return;
  const vorher = knopf.innerHTML;
  knopf.innerHTML = knopf.classList.contains("kopieren") ? SYMBOL_OK : "Kopiert";
  knopf.dataset.kopiert = "";
  setTimeout(() => { knopf.innerHTML = vorher; delete knopf.dataset.kopiert; }, 1200);
}

function zeileHtml(z, nummer) {
  if (!z) {
    return `<tr data-nr="${nummer}" data-stufe="laeuft"><td class="zahl">${nummer}</td><td colspan="${SPALTEN.length - 2}" class="leise">wird geprüft …</td></tr>`;
  }
  const art = ARTEN[z.art];
  const eingabe = z.eingabe.trim() !== z.bic ? `<span class="eingabe-roh">Eingabe: ${esc(z.eingabe)}</span>` : "";
  return `<tr data-nr="${nummer}" data-stufe="${art.stufe}">
    <td class="zahl">${nummer}</td>
    <td class="mono bic">${zelleBic(z)}${eingabe}</td>
    <td><span class="marke" data-stufe="${art.stufe}">${esc(art.text)}</span></td>
    <td class="land">${z.land ? `${flagge(z.land)}<span title="${esc(landName(z.land))}">${esc(z.land)}</span>` : ""}</td>
    <td>${zelleBank(z)}</td>
    <td class="mono blz" title="${esc(bankleitzahlen(z))}">${esc(bankleitzahlen(z, 3))}</td>
    <td class="breit">${esc(ort(erster(z)))}</td>
    <td class="breit hinweis">${esc(hinweistext(z))}</td>
  </tr>`;
}

function tabelleZeigen() {
  const { spalte, auf } = stand.sortierung;
  const nurProbleme = $("#nur-probleme").checked;
  const liste = stand.zeilen
    .map((z, i) => ({ z, nummer: i + 1 }))
    .filter(({ z }) => !nurProbleme || !z || ARTEN[z.art].stufe !== "ok");
  if (spalte !== 0) {
    liste.sort((a, b) => {
      if (!a.z || !b.z) return (a.z ? 0 : 1) - (b.z ? 0 : 1) || a.nummer - b.nummer;
      const x = sortierschluessel(a.z, a.nummer, spalte), y = sortierschluessel(b.z, b.nummer, spalte);
      return (x < y ? -1 : x > y ? 1 : a.nummer - b.nummer) * (auf ? 1 : -1);
    });
  } else if (!auf) liste.reverse();
  $("#zeilen").innerHTML = liste.length
    ? liste.map(({ z, nummer }) => zeileHtml(z, nummer)).join("")
    : `<tr><td colspan="${SPALTEN.length - 1}" class="leer">Keine auffälligen BICs.</td></tr>`;
  document.querySelectorAll("#kopfzeile th[aria-sort]").forEach((th) => {
    const i = Number(th.querySelector("button").dataset.spalte);
    th.setAttribute("aria-sort", i === spalte ? (auf ? "ascending" : "descending") : "none");
  });
}

function zusammenfassungZeigen() {
  const gesamt = stand.zeilen.length;
  const fertig = stand.zeilen.filter(Boolean);
  const zaehler = {};
  for (const z of fertig) zaehler[z.art] = (zaehler[z.art] ?? 0) + 1;
  const teile = Object.keys(ARTEN)
    .filter((art) => zaehler[art])
    .map((art) => `<span class="marke" data-stufe="${ARTEN[art].stufe}">${zaehler[art]} ${esc(ARTEN[art].text)}</span>`);
  const offen = gesamt - fertig.length;
  $("#zusammenfassung").innerHTML =
    `${gesamt} ${gesamt === 1 ? "BIC" : "BICs"}${offen ? `, ${offen} in Prüfung …` : ""} ${teile.join(" ")}`;
  $("#csv").disabled = $("#tabelle-kopieren").disabled = offen > 0 || gesamt === 0;
}

/* ---------- Quellenangaben ---------- */

// Pflicht-Quellenangabe für jedes Land, aus dem Bankdaten angezeigt werden (Wortlaut aus laender.json)
async function quelleZeigen() {
  const laender = [...new Set(stand.zeilen.filter(Boolean).flatMap((z) => z.treffer.map((t) => t.land)))].sort();
  const feld = $("#quelle");
  if (!laender.length) { feld.hidden = true; feld.innerHTML = ""; return; }
  let quellen = stand.quellen;
  if (!quellen) {
    try { quellen = stand.quellen = await verzeichnis.quellen(); } catch { quellen = new Map(); }
  }
  const absaetze = laender.map((cc) => {
    const q = quellen.get(cc);
    if (!q) return `<p><strong>${esc(cc)}:</strong> Quelle siehe <a href="${SEITE}/">BIC-Verzeichnis</a></p>`;
    const links = [`<a href="${esc(q.url)}">Quelle</a>`];
    if (q.bedingungen) links.push(`<a href="${esc(q.bedingungen)}">Nutzungsbedingungen</a>`);
    if (q.lizenz) links.push(`<a href="${esc(q.lizenz)}">Lizenz CC BY 4.0</a>`);
    return `<p><strong>${esc(q.land)}:</strong> ${esc(q.hinweis)} ${links.join(" · ")}</p>`;
  });
  // SWIFT-Hinweis für BICs aus der GLEIF-Zuordnung, einmal je Wortlaut
  const swift = new Map();
  for (const cc of laender) {
    const q = quellen.get(cc);
    if (q?.bic_hinweis) swift.set(q.bic_hinweis, [...(swift.get(q.bic_hinweis) ?? []), q.land]);
  }
  for (const [text, namen] of swift) {
    absaetze.push(`<p><strong>SWIFT-Hinweis zu den BICs (${esc(namen.join(", "))}):</strong> ${esc(text)}</p>`);
  }
  feld.innerHTML = absaetze.join("");
  feld.hidden = false;
}

// Text der Quellenangaben für die CSV-Datei
function quellenText() {
  const laender = [...new Set(stand.zeilen.flatMap((z) => z.treffer.map((t) => t.land)))].sort();
  const zeilen = [`Bankdaten: BIC-Verzeichnis, ${SEITE}/`];
  const swift = new Set();
  for (const cc of laender) {
    const q = stand.quellen?.get(cc);
    if (!q) continue;
    zeilen.push(`${q.land}: ${q.hinweis} (${q.url})`);
    if (q.bic_hinweis) swift.add(q.bic_hinweis);
  }
  return [...zeilen, ...swift];
}

/* ---------- Ablauf ---------- */

async function pruefen(text) {
  const eingaben = zerlegen(text);
  const lauf = ++stand.lauf;
  $("#ergebnis").hidden = eingaben.length === 0;
  if (!eingaben.length) return;
  const zuviel = eingaben.length > HOECHSTZAHL;
  const liste = eingaben.slice(0, HOECHSTZAHL);
  stand.zeilen = new Array(liste.length).fill(null);
  stand.sortierung = { spalte: 0, auf: true };
  tabelleZeigen();
  zusammenfassungZeigen();

  // Neue Ergebnisse ersetzen nur ihre eigene Zeile; so bleibt eine Markierung in anderen Zeilen
  // erhalten. Nur bei Sortierung oder Filter wird die ganze Tabelle neu gezeichnet.
  const neu = new Set();
  let geplant = false;
  const neuZeichnen = () => {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      if (lauf !== stand.lauf) return;
      if (grundansicht()) {
        for (const i of neu) $(`#zeilen tr[data-nr="${i + 1}"]`)?.replaceWith(zeileAusHtml(zeileHtml(stand.zeilen[i], i + 1)));
      } else tabelleZeigen();
      neu.clear();
      zusammenfassungZeigen();
    });
  };
  await allePruefen(verzeichnis, liste, (i, zeile) => {
    if (lauf !== stand.lauf) return; // inzwischen neu gestartet
    stand.zeilen[i] = zeile;
    neu.add(i);
    neuZeichnen();
  });
  if (lauf !== stand.lauf) return;
  await new Promise((weiter) => requestAnimationFrame(weiter)); // letzte Zeilen sind gezeichnet
  zusammenfassungZeigen();
  if (zuviel) {
    $("#zusammenfassung").insertAdjacentHTML("beforeend",
      ` <span class="marke" data-stufe="unklar">nur die ersten ${HOECHSTZAHL} von ${eingaben.length} geprüft</span>`);
  }
  await quelleZeigen();
}

const grundansicht = () => stand.sortierung.spalte === 0 && stand.sortierung.auf && !$("#nur-probleme").checked;

function zeileAusHtml(html) {
  const vorlage = document.createElement("template");
  vorlage.innerHTML = `<table><tbody>${html}</tbody></table>`;
  return vorlage.content.querySelector("tr");
}

function csvHerunterladen() {
  const daten = new Blob([csv(stand.zeilen, quellenText())], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(daten);
  a.download = `bic-pruefung-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function init() {
  $("#hoechstzahl").textContent = HOECHSTZAHL.toLocaleString("de-AT");
  kopfBauen();
  $("#formular").addEventListener("submit", (e) => { e.preventDefault(); pruefen($("#bics").value); });
  // Strg/Cmd + Enter prüft direkt aus dem Textfeld
  $("#bics").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); pruefen($("#bics").value); }
  });
  $("#beispiel").addEventListener("click", () => { $("#bics").value = BEISPIEL; pruefen(BEISPIEL); });
  $("#leeren").addEventListener("click", () => {
    $("#bics").value = "";
    stand.lauf++;
    stand.zeilen = [];
    $("#ergebnis").hidden = true;
    $("#quelle").hidden = true;
    $("#bics").focus();
  });
  $("#datei").addEventListener("change", async (e) => {
    const datei = e.target.files?.[0];
    if (!datei) return;
    $("#bics").value = await datei.text();
    e.target.value = "";
    pruefen($("#bics").value);
  });
  $("#nur-probleme").addEventListener("change", tabelleZeigen);
  $("#csv").addEventListener("click", csvHerunterladen);
  $("#tabelle-kopieren").addEventListener("click", (e) => kopieren(tsv(stand.zeilen, quellenText()), e.currentTarget));
  $("#zeilen").addEventListener("click", (e) => {
    const knopf = e.target.closest("button[data-kopieren]");
    if (knopf) kopieren(knopf.dataset.kopieren, knopf);
  });
  $("#kopfzeile").addEventListener("click", (e) => {
    const knopf = e.target.closest("button[data-spalte]");
    if (!knopf) return;
    const spalte = Number(knopf.dataset.spalte);
    stand.sortierung = { spalte, auf: stand.sortierung.spalte === spalte ? !stand.sortierung.auf : true };
    tabelleZeigen();
  });
  // Flaggen, die es nicht gibt, ausblenden
  $("#zeilen").addEventListener("error", (e) => { if (e.target.matches?.("img.flagge")) e.target.remove(); }, true);

  // Länderliste für die Erklärungen und alle Quellen für die Fußzeile, mit Wiederholung
  ladeMitWiederholung(verzeichnis.laender, (laender) => {
    const codes = Object.keys(laender).sort((a, b) => landName(a).localeCompare(landName(b), "de"));
    if (codes.length) $("#banklaender").textContent = codes.map((cc) => `${landName(cc)} (${cc})`).join(", ");
  });
  ladeMitWiederholung(verzeichnis.quellen, (quellen) => {
    stand.quellen = quellen;
    const jeUrl = new Map([...quellen.values()].map((q) => [q.url, q]));
    $("#quelle-flaggen").insertAdjacentHTML("beforebegin", [...jeUrl.values()].map((q) =>
      `<li><a href="${esc(q.url)}">${esc(q.name.split(" – ")[0])}</a>${q.bedingungen && q.bedingungen !== q.url
        ? ` · <a href="${esc(q.bedingungen)}">Bedingungen</a>` : ""}</li>`).join(""));
  });

  // Vorbelegung über die Adresse: #bics=GIBAATWW,DEUTDEFF
  const vorgabe = new URLSearchParams(location.hash.slice(1)).get("bics");
  if (vorgabe) { $("#bics").value = zerlegen(vorgabe).join("\n"); pruefen(vorgabe); }
}

init();
