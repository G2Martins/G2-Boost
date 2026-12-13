import type { Route } from "@/components/shell/app-shell";

/** Where each finding is solved inside the app (none: the text says where in Windows). */
export const FIX_AT: Record<string, { route: Route; tab?: string }> = {
  xmp_off: { route: "mypc" },
  rebar_off: { route: "mypc" },
  bios_old: { route: "mypc" },
  secure_boot_off: { route: "mypc" },
  tpm_missing: { route: "mypc" },
  iommu_off: { route: "mypc" },
  legacy_boot: { route: "mypc" },
  winsat_stale: { route: "mypc" },
  winsat_never: { route: "mypc" },
  nic_power_saving: { route: "network", tab: "diagnosis" },
  system_disk_full: { route: "cleanup" },
  sata_system_with_nvme: { route: "cleanup" },
  gpu_driver_old: { route: "apps", tab: "updates" },
  gpu_hot: { route: "hwmonitor" },
  cpu_hot: { route: "hwmonitor" },
  hvci_on: { route: "boost", tab: "tweaks" },
  browser_no_gpu: { route: "boost", tab: "browser" },
  refresh_below_max: { route: "monitortest" },
  anticheat_blocked: { route: "games" },
  hvci_needed: { route: "games" },
  vuln_driver_blocklist_off: { route: "security" },
  rdp_open: { route: "security" },
  nla_off: { route: "security" },
  firewall_off: { route: "security" },
  smb1_on: { route: "security" },
  upnp_open: { route: "security" },
  remote_inbound: { route: "security" },
  av_off: { route: "security", tab: "antivirus" },
};

/**
 * Ready answers for why something stays as it is: text in `answer.r.<reason>`. A reason with an
 * `answer.r.<reason>.tip` gets a way around the problem back.
 */
export const REASONS: Record<string, string[]> = {
  refresh_below_max: ["max_broken", "no_difference"],
  browser_no_gpu: ["share_black", "browser_glitch"],
  sata_system_with_nvme: ["games_there", "move_later"],
  hvci_on: ["keep_safe", "game_needs"],
  bios_old: ["works_fine", "bios_fear"],
  gpu_driver_old: ["driver_stable"],
  xmp_off: ["xmp_unstable"],
  secure_boot_off: ["dual_boot"],
  vram_low: ["no_budget"],
  vram_high_res: ["no_budget"],
  ram_low: ["no_budget"],
  single_channel: ["no_budget"],
  hdd_system: ["no_budget"],
  winsat_disk_weakest: ["no_budget"],
  rdp_open: ["i_use_it"],
  upnp_open: ["i_use_it"],
};
