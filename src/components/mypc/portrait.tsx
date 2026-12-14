import { CircleCheck, CircuitBoard, TriangleAlert, Wrench } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Scale } from "@/components/hw/shapes";
import { rise } from "@/components/shell/page-header";
import { MakerIcon } from "@/components/ui/brand-icon";
import { Story } from "@/components/ui/charts";
import { CountUp } from "@/components/ui/count-up";
import { Badge, HelpHint, Skeleton } from "@/components/ui/primitives";
import type {
  AdvisorReport,
  CacheInfo,
  Disk,
  DiskHealth,
  Finding,
  Gpu,
  MemoryModule,
  MonitorInfo,
  Profile,
} from "@/lib/backend";
import { chipName } from "@/lib/hw";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { findingsOf, limitOf, slotName } from "@/lib/mypc";
import { cn, formatBytes } from "@/lib/utils";

const GB = 1024 ** 3;

/**
 * The machine as its board: the parts that define it in their places, each with its maker, the one
 * number that matters, its own shape (cores, sticks, video memory, drives) and what limits it.
 */
export function Portrait({
  profile,
  report,
  health,
  loading,
  actions,
}: {
  profile: Profile | null;
  report: AdvisorReport | null;
  health: DiskHealth[] | null;
  loading: boolean;
  actions: ReactNode;
}) {
  const { t } = useI18n();
  const limit = limitOf(report);
  const fine = limit === "gpu" || limit === "none";
  const gaming = report?.gaming;
  const gpus = [...(profile?.gpus ?? [])].sort((a, b) => b.vram_bytes - a.vram_bytes);
  return (
    <>
      <div className="animate-rise flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Story
          tone={limit === "none" ? "neutral" : fine ? "success" : "warning"}
          icon={
            limit === "none" ? (
              <CircuitBoard className="size-5" />
            ) : fine ? (
              <CircleCheck className="size-5" />
            ) : (
              <Wrench className="size-5" />
            )
          }
          note={
            gaming?.tier
              ? [
                  t(`advisor.tier.${gaming.tier}` as const),
                  gaming.target && t("advisor.target", { target: gaming.target }),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : undefined
          }
        >
          <span className="text-xl">{t(`mypc.limit.${limit}` as const)}</span>
        </Story>
        {actions}
      </div>
      <section className="panel board frame-ticks animate-rise" style={rise(1)} aria-busy={loading}>
        <CpuPart p={profile} loading={loading} />
        <MemoryPart p={profile} loading={loading} findings={findingsOf(report, "memory")} />
        <GpuPart
          gpus={gpus}
          monitors={profile?.monitors ?? []}
          loading={loading}
          findings={findingsOf(report, "gpu")}
        />
        <DiskPart
          disks={profile?.disks ?? []}
          health={health}
          loading={loading}
          findings={findingsOf(report, "disk")}
        />
      </section>
    </>
  );
}

/** One part on the board: what it is, its number, its shape, and what the advisor says about it. */
function PartBox({
  title,
  name,
  raw,
  value,
  unit,
  digits = 0,
  sub,
  loading,
  findings = [],
  bus,
  busLabel,
  children,
}: {
  title: string;
  name?: string | null;
  raw?: string;
  value: number | null;
  unit: string;
  digits?: number;
  sub?: ReactNode;
  loading: boolean;
  findings?: Finding[];
  /** Traces to the neighbour this part really talks to. */
  bus?: "right" | "down";
  busLabel?: string | null;
  children?: ReactNode;
}) {
  const { t, locale } = useI18n();
  return (
    <section className="panel part" data-bus={bus}>
      <header className="flex items-center gap-2">
        <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
        {name ? (
          <p
            className="ml-auto flex min-w-0 items-center gap-2 font-display text-[13px] font-semibold tracking-wide"
            title={raw ?? name}
          >
            <MakerIcon text={raw ?? name} className="size-5" />
            <span className="truncate">{name}</span>
          </p>
        ) : null}
      </header>
      {loading ? (
        <>
          <Skeleton className="h-12 w-28" />
          <Skeleton className="h-28 w-full" />
        </>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-display text-[44px] leading-none font-semibold tracking-tight tabular-nums">
              {value === null ? (
                "—"
              ) : (
                <CountUp
                  value={value}
                  format={(n) => n.toLocaleString(locale, { maximumFractionDigits: digits })}
                />
              )}
            </span>
            {value === null ? null : (
              <span className="font-display text-lg font-semibold text-muted-foreground">
                {unit}
              </span>
            )}
            <span className="text-xs text-muted-foreground">{sub}</span>
          </p>
          {children}
          {findings.length > 0 ? (
            <ul className="mt-auto flex flex-col gap-1">
              {findings.map((f) => (
                <li
                  key={`${f.id}-${JSON.stringify(f.params)}`}
                  className={cn(
                    "flex items-start gap-1.5 text-xs",
                    f.severity === "info" ? "text-muted-foreground" : "text-warning",
                  )}
                >
                  <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
                  {t(`advisor.${f.id}.title` as I18nKey, f.params)}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
      {bus ? (
        <span aria-hidden className="bus">
          {busLabel ? <span>{busLabel}</span> : null}
        </span>
      ) : null}
    </section>
  );
}

function CpuPart({ p, loading }: { p: Profile | null; loading: boolean }) {
  const { t } = useI18n();
  const cores = p?.cores_physical ?? 0;
  const both = p ? p.cores_logical === p.cores_physical * 2 : false;
  const gpuBus = p?.gpus.find((g) => g.pcie)?.pcie;
  return (
    <PartBox
      title={t("mypc.cpu")}
      name={p?.cpu ? chipName(p.cpu) : null}
      raw={p?.cpu}
      value={cores || null}
      unit={t(cores === 1 ? "mypc.unit.cores.one" : "mypc.unit.cores")}
      sub={
        p && cores
          ? t(p.cores_logical === 1 ? "mypc.unit.threads.one" : "mypc.unit.threads", {
              n: p.cores_logical,
            })
          : null
      }
      loading={loading}
      bus={p && p.gpus.length > 0 ? "down" : undefined}
      busLabel={gpuBus}
    >
      <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-4">
        {cores > 0 ? (
          <div
            aria-hidden
            className="die"
            style={{ "--n": Math.ceil(Math.sqrt(cores)) } as CSSProperties}
          >
            {Array.from({ length: cores }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: identical cores, fixed count
              <span key={i} data-smt={both || undefined} style={rise(i)} />
            ))}
          </div>
        ) : null}
        {p && p.cpu_detail.caches.length > 0 ? <Caches caches={p.cpu_detail.caches} /> : null}
      </div>
    </PartBox>
  );
}

/** Each cache as a square whose area is its size: the jump from one level to the next is the point. */
function Caches({ caches }: { caches: CacheInfo[] }) {
  const { t, locale } = useI18n();
  const size = (c: CacheInfo) => c.count * c.size_bytes;
  const max = Math.max(...caches.map(size));
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-2 text-xs text-muted-foreground">{t("mypc.caches")}</p>
      <ul className="flex flex-wrap items-end gap-x-3 gap-y-3">
        {[...caches]
          .sort((a, b) => size(b) - size(a))
          .map((c, i) => (
            <li
              key={`${c.level}-${c.kind}`}
              className="flex flex-col gap-1.5"
              title={`L${c.level} ${t(`mypc.cache.${c.kind}` as const)} · ${c.count} × ${formatBytes(c.size_bytes, locale, 0)}`}
            >
              <span
                aria-hidden
                className="cache"
                style={{ ...rise(i), "--side": Math.sqrt(size(c) / max) } as CSSProperties}
              />
              <span className="text-[11px] leading-tight whitespace-nowrap">
                <span className="block font-semibold tabular-nums">
                  {formatBytes(size(c), locale, 1)}
                </span>
                <span className="text-muted-foreground">
                  L{c.level}
                  {c.kind === "unified" ? "" : ` ${t(`mypc.cache.${c.kind}` as const)}`}
                </span>
              </span>
            </li>
          ))}
      </ul>
    </div>
  );
}

function MemoryPart({
  p,
  loading,
  findings,
}: {
  p: Profile | null;
  loading: boolean;
  findings: Finding[];
}) {
  const { t } = useI18n();
  const slots = p?.memory ?? [];
  const dimms = slots.filter((m) => m.size_bytes > 0);
  const speed = dimms.find((m) => m.configured_mts > 0)?.configured_mts ?? dimms[0]?.speed_mts ?? 0;
  const rated = Math.max(0, ...dimms.map((m) => m.rated_mts ?? 0));
  return (
    <PartBox
      title={t("mypc.memory")}
      value={p ? Math.round(p.ram_bytes / GB) : null}
      unit="GB"
      sub={
        dimms.length > 0
          ? t("mypc.unit.slots", {
              kind: dimms[0]?.kind ?? "",
              used: dimms.length,
              slots: p?.memory_slots ?? slots.length,
            })
          : null
      }
      loading={loading}
      findings={findings}
      bus={p && dimms.length > 0 ? "right" : undefined}
    >
      {slots.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {slots.map((m, i) => (
            <Slot key={`${m.slot}-${m.bank}`} m={m} index={i} />
          ))}
        </ul>
      ) : null}
      {speed > 0 ? (
        <div>
          <p className="flex items-baseline gap-1.5 text-xs">
            <span className="font-display text-[15px] font-semibold tabular-nums">
              {speed} MT/s
            </span>
            {rated > speed ? (
              <span className="text-muted-foreground">{t("mypc.unit.rated", { n: rated })}</span>
            ) : rated > 0 ? (
              <span className="text-muted-foreground">{t("mypc.unit.rated_ok")}</span>
            ) : null}
            {p?.memory_below_rated ? (
              <span className="self-center">
                <HelpHint text={t("mypc.memory.below_rated")} />
              </span>
            ) : null}
          </p>
          {rated > 0 ? (
            <Scale
              value={speed}
              hi={rated}
              tone={p?.memory_below_rated ? "warning" : "accent"}
              className="mt-1"
            />
          ) : null}
        </div>
      ) : null}
    </PartBox>
  );
}

/** A slot as it looks on the board: a stick with its chips, or the empty socket. */
function Slot({ m, index }: { m: MemoryModule; index: number }) {
  const { t, locale } = useI18n();
  const full = m.size_bytes > 0;
  const maker = `${m.manufacturer} ${m.part_number}`.trim();
  return (
    <li className="flex items-center gap-3">
      <span
        title={m.slot || m.bank}
        className="w-16 shrink-0 truncate font-mono text-[10px] text-muted-foreground"
      >
        {slotName(m.slot || m.bank)}
      </span>
      <div className="stick" data-empty={!full || undefined} style={rise(index)}>
        {full ? (
          <>
            <span className="shrink-0 font-display text-sm font-semibold whitespace-nowrap tabular-nums">
              {formatBytes(m.size_bytes, locale, 0)}
            </span>
            <span className="min-w-0 truncate text-[11px] text-muted-foreground" title={maker}>
              {maker}
            </span>
            <span className="ml-auto shrink-0 text-[11px] tabular-nums">
              {m.kind} {m.form_factor} {m.configured_mts || m.speed_mts}
            </span>
          </>
        ) : (
          <span className="text-[11px] text-muted-foreground">{t("mypc.memory.empty_slot")}</span>
        )}
      </div>
    </li>
  );
}

function GpuPart({
  gpus,
  monitors,
  loading,
  findings,
}: {
  gpus: Gpu[];
  monitors: MonitorInfo[];
  loading: boolean;
  findings: Finding[];
}) {
  const { t, locale } = useI18n();
  const main = gpus[0];
  const gb = main ? main.vram_bytes / GB : 0;
  return (
    <PartBox
      title={t("mypc.video")}
      name={main ? chipName(main.name) : null}
      raw={main?.name}
      value={main ? (gb < 1 ? Math.round(gb * 1024) : Math.round(gb)) : null}
      unit={gb < 1 ? "MB" : "GB"}
      sub={main ? t("mypc.unit.vram") : t("mypc.unit.no_gpu")}
      loading={loading}
      findings={findings}
    >
      {main && gb >= 1 ? (
        <div aria-hidden className="cells">
          {Array.from({ length: Math.min(64, Math.round(gb)) }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: one square per GB, fixed count
            <span key={i} style={rise(i)} />
          ))}
        </div>
      ) : null}
      {gpus.map((g) => (
        <p
          key={g.name}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums"
        >
          {gpus.length > 1 ? (
            <span className="font-semibold text-foreground">
              {chipName(g.name)} · {formatBytes(g.vram_bytes, locale, 1)}
            </span>
          ) : null}
          <span>
            {t("mypc.driver")} {g.driver ?? "—"}
          </span>
          {g.pcie ? <span>{g.pcie}</span> : null}
          {g.power_limit_w ? <span>{t("mypc.tdp", { w: g.power_limit_w })}</span> : null}
        </p>
      ))}
      {monitors.length > 0 ? (
        <div>
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{t("mypc.monitors")}</p>
          <ul className="flex flex-wrap items-end gap-x-5 gap-y-3">
            {monitors.map((m) => (
              <li key={`${m.name}-${m.width}x${m.height}-${m.refresh_hz}`} className="min-w-0">
                <span
                  className={cn(
                    "screen",
                    m.max_refresh_hz > m.refresh_hz + 5 && "tone-warning text-warning",
                  )}
                  // Every screen on the same scale: more pixels, more glass.
                  style={
                    {
                      "--wide": m.width / 1920,
                      aspectRatio: `${m.width} / ${m.height}`,
                    } as CSSProperties
                  }
                >
                  {Math.round(m.refresh_hz)} Hz
                </span>
                <span className="mt-2.5 block truncate text-[11px] font-semibold" title={m.name}>
                  {m.name}
                </span>
                <span className="block text-[11px] text-muted-foreground tabular-nums">
                  {m.width} × {m.height}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </PartBox>
  );
}

const HEALTH = {
  good: "success",
  caution: "warning",
  bad: "danger",
  unknown: "neutral",
} as const;

function DiskPart({
  disks,
  health,
  loading,
  findings,
}: {
  disks: Disk[];
  health: DiskHealth[] | null;
  loading: boolean;
  findings: Finding[];
}) {
  const { t, locale } = useI18n();
  const system = disks.find((d) => d.system) ?? disks[0];
  const max = Math.max(1, ...disks.map((d) => d.size_bytes));
  const [size, unit] = system ? formatBytes(system.size_bytes, "en", 1).split(" ") : [];
  const media = (d: Disk) => (d.ssd === null ? "" : `${t(d.ssd ? "mypc.ssd" : "mypc.hdd")} `);
  return (
    <PartBox
      title={t("mypc.disks")}
      value={size ? Number(size.replace(/,/g, "")) : null}
      unit={unit ?? ""}
      digits={unit === "TB" ? 1 : 0}
      sub={system ? t("mypc.unit.system_disk") : null}
      loading={loading}
      findings={findings}
    >
      <ul className="flex flex-col gap-4">
        {disks.map((d) => {
          const h = health?.find((x) => x.index === d.index);
          const wear = h?.nvme?.percentage_used;
          return (
            <li key={d.index} className="flex items-center gap-3">
              <DriveShape d={d} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="min-w-0 truncate text-[13px] font-semibold" title={d.model}>
                    {d.model}
                  </span>
                  {d.system ? <Badge tone="accent">{t("mypc.system_disk")}</Badge> : null}
                  <span className="ml-auto shrink-0 text-xs font-semibold tabular-nums">
                    {formatBytes(d.size_bytes, locale, 0)}
                  </span>
                </p>
                <span aria-hidden className={cn("capacity", d.system ? "tone-accent" : "")}>
                  <span style={{ transform: `scaleX(${d.size_bytes / max})` }} />
                </span>
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                  <span className={cn(d.ssd === false && "text-warning")}>
                    {media(d)}
                    {t(`mypc.bus.${d.bus}` as const)}
                  </span>
                  {h && h.status !== "unknown" ? (
                    <Badge tone={HEALTH[h.status]}>{t(`health.status.${h.status}` as const)}</Badge>
                  ) : null}
                  {wear === undefined ? null : <span>{t("health.wear", { pct: wear })}</span>}
                  {h?.nvme?.temperature_c == null ? null : (
                    <span>{t("health.temp", { c: h.nvme.temperature_c })}</span>
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </PartBox>
  );
}

/** The drive as it looks in the hand: a stick, a flat box, or a box with a platter. */
function DriveShape({ d }: { d: Disk }) {
  return (
    <svg
      viewBox="0 0 52 34"
      aria-hidden
      className={cn("w-13 shrink-0", d.system ? "text-primary" : "text-muted-foreground")}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    >
      {d.bus === "nvme" ? (
        <>
          <path d="M2 10h47v14H2z" />
          <path d="M6 10v14M4 13v8" opacity="0.6" />
          <path
            d="M11 13h10v8H11zM24 13h10v8H24zM37 13h7v8h-7z"
            fill="currentColor"
            opacity="0.4"
          />
        </>
      ) : (
        <>
          <rect x="3" y="3" width="46" height="28" rx="3" />
          {d.ssd === false ? (
            <>
              <circle cx="21" cy="17" r="10.5" opacity="0.7" />
              <circle cx="21" cy="17" r="3" fill="currentColor" />
              <path d="M43 25 27 18" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d="M9 10h22v9H9z" fill="currentColor" opacity="0.4" stroke="none" />
              <path d="M9 25h14M43 9v16" opacity="0.6" strokeLinecap="round" />
            </>
          )}
        </>
      )}
    </svg>
  );
}
