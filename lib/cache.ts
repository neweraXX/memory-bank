// Two-level cache for the expensive, deterministic-enough LLM steps.
//   - data/libraries/<id>/precomputed.json: optional generated sample results.
//   - an in-process Map for anything else seen during the life of the server.
// Ranking is never cached: it must react to new team feedback immediately.
// Briefings include ordered case ids, verdict and data/prompt versions in their key.

import { createHash } from "node:crypto";
import { LIBRARY_DATA } from "./library-data.ts";
import { LIBRARIES, LIBRARY_IDS, type LibraryId } from "./libraries.ts";
import { profilePrompt, briefingPrompt } from "./prompts.ts";
import { env } from "./env.ts";
import type { Briefing, RequestProfile } from "./types.ts";

export interface CachedProfile {
  profile: RequestProfile;
  vector: number[];
  model: string;
}
export interface CachedBriefing {
  briefing: Briefing;
  dropped: number;
  model: string;
}

interface Store {
  profiles: Record<string, CachedProfile>;
  briefings: Record<string, CachedBriefing>;
}

const runtime: Store = { profiles: {}, briefings: {} };
const fileFor = (libraryId: LibraryId) => LIBRARY_DATA[libraryId].precomputed as unknown as Store;

export const hashText = (text: string) =>
  createHash("sha256").update(text.trim().replace(/\s+/g, " ").toLowerCase()).digest("hex").slice(0, 20);

export function cacheVersion(data: unknown, prompts: unknown): string {
  return createHash("sha256").update(JSON.stringify({ data, prompts })).digest("hex").slice(0, 20);
}

const config = env();
export function libraryCacheVersion(libraryId: LibraryId = "forms") {
  const { cases, people, index } = LIBRARY_DATA[libraryId];
  return cacheVersion(
    { cases, people, index, library: LIBRARIES[libraryId] },
    {
      profile: profilePrompt(libraryId),
      briefings: (["strong precedent", "partial precedent", "no precedent"] as const).map((v) => briefingPrompt(v, libraryId)),
      verification: "source-id-existence-v3-ai-row-cites",
      // Chat settings differ between build and host; only embedding settings affect vectors.
      models: [config.embedModel, config.embedDimensions],
    },
  );
}
const versions = Object.fromEntries(LIBRARY_IDS.map((id) => [id, libraryCacheVersion(id)])) as Record<LibraryId, string>;
export const CACHE_VERSION = versions.forms;
export const profileKey = (text: string, version?: string, libraryId: LibraryId = "forms") => `${libraryId}|${version ?? versions[libraryId]}|${hashText(text)}`;
export const briefingKey = (text: string, caseIds: string[], verdict: Briefing["verdict"], version?: string, libraryId: LibraryId = "forms") =>
  `${profileKey(text, version, libraryId)}|${caseIds.join(",")}|${verdict}`;

export function getProfile(text: string, libraryId: LibraryId = "forms"): CachedProfile | undefined {
  const file = fileFor(libraryId);
  const k = profileKey(text, undefined, libraryId);
  return runtime.profiles[k] ?? file.profiles?.[k];
}
export function putProfile(text: string, v: CachedProfile, libraryId: LibraryId = "forms") {
  runtime.profiles[profileKey(text, undefined, libraryId)] = v;
}

export function getBriefing(key: string, libraryId: LibraryId = "forms"): CachedBriefing | undefined {
  if (!key.startsWith(`${libraryId}|`)) return undefined;
  const file = fileFor(libraryId);
  return runtime.briefings[key] ?? file.briefings?.[key];
}
export function putBriefing(key: string, v: CachedBriefing) {
  runtime.briefings[key] = v;
}

// Used by the precompute script to dump what was computed in this process.
export function dumpRuntime(libraryId: LibraryId = "forms"): Store {
  const onlyLibrary = <T,>(entries: Record<string, T>) => Object.fromEntries(Object.entries(entries).filter(([key]) => key.startsWith(`${libraryId}|`)));
  return { profiles: onlyLibrary(runtime.profiles), briefings: onlyLibrary(runtime.briefings) };
}
