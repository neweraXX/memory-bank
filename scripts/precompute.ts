// Precompute only profiles + vectors into each library's precomputed.json,
// to reduce API calls for matching requests when generated results are available.
//   npm run precompute
// Paced to stay under Gemini free-tier limits (5 requests/minute/model).

import { writeFileSync } from "node:fs";
import { analyze } from "../lib/analyze.ts";
import { dumpRuntime } from "../lib/cache.ts";
import { LIBRARY_DATA } from "../lib/library-data.ts";
import { selectedLibraries } from "./libraries.ts";

let attempted = 0;
for (const libraryId of selectedLibraries()) {
  for (const s of LIBRARY_DATA[libraryId].samples) {
    if (attempted++) await new Promise((r) => setTimeout(r, 25_000));
    const r = await analyze(s.text, { fresh: true, libraryId });
    console.log(
      `${libraryId}/${s.label}: profile + vector computed; ${r.suggestedQuestions.length} filtered questions`,
    );
  }

  const out = dumpRuntime(libraryId);
  writeFileSync(`data/libraries/${libraryId}/precomputed.json`, JSON.stringify(out));
  console.log(`${libraryId}: saved ${Object.keys(out.profiles).length} profiles + vectors, ${Object.keys(out.suggestions).length} question sets`);
}
