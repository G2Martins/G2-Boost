import { CircleCheck, Flame, Gauge, Thermometer, TriangleAlert } from "lucide-react";
import { type ReactNode, useMemo, useSyncExternalStore } from "react";
import { Reading, Scale, Spark, Tank, ThreadTape, Wave } from "@/components/hw/shapes";
import { rise } from "@/components/shell/page-header";
import { MakerIcon } from "@/components/ui/brand-icon";
import { Story } from "@/components/ui/charts";
import { Card, Skeleton } from "@/components/ui/primitives";
import type { HwDevice } from "@/lib/backend";
import {
  chipName,
  cpuTemp,
  formatSensor,
  type HwLive,
  heatTone,
  THERMAL,
  throttling,
  type Verdict,
  verdict,
} from "@/lib/hw";
import { useI18n } from "@/lib/i18n";
import { cn, formatBytes } from "@/lib/utils";

const MB = 1024 ** 2;

/** The state of the machine in one sentence, with no moving numbers (it is read aloud). */
function Sentence({ v }: { v: Verdict }) {
  const { t } = useI18n();
  const hot = v.id.startsWith("hot") || v.id.startsWith("warm") || v.id.startsWith("throttle");
  const Icon =
    v.tone === "success" ? CircleCheck : hot ? Flame : v.tone === "accent" ? Gauge : TriangleAlert;
  return (
    <div role="status">
      <Story
        tone={v.tone}
        icon={<Icon className="size-5" />}
        note={t(`hw.story.${v.id}.note` as const)}
      >
        <span className="text-xl">{t(`hw.story.${v.id}` as const)}</span>
      </Story>
    </div>
  );
}

function Panel({
  alert,
  index,
  className,
  children,
}: {
  alert: Verdict | null;
  index: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card
      className={cn("hw-panel animate-rise p-4", alert && `tone-${alert.tone}`, className)}
      style={rise(index)}
      data-alert={alert && alert.tone !== "accent" ? "" : undefined}
    >
      {children}
    </Card>
  );
}

function PanelTitle({ name, raw, end }: { name: string; raw?: string; end?: ReactNode }) {
  return (
    <h3
      className="flex items-center gap-2 font-display text-[13px] font-semibold tracking-wide"
      title={raw}
    >
      <MakerIcon text={raw ?? name} className="size-5" />
      <span className="min-w-0 truncate">{name}</span>
      {end ? <span className="ml-auto shrink-0">{end}</span> : null}
    </h3>
  );
}

/**
 * The one number of the panel. It changes once per sample and does not count up on the way: the
 * pens and the fills do the gliding on the compositor, a tween here costs a render per frame.
 */
function Big({ value, unit, label }: { value: number; unit: string; label: string }) {
  const { locale } = useI18n();
  const digits = unit === "%" ? 0 : 1;
  return (
    <p className="flex items-baseline gap-2">
      <span className="font-display text-[52px] leading-none font-semibold tracking-tight tabular-nums">
        {value.toLocaleString(locale, {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        })}
      </span>
      <span className="font-display text-xl font-semibold text-muted-foreground">{unit}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </p>
  );
}

/** A reading without a known ceiling: round the highest seen up, so the scale rarely moves. */
const ceil = (max: number | undefined, step: number) =>
  Math.max(step, Math.ceil((max ?? 0) / step) * step);

function CpuPanel({ live, d, alert }: { live: HwLive; d: HwDevice; alert: Verdict | null }) {
  const { t } = useI18n();
  const load = live.sensor("cpu/load/total");
  const temp = live.snap ? cpuTemp(live.snap) : null;
  const threadIds = useThreads(d);
  return (
    <Panel alert={alert} index={1}>
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <PanelTitle name={chipName(d.label) || t("hw.d.cpu")} raw={d.label || undefined} />
          {load ? <Big value={load.value} unit="%" label={t("hw.live.load")} /> : null}
          <Reading
            live={live}
            id="cpu/clock/total"
            label={t("hw.live.clock")}
            hi={ceil(live.stats.get("cpu/clock/total")?.max, 1000)}
          />
          <Reading
            live={live}
            id="cpu/power/pkg"
            label={t("hw.g.power")}
            hi={ceil(live.stats.get("cpu/power/pkg")?.max, 25)}
          />
          <Reading
            live={live}
            id={temp?.id ?? null}
            label={t("hw.s.disk_temp")}
            help={temp ? undefined : t("dash.monitor.cpu_temp.na")}
            lo={20}
            hi={105}
            tone={temp ? heatTone(temp.value, THERMAL.cpu) : "accent"}
            hot={THERMAL.cpu.warn}
          />
        </div>
        {threadIds.length > 0 ? <ThreadTape live={live} ids={threadIds} /> : null}
      </div>
    </Panel>
  );
}

/** Ids of the thread loads, the same array until the list of threads changes. */
function useThreads(d: HwDevice): string[] {
  const ids = d.groups
    .flatMap((g) => g.sensors)
    .filter((s) => s.key === "thread" && s.unit === "%")
    .map((s) => s.id)
    .join(" ");
  return useMemo(() => (ids ? ids.split(" ") : []), [ids]);
}

function GpuPanel({ live, d, alert }: { live: HwLive; d: HwDevice; alert: Verdict | null }) {
  const { t, locale } = useI18n();
  const id = (group: string) => `${d.id}/${group}`;
  const load = live.sensor(id("load/gpu"));
  const temp = live.sensor(id("temp/gpu_core"));
  const total = live.sensor(id("vram/vram_total"))?.value;
  const limit = live.sensor(id("power/limit"))?.value;
  const used = live.sensor(id("vram/vram_used"));
  const vram = used && total ? (used.value / total) * 100 : 0;
  return (
    <Panel alert={alert} index={2} className="flex flex-col gap-4 lg:col-span-3">
      <PanelTitle name={chipName(d.label) || t("hw.d.gpu")} raw={d.label || undefined} />
      {load ? (
        <div className="grid flex-1 grid-cols-[auto_minmax(0,1fr)] items-end gap-5">
          <Big value={load.value} unit="%" label={t("hw.live.load")} />
          <Spark
            values={live.history(load.id)}
            seq={live.snap?.seq ?? 0}
            lo={0}
            hi={100}
            className="hw-plot h-full min-h-20"
          />
        </div>
      ) : null}
      <div className="grid gap-x-7 gap-y-4 sm:grid-cols-2">
        {temp ? (
          <Reading
            live={live}
            id={temp.id}
            label={t("hw.s.disk_temp")}
            lo={20}
            hi={100}
            tone={heatTone(temp.value, THERMAL.gpu)}
            hot={THERMAL.gpu.warn}
          />
        ) : null}
        {used && total ? (
          <Reading
            live={live}
            id={used.id}
            label={t("hw.g.vram")}
            hi={total}
            tone={vram >= 95 ? "warning" : "accent"}
            note={t("hw.live.of", { total: formatBytes(total, locale, 0) })}
          />
        ) : null}
        {live.sensor(id("power/draw")) ? (
          <Reading
            live={live}
            id={id("power/draw")}
            label={t("hw.g.power")}
            hi={limit ?? ceil(live.stats.get(id("power/draw"))?.max, 50)}
            note={limit ? t("hw.live.of", { total: formatSensor(limit, "W", locale) }) : undefined}
          />
        ) : null}
        {live.sensor(id("clock/clock_core")) ? (
          <Reading
            live={live}
            id={id("clock/clock_core")}
            label={t("hw.live.clock")}
            hi={ceil(live.stats.get(id("clock/clock_core"))?.max, 500)}
          />
        ) : null}
      </div>
    </Panel>
  );
}

function MemoryPanel({
  live,
  alert,
  className,
}: {
  live: HwLive;
  alert: Verdict | null;
  className: string;
}) {
  const { t, locale } = useI18n();
  const used = live.sensor("mem/physical/mem_used")?.value;
  const avail = live.sensor("mem/physical/mem_avail")?.value;
  if (used === undefined || avail === undefined) return null;
  const total = used + avail;
  // What Windows keeps ready and gives back on demand is inside the available part.
  const cache = Math.min(avail, live.sensor("mem/physical/mem_cache")?.value ?? 0);
  const commitLimit = live.sensor("mem/commit/commit_limit")?.value;
  const size = (v: number) => formatBytes(v, locale, 1);
  return (
    <Panel alert={alert} index={3} className={cn("flex flex-col gap-4", className)}>
      <PanelTitle
        name={t("hw.d.memory")}
        end={
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatBytes(total, locale, 0)}
          </span>
        }
      />
      <Big value={used / 1024 ** 3} unit="GB" label={t("hw.live.used")} />
      <Tank
        total={total}
        tone={used / total >= 0.9 ? "warning" : "accent"}
        format={size}
        parts={[
          { name: t("hw.live.used"), value: used },
          { name: t("hw.live.cache"), value: cache, soft: true },
        ]}
        rest={{ name: t("hw.live.free"), value: avail - cache }}
      />
      <Spark
        values={live.history("mem/physical/mem_used_pct")}
        seq={live.snap?.seq ?? 0}
        lo={0}
        hi={100}
        tone={used / total >= 0.9 ? "warning" : "accent"}
        className="hw-plot min-h-12 flex-1"
      />
      {commitLimit ? (
        <Reading
          live={live}
          id="mem/commit/commit"
          label={t("hw.live.commit")}
          help={t("hw.live.commit.help")}
          hi={commitLimit}
          tone={alert?.id === "commit_full" ? "danger" : "accent"}
          note={t("hw.live.of", { total: formatBytes(commitLimit, locale, 0) })}
        />
      ) : null}
    </Panel>
  );
}

/** A disk or a network adapter: its name, how busy it is, and its two flows mirrored. */
function Strip({ live, d }: { live: HwLive; d: HwDevice }) {
  const { t, locale } = useI18n();
  const net = d.kind === "network";
  const id = (s: string) => `${d.id}/${s}`;
  const [inId, outId] = net
    ? [id("traffic/down"), id("traffic/up")]
    : [id("activity/read"), id("activity/write")];
  const active = live.sensor(id("activity/active"));
  const temp = live.sensor(id("temp/disk_temp"));
  const link = live.sensor(id("link/link"));
  const stat = active && live.stats.get(active.id);
  const rate = (s: string) => {
    const r = live.sensor(s);
    return r ? formatSensor(r.value, r.unit, locale) : "—";
  };
  return (
    <li className="min-w-0">
      <p className="flex items-baseline gap-2">
        <span className="min-w-0 truncate text-xs font-semibold" title={d.label}>
          {d.label || t("hw.d.disk", { n: d.n ?? 0 })}
        </span>
        <span className="ml-auto shrink-0 text-[11px] text-muted-foreground tabular-nums">
          {temp ? formatSensor(temp.value, temp.unit, locale) : null}
          {link
            ? link.value >= 1000
              ? `${(link.value / 1000).toLocaleString(locale)} Gb/s`
              : formatSensor(link.value, link.unit, locale)
            : null}
        </span>
      </p>
      <Wave
        up={live.history(inId)}
        down={live.history(outId)}
        seq={live.snap?.seq ?? 0}
        floor={net ? 0.25 * MB : 5 * MB}
        className="mt-2 h-14"
      />
      <p className="mt-1.5 flex justify-between gap-3 text-[11px] tabular-nums">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="hw-key tone-accent" />
          <span className="text-muted-foreground">{t(net ? "hw.s.down" : "hw.s.read")}</span>
          <span className="font-semibold">{rate(inId)}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="hw-key" data-soft />
          <span className="text-muted-foreground">{t(net ? "hw.s.up" : "hw.s.write")}</span>
          <span className="font-semibold">{rate(outId)}</span>
        </span>
      </p>
      {active && stat ? (
        <p className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
          {t("hw.live.busy")}
          <Scale
            value={active.value}
            min={stat.min}
            max={stat.max}
            hi={100}
            tone={(live.recent(active.id) ?? 0) >= 95 ? "warning" : "accent"}
            className="flex-1"
          />
          <span className="w-8 text-right font-semibold text-foreground">
            {Math.round(active.value)}%
          </span>
        </p>
      ) : null}
    </li>
  );
}

/** The machine right now. Everything here re-draws once per sample; the table below does not. */
export function LivePanels({ live, actions }: { live: HwLive; actions: ReactNode }) {
  const snap = useSyncExternalStore(live.subscribe, () => live.snap);
  const devices = snap?.devices ?? [];
  const cpu = devices.find((d) => d.kind === "cpu");
  const gpu = devices.find((d) => d.kind === "gpu");
  const flows = devices.filter((d) => d.kind === "disk" || d.kind === "network");
  if (!snap) return <Waiting actions={actions} />;

  const pct = (id: string) => live.recent(id);
  const most = (ids: string[]) =>
    ids.reduce<number | null>((m, id) => {
      const v = pct(id);
      return v === null ? m : Math.max(m ?? 0, v);
    }, null);
  const v = verdict({
    throttle: throttling(snap),
    cpuTemp: cpuTemp(snap)?.value ?? null,
    gpuTemp: live.sensor("gpu0/temp/gpu_core")?.value ?? null,
    cpu: pct("cpu/load/total"),
    thread: most(
      (cpu?.groups ?? [])
        .flatMap((g) => g.sensors)
        .filter((s) => s.key === "thread" && s.unit === "%")
        .map((s) => s.id),
    ),
    gpu: pct("gpu0/load/gpu"),
    vram: pct("gpu0/vram/vram_pct"),
    memory: pct("mem/physical/mem_used_pct"),
    commit: pct("mem/commit/commit_pct"),
    disk: most(devices.filter((d) => d.kind === "disk").map((d) => `${d.id}/activity/active`)),
  });
  const on = (part: Verdict["part"]) => (v.part === part ? v : null);

  return (
    <>
      <div className="animate-rise flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Sentence v={v} />
        {actions}
      </div>
      {cpu ? <CpuPanel live={live} d={cpu} alert={on("cpu")} /> : null}
      <div className="grid gap-4 lg:grid-cols-5">
        {gpu ? <GpuPanel live={live} d={gpu} alert={on("gpu")} /> : null}
        <MemoryPanel
          live={live}
          alert={on("memory")}
          className={gpu ? "lg:col-span-2" : "lg:col-span-5"}
        />
      </div>
      {flows.length > 0 ? (
        <Panel alert={on("disk")} index={4}>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-x-8 gap-y-6">
            {flows.map((d) => (
              <Strip key={d.id} live={live} d={d} />
            ))}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}

function Waiting({ actions }: { actions: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Story icon={<Thermometer className="size-5" />}>{t("hw.reading")}</Story>
        {actions}
      </div>
      <Card className="p-4" aria-busy>
        <div className="grid gap-8 lg:grid-cols-[15.5rem_minmax(0,1fr)]">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </Card>
    </>
  );
}
