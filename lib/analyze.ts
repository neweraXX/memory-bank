// AI reads the request; code builds the comparison from saved evidence.
import { getProfile, putProfile } from "./cache.ts";
import { getCase } from "./cases.ts";
import { buildBriefing } from "./briefing.ts";
import { suggestQuestions } from "./suggested-questions.ts";
import { getVotes } from "./feedback.ts";
import { chatJson, embed } from "./llm.ts";
import { rank, verdictFor } from "./search.ts";
import { assertIndexReady } from "./validate-index.ts";
import { profilePrompt } from "./prompts.ts";
import { LIBRARIES, parseLibrary, type LibraryId } from "./libraries.ts";
import type { AnalyzeResult, RequestProfile } from "./types.ts";

interface Options {
  fresh?: boolean;
  libraryId?: LibraryId;
}

export async function analyze(requestText: string, options: Options = {}): Promise<AnalyzeResult> {
  const libraryId = parseLibrary(options.libraryId);
  const start = Date.now();
  const { profile, matches, verdict, model, cachedProfile } = await retrieve(requestText, options);
  const retrieved = Date.now();
  const closest = verdict === "no precedent" ? undefined : getCase(matches[0]?.caseId, libraryId);
  const briefing = buildBriefing(profile, verdict, closest, libraryId);
  const suggestedQuestions = await suggestQuestions(requestText, matches, verdict, libraryId);
  return {
    profile, matches, briefing, suggestedQuestions, model,
    timingsMs: { retrieve: retrieved - start, briefing: Date.now() - retrieved },
    cached: cachedProfile,
  };
}

export async function retrieve(requestText: string, options: Options = {}) {
  const libraryId = parseLibrary(options.libraryId);
  // Refuse an incomplete index before spending an API call.
  assertIndexReady(libraryId);
  const votesP = getVotes(libraryId);
  const { profile, vector, model, cachedProfile } = await readRequest(requestText, options);
  const matches = rank(profile, requestText, vector, await votesP, 5, libraryId);
  return { profile, matches, verdict: verdictFor(matches), model, cachedProfile };
}

// Read and cache the request profile/vector before applying any ranking.
export async function readRequest(requestText: string, options: Options = {}) {
  const libraryId = parseLibrary(options.libraryId);
  let hit = options.fresh ? undefined : getProfile(requestText, libraryId);
  const cachedProfile = Boolean(hit);
  if (!hit) {
    const [{ profile, model }, [vector]] = await Promise.all([profileRequest(requestText, libraryId), embed([requestText])]);
    hit = { profile, vector, model };
    putProfile(requestText, hit, libraryId);
  }
  return { ...hit, cachedProfile };
}

async function profileRequest(text: string, libraryId: LibraryId) {
  const { data, model } = await chatJson<RequestProfile>([
    { role: "system", content: profilePrompt(libraryId) },
    { role: "user", content: text },
  ]);
  const profile: RequestProfile = {
    summary: typeof data.summary === "string" ? data.summary.trim() : "",
    type: LIBRARIES[libraryId].workTypes.includes(data.type) ? data.type : "Other",
    systems: Array.isArray(data.systems) ? data.systems.map(String) : [],
    volume: num(data.volume),
    volumeUnit: data.volumeUnit ? String(data.volumeUnit) : undefined,
    deadlineDays: num(data.deadlineDays),
    languages: Array.isArray(data.languages) && data.languages.length ? data.languages.map(String) : undefined,
    region: data.region ? String(data.region) : undefined,
    tags: Array.isArray(data.tags) ? data.tags.map((x) => String(x).toLowerCase()).slice(0, 8) : [],
  };
  return { profile, model };
}

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : undefined);
