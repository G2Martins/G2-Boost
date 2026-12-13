import { expect, open, t, test } from "./fixtures";
import { calls, fakeTauri } from "./tauri-bridge";

// Outside the app the backend answers null: every tab shows its honest empty state.

test("providers: one card per provider, no key yet", async ({ page }) => {
  await open(page, "connections", t["connections.title"]);
  for (const p of ["anthropic", "openai", "gemini", "nvidia"]) {
    await expect(page.locator(`[data-provider="${p}"]`)).toBeVisible();
  }
  await expect(page.getByText(t["conn.prov.state.none"], { exact: true }).first()).toBeVisible();
});

test("providers: real logos and a step by step that is open while there is no key", async ({ page }) => {
  await open(page, "connections", t["connections.title"]);
  const claude = page.locator('[data-provider="anthropic"]');
  await expect(claude.locator("header img")).toBeVisible();
  await expect(claude.getByText(t["conn.prov.steps.anthropic.3"])).toBeVisible();
  await expect(claude.getByTitle("https://platform.claude.com/keys/api-keys")).toBeVisible();
  await expect(page.locator('[data-provider="openai"] header [data-brand="openai"]')).toBeVisible();
});

test("providers: an organization key gets two ways out, not an HTTP 400", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "g2boost.ai.checks",
      JSON.stringify({ anthropic: { state: "workspace", at: Date.now(), models: [], status: 400 } }),
    ),
  );
  await fakeTauri(page, {
    route: "connections",
    tab: "providers",
    answers: { ai_key_status: { anthropic: true, openai: false, gemini: false, nvidia: false } },
  });
  await page.goto("/");
  const claude = page.locator('[data-provider="anthropic"]');
  await expect(claude.getByText(t["conn.prov.state.workspace"])).toBeVisible();
  await expect(claude.getByRole("heading", { name: t["conn.prov.ws.new"] })).toBeVisible();
  const id = claude.getByLabel(t["conn.prov.ws.label"]);
  const use = claude.getByRole("button", { name: t["conn.prov.ws.use"] });
  await id.fill("default");
  await expect(claude.getByText(t["conn.prov.ws.invalid"])).toBeVisible();
  await expect(use).toBeDisabled();
  await id.fill("wrkspc_01AbCdEf");
  await use.click();
  expect(await page.evaluate(() => localStorage.getItem("g2boost.ai.workspace.anthropic"))).toBe(
    "wrkspc_01AbCdEf",
  );
  // With a key there is a model to pick; a name the request code would refuse is flagged.
  const model = claude.getByLabel(t["ai.model"]);
  await expect(model).toHaveValue("claude-opus-5-5");
  await model.fill("bad/model");
  await expect(claude.getByText(t["conn.prov.model_invalid"])).toBeVisible();
});

test("skills: the factory ones are on, can be turned off and not removed", async ({ page }) => {
  const skill = (name: string, builtin: boolean, enabled: boolean) => ({ name, description: `about ${name}`, body: "text", enabled, added: 0, builtin });
  const mine = skill("my-notes", false, false);
  await fakeTauri(page, {
    route: "connections",
    tab: "skills",
    answers: {
      skills_list: [skill("caveman", true, true), skill("answer-first", true, true), mine],
      skills_set: [skill("caveman", true, false), skill("answer-first", true, true), mine],
    },
  });
  await page.goto("/");
  await expect(page.getByText(t["conn.skills.factory"], { exact: true })).toHaveCount(2);
  await expect(page.getByText(t["conn.skills.factory.caveman"])).toBeVisible();
  await expect(page.getByRole("button", { name: t["conn.skills.remove"], exact: true })).toHaveCount(1);
  const caveman = page.getByRole("switch", { name: "Ligar ou desligar caveman" });
  await expect(caveman).toBeChecked();
  await caveman.click();
  await expect(caveman).not.toBeChecked();
  await caveman.click(); // ours: no third-party warning on the way back
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await calls(page)).filter((c) => c.cmd === "skills_set").map((c) => c.args)).toEqual([
    { name: "caveman", enabled: false },
    { name: "caveman", enabled: true },
  ]);
  // One the user added still shows its text and the warning first.
  await page.getByRole("switch", { name: "Ligar ou desligar my-notes" }).click();
  await expect(page.getByRole("dialog")).toContainText(t["conn.skills.enable_warning"]);
});

test("skills: empty state, pasting an invalid skill shows why", async ({ page }) => {
  await open(page, "connections", t["connections.title"], "skills");
  await expect(page.getByText(t["conn.skills.empty.title"])).toBeVisible();
  await expect(page.getByText(t["conn.skills.safety"])).toBeVisible();
  await page.getByRole("button", { name: t["conn.skills.paste"] }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("# just markdown, no header");
  await dialog.getByRole("button", { name: t["conn.skills.add"] }).click();
  await expect(dialog.getByRole("alert")).toHaveText(t["conn.skills.err.no_frontmatter"]);
  await dialog.getByRole("textbox").fill("---\nname: x\n---\nbody");
  await dialog.getByRole("button", { name: t["conn.skills.add"] }).click();
  await expect(dialog.getByRole("alert")).toHaveText(t["conn.skills.err.missing_description"]);
});

test("mcp: connect card and the read-only map", async ({ page }) => {
  await open(page, "connections", t["connections.title"], "mcp");
  await expect(page.getByText(t["conn.connect.title"])).toBeVisible();
  await expect(page.getByText(t["claude.client.vscode"], { exact: true })).toBeVisible();
  await expect(page.getByText(t["conn.mcp.empty.title"])).toBeVisible();
  await expect(page.getByText(t["conn.mcp.safety"])).toBeVisible();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("cards are visible at once and nothing moves", async ({ page }) => {
    await open(page, "connections", t["connections.title"]);
    const rising = page.locator(".animate-rise");
    await expect(rising.first()).toBeVisible();
    const states = await rising.evaluateAll((els) =>
      els.map((e) => ({ name: getComputedStyle(e).animationName, opacity: getComputedStyle(e).opacity })),
    );
    expect(states.length).toBeGreaterThan(3);
    for (const s of states) expect(s).toEqual({ name: "none", opacity: "1" });
  });
});
