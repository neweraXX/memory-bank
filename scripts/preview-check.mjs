// Browser-only fixtures intercept API calls; no demo answer is shipped in the app.
// Install Playwright in a temporary directory inside the Docker image, and set
// PLAYWRIGHT_MODULE to its index.mjs. Visit only this container's local app.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const cases = JSON.parse(readFileSync("data/cases.json", "utf8"));
const c = cases[0];
const result = {
  profile: {
    summary: "Build a new subscription form",
    type: c.type,
    systems: [],
    tags: c.attributes.tags,
    volume: 50,
    volumeUnit: "pages",
  },
  matches: [
    {
      caseId: c.id,
      score: 0.72,
      signals: { semantic: 0.8, keyword: 0.7, attributes: 0.65, feedback: 0 },
      matchedOn: ["Same kind of work: New form build"],
    },
  ],
  briefing: {
    verdict: "strong precedent",
    headline: "The earlier four-path build may help with the new booklet.",
    howItWent: [
      {
        text: "All four paths reached signing. The work took 12 days rather than the 9 estimated.",
        cites: ["KF-101#4"],
      },
    ],
    differences: [
      {
        dimension: "Deadline",
        before: "12 working days used",
        now: "8 working days available",
        risk: "high",
        note: "Check whether the review and retest fit before agreeing a date.",
        source: "rule",
      },
    ],
    plan: [
      {
        text: "Map each question to the investor path, then review the new booklet before copying conditions.",
        cites: ["KF-101#2"],
      },
    ],
    reuse: [
      { artifact: c.artifacts[0].name, fromCase: c.id, why: "Review every mapping against the new booklet first." },
    ],
    lessons: [{ text: "Test each path through signing.", cites: ["KF-101#4"], from: "Mara Fen", personLeft: true }],
    openQuestions: [
      "Which booklet version should the reviewer use?",
      "Who can check all four investor paths before the deadline?",
    ],
  },
  droppedCitations: 0,
  timingsMs: { retrieve: 100, briefing: 200 },
  model: "browser-test-fixture",
  cached: false,
};
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch({ headless: true });
let checks = 0;
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: "light" });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    for (const [path, name] of [
      ["/", "home"],
      ["/about", "about"],
      ["/cases", "library"],
    ]) {
      await page.goto(`http://127.0.0.1:3000${path}`, { waitUntil: "networkidle" });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        `${name} overflow at ${width}`,
      );
      await page.screenshot({ path: `shots/${name}-${width}.png`, fullPage: true });
      checks++;
    }
    await page.goto("http://127.0.0.1:3000/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "New booklet, four investor types", exact: true }).click();
    await page.locator(".error[role=alert]").waitFor();
    assert.match(await page.locator(".error[role=alert]").innerText(), /waiting for its search index/);
    assert.equal(await page.getByRole("heading", { name: "At a glance", exact: true }).count(), 0);
    checks++;
    await page.route("**/api/analyze", (route) => route.fulfill({ json: result }));
    await page.getByRole("button", { name: "New booklet, four investor types", exact: true }).click();
    await page.getByRole("heading", { name: "At a glance", exact: true }).waitFor();
    assert.equal(await page.getByText("meaning 80%", { exact: true }).isVisible(), false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `shots/result-${width}.png`, fullPage: true });
    await page.getByText("Review the comparison and source notes", { exact: true }).click();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      `result overflow at ${width}`,
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `shots/comparison-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "note · 2026-03-17", exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    assert.match(await dialog.locator(".hl").innerText(), /All four paths reached signing/);
    const sourceBounds = await dialog.locator(".hl").boundingBox();
    assert.ok(
      sourceBounds && sourceBounds.y >= 0 && sourceBounds.y + sourceBounds.height <= 900,
      "Cited paragraph must be visible immediately",
    );
    assert.equal(await dialog.getByRole("button", { name: "Close ✕", exact: true }).isVisible(), true);
    await page.screenshot({ path: `shots/source-${width}.png` });
    await page.keyboard.press("Escape");
    assert.equal(await dialog.count(), 0);
    checks += 3;

    // Failure must leave both choices available and never show success.
    await page.route("**/api/feedback", (route) => route.fulfill({ status: 503, json: { error: "test failure" } }));
    await page.getByRole("button", { name: "Yes", exact: true }).click();
    await page.getByText("Feedback was not saved. Please try again.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Yes", exact: true }).isEnabled(), true);
    checks++;
    // Keep the response pending to exercise repeated clicks without timing guesses.
    await page.unroute("**/api/feedback");
    let feedbackCalls = 0;
    let release;
    const released = new Promise((resolve) => {
      release = resolve;
    });
    await page.route("**/api/feedback", async (route) => {
      feedbackCalls++;
      await released;
      await route.fulfill({ json: { ok: true, backend: "memory" } });
    });
    const yes = page.getByRole("button", { name: "Yes", exact: true });
    await yes.click();
    await page.getByText("Sending…", { exact: true }).waitFor();
    assert.equal(await yes.isDisabled(), true);
    assert.equal(await page.getByRole("button", { name: "No", exact: true }).isDisabled(), true);
    await yes.evaluate((button) => {
      button.click();
      button.click();
    });
    release();
    await page.getByText("Received for now. It is lost when the server restarts.", { exact: true }).waitFor();
    assert.equal(feedbackCalls, 1);
    assert.equal(await yes.isDisabled(), true);
    checks++;

    // No precedent must show clarification, not a past plan or suggested reuse.
    await page.unroute("**/api/analyze");
    await page.route("**/api/analyze", (route) =>
      route.fulfill({
        json: {
          ...result,
          briefing: {
            ...result.briefing,
            verdict: "no precedent",
            headline: "No similar case was found in this library.",
            howItWent: [],
            differences: [],
            plan: [],
            reuse: [],
            lessons: [],
            openQuestions: ["Who will review the website wording?"],
          },
        },
      }),
    );
    await page.getByRole("button", { name: "Outside this library: a website", exact: true }).click();
    await page.getByRole("heading", { name: "Clarify the request first", exact: true }).waitFor();
    assert.equal(await page.getByText("Review the comparison and source notes", { exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: c.title, exact: true }).count(), 0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `shots/no-match-${width}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    checks++;
    await page.close();
  }
  console.log(
    `Browser checks passed: ${checks}; screenshots saved in shots/. API responses were intercepted only in this test.`,
  );
} finally {
  await browser.close();
}
