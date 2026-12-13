import type { Route } from "@/components/shell/app-shell";
import { CLEANUP_CATALOG, cleanupName, TWEAKS, tweakName } from "@/data/catalogs";
import { score } from "@/data/destinations";
import type { I18nKey } from "@/lib/i18n";
import { ptBR } from "@/locales/pt-BR";

/**
 * Everything the search (Ctrl+K) knows beyond the everyday words of `destinations.ts`: each tab,
 * card, switch and tool, under the very name the screen shows (the search rings it there).
 * `tests/finder.test.ts` fails when a tab or a catalog item is missing here.
 */
export type Feature = { name: I18nKey; route: Route; tab?: string; behind?: I18nKey };

/** Every tab, by screen. The first one is where the screen opens. */
export const TABS: Partial<Record<Route, Record<string, I18nKey>>> = {
  mypc: { overview: "dash.tab.overview", checkup: "mypc.tab.checkup" },
  security: { exposure: "av.tab.exposure", antivirus: "av.tab.antivirus" },
  boost: {
    tweaks: "boost.tab.tweaks",
    browser: "boost.tab.browser",
    ram: "boost.tab.ram",
    dns: "boost.tab.dns",
    startup: "boost.tab.startup",
    privacy: "boost.tab.privacy",
    power: "boost.tab.power",
    procs: "boost.tab.procs",
  },
  profiles: { profiles: "profiles.tab.profiles", restore: "profiles.tab.restore" },
  gpu: { global: "gpu.tab.global", game: "gpu.tab.game" },
  apps: {
    installed: "apps.tab.installed",
    install: "install.tab",
    orphans: "apps.tab.orphans",
    updates: "updates.tab",
  },
  cleanup: {
    analyze: "clean.mode.smart",
    daily: "cleanup.tab.daily",
    monthly: "cleanup.tab.monthly",
    advanced: "cleanup.tab.advanced",
    system: "volcache.tab",
  },
  disk: {
    treemap: "disk.tab.treemap",
    largest: "disk.tab.largest",
    dupes: "disk.tab.dupes",
    essentials: "disk.tab.essentials",
  },
  network: {
    diagnosis: "network.tab.diagnosis",
    monitor: "network.tab.monitor",
    scanner: "network.tab.scanner",
    games: "network.tab.games",
    usage: "network.tab.usage",
    wifi: "network.tab.wifi",
    devices: "network.tab.devices",
    tools: "network.tab.tools",
  },
  mousetest: { polling: "tools.mouse.poll.title", buttons: "tools.mouse.buttons.title" },
  connections: {
    providers: "conn.tab.providers",
    skills: "conn.tab.skills",
    mcp: "conn.tab.mcp",
  },
  activity: { notifications: "activity.tab.notifications", runs: "activity.tab.runs" },
};

/** `prefix<id>` for each id. */
const all = (prefix: string, ids: string, end = "") =>
  ids.split(" ").map((id) => `${prefix}${id}${end}` as I18nKey);

/** Cards, switches and tools with a name of their own: screen, tab, names. */
const ON_SCREEN: [Route, string | undefined, I18nKey[]][] = [
  ["dashboard", undefined, ["dash.kpi.restore", "dash.boost.label"]],
  [
    "mypc",
    undefined,
    [
      "bios.title",
      "bios.reboot",
      "mypc.memory",
      "mypc.board_bios",
      "mypc.monitors",
      "mypc.disks",
      "mypc.winsat",
      "mypc.save_report",
      "mypc.secure_boot",
      "mypc.tpm",
      ...all("mypc.fw.", "boot virt rebar xmp iommu bios_age fast_startup hibernation disk_style"),
    ],
  ],
  ["hwmonitor", undefined, ["hw.csv", "hw.reset"]],
  [
    "maintenance",
    undefined,
    [
      "maint3.review.title",
      ...all("maintenance.", "dism_scan dism_restore sfc mrt", ".title"),
      ...all("maint3.fix.", "wu_reset print_queue audio", ".title"),
      "maint2.check.title",
      "maint2.optimize.title",
      "maint2.boot.title",
    ],
  ],
  [
    "security",
    "exposure",
    all(
      "security.check.",
      "rdp nla remote_assistance winrm sessions remote_apps firewall upnp inbound listeners smb1_server smb1_client antivirus persistence guest own_app",
      ".title",
    ),
  ],
  ["security", "antivirus", ["av.defender.title", "av.guide.pick", "av.smartscreen.title"]],
  ["setup", undefined, ["setup.step.recs", "setup.step.extras"]],
  ["debloat", undefined, ["debloat.ai.title", "debloat.apps.title"]],
  ["boost", "tweaks", ["boost.presets"]],
  ["boost", "ram", ["ram.apps.title", "settings.game.ram"]],
  ["boost", "startup", ["boot.title"]],
  ["boost", "privacy", ["privacy.title"]],
  [
    "boost",
    "power",
    [
      "power.plans",
      ...all(
        "power.setting.",
        "display_off sleep_after hibernate_after disk_off wake_timers usb_suspend pcie_aspm cpu_min cpu_max cpu_boost core_parking_min",
      ),
    ],
  ],
  ["boost", "procs", ["procs.title", "prio.title"]],
  [
    "peripherals",
    undefined,
    [
      "periph.speed",
      "periph.accel",
      "periph.wheel",
      "periph.dblclick",
      "periph.kb.delay",
      "periph.kb.rate",
      "periph.kb.fast",
      "periph.shortcuts.title",
    ],
  ],
  ["profiles", "profiles", ["profiles.builtin.title", "profiles.custom.title", "profiles.import"]],
  ["profiles", "restore", ["profiles.restore.title", "profiles.others.title"]],
  [
    "gpu",
    "global",
    all("gpu.nv.", "low_latency power fps_limit vsync shader_cache texture_quality threaded"),
  ],
  [
    "games",
    undefined,
    [
      "games.mode.title",
      "games.lib.add",
      "anticheat.title",
      ...all(
        "games.options.",
        "power_plan high_priority purge_ram pause_routines network_priority",
      ),
    ],
  ],
  ["apps", "orphans", ["apps.unowned.title"]],
  ["network", "diagnosis", ["netdiag.title"]],
  ["network", "scanner", ["network.bufferbloat"]],
  ["network", "tools", ["maint2.net.title", ...all("maint2.net.", "dns renew reset", ".title")]],
  [
    "overlay",
    undefined,
    [
      "overlay.enabled",
      "overlay.hotkey",
      ...all(
        "overlay.metric.",
        "fps frame_time low1 cpu_pct cpu_mhz cpu_temp gpu_pct gpu_temp gpu_mhz ram vram game",
      ),
    ],
  ],
  ["ai", undefined, ["luli.memory.title", "luli.instructions.title", "ai.context"]],
  ["connections", "mcp", ["conn.connect.title", "conn.mcp.title"]],
  ["connections", "skills", ["conn.skills.title"]],
  [
    "settings",
    undefined,
    [
      ...all(
        "settings.",
        "autostart tray restore_before_preset ai_web always_admin notify routine game.ram game.exes language about",
      ),
      "security.settings.monitor",
      "update.title",
      "update.auto",
    ],
  ],
];

export const FEATURES: Feature[] = [
  ...Object.entries(TABS).flatMap(([route, tabs]) =>
    Object.entries(tabs).map(([tab, name]) => ({ name, route: route as Route, tab })),
  ),
  ...ON_SCREEN.flatMap(([route, tab, names]) => names.map((name) => ({ name, route, tab }))),
  ...TWEAKS.map((tw) => ({ name: tweakName(tw.id), route: "boost" as const, tab: "tweaks" })),
  ...CLEANUP_CATALOG.map((c) => ({
    name: cleanupName(c.id),
    route: "cleanup" as const,
    tab: c.group,
  })),
  ...all(
    "volcache.h.sys_",
    "update_cleanup previous_installations driver_packages upgrade_logs temp_setup upgrade_discarded reset_logs setup_logs chkdsk defender memory_dump",
  ).map((name) => ({ name, route: "cleanup" as const, tab: "system" })),
  ...all(
    "gametweaks.",
    "free_core0 physical_only perf_cores_only gpu_high_perf high_priority exe.change",
  ).map((name) => ({ name, route: "games" as const, behind: "find.inside.game" as const })),
];

export const isTab = (f: Feature) => !!f.tab && TABS[f.route]?.[f.tab] === f.name;

/** The line that explains a feature, when the app has one: more words to find it by. */
export function aboutKey(name: I18nKey): I18nKey | undefined {
  const base = name.replace(/\.title$/, "");
  return ["hint", "help", "body", "desc"]
    .map((end) => `${base}.${end}`)
    .find((k): k is I18nKey => k in ptBR);
}

export type Match = { hit: number; inName: number };

/**
 * How well a query fits: words found anywhere (name, explanation, where it is, the id, which is
 * English in both languages: `hags`, `sysmain`), then words found in the name itself.
 */
export const match = (query: string, name: string, rest: string): Match => ({
  hit: score(query, `${name} ${rest}`),
  inName: score(query, name),
});

/** Best first: every word asked for, then the name over the explanation, then the shorter name. */
export const byMatch = (
  a: { m: Match; label: string; tier: number },
  b: { m: Match; label: string; tier: number },
) =>
  b.m.hit - a.m.hit ||
  b.m.inName - a.m.inName ||
  a.tier - b.tier ||
  a.label.length - b.label.length;
