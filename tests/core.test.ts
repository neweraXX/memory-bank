import { caseLabel } from "../lib/labels.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "../lib/diff.ts";
import { CASES, getCases } from "../lib/cases.ts";
import { analyze } from "../lib/analyze.ts";
import { buildBriefing } from "../lib/briefing.ts";
import { commonConfirmations } from "../lib/confirmations.ts";
import { filterSuggestedQuestions, QUESTION_PROMPT, suggestQuestions } from "../lib/suggested-questions.ts";
import { THRESHOLDS } from "../lib/thresholds.ts";
import { putSuggestions, suggestionKey } from "../lib/cache.ts";
import { cacheVersion, profileKey, getProfile } from "../lib/cache.ts";
import { LIBRARY_IDS } from "../lib/libraries.ts";
import { LIBRARY_DATA } from "../lib/library-data.ts";
import { validateIndexIds } from "../lib/validate-index.ts";
import samples from "../data/libraries/forms/samples.json" with { type: "json" };
import index from "../data/libraries/forms/index.json" with { type: "json" };
import { WORK_TYPES, type RequestProfile } from "../lib/types.ts";

const profile: RequestProfile = {
  summary: "AI text must not be displayed",
  type: "New form build", systems: [], tags: [], volume: 200, volumeUnit: "questions",
};

test("volume is compared only when both units are known and equal", () => {
  assert.equal(compare(profile, CASES[0]).some((d) => d.dimension === "Volume"), false);
  assert.equal(compare({ ...profile, volumeUnit: undefined }, CASES[0]).some((d) => d.dimension === "Volume"), false);
  assert.equal(compare({ ...profile, volumeUnit: " PAGES " }, CASES[0]).find((d) => d.dimension === "Volume")?.risk, "high");
});

test("briefings copy first/last notes, lessons and artifact summaries exactly in every library", () => {
  for (const libraryId of LIBRARY_IDS) for (const c of getCases(libraryId)) {
    for (const verdict of ["strong precedent", "partial precedent"] as const) {
      const b = buildBriefing(profile, verdict, c, libraryId);
      const notes = c.timeline.filter((_, i, all) => i === 0 || i === all.length - 1);
      assert.deepEqual(b.howItWent, notes.map((e) => ({ text: e.text, cites: [e.id], date: e.date, author: e.author })));
      assert.deepEqual(b.lessons.map((l) => l.text), c.lessons);
      assert.ok(b.lessons.every((l) => l.cites.length === 1 && l.cites[0] === c.id));
      assert.deepEqual(b.reuse, c.artifacts.map((a) => ({ artifact: a.name, fromCase: c.id, why: a.summary })));
      assert.ok(b.headline.includes(c.title) && b.headline.includes(caseLabel(c.id)) && b.headline.includes(String(c.estimateDays)) && b.headline.includes(String(c.actualDays)) && b.headline.includes(c.outcome));
      assert.deepEqual(b.differences, compare(profile, c, libraryId));
      if (verdict === "partial precedent") {
        assert.match(b.headline, /^Some overlap found/);
        assert.deepEqual(b.plan, []);
        assert.deepEqual(b.openQuestions, [...commonConfirmations(profile), ...(c.askClient ?? []).map((s) => `Ask the client: ${s} — check whether this applies`), ...(c.teamChecks ?? []).map((s) => `Team check: ${s} — check whether this applies`)]);
      } else {
        assert.deepEqual(b.plan, [...(c.askClient ?? []).map((text) => ({ text: text[0].toUpperCase() + text.slice(1), cites: [c.id], confirmationType: "Ask the client" })), ...(c.teamChecks ?? []).map((text) => ({ text, cites: [c.id], confirmationType: "Team check" }))]);
        assert.deepEqual(b.openQuestions, commonConfirmations(profile));
      }
    }
  }
});

test("no precedent exposes no past case content; strong without saved checks has no plan", () => {
  const b = buildBriefing(profile, "no precedent", CASES[0]);
  for (const key of ["howItWent", "plan", "reuse", "lessons", "differences"] as const) assert.deepEqual(b[key], []);
  assert.deepEqual(b.openQuestions, commonConfirmations(profile));
  assert.equal(b.headline, "No similar case was found in this library.");
  assert.deepEqual(buildBriefing(profile, "strong precedent", { ...CASES[0], askClient: undefined, teamChecks: undefined }).plan, []);
  assert.ok(CASES.every((c) => (c.askClient?.length ?? 0) >= 1 && (c.teamChecks?.length ?? 0) >= 1));
  assert.ok(getCases("it").concat(getCases("support")).every((c) => !c.askClient && !c.teamChecks));
});

test("missing deadline adds a medium rule warning and past timing is not an estimate", () => {
  const row = compare(profile, CASES[0]).find((d) => d.dimension === "Deadline")!;
  assert.equal(row.risk, "medium");
  assert.equal(row.now, "Not stated");
  assert.match(row.note, /how many working days.*before promising/);
  assert.match(row.note, /not an estimate/);
  const system = compare({ ...profile, systems: ["Unrecorded tool"] }, CASES[0]).find((d) => d.dimension === "Systems")!;
  assert.equal(system.before, "Not recorded");
  assert.doesNotMatch(system.note, /did not involve/);
});

test("analyze calls chat to read request and suggest questions, then rebuilds briefing on a cache hit", async (t) => {
  const savedKey = process.env.LLM_API_KEY;
  const savedBase = process.env.LLM_BASE_URL;
  process.env.LLM_API_KEY = "fake-test-key";
  process.env.LLM_BASE_URL = "http://test.invalid";
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    calls.push({ url, body });
    if (String(url).endsWith("/chat/completions")) {
      const messages = body.messages as { role: string; content: string }[];
      const isProfile = messages[0].content.includes("You extract a request");
      const suggestionInput = isProfile ? null : JSON.parse(messages[1].content) as { notes: { id: string }[] };
      const payload = isProfile ? profile : { questions: [{ question: "Which delivery date should we plan around?", noteId: suggestionInput?.notes[0]?.id }] };
      return Response.json({ model: "profile-test", choices: [{ message: { content: JSON.stringify(payload) } }] });
    }
    assert.ok(url.endsWith("/embeddings"), url);
    return Response.json({ data: [{ embedding: index.entries[0].vector }] });
  });
  const request = "Please turn our subscription booklet into a new form with investor paths for this regression test.";
  try {
    const first = await analyze(request, { fresh: true });
    assert.equal(calls.filter((c) => c.url.endsWith("/chat/completions")).length, 2);
    assert.equal(calls.length, 3);
    const chatCalls = calls.filter((c) => c.url.endsWith("/chat/completions"));
    assert.deepEqual((chatCalls[0].body.messages as { content: string }[])[1].content, request);
    assert.match((chatCalls[1].body.messages as { content: string }[])[0].content, /decide whether a date can be promised/);
    assert.equal(first.cached, false);
    assert.notEqual(first.briefing.verdict, "no precedent");
    first.briefing.headline = "corrupted returned briefing";
    first.briefing.plan.push({ text: "not saved", cites: [] });
    const second = await analyze(request);
    assert.equal(second.cached, true);
    assert.equal(calls.length, 3);
    assert.notEqual(second.briefing.headline, first.briefing.headline);
    assert.ok(second.briefing.plan.every((p) => p.text !== "not saved"));
    assert.deepEqual(second.briefing, buildBriefing(second.profile, second.briefing.verdict, CASES.find((c) => c.id === second.matches[0].caseId)));
  } finally {
    if (savedKey === undefined) delete process.env.LLM_API_KEY; else process.env.LLM_API_KEY = savedKey;
    if (savedBase === undefined) delete process.env.LLM_BASE_URL; else process.env.LLM_BASE_URL = savedBase;
  }
});

test("AI question filter rejects invalid ids, prose, banned starts, names, case ids and duplicates", () => {
  const allowed = [{ id: "KF-101#1", author: "Mara Fen", forbiddenNames: ["Ivo Reed", "Nia Vale"] }];
  const output = filterSuggestedQuestions({ questions: [
    { question: "Could you share the delivery date?", noteId: "KF-999#1" },
    { question: "Please share the delivery date.", noteId: "KF-101#1" },
    { question: "Why did the review take longer?", noteId: "KF-101#1" },
    { question: "Could Mara Fen review the request?", noteId: "KF-101#1" },
    { question: "Could KF-101 be the right form?", noteId: "KF-101#1" },
    { question: "Can we test this again?", noteId: "KF-101#1" },
    { question: "Does this match?", noteId: "KF-101#1" },
    { question: "Does this match?", noteId: "KF-101#1" },
    { question: "Are you available next week?", noteId: "KF-101#1" },
  ] }, allowed);
  assert.deepEqual(output, [
    { question: "Does this match?", noteId: "KF-101#1" },
    { question: "Are you available next week?", noteId: "KF-101#1" },
  ]);
  assert.deepEqual(filterSuggestedQuestions({ questions: [{ question: "Could you send the copy?", noteId: "KF-101#9" }] }, allowed), []);
});

test("cached AI suggestions are re-filtered against the notes for this request", async () => {
  const request = "Cached question filter regression case request";
  const match = { caseId: CASES[0].id, score: 0.72, signals: { semantic: 1, keyword: 1, attributes: 1, feedback: 0 }, matchedOn: [] };
  putSuggestions(suggestionKey(request, [{ id: match.caseId, score: match.score }], "strong precedent", QUESTION_PROMPT, "forms"), [
    { question: "Could you confirm the date?", noteId: `${CASES[0].id}#1` },
    { question: "Why did this happen?", noteId: `${CASES[0].id}#1` },
    { question: "Does this work?", noteId: "KF-999#1" },
  ]);
  assert.deepEqual(await suggestQuestions(request, [match], "strong precedent", "forms"), [
    { question: "Could you confirm the date?", noteId: `${CASES[0].id}#1` },
  ]);
});

test("question suggestions skip chat without qualifying cases and AI errors do not fail analysis", async (t) => {
  let calls = 0;
  const savedKey = process.env.LLM_API_KEY;
  const savedBase = process.env.LLM_BASE_URL;
  process.env.LLM_API_KEY = "fake-test-key";
  process.env.LLM_BASE_URL = "http://test.invalid";
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    calls++;
    if (String(url).endsWith("/chat/completions")) {
      const body = JSON.parse(init?.body as string);
      const isProfile = body.messages[0].content.includes("You extract a request");
      if (!isProfile) throw new Error("AI question service unavailable");
      return Response.json({ model: "profile-test", choices: [{ message: { content: JSON.stringify(profile) } }] });
    }
    if (String(url).endsWith("/embeddings")) return Response.json({ data: [{ embedding: index.entries[0].vector }] });
    throw new Error("Unexpected request");
  });
  const lowMatches = [{ caseId: CASES[0].id, score: THRESHOLDS.partial - 0.001, signals: { semantic: 0, keyword: 0, attributes: 0, feedback: 0 }, matchedOn: [] }];
  assert.deepEqual(await suggestQuestions("New request about delivery next month", lowMatches, "no precedent", "forms"), []);
  assert.equal(calls, 0);
  try {
    const result = await analyze("A separate request for which question suggestions fail gracefully.", { fresh: true });
    assert.deepEqual(result.suggestedQuestions, []);
    assert.ok(result.briefing);
    assert.ok(calls >= 3);
  } finally {
    if (savedKey === undefined) delete process.env.LLM_API_KEY; else process.env.LLM_API_KEY = savedKey;
    if (savedBase === undefined) delete process.env.LLM_BASE_URL; else process.env.LLM_BASE_URL = savedBase;
  }
});

test("legacy cached briefings and profiles with old keys are ignored", () => {
  const store = LIBRARY_DATA.forms.precomputed;
  const original = structuredClone(store);
  try {
    Object.assign(store, { profiles: { "old-version|request": { profile, vector: [], model: "legacy" } }, briefings: { old: { headline: "AI briefing" } } });
    assert.equal(getProfile("legacy cache request"), undefined);
  } finally {
    for (const key of Object.keys(store)) delete (store as Record<string, unknown>)[key];
    Object.assign(store, original);
  }
});

test("profile keys change with library configuration and prompt versions", () => {
  const v1 = cacheVersion({ library: "old" }, "prompt 1");
  assert.notEqual(v1, cacheVersion({ library: "new" }, "prompt 1"));
  assert.notEqual(v1, cacheVersion({ library: "old" }, "prompt 2"));
  assert.notEqual(profileKey("request", v1), profileKey("request", "other"));
});

test("sample references and work types belong to the current eight-case library", () => {
  const ids = new Set(CASES.map((c) => c.id));
  assert.equal(ids.size, 8);
  for (const c of CASES) {
    assert.ok((WORK_TYPES as readonly string[]).includes(c.type));
    assert.ok(c.timeline.length >= 4);
    assert.ok(c.timeline.every((entry) => entry.id.startsWith(`${c.id}#`)));
  }
  for (const sample of samples) {
    for (const id of sample.expectTop) assert.ok(ids.has(id), `${sample.label}: unknown ${id}`);
    assert.ok(["strong precedent", "partial precedent", "no precedent"].includes(sample.expectVerdict));
  }
});

test("index validation rejects missing, unknown and duplicate case ids", () => {
  assert.deepEqual(validateIndexIds(["KF-101"], [{ id: "KF-101" }]), []);
  assert.ok(validateIndexIds(["KF-101"], []).some((e) => e.includes("Missing")));
  assert.ok(validateIndexIds(["KF-101"], [{ id: "KST-104" }]).some((e) => e.includes("Unknown")));
  assert.ok(validateIndexIds(["KF-101"], [{ id: "KF-101" }, { id: "KF-101" }]).some((e) => e.includes("Duplicate")));
});
