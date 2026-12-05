// Two-level cache for the expensive, deterministic-enough LLM steps.
//   - data/precomputed.json: optional generated results for sample requests.
//   - an in-process Map for anything else seen during the life of the server.
// Ranking is never cached: it must react to new team feedback immediately.
// Briefings include ordered case ids, verdict and data/prompt versions in their key.

import { createHash } from "node:crypto";
import precomputed from "../data/precomputed.json" with { type: "json" };
import cases from "../data/cases.json" with { type: "json" };
import people from "../data/people.json" with { type: "json" };
import index from "../data/index.json" with { type: "json" };
import { PROFILE_PROMPT, briefingPrompt } from "./prompts.ts";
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

const file = precomputed as unknown as Store;
const runtime: Store = { profiles: {}, briefings: {} };

export const hashText = (text: string) =>
  createHash("sha256").update(text.trim().replace(/\s+/g, " ").toLowerCase()).digest("hex").slice(0, 20);

export function cacheVersion(data: unknown, prompts: unknown): string {
  return createHash("sha256").update(JSON.stringify({ data, prompts })).digest("hex").slice(0, 20);
}

const config = env();
export const CACHE_VERSION = cacheVersion(
  { cases, people, index },
  {
    profile: PROFILE_PROMPT,
    briefings: (["strong precedent", "partial precedent", "no precedent"] as const).map(briefingPrompt),
    verification: "source-id-existence-v2-no-precedent-empty",
    // Only what changes the vectors. Chat model settings stay out on purpose: they differ between
    // the build machine and the host, and would silently disable every precomputed sample.
    models: [config.embedModel, config.embedDimensions],
  },
);
export const profileKey = (text: string, version = CACHE_VERSION) => `${version}|${hashText(text)}`;
export const briefingKey = (text: string, caseIds: string[], verdict: Briefing["verdict"], version = CACHE_VERSION) =>
  `${profileKey(text, version)}|${caseIds.join(",")}|${verdict}`;

export function getProfile(text: string): CachedProfile | undefined {
  const k = profileKey(text);
  return runtime.profiles[k] ?? file.profiles?.[k];
}
export function putProfile(text: string, v: CachedProfile) {
  runtime.profiles[profileKey(text)] = v;
}

export function getBriefing(key: string): CachedBriefing | undefined {
  return runtime.briefings[key] ?? file.briefings?.[key];
}
export function putBriefing(key: string, v: CachedBriefing) {
  runtime.briefings[key] = v;
}

// Used by the precompute script to dump what was computed in this process.
export function dumpRuntime(): Store {
  return runtime;
}
