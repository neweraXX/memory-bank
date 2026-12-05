import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-expect-error Plain Node script shared with the production build guard.
import * as colorGuard from "../scripts/check-colors.mjs";
import {
  decisionCopy,
  exampleDescription,
  matchReason,
  sameWorkHistory,
} from "../app/presentation.ts";
import type { AnalyzeResult, PastCase } from "../lib/types.ts";

const { checkColors, findHardcodedColors, publicTokens } = colorGuard;

const cases: PastCase[] = JSON.parse(
  readFileSync("data/libraries/forms/cases.json", "utf8"),
);
const result = (verdict: AnalyzeResult["briefing"]["verdict"], days?: number) =>
  ({
    profile: { type: cases[0].type, deadlineDays: days },
    briefing: { verdict, differences: [] },
  }) as unknown as AnalyzeResult;

test("production uses the single Ink palette and approved 27 role values", () => {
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
      verdict === "partial precedent" ? "Partly similar" : "Needs checking",
    );
    assert.equal(JSON.stringify(data), before);
  }
});

test("missing deadline, sufficient time and no precedent never promise delivery", () => {
  assert.match(
    decisionCopy(result("strong precedent"), cases[0]).title,
    /Confirm the deadline/,
  );
  assert.match(
    decisionCopy(result("strong precedent", 100), cases[0]).title,
    /Review the past case/,
  );
  assert.equal(
    decisionCopy(result("no precedent", 1), cases[0]).title,
    "No similar case in this library",
  );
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
