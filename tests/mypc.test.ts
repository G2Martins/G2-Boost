// The portrait of "Meu PC": which limit gets the sentence, and which score is the weakest link.
import { expect, test } from "bun:test";
import type { AdvisorReport, WinSat } from "../src/lib/backend";
import { findingsOf, limitOf, weakest, slotName } from "../src/lib/mypc";

const report = (ids: string[], likely: "cpu" | "gpu" | null = "gpu"): AdvisorReport => ({
  findings: ids.map((id) => ({ id, severity: "warn", kind: "free_fix", params: {} })),
  gaming: { tier: "mainstream", target: "1080p", likely_bottleneck: likely },
});

test("the sentence is about what holds the PC back the most", () => {
  expect(limitOf(null)).toBe("none");
  expect(limitOf(report([], null))).toBe("none");
  expect(limitOf(report([]))).toBe("gpu");
  expect(limitOf(report([], "cpu"))).toBe("cpu");
  expect(limitOf(report(["bios_old"], "cpu"))).toBe("cpu");
  expect(limitOf(report(["xmp_off", "hdd_system"]))).toBe("hdd_system");
  expect(limitOf(report(["vram_low", "xmp_off"]))).toBe("xmp_off");
});

test("each finding is said on its own part, and the rest stays out of the board", () => {
  const r = report(["xmp_off", "rebar_off", "bios_old", "sata_system_with_nvme"]);
  expect(findingsOf(r, "memory").map((f) => f.id)).toEqual(["xmp_off"]);
  expect(findingsOf(r, "gpu").map((f) => f.id)).toEqual(["rebar_off"]);
  expect(findingsOf(r, "disk").map((f) => f.id)).toEqual(["sata_system_with_nvme"]);
  expect(findingsOf(r, "cpu")).toEqual([]);
  expect(findingsOf(null, "gpu")).toEqual([]);
});

test("the weakest link is the lowest score, and there is none when all are equal", () => {
  const sat = (cpu: number | null, disk: number | null): WinSat => ({
    state: 1,
    base: null,
    cpu,
    memory: 9,
    graphics: 9,
    d3d: 9,
    disk,
    taken: null,
  });
  expect(weakest(sat(9, 7.9))).toBe("disk");
  expect(weakest(sat(6, 7.9))).toBe("cpu");
  expect(weakest(sat(null, 7.9))).toBe("disk");
  expect(weakest(sat(9, 9))).toBeNull();
  expect(weakest(null)).toBeNull();
});

test("memory slots keep the part that tells them apart", () => {
  expect(slotName("Controller0-ChannelA-DIMM1")).toBe("A-DIMM1");
  expect(slotName("Controller0-ChannelB")).toBe("B");
  expect(slotName("DIMM_A2")).toBe("DIMM_A2");
  expect(slotName("Channel")).toBe("Channel");
});
