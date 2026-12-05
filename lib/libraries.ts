// Client-safe configuration; case data, vectors and caches stay in server modules.
import forms from "../data/libraries/forms/config.json" with { type: "json" };
import it from "../data/libraries/it/config.json" with { type: "json" };
import support from "../data/libraries/support/config.json" with { type: "json" };

export const LIBRARY_IDS = ["forms", "it", "support"] as const;
export type LibraryId = (typeof LIBRARY_IDS)[number];
export const LIBRARIES = { forms, it, support };

export function isLibraryId(value: unknown): value is LibraryId {
  return typeof value === "string" && LIBRARY_IDS.some((id) => id === value);
}

// Omission defaults to forms. Supplied invalid ids are always rejected.
export function parseLibrary(value: unknown): LibraryId {
  if (value === undefined) return "forms";
  if (!isLibraryId(value)) throw new Error("Unknown library");
  return value;
}

export function libraryHref(path: string, libraryId: LibraryId) {
  return `${path}?library=${libraryId}`;
}
