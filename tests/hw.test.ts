// Hardware monitor helpers: unit formatting, the live store, the verdict, position in range, CSV rows.
import { expect, test } from "bun:test";
import type { HwSnapshot } from "../src/lib/backend";
import {
  chipName,
  cpuTemp,
  csvRows,
  deviceIds,
  formatSensor,
  HwLive,
  position,
  type Stat,
  THERMAL,
  throttling,
  trackStats,
  type Vitals,
  verdict,
  WINDOW,
} from "../src/lib/hw";

const NB = " ";

function snap(...values: number[]): HwSnapshot {
  return {
    seq: 1,
    ts: 0,
    count: values.length,
    external: null,
    cpu_temp: false,
    devices: [
      {
        id: "cpu",
        label: "Intel i5",
        key: null,
        n: null,
        kind: "cpu",
        groups: [
          {
            id: "cpu/load",
            label: "Load",
            key: "load",
            sensors: values.map((value, i) => ({
              id: `cpu/load/thread${i}`,
              label: `Thread ${i}`,
              key: "thread",
              n: i,
              value,
              unit: "%",
            })),
          },
        ],
      },
    ],
  };
}

test("each unit keeps its own fixed decimals and the locale separator", () => {
  expect(formatSensor(12.5, "%", "pt-BR")).toBe("12,5%");
  expect(formatSensor(12.5, "%", "en")).toBe("12.5%");
  expect(formatSensor(0, "%", "pt-BR")).toBe("0,0%");
  expect(formatSensor(45.3, "°C", "pt-BR")).toBe(`45,3${NB}°C`);
  expect(formatSensor(12.096, "V", "pt-BR")).toBe(`12,096${NB}V`);
  expect(formatSensor(4100.4, "MHz", "pt-BR")).toBe(`4.100${NB}MHz`);
  expect(formatSensor(1200, "RPM", "en")).toBe(`1,200${NB}RPM`);
  expect(formatSensor(41.234, "W", "pt-BR")).toBe(`41,2${NB}W`);
});

test("bytes and rates scale themselves", () => {
  expect(formatSensor(1536, "B/s", "pt-BR")).toBe("1,5 KB/s");
  expect(formatSensor(5 * 1024 ** 3, "B", "en")).toBe("5 GB");
  expect(formatSensor(0, "B/s", "en")).toBe("0 B/s");
});

test("units the tool invents get sensible digits and bad numbers never print NaN", () => {
  expect(formatSensor(3, "x", "pt-BR")).toBe(`3,00${NB}x`);
  expect(formatSensor(1000, "Mb/s", "pt-BR")).toBe(`1.000${NB}Mb/s`);
  expect(formatSensor(12.34, "GT/s", "en")).toBe(`12.3${NB}GT/s`);
  expect(formatSensor(7.891, "foo", "en")).toBe(`7.89${NB}foo`);
  expect(formatSensor(5, "", "en")).toBe("5.00");
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    expect(formatSensor(bad, "%", "en")).toBe("—");
  }
});

test("min and max grow with the samples and survive a reset-and-reseed", () => {
  const stats = new Map<string, Stat>();
  trackStats(stats, snap(10, 50));
  expect(stats.get("cpu/load/thread0")).toEqual({ value: 10, min: 10, max: 10 });
  trackStats(stats, snap(30, 20));
  trackStats(stats, snap(5, 70));
  expect(stats.get("cpu/load/thread0")).toEqual({ value: 5, min: 5, max: 30 });
  expect(stats.get("cpu/load/thread1")).toEqual({ value: 70, min: 20, max: 70 });
  stats.clear();
  trackStats(stats, snap(33));
  expect(stats.get("cpu/load/thread0")).toEqual({ value: 33, min: 33, max: 33 });
  expect(stats.has("cpu/load/thread1")).toBe(false);
});

test("position: percentages use 0..100, the rest the range seen so far", () => {
  expect(position(25, "%", undefined)).toBe(0.25);
  expect(position(150, "%", undefined)).toBe(1);
  expect(position(-5, "%", undefined)).toBe(0);
  expect(position(55, "°C", { value: 55, min: 40, max: 60 })).toBe(0.75);
  expect(position(40, "°C", { value: 40, min: 40, max: 60 })).toBe(0);
  expect(position(41, "°C", { value: 41, min: 41, max: 41 })).toBeNull();
  expect(position(41, "°C", undefined)).toBeNull();
  expect(position(99, "RPM", { value: 99, min: 100, max: 200 })).toBe(0);
});

test("csv rows carry the labels the page shows, the stats and null for what is missing", () => {
  const stats = new Map<string, Stat>();
  trackStats(stats, snap(10, 20));
  trackStats(stats, snap(30, 20));
  const label = (scope: string, x: { key: string | null; n?: number | null; label: string }) =>
    x.key ? `${scope}:${x.key}:${x.n ?? ""}` : x.label;
  const rows = csvRows(snap(30, 20), stats, label);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toEqual({
    device: "Intel i5",
    group: "g:load:",
    sensor: "s:thread:0",
    value: 30,
    min: 10,
    max: 30,
    unit: "%",
  });
  const bare = csvRows(snap(1), new Map(), label);
  expect(bare[0]?.min).toBeNull();
  expect(bare[0]?.max).toBeNull();
  expect(deviceIds(snap(1))).toEqual(["cpu"]);
  expect(deviceIds(null)).toEqual([]);
});

test("an unchanged reading keeps its entry, so its row does not render", () => {
  const stats = new Map<string, Stat>();
  trackStats(stats, snap(10, 20));
  const still = stats.get("cpu/load/thread0");
  trackStats(stats, snap(10, 21));
  expect(stats.get("cpu/load/thread0")).toBe(still);
  expect(stats.get("cpu/load/thread1")).toEqual({ value: 21, min: 20, max: 21 });
});

test("the store keeps one minute, tells only what changed and forgets what is gone", () => {
  const live = new HwLive();
  let calls = 0;
  const off = live.subscribe(() => calls++);
  expect(live.snap).toBeNull();
  for (let i = 0; i < WINDOW + 20; i++) live.push(snap(i, 5));
  expect(calls).toBe(WINDOW + 20);
  // The window plus the sample that is sliding out of it.
  expect(live.history("cpu/load/thread0")).toHaveLength(WINDOW + 1);
  expect(live.history("cpu/load/thread0").at(-1)).toBe(WINDOW + 19);
  expect(live.recent("cpu/load/thread0", 3)).toBe(WINDOW + 18);

  // The table draws from `tree`: same sensors, same tree.
  const tree = live.tree;
  live.push(snap(1, 2));
  expect(live.tree).toBe(tree);
  live.push(snap(1));
  expect(live.tree).not.toBe(tree);
  // Gone from the readings: no value and no average, never the old one.
  expect(live.sensor("cpu/load/thread1")).toBeUndefined();
  expect(live.recent("cpu/load/thread1")).toBeNull();

  live.reset();
  expect(live.stats.get("cpu/load/thread0")).toEqual({ value: 1, min: 1, max: 1 });
  off();
  live.push(snap(1));
  expect(calls).toBe(WINDOW + 23);
});

/** An external device with readings `[label, value, unit]`. */
const external = (device: string, rows: [string, number, string][]): HwSnapshot => ({
  ...snap(5),
  external: "hwinfo",
  cpu_temp: true,
  devices: [
    {
      id: "ext/x",
      label: device,
      key: null,
      n: null,
      kind: "external",
      groups: [
        {
          id: "ext/x/temp",
          label: "T",
          key: "temp",
          sensors: rows.map(([label, value, unit], i) => ({
            id: `ext/x/temp/${i}`,
            label,
            key: null,
            n: null,
            value,
            unit,
          })),
        },
      ],
    },
  ],
});

test("the CPU temperature is the one the core trusts, or unknown", () => {
  const cpu = external("CPU [#0]: Intel Core i5-10400", [
    ["Core 0", 70, "°C"],
    ["Core Max", 74, "°C"],
    ["CPU Package", 72, "°C"],
  ]);
  expect(cpuTemp(cpu)?.value).toBe(72);
  expect(cpuTemp({ ...cpu, cpu_temp: false })).toBeNull();
  expect(cpuTemp(snap(5))).toBeNull();
  // A board probe or an absurd value is not a processor temperature.
  expect(cpuTemp(external("ASUS PRIME", [["Motherboard", 40, "°C"]]))).toBeNull();
  expect(cpuTemp(external("CPU [#0]", [["CPU Package", 250, "°C"]]))).toBeNull();
});

test("throttling comes only from a yes/no reading that says yes", () => {
  const hot = (device: string, v: number, unit = "Yes/No") =>
    throttling(external(device, [["Core Thermal Throttling", v, unit]]));
  expect(hot("CPU [#0]: Intel Core i5", 1)).toBe("cpu");
  expect(hot("GPU [#0]: NVIDIA GeForce", 1)).toBe("gpu");
  expect(hot("CPU [#0]: Intel Core i5", 0)).toBeNull();
  expect(hot("CPU [#0]: Intel Core i5", 100, "%")).toBeNull();
  expect(throttling(snap(5))).toBeNull();
});

test("the verdict says the worst thing first and nothing about what it cannot measure", () => {
  const none: Vitals = {
    throttle: null,
    cpuTemp: null,
    gpuTemp: null,
    cpu: null,
    thread: null,
    gpu: null,
    vram: null,
    memory: null,
    commit: null,
    disk: null,
  };
  const id = (v: Partial<Vitals>) => verdict({ ...none, ...v }).id;
  expect(id({})).toBe("calm");
  expect(id({ cpu: 12, gpu: 40 })).toBe("working");
  expect(id({ cpu: 92, gpu: 99 })).toBe("cpu_limit");
  expect(id({ cpu: 40, gpu: 99 })).toBe("gpu_limit");
  expect(id({ cpu: 20, thread: 98 })).toBe("one_thread");
  expect(id({ cpu: 70, thread: 98 })).toBe("working");
  expect(id({ gpuTemp: 84, gpu: 99 })).toBe("warm_gpu");
  expect(id({ gpuTemp: 84, memory: 93 })).toBe("memory_full");
  expect(id({ cpuTemp: 96, memory: 93 })).toBe("hot_cpu");
  expect(id({ cpuTemp: 96, throttle: "cpu" })).toBe("throttle_cpu");
  expect(verdict({ ...none, disk: 99 })).toMatchObject({ tone: "warning", part: "disk" });
});

test("the limits are the core's own (advisor::THERMAL)", async () => {
  const rust = await Bun.file("crates/core/src/advisor.rs").text();
  const { cpu, gpu } = THERMAL;
  expect(rust).toContain(
    `cpu_warn: ${cpu.warn}.0, cpu_critical: ${cpu.crit}.0, gpu_warn: ${gpu.warn}, gpu_critical: ${gpu.crit}`,
  );
});

test("a chip's name without the legal marks and the clock", () => {
  expect(chipName("Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz")).toBe("Intel Core i5-10400");
  expect(chipName("AMD Ryzen 7 9800X3D 8-Core Processor")).toBe("AMD Ryzen 7 9800X3D");
  expect(chipName("NVIDIA GeForce RTX 3060")).toBe("NVIDIA GeForce RTX 3060");
  expect(chipName("AMD Radeon(TM) Graphics")).toBe("AMD Radeon Graphics");
});
