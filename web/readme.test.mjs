// node --test web/readme.test.mjs
// Regel: README und Änderungsprotokoll gibt es auf Deutsch und Englisch, und beide Fassungen
// werden immer gemeinsam gepflegt. Der Test kann die Übersetzung nicht prüfen, aber den
// Aufbau: gleiche Zeilenarten in gleicher Reihenfolge, gleiche Linkziele und Code-Stellen.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const lies = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

const zeilenart = (zeile) => {
  if (zeile.trim() === "") return "leer";
  return zeile.match(/^(#+ |\s*[-*] |\s*\d+\. |\||```|> )/)?.[1].trim() ?? "text";
};
const aufbau = (text) => text.split("\n").map(zeilenart);
// Die Sprachumschaltung verweist jeweils auf die andere Datei und ist ausgenommen. Verweise
// auf ein zweisprachiges Dokument dürfen in die jeweilige Sprachfassung führen
// (README.en.md -> CHANGELOG.en.md) und gelten als gleich.
const linkziele = (text, name) =>
  [...text.matchAll(/\]\(([^)]+)\)|<(https?:[^>]+)>/g)]
    .map((m) => (m[1] ?? m[2]).replace(/^(README|CHANGELOG)\.en\.md$/, "$1.md"))
    .filter((ziel) => ziel !== `${name}.md`);
const code = (text) => [...text.matchAll(/`[^`\n]+`/g)].map((m) => m[0]);

for (const name of ["README", "CHANGELOG"]) {
  const de = lies(`${name}.md`);
  const en = lies(`${name}.en.md`);

  test(`${name}: beide Fassungen haben denselben Aufbau`, () => {
    assert.deepEqual(aufbau(en), aufbau(de));
  });

  test(`${name}: beide Fassungen haben dieselben Linkziele und Code-Stellen`, () => {
    assert.deepEqual(linkziele(en, name), linkziele(de, name));
    assert.deepEqual(code(en), code(de));
  });

  test(`${name}: beide Fassungen verweisen aufeinander`, () => {
    assert.ok(de.includes(`[English](${name}.en.md)`));
    assert.ok(en.includes(`[Deutsch](${name}.md)`));
  });
}

test("CHANGELOG: Tage absteigend, in beiden Fassungen dieselben", () => {
  const MONATE = [
    ["Januar", "January"], ["Februar", "February"], ["März", "March"], ["April", "April"],
    ["Mai", "May"], ["Juni", "June"], ["Juli", "July"], ["August", "August"],
    ["September", "September"], ["Oktober", "October"], ["November", "November"], ["Dezember", "December"],
  ];
  const tage = (text, sprache) =>
    [...text.matchAll(/^## (\d+)\.? (\S+) (\d{4})$/gm)].map(([, tag, monat, jahr]) => {
      const m = MONATE.findIndex((paar) => paar[sprache] === monat) + 1;
      assert.ok(m > 0, `unbekannter Monat: ${monat}`);
      return `${jahr}-${String(m).padStart(2, "0")}-${tag.padStart(2, "0")}`;
    });
  const de = tage(lies("CHANGELOG.md"), 0);
  assert.ok(de.length > 0);
  assert.deepEqual(tage(lies("CHANGELOG.en.md"), 1), de);
  assert.deepEqual(de, [...de].sort().reverse());
});
