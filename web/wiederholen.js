// Lädt etwas und versucht es nach einem Fehlschlag erneut. Ohne DOM, damit es testbar ist.

/** Pausen zwischen den Versuchen in Millisekunden; danach wird aufgegeben. */
export const PAUSEN = [2000, 5000, 15000, 60000];

/**
 * Führt `laden()` aus und ruft bei Erfolg einmal `anwenden(ergebnis)` auf. Schlägt `laden`
 * fehl, folgt nach der nächsten Pause ein weiterer Versuch, bis die Pausen aufgebraucht sind.
 * `warte` ist austauschbar (Tests).
 */
export function ladeMitWiederholung(laden, anwenden, pausen = PAUSEN, warte = setTimeout) {
  const versuch = (nummer) =>
    laden().then(anwenden, () => {
      if (nummer < pausen.length) warte(() => versuch(nummer + 1), pausen[nummer]);
    });
  return versuch(0);
}
