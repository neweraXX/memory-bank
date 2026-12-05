import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "../lib/diff.ts";
import { CASES } from "../lib/cases.ts";
import { applyVerdict, verify } from "../lib/analyze.ts";
import { briefingKey, cacheVersion, profileKey } from "../lib/cache.ts";
import { validateIndexIds } from "../lib/validate-index.ts";
import samples from "../data/libraries/forms/samples.json" with { type: "json" };
import index from "../data/libraries/forms/index.json" with { type: "json" };
import { WORK_TYPES, type Briefing, type RequestProfile } from "../lib/types.ts";

const profile: RequestProfile = {
  summary: "New booklet",
  type: "New form build",
  systems: [],
  tags: [],
  volume: 200,
  volumeUnit: "questions",
};
const raw = {
  headline: "Reuse this case",
  howItWent: [{ text: "Delivered", cites: ["KF-101#4"] }],
  extraDifferences: [],
  plan: [{ text: "Copy the old form", cites: ["KF-101"] }],
  reuse: [{ artifact: "Four-path question map", fromCase: "KF-101", why: "Use it" }],
  lessons: [{ text: "Test all paths", cites: ["KF-101#4"], from: "Mara Fen" }],
  openQuestions: [],
};

test("volume is compared only when both units are known and equal", () => {
  assert.equal(
    compare(profile, CASES[0]).some((d) => d.dimension === "Volume"),
    false,
  );
  assert.equal(
    compare({ ...profile, volumeUnit: undefined }, CASES[0]).some((d) => d.dimension === "Volume"),
    false,
  );
  assert.equal(
    compare({ ...profile, volumeUnit: " PAGES " }, CASES[0]).find((d) => d.dimension === "Volume")?.risk,
    "high",
  );
});

test("no precedent removes plans, reuse, history, lessons and differences after verification", () => {
  const strong = verify(raw, "strong precedent", [CASES[0]], []).briefing;
  assert.equal(strong.plan.length, 1);
  assert.equal(strong.reuse.length, 1);
  assert.equal(strong.lessons[0].personLeft, true);
  const none = verify(raw, "no precedent", [CASES[0]], []).briefing;
  for (const key of ["howItWent", "plan", "reuse", "lessons", "differences"] as const) assert.deepEqual(none[key], []);
  assert.ok(none.openQuestions.length >= 2);
  assert.match(none.headline, /in this library/);
});

test("no precedent also clears cached content and preserves clarification questions", () => {
  const cached: Briefing = {
    ...verify(raw, "strong precedent", [CASES[0]], []).briefing,
    openQuestions: ["Who reviews it?"],
  };
  const none = applyVerdict(cached, "no precedent");
  assert.deepEqual(none.plan, []);
  assert.deepEqual(none.reuse, []);
  assert.deepEqual(none.howItWent, []);
  assert.deepEqual(none.lessons, []);
  assert.deepEqual(none.openQuestions, ["Who reviews it?"]);
});

test("cache keys change with verdict, case order, data and prompt", () => {
  const v1 = cacheVersion({ cases: ["old"] }, "prompt 1");
  const v2 = cacheVersion({ cases: ["new"] }, "prompt 1");
  const v3 = cacheVersion({ cases: ["old"] }, "prompt 2");
  assert.notEqual(v1, v2);
  assert.notEqual(v1, v3);
  assert.notEqual(profileKey("request", v1), profileKey("request", v2));
  assert.notEqual(
    briefingKey("request", ["KF-101"], "strong precedent", v1),
    briefingKey("request", ["KF-101"], "no precedent", v1),
  );
  assert.notEqual(
    briefingKey("request", ["KF-101"], "strong precedent", v1),
    briefingKey("request", ["KF-101"], "strong precedent", v2),
  );
  assert.notEqual(
    briefingKey("request", ["KF-101", "KF-102"], "strong precedent", v1),
    briefingKey("request", ["KF-102", "KF-101"], "strong precedent", v1),
  );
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
    for (const id of sample.text.match(/KF-\d+/g) ?? []) assert.ok(ids.has(id));
    assert.ok(["strong precedent", "partial precedent", "no precedent"].includes(sample.expectVerdict));
  }
});

test("index validation rejects missing, stale and duplicate case ids", () => {
  assert.deepEqual(validateIndexIds(["KF-101"], [{ id: "KF-101" }]), []);
  assert.ok(validateIndexIds(["KF-101"], []).some((e) => e.includes("Missing")));
  assert.ok(validateIndexIds(["KF-101"], [{ id: "KST-104" }]).some((e) => e.includes("Unknown")));
  assert.ok(validateIndexIds(["KF-101"], [{ id: "KF-101" }, { id: "KF-101" }]).some((e) => e.includes("Duplicate")));
  // Empty is the intentional checked-in placeholder. Any populated index must match.
  if (index.entries.length)
    assert.deepEqual(
      validateIndexIds(
        CASES.map((c) => c.id),
        index.entries,
      ),
      [],
    );
});
