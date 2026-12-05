// UI acceptance: real saved examples; controlled interception only for failure,
// loading, feedback and edge cases. Invoke via scripts/run-preview.sh in Docker.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { browserColorAudit } from "./browser-colors.mjs";
import { checkLibraries } from "./preview-libraries.mjs";
import { checkResults } from "./preview-results.mjs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const origin = "http://127.0.0.1:3000";
const folder = `shots/${process.env.PREVIEW_ROUND || "final"}`;
mkdirSync(folder, { recursive: true });
const data = Object.fromEntries(
  ["forms", "it", "support"].map((id) => [
    id,
    Object.fromEntries(
      ["cases", "samples", "config"].map((file) => [
        file,
        JSON.parse(readFileSync(`data/libraries/${id}/${file}.json`, "utf8")),
      ]),
    ),
  ]),
);
const evidence = [];
const browser = await chromium.launch();
let scenarios = 0;
const check = (value, message) => {
  assert.ok(value, message);
  scenarios++;
};
async function audit(page, label) {
  check(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    `${label}: no horizontal overflow`,
  );
  const colors = await page.evaluate(browserColorAudit, { controls: true });
  assert.deepEqual(
    colors.failures,
    [],
    `${label}: text >=4.5:1, controls and charts >=3:1`,
  );
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter(
        (el) =>
          el.checkVisibility() &&
          !el.closest("script,style,.sr-only") &&
          [...el.childNodes].some(
            (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim(),
          ) &&
          parseFloat(getComputedStyle(el).fontSize) < 13,
      )
      .map((el) => el.textContent.slice(0, 60)),
  );
  assert.deepEqual(small, [], `${label}: minimum 13px text`);
  const typeRoles = await page.evaluate(() =>
    [
      ...new Set(
        [...document.querySelectorAll("body *")]
          .filter(
            (el) =>
              el.checkVisibility() &&
              !el.closest("script,style,.sr-only") &&
              [...el.childNodes].some(
                (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim(),
              ),
          )
          .map((el) => {
            const s = getComputedStyle(el);
            return `${s.fontSize}/${s.fontWeight}`;
          }),
      ),
    ].sort(),
  );
  check(
    typeRoles.length <= 6,
    `${label}: at most six type roles, got ${typeRoles.join(", ")}`,
  );
  const primary = await page.locator(".btn:visible").count();
  assert.equal(primary, 1, `${label}: one primary action`);
  if (page.viewportSize().width === 390) {
    const shortControls = await page
      .locator(
        "main button:visible, main input:visible, main select:visible, .menu-button:visible",
      )
      .evaluateAll((els) =>
        els
          .filter((el) => el.getBoundingClientRect().height < 43.9)
          .map((el) => ({
            text: el.textContent,
            height: el.getBoundingClientRect().height,
          })),
      );
    assert.deepEqual(shortControls, [], `${label}: mobile controls >=44px`);
  }
  evidence.push({
    label,
    minimumTextContrast: colors.minimumText,
    minimumComponentContrast: colors.minimumComponent,
    typeRoles,
  });
  scenarios += 4;
}
async function shot(page, name, width, fullPage = true) {
  if (fullPage) await page.evaluate(() => scrollTo(0, 0));
  await audit(page, `${name}/${width}`);
  await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage });
  if (fullPage)
    await page.screenshot({ path: `${folder}/${name}-viewport-${width}.png` });
}
async function example(page, id, index) {
  await page.goto(`${origin}/?library=${id}`, { waitUntil: "networkidle" });
  const response = page.waitForResponse((r) =>
    r.url().endsWith("/api/analyze"),
  );
  await page
    .getByRole("button", { name: data[id].samples[index].label, exact: true })
    .click();
  const res = await response;
  assert.equal(
    res.status(),
    200,
    `${id}/${index}: real saved example must work`,
  );
  assert.equal(res.request().postDataJSON().library, id);
  const result = await res.json();
  await page.locator(".decision h1").waitFor();
  await page.waitForFunction(
    () => document.querySelector(".decision h1") === document.activeElement,
  );
  evidence.push({
    library: id,
    example: index,
    verdict: result.briefing.verdict,
    suggestedVerdict: data[id].samples[index].expectVerdict,
    closest: result.matches[0]?.caseId,
  });
  scenarios++;
  return result;
}
try {
  for (let retry = 0; retry < 60; retry++) {
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  for (const width of [390, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const ctx = {
      page,
      width,
      origin,
      folder,
      data,
      evidence,
      shot,
      example,
      check,
      audit,
    };
    await checkLibraries(ctx);
    await checkResults(ctx);
    assert.deepEqual(errors, [], "No browser or hydration errors");
    await page.close();
  }
  for (const width of [768, 1024]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(origin, { waitUntil: "networkidle" });
    await shot(page, "start", width);
    await example(page, "forms", 0);
    await shot(page, "forms-result", width);
    await page.close();
  }
  const compare = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  // Local files become data URLs; browser never navigates to an external site.
  const png = (path) =>
    `data:image/png;base64,${readFileSync(path).toString("base64")}`;
  await compare.goto(origin, { waitUntil: "networkidle" });
  const tokens = await compare.evaluate(() =>
    ["canvas", "text", "surface"]
      .map(
        (t) =>
          `--${t}:${getComputedStyle(document.documentElement).getPropertyValue(`--${t}`)};`,
      )
      .join(""),
  );
  for (const state of ["forms-start", "forms-result"]) {
    await compare.setContent(
      `<style>:root{${tokens}}body{margin:0;background:var(--canvas);color:var(--text);font:16px sans-serif}main{display:grid;grid-template-columns:1fr 1fr;gap:8px}figure{margin:0;background:var(--surface)}figcaption{padding:16px}img{width:100%;display:block}</style><main><figure><figcaption>shadcn reference · 1440</figcaption><img src="${png(".v0ref/shadcn/full-1440.png")}"></figure><figure><figcaption>Memory Bank · ${state}</figcaption><img src="${png(`${folder}/${state}-viewport-1440.png`)}"></figure></main>`,
    );
    await compare.screenshot({
      path: `${folder}/compare-${state}.png`,
      fullPage: true,
    });
  }
  await compare.close();
  writeFileSync(
    `${folder}/evidence.json`,
    JSON.stringify({ scenarios, evidence }, null, 2),
  );
  console.log(
    `Preview passed: ${scenarios} assertions/scenarios. Screenshots and real-response evidence: ${folder}`,
  );
} finally {
  await browser.close();
}
