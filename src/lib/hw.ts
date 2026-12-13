// Pure helpers of the hardware monitor page (tests/hw.test.ts): number formatting by unit, the
// live store (last reading, min/max, one minute of history), the one-sentence verdict, the CSV
// rows, remembered open and closed nodes.
import type { HwCsvRow, HwDevice, HwSensor, HwSnapshot } from "@/lib/backend";
import { formatBytes } from "@/lib/utils";

export type Stat = { value: number; min: number; max: number };

/** Fixed decimals per unit so a live column keeps its width (45,0 then 45,3, never 45 then 45,3). */
const DECIMALS: Record<string, number> = {
  "%": 1,
  "°C": 1,
  W: 1,
  V: 3,
  A: 2,
  MHz: 0,
  RPM: 0,
  x: 2,
};

const FORMATS = new Map<string, Intl.NumberFormat>();

/** One formatter per (locale, digits): a board with 700 sensors formats 2000 numbers a second. */
function numberFormat(locale: string, digits: number): Intl.NumberFormat {
  const key = `${locale}|${digits}`;
  let f = FORMATS.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    FORMATS.set(key, f);
  }
  return f;
}

/** `12,5%`, `45,3 °C`, `1,5 MB/s`, `12,096 V`. Bytes scale themselves; other units keep what the tool says. */
export function formatSensor(value: number, unit: string, locale: string): string {
  if (!Number.isFinite(value)) return "—";
  if (unit === "B") return formatBytes(value, locale, 1);
  if (unit === "B/s") return `${formatBytes(value, locale, 1)}/s`;
  const abs = Math.abs(value);
  const digits = DECIMALS[unit] ?? (abs >= 100 ? 0 : abs >= 10 ? 1 : 2);
  const n = numberFormat(locale, digits).format(value);
  if (unit === "") return n;
  return unit === "%" ? `${n}%` : `${n} ${unit}`;
}

const sensorsOf = (d: HwDevice): HwSensor[] => d.groups.flatMap((g) => g.sensors);

/**
 * Last value, minimum and maximum of every sensor since the page opened. An entry is replaced only
 * when something in it changed, so a row that watches it re-renders only then.
 */
export function trackStats(stats: Map<string, Stat>, snap: HwSnapshot): void {
  for (const { id, value } of snap.devices.flatMap(sensorsOf)) {
    const cur = stats.get(id);
    if (!cur) stats.set(id, { value, min: value, max: value });
    else if (cur.value !== value)
      stats.set(id, {
        value,
        min: value < cur.min ? value : cur.min,
        max: value > cur.max ? value : cur.max,
      });
  }
}

/** Seconds (samples) the live shapes show. */
export const WINDOW = 60;

/** What the page watches: the hero reads every sample, a table row only its own sensor. */
export class HwLive {
  /** The last sample. */
  snap: HwSnapshot | null = null;
  /** The last sample that listed other sensors than the one before: the table draws its rows from it. */
  tree: HwSnapshot | null = null;
  readonly stats = new Map<string, Stat>();
  private now = new Map<string, HwSensor>();
  private past = new Map<string, number[]>();
  private ids = "";
  private subs = new Set<() => void>();

  subscribe = (f: () => void) => {
    this.subs.add(f);
    return () => {
      this.subs.delete(f);
    };
  };

  push(snap: HwSnapshot) {
    trackStats(this.stats, snap);
    const all = snap.devices.flatMap(sensorsOf);
    this.now = new Map(all.map((s) => [s.id, s]));
    for (const s of all) {
      const h = this.past.get(s.id);
      if (!h) this.past.set(s.id, [s.value]);
      else {
        h.push(s.value);
        // One more than the window: it is the one leaving on the left while the line slides.
        if (h.length > WINDOW + 1) h.shift();
      }
    }
    const ids = all.map((s) => s.id).join("\n");
    if (ids !== this.ids) {
      this.ids = ids;
      this.tree = snap;
    }
    this.snap = snap;
    this.emit();
  }

  /** Minimum and maximum start over from what is on screen; the history stays. */
  reset() {
    this.stats.clear();
    if (!this.snap) return;
    trackStats(this.stats, this.snap);
    this.snap = { ...this.snap };
    this.emit();
  }

  /** The reading in the last sample; undefined = this PC (or this moment) does not have it. */
  sensor(id: string): HwSensor | undefined {
    return this.now.get(id);
  }

  history(id: string): number[] {
    return this.past.get(id) ?? [];
  }

  /** Mean of the last `n` samples: a one-second spike is not a story. */
  recent(id: string, n = 5): number | null {
    if (!this.now.has(id)) return null;
    const h = this.history(id).slice(-n);
    return h.reduce((a, b) => a + b, 0) / h.length;
  }

  private emit() {
    for (const f of this.subs) f();
  }
}

/** Limits under load in °C: the same as `advisor::THERMAL` (crates/core/src/advisor.rs). */
export const THERMAL = { cpu: { warn: 88, crit: 95 }, gpu: { warn: 83, crit: 90 } } as const;

export type HeatTone = "accent" | "warning" | "danger";
export const heatTone = (v: number, limit: { warn: number; crit: number }): HeatTone =>
  v >= limit.crit ? "danger" : v >= limit.warn ? "warning" : "accent";

const CPU_TEMP = [
  "cpu package",
  "core (tctl/tdie)",
  "cpu (tctl/tdie)",
  "core max",
  "cpu die (average)",
  "core average",
];

/**
 * The CPU temperature the core trusted (`sensors::pick_cpu_temp`, same names and order), found
 * among the external readings. Null = unknown; the page says so and never guesses.
 */
export function cpuTemp(snap: HwSnapshot): HwSensor | null {
  if (!snap.cpu_temp) return null;
  const found = snap.devices
    .filter((d) => d.kind === "external")
    .flatMap((d) => sensorsOf(d).filter((s) => /cpu/i.test(d.label) || /cpu/i.test(s.label)))
    .filter((s) => s.unit === "°C" && s.value >= 1 && s.value <= 125);
  for (const want of CPU_TEMP) {
    const hit = found.find((s) => s.label.toLowerCase() === want);
    if (hit) return hit;
  }
  return null;
}

/** The part an external tool reports as slowed down by heat right now (a yes/no reading). */
export function throttling(snap: HwSnapshot): "cpu" | "gpu" | null {
  for (const d of snap.devices) {
    if (d.kind !== "external") continue;
    for (const s of sensorsOf(d))
      if (
        s.value >= 1 &&
        /yes|no/i.test(s.unit) &&
        /thermal throttl|prochot|performance limit - thermal/i.test(s.label)
      )
        return /gpu|geforce|nvidia|radeon/i.test(d.label) ? "gpu" : "cpu";
  }
  return null;
}

/** Everything the verdict looks at; null = not measured, and nothing is said about it. */
export type Vitals = {
  throttle: "cpu" | "gpu" | null;
  cpuTemp: number | null;
  gpuTemp: number | null;
  cpu: number | null;
  /** The busiest thread. */
  thread: number | null;
  gpu: number | null;
  vram: number | null;
  memory: number | null;
  commit: number | null;
  /** The busiest disk. */
  disk: number | null;
};

const over = (x: number | null, limit: number) => x !== null && x >= limit;

/** The first rule that holds is the sentence: the worst first. */
const RULES = [
  { id: "throttle_cpu", tone: "danger", part: "cpu", on: (v) => v.throttle === "cpu" },
  { id: "throttle_gpu", tone: "danger", part: "gpu", on: (v) => v.throttle === "gpu" },
  { id: "hot_cpu", tone: "danger", part: "cpu", on: (v) => over(v.cpuTemp, THERMAL.cpu.crit) },
  { id: "hot_gpu", tone: "danger", part: "gpu", on: (v) => over(v.gpuTemp, THERMAL.gpu.crit) },
  { id: "commit_full", tone: "danger", part: "memory", on: (v) => over(v.commit, 95) },
  { id: "memory_full", tone: "warning", part: "memory", on: (v) => over(v.memory, 90) },
  { id: "warm_cpu", tone: "warning", part: "cpu", on: (v) => over(v.cpuTemp, THERMAL.cpu.warn) },
  { id: "warm_gpu", tone: "warning", part: "gpu", on: (v) => over(v.gpuTemp, THERMAL.gpu.warn) },
  { id: "vram_full", tone: "warning", part: "gpu", on: (v) => over(v.vram, 95) },
  { id: "disk_limit", tone: "warning", part: "disk", on: (v) => over(v.disk, 95) },
  { id: "cpu_limit", tone: "accent", part: "cpu", on: (v) => over(v.cpu, 90) },
  { id: "gpu_limit", tone: "accent", part: "gpu", on: (v) => over(v.gpu, 95) },
  {
    id: "one_thread",
    tone: "accent",
    part: "cpu",
    on: (v) => over(v.thread, 95) && !over(v.cpu, 60),
  },
  { id: "working", tone: "success", part: null, on: (v) => over(v.cpu, 30) || over(v.gpu, 30) },
] as const satisfies {
  id: string;
  tone: "danger" | "warning" | "accent" | "success";
  /** The panel the sentence is about. */
  part: "cpu" | "gpu" | "memory" | "disk" | null;
  on: (v: Vitals) => boolean;
}[];
const CALM = { id: "calm", tone: "success", part: null } as const;
export type Verdict = Omit<(typeof RULES)[number], "on"> | typeof CALM;

/** The state of the machine in one sentence. */
export const verdict = (v: Vitals): Verdict => RULES.find((r) => r.on(v)) ?? CALM;

/** "Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz" → "Intel Core i5-10400". */
export const chipName = (name: string): string =>
  name
    .replace(/\((?:R|TM|C)\)/gi, " ")
    .replace(/\s+@.*$|\s+\d+-Core Processor\b|\s+(?:CPU|Processor)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

/** Where `value` sits between the lowest and highest seen (0..1); percentages use 0..100. */
export function position(value: number, unit: string, stat: Stat | undefined): number | null {
  const lo = unit === "%" ? 0 : stat?.min;
  const hi = unit === "%" ? 100 : stat?.max;
  if (lo === undefined || hi === undefined || !(hi > lo)) return null;
  return Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
}

export type Labelled = { key: string | null; n?: number | null; label: string };
/** Which dictionary a built-in label lives in: devices `hw.d.*`, groups `hw.g.*`, sensors `hw.s.*`. */
export type Scope = "d" | "g" | "s";

/** The rows of the CSV, flat, with the labels as the page shows them. */
export function csvRows(
  snap: HwSnapshot,
  stats: Map<string, Stat>,
  label: (scope: Scope, x: Labelled) => string,
): HwCsvRow[] {
  const rows: HwCsvRow[] = [];
  for (const d of snap.devices) {
    for (const g of d.groups) {
      for (const s of g.sensors) {
        const st = stats.get(s.id);
        rows.push({
          device: label("d", d),
          group: label("g", g),
          sensor: label("s", s),
          value: Number.isFinite(s.value) ? s.value : null,
          min: st && Number.isFinite(st.min) ? st.min : null,
          max: st && Number.isFinite(st.max) ? st.max : null,
          unit: s.unit,
        });
      }
    }
  }
  return rows;
}

/** Ids of every device (what "collapse all" folds). */
export function deviceIds(snap: HwSnapshot | null): string[] {
  return snap?.devices.map((d) => d.id) ?? [];
}

/** Ids of every group (what "expand all" opens). */
export function groupIds(snap: HwSnapshot | null): string[] {
  return snap?.devices.flatMap((d) => d.groups.map((g) => g.id)) ?? [];
}

/** Nodes the person changed: a device starts open, a group starts closed. */
const TOGGLED_KEY = "g2boost.hw.toggled";

/** Remembered between visits; a convenience only, so every storage failure is swallowed. */
export function loadToggled(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(TOGGLED_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.filter((x): x is string => typeof x === "string").slice(0, 2000));
  } catch {
    return new Set();
  }
}

export function saveToggled(s: Set<string>): void {
  try {
    localStorage.setItem(TOGGLED_KEY, JSON.stringify([...s]));
  } catch {
    /* storage unavailable (private window, blocked site data): the page works without it */
  }
}
