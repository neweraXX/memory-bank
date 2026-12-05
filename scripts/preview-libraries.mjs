import assert from "node:assert/strict";

export async function checkLibraries({
  page,
  width,
  origin,
  data,
  shot,
  check,
  audit,
}) {
  for (const id of ["forms", "it", "support"]) {
    const { cases, config, samples } = data[id];
    await page.goto(`${origin}/?library=${id}`, { waitUntil: "networkidle" });
    assert.equal(await page.locator(".sample-row").count(), samples.length);
    assert.equal(
      await page.locator(".sidebar .team-link.selected strong").innerText(),
      config.name,
    );
    await shot(page, `${id}-start`, width);
    check(
      (await page.locator(".featured").count()) === 1,
      "One featured example",
    );
    check(
      await page
        .getByRole("button", { name: "Compare with past work", exact: true })
        .isDisabled(),
      "Empty requests cannot submit",
    );
    if (width === 390 && id === "forms") {
      const trigger = page.getByRole("button", {
        name: "Open navigation",
        exact: true,
      });
      await trigger.click();
      const menu = page.getByRole("dialog", { name: "Team and navigation" });
      await menu.waitFor();
      await shot(page, "mobile-sidebar", width, false);
      // Native modal focus confinement wraps in both directions.
      const close = menu.getByRole("button", { name: "Close menu" });
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      check(
        await menu.evaluate((el) => el.contains(document.activeElement)),
        "Menu traps reverse Tab",
      );
      await page.keyboard.press("Escape");
      check(
        await trigger.evaluate((el) => el === document.activeElement),
        "Menu restores focus on Escape",
      );
      await trigger.click();
      await menu
        .getByRole("link", { name: "Case library", exact: true })
        .click();
    } else
      await page.goto(`${origin}/cases?library=${id}`, {
        waitUntil: "networkidle",
      });
    await page.waitForURL(`**/cases?library=${id}`);
    check(
      new URL(page.url()).searchParams.get("library") === id,
      "Navigation preserves library",
    );
    assert.equal(
      await page.locator(".library-row").count(),
      Math.min(12, cases.length),
    );
    await shot(page, `${id}-library`, width);
    const filter = async (label, value) =>
      page.getByLabel(label, { exact: true }).selectOption(value);
    const clear = async () =>
      page
        .getByRole("button", { name: "Clear filters", exact: true })
        .last()
        .click();
    if (cases.length > 12) {
      await page.getByRole("button", { name: "Next", exact: true }).click();
      assert.equal(await page.locator(".library-row").count(), 12);
      await page.getByRole("button", { name: "Next", exact: true }).click();
      assert.equal(
        await page.locator(".library-row").count(),
        cases.length - 24,
      );
      check(
        await page
          .getByRole("button", { name: "Next", exact: true })
          .isDisabled(),
        "Last page disables Next",
      );
      await shot(page, `${id}-library-last-page`, width);
    }
    await page.getByLabel("Find a case", { exact: true }).fill(cases[0].id);
    assert.equal(
      await page.locator(".library-row").count(),
      cases.filter((c) =>
        JSON.stringify(c).toLowerCase().includes(cases[0].id.toLowerCase()),
      ).length,
    );
    assert.ok(
      (await page.locator(".library-table").innerText()).includes(
        cases[0].title,
      ),
    );
    await page
      .getByLabel("Find a case", { exact: true })
      .fill("no-case-exists-here");
    await page
      .getByRole("heading", { name: "No cases match these filters" })
      .waitFor();
    await clear();
    await filter("Type of work", config.workTypes[0]);
    await filter("Outcome", "Late");
    assert.equal(
      await page.locator(".library-row").count(),
      Math.min(
        12,
        cases.filter(
          (c) => c.type === config.workTypes[0] && c.outcome === "Late",
        ).length,
      ),
    );
    await clear();
    await page.getByLabel("Find a case", { exact: true }).fill(cases[0].id);
    const opener = page.getByRole("button", {
      name: cases[0].title,
      exact: true,
    });
    await opener.click();
    await page.getByRole("dialog").waitFor();
    await shot(page, `${id}-library-drawer`, width, false);
    await page.keyboard.press("Escape");
    check(
      await opener.evaluate((el) => el === document.activeElement),
      "Library drawer restores focus",
    );
    await page.goto(`${origin}/about?library=${id}`, {
      waitUntil: "networkidle",
    });
    await shot(page, `${id}-how-it-works`, width);
    check(
      (await page.locator(".technical[open]").count()) === 0,
      "Technical details are not open",
    );
    const primary = page.getByRole("link", {
      name: "Explore the Case Library",
      exact: true,
    });
    assert.equal(await primary.getAttribute("href"), `/cases?library=${id}`);
    await primary.click();
    await audit(page, `${id}/linked-library/${width}`);
  }
  // Old URL/storage selections cannot change the one approved palette.
  await page.goto(`${origin}/?library=it&theme=plum`, {
    waitUntil: "networkidle",
  });
  check(
    (await page.locator(".theme-picker").count()) === 0,
    "No colour preview controls",
  );
  assert.equal(await page.locator("html").getAttribute("data-theme"), null);
}
