import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCases, getCase, getCitableIds, caseText } from "../lib/cases.ts";
import { LIBRARIES, LIBRARY_IDS, parseLibrary } from "../lib/libraries.ts";
import { LIBRARY_DATA } from "../lib/library-data.ts";
import { rank, tokenize, WEIGHTS, THRESHOLDS } from "../lib/search.ts";
import { compare } from "../lib/diff.ts";
import { assertIndexReady } from "../lib/validate-index.ts";
import { briefingKey, profileKey, getProfile, putProfile, getBriefing, putBriefing, dumpRuntime } from "../lib/cache.ts";
import { profilePrompt, briefingPrompt } from "../lib/prompts.ts";
import { retrieve, verify } from "../lib/analyze.ts";
import { addVote, getVotes } from "../lib/feedback.ts";
import { POST as analyzePost } from "../app/api/analyze/route.ts";
import { POST as feedbackPost, GET as feedbackGet } from "../app/api/feedback/route.ts";
import type { RequestProfile } from "../lib/types.ts";
import { selectedLibraries } from "../scripts/libraries.ts";

const profile: RequestProfile = { summary: "Check request", type: "Other", systems: [], tags: [] };
const request = (body: unknown) => new Request("http://localhost/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("maintenance scripts select all libraries or one validated library", () => {
  assert.deepEqual(selectedLibraries([]), [...LIBRARY_IDS]);
  for (const id of LIBRARY_IDS) {
    assert.deepEqual(selectedLibraries(["--library", id]), [id]);
    assert.deepEqual(selectedLibraries([`--library=${id}`]), [id]);
  }
  for (const args of [["--library"], ["--library", "bad"], ["--library="], ["--all"], ["forms"]]) {
    assert.throws(() => selectedLibraries(args));
  }
});

test("every library resolves only its own cases, people, citations and sample expectations", () => {
  assert.deepEqual(LIBRARY_IDS.map((id) => getCases(id).length), [8, 28, 10]);
  const allIds = new Set<string>();
  for (const libraryId of LIBRARY_IDS) {
    const cases = getCases(libraryId);
    for (const c of cases) {
      assert.ok(!allIds.has(c.id), `duplicate across libraries: ${c.id}`);
      allIds.add(c.id);
      assert.ok(LIBRARIES[libraryId].workTypes.includes(c.type));
      assert.notEqual(c.owner.role, "Unknown");
      assert.ok(c.timeline.every((e) => getCitableIds(libraryId).has(e.id)));
      for (const other of LIBRARY_IDS.filter((id) => id !== libraryId)) {
        assert.equal(getCase(c.id, other), undefined);
        assert.equal(getCitableIds(other).has(c.id), false);
      }
    }
    for (const sample of LIBRARY_DATA[libraryId].samples) {
      assert.ok(sample.text.length >= 15);
      for (const expected of sample.expectTop) assert.ok(getCase(expected, libraryId), `${libraryId}/${sample.label}: ${expected}`);
    }
  }
});

test("ranking and BM25 document statistics are scoped to each library; weights stay fixed", () => {
  assert.deepEqual(WEIGHTS, { semantic: 0.45, keyword: 0.2, attributes: 0.35 });
  assert.deepEqual(THRESHOLDS, { strong: 0.6, partial: 0.42 });
  for (const libraryId of LIBRARY_IDS) {
    const cases = getCases(libraryId);
    const query = LIBRARY_DATA[libraryId].samples[0].text;
    const vector = libraryId === "forms" ? LIBRARY_DATA.forms.index.entries[0].vector : [];
    const ranked = rank(profile, query, vector, { "*|foreign-id": 100 }, cases.length, libraryId);
    assert.equal(ranked.length, cases.length);
    assert.ok(ranked.every((m) => getCase(m.caseId, libraryId) && Number.isFinite(m.score)));
    const docs = cases.map((c) => tokenize(caseText(c)));
    const average = docs.reduce((sum, d) => sum + d.length, 0) / docs.length;
    const scores = docs.map((doc) => [...new Set(tokenize(query))].reduce((sum, term) => {
      const tf = doc.filter((t) => t === term).length;
      const df = docs.filter((d) => d.includes(term)).length;
      return sum + (tf ? Math.log(1 + (docs.length - df + 0.5) / (df + 0.5)) * tf * 2.4 / (tf + 1.4 * (0.25 + 0.75 * doc.length / average)) : 0);
    }, 0));
    for (const match of ranked) assert.ok(Math.abs(match.signals.keyword - scores[cases.findIndex((c) => c.id === match.caseId)] / Math.max(...scores, 1e-9)) < 1e-12);
  }
});

test("profile and briefing cache namespaces separate identical input and even identical version", () => {
  const text = "namespace regression request";
  assert.equal(new Set(LIBRARY_IDS.map((id) => profileKey(text, "same-version", id))).size, 3);
  assert.equal(new Set(LIBRARY_IDS.map((id) => briefingKey(text, ["same-case"], "no precedent", "same-version", id))).size, 3);
  putProfile(text, { profile, vector: [], model: "test-only" }, "it");
  assert.equal(getProfile(text, "forms"), undefined);
  assert.equal(getProfile(text, "support"), undefined);
  assert.equal(getProfile(text, "it")?.model, "test-only");
  const key = briefingKey(text, [], "no precedent", undefined, "support");
  const value = verify({ headline: "", howItWent: [], extraDifferences: [], plan: [], reuse: [], lessons: [], openQuestions: [] }, "no precedent", [], []);
  putBriefing(key, { ...value, model: "test-only" });
  assert.equal(getBriefing(key, "forms"), undefined);
  assert.ok(getBriefing(key, "support"));
  assert.deepEqual(Object.keys(dumpRuntime("forms").profiles), []);
  assert.deepEqual(Object.keys(dumpRuntime("support").briefings), [key]);
});

test("diff and prompts use only the selected domain and avoid claims of never having done work", () => {
  const c = getCases("it")[0];
  const supportSystem = getCases("support")[0].attributes.systems[0];
  const row = compare({ ...profile, systems: [supportSystem] }, c, "it").find((d) => d.dimension === "Systems")!;
  assert.equal(row.risk, "high");
  assert.match(row.note, /not covered in this library/);
  assert.doesNotMatch(row.note, /never|no playbook/i);
  for (const id of LIBRARY_IDS) {
    assert.match(profilePrompt(id), new RegExp(LIBRARIES[id].workTypes[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(briefingPrompt("no precedent", id), /Never say the team has never done this work/);
    if (id !== "forms") assert.doesNotMatch(briefingPrompt("strong precedent", id), /Kestrel Forms|new booklet|form builder/);
  }
});

test("support cases have six notes, two leavers and five pairs with different outcomes", () => {
  const cases = getCases("support");
  assert.ok(Object.values(LIBRARY_DATA.support.people).filter((p) => p.status === "left").length >= 2);
  assert.deepEqual(new Set(cases.map((c) => c.outcome)), new Set(["On time", "Late", "Escalated", "Cancelled"]));
  for (let i = 0; i < cases.length; i += 2) {
    assert.equal(cases[i].type, cases[i + 1].type);
    assert.notEqual(cases[i].outcome, cases[i + 1].outcome);
  }
  for (const c of cases) {
    assert.ok(c.timeline.length >= 5 && c.timeline.length <= 7);
    for (const note of c.timeline) {
      assert.ok(note.date >= c.opened && note.date <= c.closed);
      assert.ok(Object.hasOwn(LIBRARY_DATA.support.people, note.author));
      assert.ok(note.text.length > 70);
    }
  }
});

test("every library ships an index that matches its own cases", () => {
  for (const id of ["forms", "it", "support"] as const) {
    assertIndexReady(id);
    assert.equal(LIBRARY_DATA[id].index.entries.length, LIBRARY_DATA[id].cases.length);
  }
});

test("API rejects unknown ids, cross-library feedback, malformed and null bodies", async () => {
  assert.equal(parseLibrary(undefined), "forms");
  for (const library of ["unknown", "", null, 1, [], {}, "__proto__"]) {
    assert.throws(() => parseLibrary(library), /Unknown library/);
    assert.equal((await analyzePost(request({ text: "Long enough request text", library }))).status, 400);
    assert.equal((await feedbackPost(request({ caseId: "KF-101", useful: true, library }))).status, 400);
  }
  assert.equal((await analyzePost(request(null))).status, 400);
  assert.equal((await feedbackPost(request(null))).status, 400);
  assert.equal((await analyzePost(new Request("http://localhost", { method: "POST", body: "{" }))).status, 400);
  assert.equal((await feedbackGet(new Request("http://localhost/api/feedback?library=unknown"))).status, 400);
  assert.equal((await feedbackPost(request({ caseId: "KF-101", library: "support", useful: true }))).status, 400);
  assert.equal((await feedbackPost(request({ caseId: "SUP-101", library: "support", workType: "New form build", useful: true }))).status, 400);
});

test("feedback endpoints isolate votes by library and default omission to forms", async () => {
  const previous = process.env.VERCEL;
  process.env.VERCEL = "1";
  try {
    const c = getCases("support")[0];
    assert.equal((await feedbackPost(request({ caseId: c.id, workType: c.type, useful: true, library: "support" }))).status, 200);
    assert.equal((await getVotes("support"))[`${c.type}|${c.id}`], 1);
    assert.deepEqual(await getVotes("it"), {});
    assert.deepEqual(await getVotes(), {});
    assert.equal((await feedbackPost(request({ caseId: "KF-101", workType: "New form build", useful: true }))).status, 200);
    assert.equal((await getVotes("forms"))["New form build|KF-101"], 1);
    await addVote(c.type, c.id, false, "it"); // Even identical internal case keys cannot leak.
    assert.equal((await getVotes("support"))[`${c.type}|${c.id}`], 1);
    const response = await feedbackGet(new Request("http://localhost/api/feedback?library=support"));
    assert.equal((await response.json()).library, "support");
  } finally {
    if (previous === undefined) delete process.env.VERCEL; else process.env.VERCEL = previous;
  }
});
