// Cache request profiles, vectors and filtered question suggestions. Ranking and briefings run on every request.
import { createHash } from "node:crypto";
import { LIBRARY_DATA } from "./library-data.ts";
import { LIBRARIES, LIBRARY_IDS, type LibraryId } from "./libraries.ts";
import { profilePrompt } from "./prompts.ts";
import { env } from "./env.ts";
import type { RequestProfile, SuggestedQuestion } from "./types.ts";

export interface CachedProfile {
  profile: RequestProfile;
  vector: number[];
  model: string;
}
interface Store {
  profiles: Record<string, CachedProfile>;
  suggestions: Record<string, SuggestedQuestion[]>;
}
const runtime: Store = { profiles: {}, suggestions: {} };
// Legacy files may also contain briefings. They are never read.
const fileFor = (libraryId: LibraryId) => LIBRARY_DATA[libraryId].precomputed as unknown as Store;

export const hashText = (text: string) =>
  createHash("sha256").update(text.trim().replace(/\s+/g, " ").toLowerCase()).digest("hex").slice(0, 20);

export function cacheVersion(data: unknown, prompts: unknown): string {
  return createHash("sha256").update(JSON.stringify({ data, prompts })).digest("hex").slice(0, 20);
}

const config = env();
export function libraryCacheVersion(libraryId: LibraryId = "forms") {
  return cacheVersion(
    { library: LIBRARIES[libraryId] },
    {
      schema: "request-profile-vector-v1",
      profile: profilePrompt(libraryId),
      models: [config.embedModel, config.embedDimensions],
    },
  );
}
const versions = Object.fromEntries(LIBRARY_IDS.map((id) => [id, libraryCacheVersion(id)])) as Record<LibraryId, string>;
export const profileKey = (text: string, version?: string, libraryId: LibraryId = "forms") => `${libraryId}|${version ?? versions[libraryId]}|${hashText(text)}`;
export function suggestionKey(request: string, cases: { id: string; score: number }[], verdict: string, prompt: string, libraryId: LibraryId) {
  const promptVersion = cacheVersion(prompt, "question-suggestions-v1");
  const caseLevel = cases.map((c) => `${c.id}:${c.score.toFixed(3)}`).join(",");
  return `${libraryId}|${promptVersion}|${hashText(request)}|${verdict}|${caseLevel}`;
}

export function getProfile(text: string, libraryId: LibraryId = "forms"): CachedProfile | undefined {
  const k = profileKey(text, undefined, libraryId);
  return runtime.profiles[k] ?? fileFor(libraryId).profiles?.[k];
}
export function putProfile(text: string, v: CachedProfile, libraryId: LibraryId = "forms") {
  runtime.profiles[profileKey(text, undefined, libraryId)] = v;
}

export function dumpRuntime(libraryId: LibraryId = "forms"): Store {
  return {
    profiles: Object.fromEntries(Object.entries(runtime.profiles).filter(([key]) => key.startsWith(`${libraryId}|`))),
    suggestions: Object.fromEntries(Object.entries(runtime.suggestions).filter(([key]) => key.startsWith(`${libraryId}|`))),
  };
}

export function getSuggestions(key: string): unknown {
  return runtime.suggestions[key] ?? (LIBRARY_DATA[key.split("|", 1)[0] as LibraryId].precomputed as unknown as Store).suggestions?.[key];
}
export function putSuggestions(key: string, suggestions: SuggestedQuestion[]) {
  runtime.suggestions[key] = suggestions;
}
