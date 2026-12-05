// Generate real embeddings only; all libraries, or --library <id>.
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { getCases, caseText } from "../lib/cases.ts";
import { embed } from "../lib/llm.ts";
import { env } from "../lib/env.ts";
import { selectedLibraries } from "./libraries.ts";

for (const libraryId of selectedLibraries()) {
  const cases = getCases(libraryId);
  const texts = cases.map(caseText);
  const vectors = await embed(texts);

  const index = {
    model: env().embedModel,
    dimensions: env().embedDimensions,
    builtAt: new Date().toISOString(),
    entries: cases.map((c, i) => ({
      id: c.id,
      textHash: createHash("sha256").update(texts[i]).digest("hex").slice(0, 16),
      // 5 decimals is plenty for cosine similarity and keeps the file small.
      vector: vectors[i].map((x) => Math.round(x * 1e5) / 1e5),
    })),
  };

  writeFileSync(`data/libraries/${libraryId}/index.json`, JSON.stringify(index));
  console.log(`${libraryId}: indexed ${index.entries.length} cases (${index.model}, ${index.dimensions} dims)`);
}
