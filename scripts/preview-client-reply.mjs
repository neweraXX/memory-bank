// Run through drun in the Playwright image after build; no API key or live AI.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { getCases } from "../lib/cases.ts";
import { buildBriefing } from "../lib/briefing.ts";
import { draftReply } from "../app/presentation.ts";
import { browserColorAudit } from "./browser-colors.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "http://127.0.0.1:3100";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", "3100"], { stdio: "ignore" });
let browser;
let checks = 0;
const check = (value, message) => { assert.ok(value, message); checks++; };
mkdirSync("shots/client-reply", { recursive: true });
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(origin)).ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, "Preview server must start");
  browser = await chromium.launch();
  const c = getCases()[1];
  const weak = getCases()[7];
  const profile = { summary: "GENERATED SUMMARY MUST NOT APPEAR", type: c.type, systems: [], tags: [] };
  for (const width of [390, 1440]) {
    for (const verdict of ["strong precedent", "partial precedent", "no precedent"]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const match = (caseId, score) => ({ caseId, score, signals: { semantic: score, keyword: score, attributes: score, feedback: 0 }, matchedOn: [] });
      const result = {
        profile,
        matches: [match(c.id, verdict === "strong precedent" ? 0.7 : verdict === "partial precedent" ? 0.5 : 0.2), match(weak.id, 0.3)],
        briefing: buildBriefing(profile, verdict, c),
        suggestedQuestions: verdict === "no precedent" ? [] : [{ question: "Which delivery date should we plan around?", noteId: `${c.id}#1` }],
        model: "offline-preview", cached: false, timingsMs: {},
      };
      await page.route("**/api/analyze", (route) => route.fulfill({ json: result }));
      await page.goto(origin);
      await page.locator(".sample-row").first().click();
      const field = page.getByRole("textbox", { name: "Draft reply to the client", exact: true });
      await field.waitFor();
      const requestText = "We are halfway through building the subscription form and need this ready in 12 working days.";
      check(await field.inputValue() === draftReply(result, c, requestText), "Reply matches pure function");
      if (verdict !== "no precedent") {
        check(await page.getByText("AI suggested questions (check before asking)").count() === 1, "Internal AI question panel shown");
        check(await page.getByText("Which delivery date should we plan around?", { exact: true }).count() === 1, "AI question shown once internally");
        check(await page.getByText(c.timeline[0].text, { exact: true }).count() === 1, "Verbatim source note is shown beside suggestion");
      }
      check(await page.locator(".btn:visible").count() === 1, "One solid action");
      check(!await page.getByText(profile.summary, { exact: true }).count(), "Generated summary is not shown");
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "No horizontal overflow");
      const colors = await page.evaluate(browserColorAudit, { controls: true });
      assert.deepEqual(colors.failures, [], "Existing palette contrast"); checks++;
      await page.getByRole("button", { name: "Copy", exact: true }).click();
      await page.getByRole("status").filter({ hasText: "Copied" }).waitFor();
      check(await page.evaluate(() => navigator.clipboard.readText()) === await field.inputValue(), "Clipboard contains full reply");
      for (const mode of ["missing", "denied"]) {
        await page.evaluate((mode) => Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: mode === "missing" ? undefined : { writeText: async () => { throw new Error("Denied"); } },
        }), mode);
        await page.getByRole("button", { name: "Copy", exact: true }).click();
        await page.getByRole("status").filter({ hasText: "copy the draft manually" }).waitFor();
        check(await field.evaluate((el) => document.activeElement === el && el.selectionStart === 0 && el.selectionEnd === el.value.length), `${mode}: full text selected for manual copy`);
      }
      if (verdict !== "no precedent") {
        if (width === 390) await page.getByRole("combobox", { name: "Past case details", exact: true }).selectOption("Other similar cases");
        else await page.getByRole("tab", { name: /^Other similar cases/ }).click();
        check(!await page.getByText(weak.title, { exact: true }).count(), "Below-partial case history hidden");
      }
      await page.screenshot({ path: `shots/client-reply/${verdict.split(" ")[0]}-${width}.png`, fullPage: true });
      assert.deepEqual(errors, [], "No browser/hydration errors"); checks++;
      await context.close();
    }
  }
  console.log(`Client reply preview passed: ${checks} checks across three verdicts at 390 and 1440px.`);
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
}
