import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-expect-error Plain Node script shared with the production build guard.
import * as colorGuard from "../scripts/check-colors.mjs";
import {
  addToReply,
  decisionCopy,
  draftReply,
  exampleDescription,
  matchReason,
  sameWorkHistory,
} from "../app/presentation.ts";
import type { AnalyzeResult, PastCase } from "../lib/types.ts";
import { clientConfirmations, commonConfirmations, statesDeadline } from "../lib/confirmations.ts";
import { getProfile } from "../lib/cache.ts";

const { checkColors, findHardcodedColors, publicTokens } = colorGuard;

const cases: PastCase[] = JSON.parse(
  readFileSync("data/libraries/forms/cases.json", "utf8"),
);
const result = (verdict: AnalyzeResult["briefing"]["verdict"], days?: number) =>
  ({
    profile: { type: cases[0].type, deadlineDays: days },
    briefing: { verdict, differences: [] },
  }) as unknown as AnalyzeResult;

test("production uses the single Ink palette and approved 33 role values", () => {
  assert.deepEqual(checkColors(), []);
  const reference = readFileSync("tests/fixtures/ink-tokens.css", "utf8").match(
    /:root\[data-theme="ink"\] \{([\s\S]*?)\}/,
  )![1];
  const actual = readFileSync("app/globals.css", "utf8").match(
    /:root \{([\s\S]*?)\}/,
  )![1];
  for (const token of publicTokens) {
    const value = new RegExp(`--${token}:\\s*([^;]+);`);
    assert.equal(actual.match(value)![1], reference.match(value)![1], token);
  }
  assert.doesNotMatch(
    readFileSync("app/layout.tsx", "utf8"),
    /themeBootstrap|ThemePicker|data-theme/,
  );
});

test("colour guard catches CSS, JSX, inline and named colours", () => {
  for (const value of [
    "a{color:#fff}",
    "fill='#123456'",
    "background: 'oklch(50% .1 80)'",
    'stroke="red"',
    "backgroundColor: 'white'",
    "a{background: linear-gradient(blue, red)}",
  ])
    assert.ok(findHardcodedColors(value).length, value);
  assert.deepEqual(
    findHardcodedColors(
      'a{color:var(--text);background:transparent} <svg stroke="currentColor"/>',
    ),
    [],
  );
});

test("short deadlines say evidence is insufficient without changing a partial verdict", () => {
  const past = { ...cases[0], actualDays: 8 };
  for (const verdict of ["strong precedent", "partial precedent"] as const) {
    const data = result(verdict, 5);
    const before = JSON.stringify(data);
    const copy = decisionCopy(data, past);
    assert.equal(copy.title, "Not enough evidence to promise 5 working days");
    assert.match(copy.note, /8 working days.*past timing is not an estimate/);
    assert.equal(
      copy.label,
      verdict === "partial precedent" ? "Some overlap found" : "Needs checking",
    );
    assert.equal(JSON.stringify(data), before);
  }
});

test("missing deadline, sufficient time and no precedent never promise delivery", () => {
  assert.match(
    decisionCopy(result("strong precedent"), cases[0]).title,
    /how many working days are available/,
  );
  assert.match(
    decisionCopy(result("strong precedent", 100), cases[0]).title,
    /Review the past case/,
  );
  assert.equal(
    decisionCopy(result("no precedent", 1), cases[0]).title,
    "We could not find a matching case in this library.",
  );
});

test("client reply uses only shared confirmations and strong case checks, never generated profile prose", () => {
  for (const c of cases) {
    for (const verdict of ["strong precedent", "partial precedent", "no precedent"] as const) {
      const data = result(verdict);
      // A throwing getter catches even an indirect read of any AI profile field.
      Object.defineProperty(data, "profile", { get() { throw new Error("Do not read AI profile in client reply"); } });
      const reply = draftReply(data, c, "Please send a form by Friday.");
      const bullets = reply.split("\n").filter((line) => line.startsWith("- ")).map((line) => line.slice(2));
      assert.deepEqual(bullets, [...clientConfirmations("Please send a form by Friday."), ...(verdict === "strong precedent" ? c.askClient ?? [] : [])]);
      assert.doesNotMatch(reply, /KF-\d+|KST-\d+|SUP-\d+|Mara Fen|Nia Vale|Ivo Reed|Eli Wren|QA|internal/i);
      for (const check of c.teamChecks ?? []) assert.ok(!reply.includes(check));
      data.suggestedQuestions = [{ question: "AI question must remain internal?", noteId: `${c.id}#1` }];
      assert.doesNotMatch(draftReply(data, c, "We need it in 5 working days."), /AI question must remain internal/);
      assert.match(reply, /Once we receive this information, we will review it and come back with a timeline we can keep\.$/);
    }
  }
  assert.notEqual(
    draftReply(result("no precedent"), undefined, "We need it in 5 working days.").includes("Whether the date can move if our checks find more work"),
    draftReply(result("no precedent"), undefined, "We need it soon.").includes("Whether the date can move if our checks find more work"),
  );
});

test("draft reply and on-page list ask the same date question, decided from the client's words", () => {
  let checked = 0;
  for (const lib of ["forms", "it", "support"] as const) {
    const samples: { label: string; text: string }[] = JSON.parse(readFileSync(`data/libraries/${lib}/samples.json`, "utf8"));
    for (const s of samples) {
      // The draft must not read the AI profile, so reading it throws.
      const r = {
        briefing: { verdict: "no precedent", differences: [] },
        get profile(): never { throw new Error("Do not read AI profile in client reply"); },
      } as unknown as AnalyzeResult;
      const bullets = draftReply(r, undefined, s.text).split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
      assert.deepEqual(bullets, clientConfirmations(s.text), `${lib}: ${s.label}`);
      checked++;
    }
  }
  assert.equal(checked, 18);
  for (const text of [
    "in 3 weeks", "within two working days", "we need them today", "in 5 business days", "live in two weeks",
    "Since 7am today, orders show as sent. Trucks leave at 2pm, so we need these orders before then.",
    "We need the orders by 2pm.", "Please finish by Friday.", "before noon", "by end of day", "at 14:00",
  ]) assert.ok(statesDeadline(text), text);
  for (const text of [
    "two days ago", "a day of downtime", "3 weeks of logs", "since 2 days", "the issue started today",
    "Since 7am today the app is slow.", "It stopped at 9am.", "before next month", "150,000 accounts",
  ]) assert.ok(!statesDeadline(text), text);
});

test("missed-date count requires three cases of this work type and only counts Late", () => {
  const row = cases[0];
  assert.equal(sameWorkHistory([row, row], row.type), null);
  const history = sameWorkHistory(
    [
      { ...row, outcome: "Late" },
      { ...row, outcome: "Escalated" },
      { ...row, outcome: "On time" },
      { ...row, type: "Other" } as unknown as PastCase,
    ],
    row.type,
  );
  assert.deepEqual(history, { total: 3, missed: 1 });
});

test("match explanations and difficult support examples remain honest", () => {
  assert.equal(
    matchReason("Shared topics: mobile_sync, response_code"),
    "The notes also mention mobile sync, response code",
  );
  for (const label of [
    "Mobile sync with a different response",
    "Similar totals, unrelated business decision",
  ]) {
    assert.match(exampleDescription("support", label, 4), /close/i);
    assert.doesNotMatch(
      exampleDescription("support", label, 4),
      /reject|no match|unrelated result/i,
    );
  }
});

test("adding an AI question puts it after the checklist, keeps edits and never duplicates", () => {
  const draft = "Hi\n\nPlease confirm:\n\n- One\n- Two (edited)\n\nThanks";
  const once = addToReply(draft, "Can you export in UTF-8?");
  assert.equal(once, "Hi\n\nPlease confirm:\n\n- One\n- Two (edited)\n- Can you export in UTF-8?\n\nThanks");
  assert.equal(addToReply(once, "Can you export in UTF-8?"), once);
  assert.equal(addToReply("Just text", "Q?"), "Just text\n\n- Q?");
});
