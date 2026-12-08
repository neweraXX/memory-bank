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
  let noCaseOk = 0;
  const withCase = samples.filter((s) => s.expectTop.length > 0).length;
  const withoutCase = samples.length - withCase;
  try {
    assertIndexReady(libraryId);
    for (const s of samples) {
      try {
        const r = await retrieve(s.text, { libraryId });
        const top = r.matches[0];
        const hit = s.expectTop.length > 0 && Boolean(top && s.expectTop.includes(top.caseId));
        if (!s.expectTop.length && r.verdict === "no precedent") noCaseOk++;
        const vOk = r.verdict === s.expectVerdict;
        hits += Number(hit);
        verdictOk += Number(vOk);
        console.log(
          `${libraryId}/${s.label}: top ${top?.caseId ?? "none"}; ${r.verdict} (expected ${s.expectVerdict}); ` +
          `top ${!s.expectTop.length ? "N/A (no case expected)" : hit ? "PASS" : "FAIL"}, verdict ${vOk ? "PASS" : "FAIL"}\n  ` +
          r.matches.slice(0, 3).map((m) => `${m.caseId} ${m.score.toFixed(2)} (sem ${m.signals.semantic.toFixed(2)} kw ${m.signals.keyword.toFixed(2)} attr ${m.signals.attributes.toFixed(2)})`).join(" | "),
        );
      } catch (error) {
        console.error(`${libraryId}/${s.label}: ${error instanceof Error ? error.message : error}`);
      }
    }
  } catch (error) {
    console.error(`${libraryId}: ${error instanceof Error ? error.message : error}`);
  }
  console.log(`${libraryId}: expected case ${withCase}, top-1 hit ${hits}/${withCase}; expected no case ${withoutCase}, no-precedent correct ${noCaseOk}/${withoutCase}; verdict ${verdictOk}/${samples.length}`);
  if (hits !== withCase || noCaseOk !== withoutCase || verdictOk !== samples.length) process.exitCode = 1;
}
