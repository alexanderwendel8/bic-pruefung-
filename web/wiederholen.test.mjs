// node --test web/wiederholen.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { ladeMitWiederholung } from "./wiederholen.js";

/** Ersatz für setTimeout: merkt sich die Pausen und führt die Rückrufe sofort aus. */
function uhr() {
  const pausen = [];
  const laeufe = [];
  const warte = (rueckruf, ms) => {
    pausen.push(ms);
    laeufe.push(Promise.resolve().then(rueckruf));
  };
  // jeder Lauf kann einen weiteren anstoßen, deshalb bis zum Ende abarbeiten
  const fertig = async () => {
    for (let i = 0; i < laeufe.length; i++) await laeufe[i];
  };
  return { pausen, warte, fertig };
}

test("gelingt es sofort, wird einmal angewendet und nicht gewartet", async () => {
  const { pausen, warte } = uhr();
  const angewendet = [];
  await ladeMitWiederholung(async () => "da", (x) => angewendet.push(x), [10, 20], warte);
  assert.deepEqual(angewendet, ["da"]);
  assert.deepEqual(pausen, []);
});

test("nach Fehlschlägen wird erneut versucht und dann einmal angewendet", async () => {
  const { pausen, warte, fertig } = uhr();
  const angewendet = [];
  let versuche = 0;
  const laden = async () => {
    versuche++;
    if (versuche < 3) throw new Error("offline");
    return "da";
  };
  await ladeMitWiederholung(laden, (x) => angewendet.push(x), [10, 20, 30], warte);
  await fertig();
  assert.equal(versuche, 3);
  assert.deepEqual(pausen, [10, 20]);
  assert.deepEqual(angewendet, ["da"]);
});

test("sind die Pausen aufgebraucht, wird aufgegeben", async () => {
  const { pausen, warte, fertig } = uhr();
  let versuche = 0;
  const laden = async () => {
    versuche++;
    throw new Error("offline");
  };
  await ladeMitWiederholung(laden, () => assert.fail("darf nicht angewendet werden"), [10, 20], warte);
  await fertig();
  assert.equal(versuche, 3); // erster Versuch und zwei Wiederholungen
  assert.deepEqual(pausen, [10, 20]);
});
