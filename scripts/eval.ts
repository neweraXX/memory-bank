// Retrieval eval: does the right past case come first, and is the precedent
// verdict right (including saying "no precedent" when there is none)?
//   npm run eval

import { retrieve } from "../lib/analyze.ts";
import { LIBRARY_DATA } from "../lib/library-data.ts";
import { assertIndexReady } from "../lib/validate-index.ts";
import { selectedLibraries } from "./libraries.ts";

for (const libraryId of selectedLibraries()) {
  const { samples } = LIBRARY_DATA[libraryId];
  let hits = 0;
  let verdictOk = 0;
  try {
    assertIndexReady(libraryId);
    for (const s of samples) {
      try {
        const r = await retrieve(s.text, { libraryId });
        const top = r.matches[0];
        const hit = !s.expectTop.length || Boolean(top && s.expectTop.includes(top.caseId));
        const vOk = r.verdict === s.expectVerdict;
        hits += Number(hit);
        verdictOk += Number(vOk);
        console.log(
          `${libraryId}/${s.label}: top ${top?.caseId ?? "none"}; ${r.verdict} (expected ${s.expectVerdict}); ` +
          `top ${hit ? "PASS" : "FAIL"}, verdict ${vOk ? "PASS" : "FAIL"}\n  ` +
          r.matches.slice(0, 3).map((m) => `${m.caseId} ${m.score.toFixed(2)} (sem ${m.signals.semantic.toFixed(2)} kw ${m.signals.keyword.toFixed(2)} attr ${m.signals.attributes.toFixed(2)})`).join(" | "),
        );
      } catch (error) {
        console.error(`${libraryId}/${s.label}: ${error instanceof Error ? error.message : error}`);
      }
    }
  } catch (error) {
    console.error(`${libraryId}: ${error instanceof Error ? error.message : error}`);
  }
  console.log(`${libraryId}: top-1 hit ${hits}/${samples.length}; verdict ${verdictOk}/${samples.length}`);
  if (hits !== samples.length || verdictOk !== samples.length) process.exitCode = 1;
}
