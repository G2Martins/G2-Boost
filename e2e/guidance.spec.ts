import { expect, t, test } from "./fixtures";
import { fakeTauri } from "./tauri-bridge";

/** Round 12: finding the way (search, goals) and the screens that answer with a finding. */

test("the search takes everyday words to the right screen", async ({ page }) => {
  await fakeTauri(page, { route: "dashboard" });
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("dialog").getByRole("combobox");
  await expect(box).toBeFocused();
  await box.fill("internet lenta");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: t["network.title"] })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("a goal on the dashboard opens the screen that solves it", async ({ page }) => {
  await fakeTauri(page, { route: "dashboard" });
  await page.goto("/");
  await page.getByRole("button", { name: t["find.slow_browser"] }).click();
  await expect(page.getByRole("tab", { name: t["boost.tab.browser"] })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

const edge = {
  id: "edge",
  name: "Microsoft Edge",
  path: null,
  processes: 37,
  pages: 16,
  extensions: 5,
  pages_bytes: 3e9,
  extensions_bytes: 4e8,
  other_bytes: 6e8,
  gpu: false,
  cache_bytes: 6e8,
};
const ping = { stats: { avg_ms: 2, loss_pct: 0 }, probes: [] };

const gpuTweak = (status: string) => ({
  id: "browser_gpu_on",
  admin: true,
  beta: false,
  category: "performance",
  status,
  has_backup: status === "on",
  level: null,
  detail: null,
  services: [],
});

test("browser without the graphics card: the cause, the steps and the one-click fix", async ({
  page,
}) => {
  await fakeTauri(page, {
    route: "boost",
    tab: "browser",
    elevated: true,
    answers: {
      browser_report: [edge],
      ping_host: ping,
      boost_state: [gpuTweak("off")],
      boost_apply: gpuTweak("on"),
    },
  });
  await page.goto("/");
  await expect(
    page.getByText(t["browser.slow"].replace("{name}", "Microsoft Edge")),
  ).toBeVisible();
  await expect(page.getByText("edge://settings/system")).toBeVisible();
  await page.getByRole("button", { name: t["browser.auto.button"] }).click();
  const calls = await page.evaluate(
    () => (window as unknown as { __calls: { cmd: string; args: unknown }[] }).__calls,
  );
  expect(calls.find((c) => c.cmd === "boost_apply")?.args).toEqual({
    id: "browser_gpu_on",
    on: true,
  });
});

const adapter = {
  guid: "{g}",
  name: "Ethernet",
  description: "NIC",
  dns: ["1.1.1.1"],
  dns6: ["fe80::1"],
  gateway: "192.168.0.1",
  static_dns: ["1.1.1.1"],
  provider: "cloudflare",
  provider6: null,
  primary: true,
  backup_servers: null,
};
const row = (id: string, name: string, median_ms: number) => ({
  id,
  name,
  primary: "1.1.1.1",
  secondary: "1.0.0.1",
  median_ms,
  loss_pct: 0,
});

test("DNS: an imperceptible gain is not sold as an upgrade, and the IPv6 leak is offered a fix", async ({
  page,
}) => {
  await fakeTauri(page, {
    route: "boost",
    tab: "dns",
    elevated: true,
    answers: {
      dns_adapters: [adapter],
      dns_rank: [row("quad9", "Quad9", 3.6), row("cloudflare", "Cloudflare", 4.7)],
    },
  });
  await page.goto("/");
  await expect(page.getByText(/Seu DNS já é rápido: Cloudflare/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: t["dns.use"].replace("{name}", "Quad9") }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: t["dns.ipv6.fix"] }).click();
  const calls = await page.evaluate(
    () => (window as unknown as { __calls: { cmd: string; args: unknown }[] }).__calls,
  );
  expect(calls.find((c) => c.cmd === "dns_apply")?.args).toEqual({
    guid: "{g}",
    provider: "cloudflare",
  });
});

test("network usage names the program taking the line", async ({ page }) => {
  const p = (process: string, down_bps: number) => ({
    process,
    exe_path: `C:\\P\\${process}`,
    established: 3,
    public_remotes: 2,
    listening_ports: [],
    udp_endpoints: 0,
    down_bps,
    up_bps: 0,
  });
  await fakeTauri(page, {
    route: "network",
    tab: "usage",
    elevated: true,
    answers: {
      net_usage: {
        processes: [p("steam.exe", 1e6), p("msedge.exe", 9e6)],
        tcp: 6,
        udp: 0,
        bytes_available: true,
      },
      exe_name: "Microsoft Edge",
    },
  });
  await page.goto("/");
  await expect(page.getByText(/Microsoft Edge usa 90% do tráfego/)).toBeVisible();
});

test("Luli without a key: the way to connect is in the middle of the chat", async ({ page }) => {
  await fakeTauri(page, {
    route: "ai",
    answers: { ai_key_status: { anthropic: false, openai: false, gemini: false, nvidia: false } },
  });
  await page.goto("/");
  await expect(page.getByText(t["ai.empty.no_key"])).toBeVisible();
  await page.getByRole("button", { name: t["luli.card.connect"] }).click();
  await expect(page.getByRole("heading", { level: 1, name: t["conn.title"] })).toBeVisible();
});
