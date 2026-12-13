// What the portrait of "Meu PC" says about each part (tests/mypc.test.ts). The verdicts come from
// the core (`advisor::analyze`); here they only find their part and their turn to speak.
import type { AdvisorReport, Finding, WinSat } from "@/lib/backend";

export type Part = "cpu" | "gpu" | "memory" | "disk";

const PART: Record<string, Part> = {
  xmp_off: "memory",
  single_channel: "memory",
  ram_low: "memory",
  vram_low: "gpu",
  vram_high_res: "gpu",
  rebar_off: "gpu",
  gpu_driver_old: "gpu",
  refresh_below_max: "gpu",
  hdd_system: "disk",
  sata_system_with_nvme: "disk",
  system_disk_full: "disk",
};

export const findingsOf = (r: AdvisorReport | null, part: Part): Finding[] =>
  (r?.findings ?? []).filter((f) => PART[f.id] === part && !f.user_answer);

/** What holds a PC back the most, first. */
const LIMITS = [
  "hdd_system",
  "ram_low",
  "single_channel",
  "system_disk_full",
  "xmp_off",
  "vram_low",
] as const;
export type Limit = (typeof LIMITS)[number] | "cpu" | "gpu" | "none";

/** The part the sentence at the top is about. */
export function limitOf(r: AdvisorReport | null): Limit {
  const ids = new Set(r?.findings.filter((f) => !f.user_answer).map((f) => f.id));
  return LIMITS.find((id) => ids.has(id)) ?? r?.gaming.likely_bottleneck ?? "none";
}

export const SCORES = ["cpu", "memory", "graphics", "d3d", "disk"] as const;
export type ScoreId = (typeof SCORES)[number];

/** The lowest Windows score; null without scores or when every part got the same one. */
export function weakest(sat: WinSat | null): ScoreId | null {
  const known = SCORES.flatMap((id) => {
    const v = sat?.[id];
    return v == null ? [] : [{ id, v }];
  }).sort((a, b) => a.v - b.v);
  const [low, next] = [known[0], known.at(-1)];
  return low && next && low.v < next.v ? low.id : null;
}

/** The slot as printed on the board, without what every slot repeats: `Controller0-ChannelA-DIMM1` is `A-DIMM1`. */
export const slotName = (s: string) =>
  s.replace(/^controller\d+[-_ ]*/i, "").replace(/^channel[-_ ]*/i, "") || s;
