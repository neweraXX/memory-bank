import { createHash } from "node:crypto";
import { LIBRARY_DATA } from "./library-data.ts";
import type { LibraryId } from "./libraries.ts";
import { getCases, caseText } from "./cases.ts";
import { env } from "./env.ts";

export function validateIndexIds(caseIds: string[], entries: { id: string }[]): string[] {
  const expected = new Set(caseIds);
  const actual = new Set(entries.map((e) => e.id));
  const errors: string[] = [];
  if (actual.size !== entries.length) errors.push("Duplicate case ids in index.json");
  for (const id of expected) if (!actual.has(id)) errors.push(`Missing index entry: ${id}`);
  for (const id of actual) if (!expected.has(id)) errors.push(`Unknown index entry: ${id}`);
  return errors;
}

export function assertIndexReady(libraryId: LibraryId = "forms") {
  const CASES = getCases(libraryId);
  const index = LIBRARY_DATA[libraryId].index;
  const entries = index.entries as { id: string; textHash?: string; vector?: number[] }[];
  const errors = validateIndexIds(
    CASES.map((c) => c.id),
    entries,
  );
  if (index.model !== env().embedModel || index.dimensions !== env().embedDimensions)
    errors.push("Index embedding model or dimensions do not match configuration");
  for (const entry of entries) {
    const c = CASES.find((c) => c.id === entry.id);
    if (c && entry.textHash !== createHash("sha256").update(caseText(c)).digest("hex").slice(0, 16)) {
      errors.push(`Stale case text: ${entry.id}`);
    }
    if (entry.vector?.length !== env().embedDimensions || !entry.vector?.every(Number.isFinite))
      errors.push(`Invalid vector: ${entry.id}`);
  }
  if (errors.length) throw new Error(`Case index is not ready. Rebuild ${libraryId} before analysis. ${errors.join("; ")}`);
}
