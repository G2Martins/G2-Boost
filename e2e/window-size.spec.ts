import { expect, open, t, test } from "./fixtures";

/** The smallest window the app allows (`minWidth`/`minHeight` in tauri.conf.json). */
test.use({ viewport: { width: 560, height: 480 } });

test("every screen fits the smallest window", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, "dashboard", t["dash.title"]);
  const nav = page.getByRole("navigation", { name: "main" }).getByRole("button");
  const total = await nav.count();
  expect(total).toBeGreaterThan(20);
  for (let i = 0; i < total; i++) {
    const item = nav.nth(i);
    const name = await item.getAttribute("aria-label");
    await item.click();
    await expect(item).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const out = await page.evaluate(() => {
      const main = document.querySelector("main");
      const past = [...document.querySelectorAll("header button, header input, main h1, main h2, main h3, main button")]
        // Tabs scroll; what takes no clicks is a picture (the overlay's preview, clipped by its stage).
        .filter((e) => !e.closest('[role="tablist"]') && getComputedStyle(e).pointerEvents !== "none")
        .filter((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > innerWidth + 1)
        .map((e) => (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 40));
      return { sideways: (main?.scrollWidth ?? 0) - (main?.clientWidth ?? 0), past };
    });
    expect(out, name ?? "").toEqual({ sideways: 0, past: [] });
    // The item of the open screen is on sight in the short sidebar.
    await expect(item).toBeInViewport();
  }
});

test("tabs that do not fit scroll to the active one", async ({ page }) => {
  await open(page, "boost", t["boost.title"]);
  const last = page.getByRole("tab").last();
  await expect(last).not.toBeInViewport();
  await page.getByRole("tab", { selected: true }).focus();
  await page.keyboard.press("End");
  await expect(last).toHaveAttribute("data-state", "active");
  await expect(last).toBeInViewport({ ratio: 1 });
});

test("Luli: the chat comes first, the saved conversations behind a button", async ({ page }) => {
  await open(page, "ai", t["ai.title"]);
  await expect(page.getByPlaceholder(t["luli.history.search"])).toBeHidden();
  await page.getByRole("button", { name: t["luli.history.title"], exact: true }).click();
  await expect(page.getByPlaceholder(t["luli.history.search"])).toBeVisible();
});
