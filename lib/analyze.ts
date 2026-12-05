// Retrieval chooses cases and verdicts. AI drafts text; verification checks source
// ids exist, not whether a source actually supports the text.
import { briefingKey, getBriefing, getProfile, putBriefing, putProfile } from "./cache.ts";
import { getCase } from "./cases.ts";
import { compare } from "./diff.ts";
import { getVotes } from "./feedback.ts";
import { chatJson, embed } from "./llm.ts";
import { rank, verdictFor } from "./search.ts";
import { assertIndexReady } from "./validate-index.ts";
import { profilePrompt, briefingPrompt } from "./prompts.ts";
import { LIBRARIES, parseLibrary, type LibraryId } from "./libraries.ts";
import {
  type AnalyzeResult,
  type Briefing,
  type Cited,
  type Difference,
  type PastCase,
  type RequestProfile,
  type Risk,
} from "./types.ts";

interface Options {
  fresh?: boolean;
  libraryId?: LibraryId;
}

// Apply this after cache reads too: weak matches must not become a suggested plan.
export function applyVerdict(briefing: Briefing, verdict: Briefing["verdict"]): Briefing {
  const openQuestions = briefing.openQuestions.map(asText).filter(Boolean).slice(0, 5);
  if (verdict !== "no precedent") return { ...briefing, verdict, openQuestions };
  return {
    verdict,
    headline: "No similar case was found in this library.",
    howItWent: [],
    differences: [],
    plan: [],
    reuse: [],
    lessons: [],
    openQuestions: openQuestions.length
      ? openQuestions
      : ["What needs to be delivered, and who will review it?", "Which systems, constraints and deadline apply?"],
  };
}

export async function analyze(requestText: string, options: Options = {}): Promise<AnalyzeResult> {
  const libraryId = parseLibrary(options.libraryId);
  const timingsMs: Record<string, number> = {};
  const start = Date.now();
  const { profile, matches, verdict, model, cachedProfile } = await retrieve(requestText, options);
  timingsMs.retrieve = Date.now() - start;
  const top = matches.slice(0, 3).map((m) => getCase(m.caseId, libraryId)!);
  const ruleDiffs = verdict === "no precedent" || !top[0] ? [] : compare(profile, top[0], libraryId);
  const key = briefingKey(
    requestText,
    top.map((c) => c.id),
    verdict,
    undefined,
    libraryId,
  );
  let written = options.fresh ? undefined : getBriefing(key, libraryId);
  const cachedBriefing = Boolean(written);
  if (!written) {
    const writingStart = Date.now();
    const cases = verdict === "no precedent" ? [] : top;
    const response = await chatJson<RawBriefing>(
      [
        { role: "system", content: briefingPrompt(verdict, libraryId) },
        {
          role: "user",
          content: JSON.stringify({
            newRequest: requestText,
            requestProfile: profile,
            ruleBasedDifferences: ruleDiffs,
            pastCases: cases,
          }),
        },
      ],
      { timeoutMs: 90_000 },
    );
    written = { ...verify(response.data, verdict, cases, ruleDiffs), model: response.model };
    putBriefing(key, written);
    timingsMs.briefing = Date.now() - writingStart;
  }
  const briefing = applyVerdict(
    {
      ...written.briefing,
      // The model sometimes echoes a rule-based row it was told not to repeat: keep the rule's version.
      differences: [
        ...ruleDiffs,
        ...written.briefing.differences.filter(
          (d) => d.source === "ai" && !ruleDiffs.some((r) => r.dimension === d.dimension),
        ),
      ],
    },
    verdict,
  );
  return {
    profile,
    matches,
    briefing,
    droppedCitations: written.dropped,
    timingsMs,
    model: written.model || model,
    cached: cachedProfile && cachedBriefing,
  };
}

export async function retrieve(requestText: string, options: Options = {}) {
  const libraryId = parseLibrary(options.libraryId);
  // Empty files are deliberate placeholders until rebuilt with a real key.
  // Do not spend an API call or present incomplete ranking as a valid verdict.
  assertIndexReady(libraryId);
  let hit = options.fresh ? undefined : getProfile(requestText, libraryId);
  const cachedProfile = Boolean(hit);
  const votesP = getVotes(libraryId);
  if (!hit) {
    const [{ profile, model }, [vector]] = await Promise.all([profileRequest(requestText, libraryId), embed([requestText])]);
    hit = { profile, vector, model };
    putProfile(requestText, hit, libraryId);
  }
  const matches = rank(hit.profile, requestText, hit.vector, await votesP, 5, libraryId);
  return { profile: hit.profile, matches, verdict: verdictFor(matches), model: hit.model, cachedProfile };
}

async function profileRequest(text: string, libraryId: LibraryId) {
  const { data, model } = await chatJson<RequestProfile>([
    { role: "system", content: profilePrompt(libraryId) },
    { role: "user", content: text },
  ]);
  const profile: RequestProfile = {
    summary: asText(data.summary),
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

interface RawBriefing {
  headline: string;
  howItWent: Cited[];
  extraDifferences: { dimension: string; before: string; now: string; risk: Risk; note: string; cites?: string[] }[];
  plan: Cited[];
  reuse: { artifact: string; fromCase: string; why: string }[];
  lessons: (Cited & { from: string })[];
  openQuestions: string[];
}

function asText(x: unknown): string {
  if (typeof x === "string") return x.trim();
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    const value = o.question ?? o.text ?? o.q ?? Object.values(o).find((y) => typeof y === "string");
    return typeof value === "string" ? value.trim() : "";
  }
  return "";
}

// Source ids already show as buttons under each line; repeating them inside the sentence is noise.
const dropInlineIds = (text: string) => text.replace(/\s*\((?:(?:KF|KST|SUP)-\d+(?:#\d+)?(?:,\s*)?)+\)/g, "");
export function verify(raw: RawBriefing, verdict: Briefing["verdict"], cases: PastCase[], ruleDiffs: Difference[]) {
  const allowed = new Set(cases.flatMap((c) => [c.id, ...c.timeline.map((e) => e.id)]));
  let dropped = 0;
  const cleanCites = (cites: unknown): string[] => {
    const list = Array.isArray(cites) ? cites.map(String) : [];
    const ok = list.filter((id) => allowed.has(id));
    dropped += list.length - ok.length;
    return [...new Set(ok)];
  };
  const keepCited = <T extends { text?: string; cites?: unknown }>(items: T[] = []) =>
    items
      .map((item) => ({ ...item, text: dropInlineIds(asText(item.text)), cites: cleanCites(item.cites) }))
      .filter((item) => {
        if (item.text && item.cites.length) return true;
        dropped++;
        return false;
      });
  const people = new Map(cases.flatMap((c) => [c.owner, ...c.team]).map((p) => [p.name, p]));
  const artifacts = new Map(
    cases.flatMap((c) => c.artifacts.map((a) => [`${c.id}|${a.name.toLowerCase()}`, { a, c }])),
  );
  const extra: Difference[] = (raw.extraDifferences ?? []).slice(0, 3).flatMap((d) => {
    const cites = cleanCites(d.cites);
    if (!cites.length) {
      dropped++;
      return [];
    }
    const risk: Risk = ["high", "medium", "low"].includes(d.risk) ? d.risk : "medium";
    return [{ dimension: d.dimension, before: d.before, now: d.now, risk, note: d.note, source: "ai" as const, cites }];
  });
  const briefing: Briefing = {
    verdict,
    headline: asText(raw.headline),
    howItWent: keepCited(raw.howItWent),
    differences: [...ruleDiffs, ...extra],
    plan: keepCited(raw.plan),
    reuse: (raw.reuse ?? []).flatMap((r) => {
      const hit = artifacts.get(`${r.fromCase}|${String(r.artifact).toLowerCase()}`);
      if (!hit) {
        dropped++;
        return [];
      }
      return [{ artifact: hit.a.name, fromCase: hit.c.id, why: asText(r.why) }];
    }),
    lessons: keepCited(raw.lessons).map((l) => ({
      ...l,
      from: String(l.from ?? ""),
      personLeft: people.get(l.from)?.status === "left",
    })),
    openQuestions: (raw.openQuestions ?? []).map(asText).filter(Boolean),
  };
  return { briefing: applyVerdict(briefing, verdict), dropped };
}
