import { expect, open, t, test } from "./fixtures";
import { calls, fakeTauri } from "./tauri-bridge";

/* ---------------- Meu PC › Visão geral ---------------- */

const GB = 1024 ** 3;
const stick = (slot: string, gb: number) => ({
  slot,
  bank: slot,
  size_bytes: gb * GB,
  speed_mts: gb ? 2666 : 0,
  configured_mts: gb ? 2666 : 0,
  rated_mts: gb ? 3200 : null,
  kind: gb ? "DDR4" : "",
  form_factor: gb ? "DIMM" : "",
  manufacturer: gb ? "Corsair" : "",
  part_number: gb ? "CMK16GX4M1E3200C16" : "",
});

const profile = {
  computer: "GAMER-PC",
  os: "Windows 11 Pro 25H2 (build 26200.7462)",
  cpu: "Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz",
  cpu_detail: {
    vendor: "GenuineIntel",
    family: 6,
    model: 165,
    stepping: 3,
    flags: ["AVX2", "AES"],
    microcode: "0xFA",
    caches: [
      { level: 1, kind: "data", count: 6, size_bytes: 32 * 1024 },
      { level: 2, kind: "unified", count: 6, size_bytes: 256 * 1024 },
      { level: 3, kind: "unified", count: 1, size_bytes: 12 * 1024 ** 2 },
    ],
    hyperthreading: true,
    virtualization: true,
  },
  cores_physical: 6,
  cores_logical: 12,
  ram_bytes: 32 * GB,
  memory: [stick("DIMM_A1", 0), stick("DIMM_A2", 16), stick("DIMM_B1", 0), stick("DIMM_B2", 16)],
  memory_slots: 4,
  memory_below_rated: true,
  uptime_secs: 5 * 3600 + 12 * 60,
  gpus: [
    {
      name: "NVIDIA GeForce RTX 3060",
      vram_bytes: 12 * GB,
      vendor: "nvidia",
      driver: "32.0.16.1714 (2026-07-20)",
      pcie: "PCIe 3.0 x16",
      power_limit_w: 170,
    },
  ],
  monitors: [
    { name: "AOC C27G4Z", width: 1920, height: 1080, refresh_hz: 300, max_refresh_hz: 300 },
  ],
  board: "ASUS PRIME B460M-A",
  bios: { vendor: "American Megatrends", version: "F10", date: "07/18/2023" },
  system_model: null,
  disks: [
    {
      index: 0,
      model: "KINGSTON SA400S37480G",
      bus: "sata",
      size_bytes: 447 * GB,
      ssd: true,
      system: true,
    },
    {
      index: 1,
      model: "WDC WDS100T2B0C",
      bus: "nvme",
      size_bytes: 932 * GB,
      ssd: true,
      system: false,
    },
  ],
  system_disk_ssd: true,
  secure_boot: true,
  tpm: "2.0",
  laptop: false,
  elevated: true,
};

const answers = {
  system_profile: profile,
  firmware_info: {
    boot_mode: "uefi",
    secure_boot: true,
    tpm: "2.0",
    virtualization_enabled: true,
    hypervisor_present: false,
    resizable_bar: false,
    bar1_mb: 256,
    memory_at_rated_speed: false,
    bios_vendor: "AMI",
    bios_version: "F10",
    bios_date: "07/18/2023",
    bios_age_days: 1241,
    fast_startup: false,
    hibernation: true,
    vbs_running: false,
    hvci_running: false,
    iommu: null,
    system_gpt: true,
  },
  winsat_last: {
    state: 1,
    base: 7.9,
    cpu: 9,
    memory: 9,
    graphics: 9.4,
    d3d: 9.9,
    disk: 7.9,
    taken: "2026-11-02 21:14",
  },
  advisor_report: {
    findings: [
      {
        id: "xmp_off",
        severity: "warn",
        kind: "free_fix",
        params: { configured: "2666", rated: "3200" },
      },
    ],
    gaming: { tier: "mainstream", target: "1080p", likely_bottleneck: "gpu" },
  },
  disk_health: [
    {
      index: 1,
      model: "WDC WDS100T2B0C",
      bus: "nvme",
      key: "k1",
      needs_admin: false,
      nvme: {
        critical_warning: 0,
        temperature_c: 43,
        available_spare: 100,
        spare_threshold: 10,
        percentage_used: 6,
        data_read_bytes: 1,
        data_written_bytes: 1,
        power_cycles: 1,
        power_on_hours: 1,
        unsafe_shutdowns: 0,
        media_errors: 0,
        error_log_entries: 0,
      },
      ata: [],
      status: "good",
      findings: [],
      changes: [],
    },
  ],
  bios_guide: { vendor: "asus", enter_key: "Del", advanced_key: "F7", uefi: true, items: [] },
  report_save: "C:\\Users\\tester\\Documents\\G2 Boost\\g2boost-1.txt",
};

test.describe("my PC overview", () => {
  test.beforeEach(async ({ page }) => {
    await fakeTauri(page, { route: "mypc", answers, elevated: true });
    await open(page, "mypc", t["nav.mypc"]);
  });

  test("opens with what limits the PC and draws its parts", async ({ page }) => {
    const main = page.locator("main");
    await expect(main.getByText(t["mypc.limit.xmp_off"])).toBeVisible();
    const part = (name: string) =>
      main
        .locator(".part")
        .filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });

    const cpu = part(t["mypc.cpu"]);
    await expect(cpu.getByText("Intel Core i5-10400")).toBeVisible();
    await expect(cpu.locator(".die > span")).toHaveCount(6);
    await expect(cpu.getByText("12 MB")).toBeVisible();

    const memory = part(t["mypc.memory"]);
    await expect(memory.locator(".stick")).toHaveCount(4);
    await expect(memory.locator(".stick[data-empty]")).toHaveCount(2);
    await expect(memory.getByText("2666 MT/s", { exact: true })).toBeVisible();
    await expect(memory.getByText(/Memória abaixo da velocidade/)).toBeVisible();

    const gpu = part(t["mypc.video"]);
    await expect(gpu.locator(".cells > span")).toHaveCount(12);
    await expect(gpu.getByText("300 Hz")).toBeVisible();

    const disks = part(t["mypc.disks"]);
    await expect(disks.getByText("KINGSTON SA400S37480G")).toBeVisible();
    await expect(disks.getByText(t["health.status.good"])).toBeVisible();

    // The lowest Windows score is the weakest link; the switches say on, off or unknown.
    await expect(
      main.getByText(t["mypc.winsat.weak"].replace("{part}", t["mypc.winsat.disk"])),
    ).toBeVisible();
    const row = (name: string) => main.locator("li").filter({ hasText: name });
    await expect(row(t["mypc.secure_boot"]).locator(".dip")).toHaveAttribute("data-on", "true");
    await expect(row(t["mypc.fw.rebar"]).locator(".dip")).toHaveAttribute("data-on", "false");
    await expect(row(t["mypc.fw.iommu"])).toContainText(t["mypc.fw.unknown"]);
  });

  test("every value and every name the search rings is still on the screen", async ({ page }) => {
    const main = page.locator("main");
    await expect(main.getByText(t["mypc.limit.xmp_off"])).toBeVisible();
    // The way `lib/spotlight.ts` looks for a name: a visible text of its own, letter by letter.
    const alone = (name: string) =>
      page.evaluate((n) => {
        const root = document.querySelector("main");
        if (!root) return false;
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const el = walk.currentNode.parentElement;
          if (walk.currentNode.nodeValue?.trim() === n && el?.checkVisibility()) return true;
        }
        return false;
      }, name);
    for (const key of [
      "mypc.memory",
      "mypc.board_bios",
      "mypc.monitors",
      "mypc.disks",
      "mypc.winsat",
      "mypc.save_report",
      "mypc.secure_boot",
      "mypc.tpm",
      "mypc.fw.boot",
      "mypc.fw.virt",
      "mypc.fw.rebar",
      "mypc.fw.xmp",
      "mypc.fw.iommu",
      "mypc.fw.bios_age",
      "mypc.fw.fast_startup",
      "mypc.fw.hibernation",
      "mypc.fw.disk_style",
      "bios.title",
      "bios.reboot",
    ] as const)
      await expect.poll(() => alone(t[key]), key).toBe(true);
    for (const value of [
      "GenuineIntel · 6 / A5 / 3",
      "6 físicos / 12 lógicos",
      "0xFA",
      "AVX2",
      "GAMER-PC",
      "Windows 11 Pro 25H2 (build 26200.7462)",
      "5 h 12 min",
      "2666 MT/s configurada · SPD 2666 MT/s · nominal 3200 MT/s",
      "ASUS PRIME B460M-A",
      "American Megatrends F10 (07/18/2023)",
      "3,4 anos",
      "Não (256 MB)",
      "PCIe 3.0 x16",
      "limite 170 W",
    ])
      await expect(main.getByText(value, { exact: true }).first(), value).toBeVisible();
  });

  test("saves the report and runs the Windows assessment", async ({ page }) => {
    await page.getByRole("button", { name: t["mypc.save_report"] }).click();
    await expect(page.getByText(/Relatório salvo em .*g2boost-1\.txt/)).toBeVisible();
    await page.getByRole("button", { name: t["mypc.winsat.run"], exact: true }).click();
    await expect(page.getByText(t["mypc.winsat.started"])).toBeVisible();
    expect((await calls(page)).some((c) => c.cmd === "winsat_start")).toBe(true);
  });
});
