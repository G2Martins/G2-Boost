import { expect, t, test } from "./fixtures";
import { calls, emit, fakeTauri, listening } from "./tauri-bridge";

/** Apps › Sobras: one analysis, one button, the whole list to check. */

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const app = (id: string, name: string) => ({
  id,
  hive: "machine",
  key: id,
  name,
  publisher: "",
  version: "1",
  install_location: null,
  exe: null,
  icon_source: null,
  size_bytes: null,
  install_date: null,
  uninstall: "",
  msi: false,
  needs_admin: false,
  protected: null,
});
const item = (id: number, path: string, bytes: number, more = {}) => ({
  id,
  kind: "folder",
  path,
  bytes,
  confidence: "high",
  reason: "name_match",
  needs_admin: false,
  precious: false,
  ...more,
});
const drive = (letter: string, total: number, free: number) => ({
  letter,
  label: "",
  total_bytes: total,
  free_bytes: free,
  kind: "fixed",
});
const answers = {
  list_drives: [drive("C:", 222 * GB, 53 * GB), drive("D:", 1000 * GB, 800 * GB)],
  apps_sweep: [
    {
      app: app("m64:matlab", "MATLAB R2024a"),
      items: [
        item(0, "C:\\Program Files\\MATLAB\\R2024a", 3 * GB),
        item(1, "HKCU\\Software\\MathWorks", 0, { kind: "registry" }),
      ],
    },
    { app: app("m64:faceit", "FACEIT"), items: [item(2, "C:\\Users\\T\\AppData\\Local\\FACEIT", 200 * MB)] },
    {
      app: app("sweep:unowned", "sweep:unowned"),
      items: [
        item(3, "D:\\Games\\Old Game", 2 * GB, { reason: "steam_orphan" }),
        item(4, "C:\\Users\\T\\AppData\\LocalLow\\Studio", 50 * MB, { confidence: "low", precious: true, reason: "unowned" }),
      ],
    },
  ],
  apps_confirm: { token: 7, expires_in_secs: 120 },
  apps_remove: { recycled: 3, bytes: 5.2 * GB, registry: 1, services: 0, failed: 0, needs_admin: 0, in_use: [] },
};

test("one analysis lists everything and one button cleans it", async ({ page }) => {
  await fakeTauri(page, { route: "apps", tab: "orphans", answers, delays: { apps_sweep: 900 } });
  await page.goto("/");
  await page.getByRole("button", { name: t["clean.analyze"] }).click();
  await listening(page, "apps:sweep");
  await emit(page, "apps:sweep", { source: "leftovers", state: "done", bytes: 3 * GB, count: 2, current: null });
  await expect(page.getByText(t["clean.source.unowned"])).toBeVisible();
  await expect(page.getByText(t["clean.source.catalog"], { exact: true })).toBeHidden();

  // Everything is on the screen at once: removed apps and folders nobody owns.
  for (const name of ["MATLAB R2024a", "FACEIT", "Old Game", "Studio"])
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  await expect(page.getByText("4 de 5 itens marcados, de 4 origens")).toBeVisible();
  // How much each drive gets back.
  await expect(page.getByRole("img", { name: /C:.*3,2 GB/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /D:.*2 GB/ })).toBeVisible();
  // Saves and doubts are there, never ticked.
  await expect(page.getByRole("checkbox", { name: "Selecionar tudo de Studio" })).not.toBeChecked();

  await page.getByRole("button", { name: t["apps.sweep.go"], exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Limpar 4 itens (5,2 GB)?");
  await page.getByRole("button", { name: t["apps.sweep.confirm.go"], exact: true }).click();
  await expect(page.getByText(t["apps.sweep.done.lead"])).toBeVisible();
  await expect(page.getByRole("button", { name: t["apps.sweep.empty_bin"] })).toBeVisible();
  expect((await calls(page)).find((c) => c.cmd === "apps_remove")?.args).toEqual({
    token: 7,
    ids: [0, 1, 2, 3],
  });
});

test("a folder some program has open stays, and the screen says which program", async ({ page }) => {
  const held = { path: "C:\\Program Files\\MATLAB\\R2024a", by: ["Editor de Teste"] };
  const apps_remove = { ...answers.apps_remove, recycled: 2, failed: 1, in_use: [held] };
  await fakeTauri(page, { route: "apps", tab: "unowned", answers: { ...answers, apps_remove } });
  await page.goto("/");
  await page.getByRole("button", { name: t["apps.sweep.go"], exact: true }).click();
  await page.getByRole("button", { name: t["apps.sweep.confirm.go"], exact: true }).click();
  await expect(page.getByText(t["apps.removed_failed.one"])).toBeVisible();
  await expect(
    page.getByText(`MATLAB\\R2024a está em uso por Editor de Teste. ${t["recycle.in_use.close"]}`),
  ).toBeVisible();
});

test("unticking one owner changes the total, and its items open in place", async ({ page }) => {
  await fakeTauri(page, { route: "apps", tab: "unowned", answers });
  await page.goto("/"); // sent by the cleanup screen: analyzes by itself
  await page.getByRole("checkbox", { name: "Selecionar tudo de MATLAB R2024a" }).uncheck();
  await expect(page.getByRole("button", { name: "Limpar 2 itens" })).toBeVisible();
  await page.getByRole("button", { name: "Ver os itens de MATLAB R2024a" }).click();
  await page.getByRole("checkbox", { name: "HKCU\\Software\\MathWorks" }).check();
  await expect(page.getByRole("button", { name: "Limpar 3 itens" })).toBeVisible();
});
