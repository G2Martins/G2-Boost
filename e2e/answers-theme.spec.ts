import { expect, t, test } from "./fixtures";
import { calls, fakeTauri } from "./tauri-bridge";

const finding = (id: string, params: Record<string, string>, subject: string) => ({
  id,
  severity: "warn",
  kind: "free_fix",
  params,
  subject,
});
const monitor = finding(
  "refresh_below_max",
  { monitor: "27G2G4", current: "120", max: "144" },
  "27G2G4",
);
const report = {
  findings: [monitor, finding("browser_no_gpu", { names: "Microsoft Edge" }, "Microsoft Edge")],
  gaming: { tier: "entry", target: "1080p", likely_bottleneck: "gpu" },
};

test("a finding answered leaves the list, keeps the reason and offers a way around", async ({
  page,
}) => {
  await fakeTauri(page, {
    route: "dashboard",
    answers: {
      advisor_report: report,
      finding_answer: {
        id: "refresh_below_max",
        subject: "27G2G4",
        reply: "keep",
        reason: "max_broken",
        note: "",
        at: 1_780_000_000,
      },
    },
  });
  await page.goto("/");
  const row = page.getByRole("listitem").filter({ hasText: "27G2G4 em 120 Hz" });
  await row.getByRole("button", { name: t["answer.open"] }).click();
  await row.getByRole("button", { name: t["answer.r.max_broken"] }).click();
  await expect(page.getByText(t["answer.toast"])).toBeVisible();
  expect((await calls(page)).find((c) => c.cmd === "finding_answer")?.args).toEqual({
    answer: {
      id: "refresh_below_max",
      subject: "27G2G4",
      at: 0,
      reply: "keep",
      reason: "max_broken",
      note: "",
    },
  });
  await page.getByText(t["answer.done.one"]).click();
  await expect(page.getByText(/Fica em 120 Hz então/)).toBeVisible();
  await page.getByRole("button", { name: t["answer.reopen"] }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "27G2G4 em 120 Hz" }).getByRole("button", { name: t["answer.open"] }),
  ).toBeVisible();
});

test("light and dark: one click, remembered, also on the window", async ({ page }) => {
  await fakeTauri(page, { route: "settings" });
  await page.goto("/");
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  expect(await theme()).toBe("dark");
  await page.getByRole("button", { name: t["theme.to.light"] }).click();
  await expect.poll(theme).toBe("light");
  await expect(page.getByRole("button", { name: t["theme.light"], exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect((await calls(page)).some((c) => c.cmd === "plugin:window|set_theme" && c.args.value === "light")).toBe(true);
  await page.reload();
  expect(await theme()).toBe("light");
});
