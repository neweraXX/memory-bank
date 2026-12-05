import assert from "node:assert/strict";

export async function checkResults({
  page,
  width,
  origin,
  data,
  evidence,
  shot,
  example,
  check,
  audit,
}) {
  let realResult;
  for (const id of ["forms", "it", "support"]) {
    for (let index = 0; index < data[id].samples.length; index++) {
      const result = await example(page, id, index);
      const hasCase = result.briefing.verdict !== "no precedent";
      const closest = data[id].cases.find(
        (c) => c.id === result.matches[0]?.caseId,
      );
      assert.equal(await page.locator(".metric-card").count(), hasCase ? 3 : 0);
      assert.equal(await page.locator(".days-chart").count(), hasCase ? 1 : 0);
      if (!hasCase) {
        assert.equal(
          await page.locator(".people-block,.case-tabs,.reuse-section").count(),
          0,
        );
        assert.equal(
          await page.locator(".clarify-section .cited li").count(),
          result.briefing.openQuestions.length,
        );
      } else {
        const expected = [
          result.profile.deadlineDays ?? closest.estimateDays,
          closest.actualDays,
          new Set(
            [
              ...result.briefing.openQuestions,
              ...result.briefing.plan.map((x) => x.text),
            ].map((t) =>
              t
                .trim()
                .toLowerCase()
                .replace(/[.!?]+$/, ""),
            ),
          ).size,
        ];
        assert.deepEqual(
          await page.locator(".metric-value").allTextContents(),
          expected.map(String),
        );
        const values = [
          result.profile.deadlineDays,
          closest.actualDays,
          closest.estimateDays,
        ].filter((n) => n !== undefined);
        assert.deepEqual(
          await page.locator(".chart-value").allTextContents(),
          values.map((n) => `${n} working days`),
        );
        const widths = await page
          .locator(".chart-bar")
          .evaluateAll((els) => els.map((el) => parseFloat(el.style.width)));
        widths.forEach((n, i) =>
          assert.ok(
            Math.abs(n - (values[i] / Math.max(1, ...values)) * 100) < 0.01,
          ),
        );
        const same = data[id].cases.filter(
          (c) => c.type === result.profile.type,
        );
        assert.equal(
          await page.locator(".library-history").count(),
          same.length >= 3 ? 1 : 0,
        );
        if (same.length >= 3)
          assert.ok(
            (await page.locator(".library-history").innerText()).includes(
              `${same.filter((c) => c.outcome === "Late").length} of ${same.length}`,
            ),
          );
        if (
          result.profile.deadlineDays !== undefined &&
          result.profile.deadlineDays < closest.actualDays
        )
          assert.match(
            await page.locator(".decision h1").innerText(),
            /Not enough evidence to promise/,
          );
      }
      if (width === 390) {
        const h = await page.locator(".decision h1").boundingBox();
        check(
          h.y >= 0 && h.y + h.height < 900,
          "Conclusion is inside first mobile viewport",
        );
      }
      const state = index === 0 ? `${id}-result` : `${id}-example-${index + 1}`;
      await shot(page, state, width);
      if (id === "forms" && index === 0) {
        realResult = result;
        const opener = page.getByRole("button", {
          name: "Open source notes",
          exact: true,
        });
        await opener.click();
        const dialog = page.getByRole("dialog");
        await dialog.waitFor();
        await shot(page, "source-drawer", width, false);
        const close = dialog.getByRole("button", {
          name: "Close",
          exact: true,
        });
        await close.focus();
        await page.keyboard.press("Shift+Tab");
        check(
          await dialog.evaluate((el) => el.contains(document.activeElement)),
          "Source drawer traps focus",
        );
        await page.keyboard.press("Escape");
        check(
          await opener.evaluate((el) => el === document.activeElement),
          "Source drawer restores focus",
        );
        const source = page.locator(".confirm-section .cite").first();
        await source.click();
        await dialog.locator(".hl").waitFor();
        const selected = await dialog.locator(".hl").boundingBox();
        check(
          selected.y >= 0 && selected.y + selected.height <= 900,
          "Cited source scrolls into view",
        );
        await page.keyboard.press("Escape");
        check(
          await source.evaluate((el) => el === document.activeElement),
          "Cited source restores focus",
        );
        // Every timeline milestone opens its exact source.
        const notes = page.locator(".timeline-note");
        for (let j = 0; j < (await notes.count()); j++) {
          await notes.nth(j).click();
          assert.equal(
            await dialog.locator(".hl").getAttribute("id"),
            `${closest.id}#${j + 1}`,
          );
          await page.keyboard.press("Escape");
        }
        const selectTab = async (name) => {
          if (width === 390)
            await page
              .getByRole("combobox", { name: "Past case details", exact: true })
              .selectOption(name);
          else
            await page
              .getByRole("tab", { name, exact: name !== "Other similar cases" })
              .click();
        };
        await selectTab("Last time vs this time");
        assert.equal(
          await page.locator(".comparison-table tbody tr").count(),
          result.briefing.differences.length,
        );
        await shot(page, "comparison-tab", width);
        await selectTab("Lessons");
        await shot(page, "lessons-tab", width);
        await selectTab("Other similar cases");
        await shot(page, "other-cases-tab", width);
        if (width === 1440) {
          await page
            .getByRole("tab", { name: "Timeline", exact: true })
            .focus();
          await page.keyboard.press("ArrowRight");
          check(
            (await page
              .getByRole("tab", { name: "Last time vs this time" })
              .getAttribute("aria-selected")) === "true",
            "Keyboard arrows change tabs",
          );
        }
        await page
          .getByRole("button", { name: "Edit request", exact: true })
          .click();
        assert.equal(
          await page.locator("textarea").inputValue(),
          data.forms.samples[0].text,
        );
        check(
          await page
            .locator("textarea")
            .evaluate((el) => el === document.activeElement),
          "Edit returns focus to input",
        );
      }
    }
  }
  // Controlled failure / loading preserve the user's request and prevent duplicates.
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.locator("textarea").fill(data.forms.samples[0].text);
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 503,
      json: {
        error: "The comparison is unavailable. Try again or browse the cases.",
      },
    }),
  );
  await page
    .getByRole("button", { name: "Compare with past work", exact: true })
    .click();
  await page.locator(".error[role=alert]").waitFor();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("role") === "alert",
  );
  await shot(page, "error", width);
  await page.unroute("**/api/analyze");
  let release;
  const released = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/api/analyze", async (route) => {
    await released;
    await route.fulfill({ json: realResult });
  });
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await page.locator(".request-loader").waitFor();
  check(
    (await page.locator("textarea").getAttribute("readonly")) === "",
    "Loading input is readonly",
  );
  assert.equal(await page.locator(".sample-row:disabled").count(), 6);
  await page.waitForTimeout(2100);
  assert.equal(await page.locator(".loader-done").count(), 2);
  await shot(page, "loading", width);
  release();
  await page.locator(".decision h1").waitFor();
  await page.unroute("**/api/analyze");
  // Feedback failure is retryable; pending prevents double sends.
  const yes = page
    .locator(".feedback-section")
    .getByRole("button", { name: "Yes", exact: true });
  await page.route("**/api/feedback", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Controlled preview failure" },
    }),
  );
  await yes.click();
  await page
    .getByText("Feedback was not saved. Please try again.", { exact: true })
    .waitFor();
  check(await yes.isEnabled(), "Feedback failure permits retry");
  await page.unroute("**/api/feedback");
  let finish;
  let calls = 0;
  const finished = new Promise((resolve) => {
    finish = resolve;
  });
  await page.route("**/api/feedback", async (route) => {
    calls++;
    await finished;
    await route.fulfill({ json: { ok: true, backend: "memory" } });
  });
  await yes.click();
  await page.getByText("Sending…", { exact: true }).waitFor();
  check(await yes.isDisabled(), "Pending feedback is disabled");
  check(
    await page
      .getByRole("button", { name: "New request", exact: true })
      .isDisabled(),
    "Request cannot reset while feedback is pending",
  );
  await yes.evaluate((el) => {
    el.click();
    el.click();
  });
  finish();
  await page
    .getByText("Received for now. It is lost when the server restarts.", {
      exact: true,
    })
    .waitFor();
  assert.equal(calls, 1);
  await page.unroute("**/api/feedback");
  await page.getByRole("button", { name: "New request", exact: true }).click();
  assert.equal(await page.locator("textarea").inputValue(), "");
  // Existing response only: missing deadline and long text are labelled UI fixtures.
  await page.goto(origin, { waitUntil: "networkidle" });
  const stress = structuredClone(realResult);
  delete stress.profile.deadlineDays;
  stress.briefing.openQuestions.push("LongRequest".repeat(45));
  stress.briefing.differences.push({
    ...stress.briefing.differences[0],
    dimension: "Long topic ".repeat(12),
    now: "BookletVersion".repeat(30),
  });
  await page.route("**/api/analyze", (route) =>
    route.fulfill({ json: stress }),
  );
  await page
    .getByRole("button", { name: data.forms.samples[0].label, exact: true })
    .click();
  await page.locator(".decision h1").waitFor();
  assert.equal(
    await page.locator(".metric-value").first().innerText(),
    String(
      data.forms.cases.find((c) => c.id === realResult.matches[0].caseId)
        .estimateDays,
    ),
  );
  await audit(page, `missing-deadline-and-long-content/${width}`);
  await page.evaluate(() => {
    document.documentElement.style.zoom = "2";
  });
  check(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "200% zoom does not overflow",
  );
  await page
    .getByRole("button", { name: "Open source notes", exact: true })
    .click();
  const box = await page.getByRole("dialog").boundingBox();
  check(box.x >= 0 && box.width <= width, "Zoomed drawer fits viewport");
  await page.keyboard.press("Escape");
  await page.screenshot({
    path: `${process.env.PREVIEW_ROUND ? `shots/${process.env.PREVIEW_ROUND}` : "shots/final"}/stress-${width}.png`,
  });
  check(
    (await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    )) === 0,
    "Reduced motion has no running animations",
  );
  evidence.push({
    controlledFixtures: [
      "failure",
      "loading",
      "feedback",
      "missing-deadline-and-long-content",
    ],
  });
}
