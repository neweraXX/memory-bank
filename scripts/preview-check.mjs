// UI-only fixtures: intercept requests in the browser, never ship fake briefings.
// Run in the Playwright Docker image with PLAYWRIGHT_MODULE pointing at its
// temporary installation. All navigation stays on this container's localhost.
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
  matches: cases
    .slice(0, 3)
    .map((entry, i) => ({
      caseId: entry.id,
      score: 0.72 - i * 0.1,
      signals: { semantic: 0.8, keyword: 0.7, attributes: 0.65, feedback: 0 },
      matchedOn: ["Same kind of work"],
    })),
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
      {
        dimension: "People",
        before: "Mara Fen owned the earlier build",
        now: "Mara has left the team",
        risk: "medium",
        note: "Read the saved notes. Ask Ivo Reed or Nia Vale about the paths they checked.",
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
      { artifact: c.artifacts[0].name, fromCase: c.id, why: "Review each mapping against the new booklet first." },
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
const browser = await chromium.launch({ headless: true });
mkdirSync("shots", { recursive: true });
let scenarios = 0;
const origin = "http://127.0.0.1:3000";

async function noOverflow(page, label) {
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
    `${label}: horizontal overflow`,
  );
}
async function checkContrast(page, label) {
  const failures = await page.evaluate(() => {
    const parse = (color) => {
      const values = color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
      return [...values.slice(0, 3), values[3] ?? 1];
    };
    const luminance = (rgb) =>
      rgb
        .slice(0, 3)
        .map((n) => {
          const s = n / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        })
        .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
    const background = (element) => {
      if (!element) return [255, 255, 255];
      const fg = parse(getComputedStyle(element).backgroundColor);
      const bg = fg[3] < 1 ? background(element.parentElement) : [0, 0, 0];
      return fg.slice(0, 3).map((n, i) => n * fg[3] + bg[i] * (1 - fg[3]));
    };
    return [
      ...document.querySelectorAll(
        "p, h1, h2, h3, h4, a, button, label, dt, dd, .badge, .sample-card strong, .sample-card span",
      ),
    ].flatMap((el) => {
      if (!el.checkVisibility() || el.closest(":disabled") || !el.textContent.trim()) return [];
      const style = getComputedStyle(el);
      const fg = luminance(parse(style.color));
      const bg = luminance(background(el));
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      return ratio + 0.01 >= (large ? 3 : 4.5)
        ? []
        : [{ text: el.textContent.trim().slice(0, 70), ratio: ratio.toFixed(2) }];
    });
  });
  assert.deepEqual(failures, [], `${label}: text contrast below WCAG AA`);
}

try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 1000 },
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const [path, name] of [
      ["/", "home"],
      ["/about", "about"],
      ["/cases", "library"],
    ]) {
      await page.goto(`${origin}${path}`, { waitUntil: "networkidle" });
      await noOverflow(page, `${name}-${width}`);
      await checkContrast(page, `${name}-${width}`);
      await page.screenshot({ path: `shots/${name}-${width}.png`, fullPage: true });
      assert.equal(await page.locator("nav a[aria-current=page]").count(), 1);
      scenarios++;
    }
    await page.getByLabel("Find a case", { exact: true }).fill("nothing-matches-this-word");
    await page.getByRole("heading", { name: "No cases match these filters" }).waitFor();
    await page.getByRole("button", { name: "Clear filters" }).click();
    assert.equal(await page.locator(".library-card").count(), 8);
    const libraryOpener = page.getByRole("button", { name: cases[7].title, exact: true });
    await libraryOpener.click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    assert.equal(await libraryOpener.evaluate((el) => el === document.activeElement), true);
    scenarios++;

    await page.goto(origin, { waitUntil: "networkidle" });
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(".skip-link").evaluate((el) => el === document.activeElement), true);
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#main-content").evaluate((el) => el === document.activeElement), true);
    scenarios++;

    // Controlled pending response verifies the loading UI without fake timers.
    let release;
    const released = new Promise((resolve) => {
      release = resolve;
    });
    await page.route("**/api/analyze", async (route) => {
      await released;
      await route.fulfill({ json: result });
    });
    await page.getByRole("button", { name: "New booklet, four investor types", exact: true }).click();
    await page.getByText("This can take about 20 seconds. Keep this page open.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Find past work", exact: true }).isDisabled(), true);
    await page.screenshot({ path: `shots/loading-${width}.png`, fullPage: true });
    release();
    const glance = page.getByRole("heading", { name: "At a glance", exact: true });
    await glance.waitFor();
    assert.equal(await glance.evaluate((el) => el === document.activeElement), true);
    assert.equal(await page.getByText("meaning 80%", { exact: true }).first().isVisible(), false);
    assert.equal(
      await page
        .locator("details")
        .filter({ has: page.getByRole("heading", { name: "What may affect this request", exact: true }) })
        .getAttribute("open"),
      "",
    );
    await noOverflow(page, `result-${width}`);
    await checkContrast(page, `result-${width}`);
    await page
      .locator(".results")
      .screenshot({ path: `shots/result-${width}.png`, style: ".topbar, .skip-link { visibility: hidden !important; }" });
    scenarios++;

    await page.getByRole("heading", { name: "What happened last time", exact: true }).click();
    const cite = page.getByRole("button", { name: "note · 2026-03-17", exact: true }).first();
    await cite.click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    assert.match(await dialog.locator(".hl").innerText(), /All four paths reached signing/);
    const box = await dialog.locator(".hl").boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 1000, "Cited paragraph must be in view");
    assert.equal(await dialog.evaluate((el) => getComputedStyle(el).overscrollBehaviorY), "contain");
    await checkContrast(page, `drawer-${width}`);
    await page.screenshot({ path: `shots/source-${width}.png` });
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest("dialog"))), true);
    await page.keyboard.press("Escape");
    assert.equal(await dialog.count(), 0);
    assert.equal(await cite.evaluate((el) => el === document.activeElement), true);
    scenarios++;

    await page.getByRole("heading", { name: "Similar past cases", exact: true }).click();
    assert.equal(await page.locator(".matched-card .work-days").count(), 3);
    await page.route("**/api/feedback", (route) => route.fulfill({ status: 503, json: { error: "test failure" } }));
    const yes = page.getByRole("button", { name: "Yes", exact: true }).first();
    await yes.click();
    await page.getByText("Feedback was not saved. Please try again.", { exact: true }).waitFor();
    assert.equal(await yes.isEnabled(), true);
    scenarios++;
    await page.unroute("**/api/feedback");
    let feedbackCalls = 0;
    let finishFeedback;
    const finished = new Promise((resolve) => {
      finishFeedback = resolve;
    });
    await page.route("**/api/feedback", async (route) => {
      feedbackCalls++;
      await finished;
      await route.fulfill({ json: { ok: true, backend: "memory" } });
    });
    await yes.click();
    await page.getByText("Sending…", { exact: true }).waitFor();
    assert.equal(await yes.isDisabled(), true);
    await yes.evaluate((el) => {
      el.click();
      el.click();
    });
    finishFeedback();
    await page.getByText("Received for now. It is lost when the server restarts.", { exact: true }).waitFor();
    assert.equal(feedbackCalls, 1);
    scenarios++;

    // Exercise dark tokens on every requested page and on the result + drawer.
    await page.emulateMedia({ colorScheme: "dark" });
    await checkContrast(page, `result-dark-${width}`);
    await noOverflow(page, `result-dark-${width}`);
    await page
      .locator(".results")
      .screenshot({ path: `shots/result-dark-${width}.png`, style: ".topbar, .skip-link { visibility: hidden !important; }" });
    await cite.click();
    await dialog.waitFor();
    await checkContrast(page, `drawer-dark-${width}`);
    await page.screenshot({ path: `shots/source-dark-${width}.png` });
    await page.getByRole("button", { name: "Close", exact: true }).click();
    for (const [path, name] of [
      ["/", "home"],
      ["/about", "about"],
      ["/cases", "library"],
    ]) {
      await page.goto(`${origin}${path}`, { waitUntil: "networkidle" });
      await checkContrast(page, `${name}-dark-${width}`);
      await noOverflow(page, `${name}-dark-${width}`);
      await page.screenshot({ path: `shots/${name}-dark-${width}.png`, fullPage: true });
    }
    scenarios++;

    await page.goto(origin, { waitUntil: "networkidle" });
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
    assert.equal(await page.getByRole("heading", { name: "Suggested next steps", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: c.title, exact: true }).count(), 0);
    await noOverflow(page, `no-precedent-${width}`);
    scenarios++;

    await page.unroute("**/api/analyze");
    await page.route("**/api/analyze", (route) =>
      route.fulfill({ status: 503, json: { error: "The comparison is unavailable. Try again or browse the cases." } }),
    );
    await page.getByRole("button", { name: "New booklet, four investor types", exact: true }).click();
    const error = page.locator(".error[role=alert]");
    await error.waitFor();
    assert.equal(await error.evaluate((el) => el === document.activeElement), true);
    assert.ok((await page.getByLabel("What do you need to build or check?", { exact: true }).inputValue()).length > 15);
    assert.equal(await page.getByRole("button", { name: "Try again", exact: true }).isVisible(), true);
    await checkContrast(page, `error-${width}`);
    scenarios++;
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    `Browser scenarios passed: ${scenarios}. Screenshots: shots/. Includes light/dark contrast, keyboard focus, loading, feedback and no-precedent states.`,
  );
} finally {
  await browser.close();
}
