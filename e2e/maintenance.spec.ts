import { expect, open, t, test } from "./fixtures";

test("maintenance shows the repair tools in the recommended order", async ({ page }) => {
  await open(page, "maintenance", t["maintenance.title"]);
  for (const key of [
    "maintenance.dism_scan.title",
    "maintenance.dism_restore.title",
    "maintenance.sfc.title",
    "maintenance.mrt.title",
  ] as const) {
    await expect(page.getByRole("heading", { level: 3, name: t[key] })).toBeVisible();
  }
  await expect(page.getByText(t["maintenance.mrt.not_av"])).toBeVisible();
  // Browser mode = not elevated: the tools cannot start, elevation is offered.
  await expect(page.getByText(t["maintenance.admin.body"])).toBeVisible();
  await expect(page.getByRole("button", { name: t["maintenance.start"] }).first()).toBeDisabled();
});

test("maintenance shows disk check, drive optimization and the boot options restart", async ({
  page,
}) => {
  await open(page, "maintenance", t["maintenance.title"]);
  for (const key of ["maint2.check.title", "maint2.optimize.title"] as const) {
    await expect(page.getByRole("heading", { level: 3, name: t[key] })).toBeVisible();
  }
  // Browser mode: no core, so no volume list.
  await expect(page.getByText(t["maint2.none"]).first()).toBeVisible();
  await expect(page.getByText(t["maint2.boot.title"]).first()).toBeVisible();
  await expect(page.getByText(t["maint2.boot.step.startup"]).first()).toBeVisible();
  await expect(page.getByText(t["maint2.boot.bitlocker"])).toBeVisible();
});

test("maintenance offers the weekly review and the quick fixes, locked without admin", async ({
  page,
}) => {
  await open(page, "maintenance", t["maintenance.title"]);
  await expect(
    page.getByRole("heading", { level: 2, name: t["maint3.review.title"] }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: t["maint3.review.start"] })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: t["maint3.repair.button"], exact: true }),
  ).toBeDisabled();
  for (const key of [
    "maint3.step.restore_point",
    "maint3.step.drive_scan",
    "maint3.step.sfc",
    "maint3.step.dism_scan",
  ] as const) {
    await expect(page.getByText(t[key], { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByText(t["maint3.review.never"])).toBeVisible();
  for (const key of [
    "maint3.fix.wu_reset.title",
    "maint3.fix.print_queue.title",
    "maint3.fix.audio.title",
  ] as const) {
    await expect(page.getByRole("heading", { level: 3, name: t[key] })).toBeVisible();
  }
  // Each tool says what it runs; nothing can start in the browser.
  // What runs under the hood is one click away, not in everyone's face.
  const inside = page.getByText(t["maint3.fix.wu_reset.inside"]);
  await expect(inside).toBeHidden();
  await page.getByText(t["maint3.inside"], { exact: true }).first().click();
  await expect(inside).toBeVisible();
  await expect(page.getByRole("button", { name: t["maint3.fix.audio.button"] })).toBeDisabled();
});
