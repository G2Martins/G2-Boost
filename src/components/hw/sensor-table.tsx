import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircuitBoard,
  Cpu,
  Gpu,
  HardDrive,
  type LucideIcon,
  MemoryStick,
  Network,
  Thermometer,
} from "lucide-react";
import { memo, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { rise } from "@/components/shell/page-header";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import type { HwDeviceKind } from "@/lib/backend";
import {
  deviceIds,
  formatSensor,
  groupIds,
  type HwLive,
  type Labelled,
  loadToggled,
  position,
  type Scope,
  saveToggled,
} from "@/lib/hw";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ICONS: Record<HwDeviceKind, LucideIcon> = {
  cpu: Cpu,
  gpu: Gpu,
  memory: MemoryStick,
  disk: HardDrive,
  network: Network,
  external: CircuitBoard,
};

const CELL = "border-t border-border/40";

/**
 * Every sensor as device → group → sensor, groups closed until asked for. The table itself renders
 * when the list of sensors or a fold changes; each second only the rows whose reading moved do.
 */
export function SensorTable({
  live,
  label,
}: {
  live: HwLive;
  label: (scope: Scope, x: Labelled) => string;
}) {
  const { t, locale } = useI18n();
  const tree = useSyncExternalStore(live.subscribe, () => live.tree);
  const external = useSyncExternalStore(live.subscribe, () => live.snap?.external ?? null);
  const cpuTemp = useSyncExternalStore(live.subscribe, () => live.snap?.cpu_temp ?? false);
  const [toggled, setToggled] = useState(loadToggled);
  useEffect(() => saveToggled(toggled), [toggled]);
  const toggle = (id: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const rows: ReactNode[] = [];
  for (const d of tree?.devices ?? []) {
    const open = !toggled.has(d.id);
    rows.push(
      <NodeRow
        key={d.id}
        icon={ICONS[d.kind]}
        name={label("d", d)}
        count={d.groups.reduce((n, g) => n + g.sensors.length, 0)}
        open={open}
        onToggle={() => toggle(d.id)}
      />,
    );
    if (!open) continue;
    for (const g of d.groups) {
      const groupOpen = toggled.has(g.id);
      rows.push(
        <NodeRow
          key={g.id}
          name={label("g", g)}
          count={g.sensors.length}
          open={groupOpen}
          onToggle={() => toggle(g.id)}
        />,
      );
      if (!groupOpen) continue;
      for (const s of g.sensors)
        rows.push(
          <SensorRow
            key={s.id}
            live={live}
            id={s.id}
            unit={s.unit}
            name={label("s", s)}
            locale={locale}
          />,
        );
    }
    if (d.kind === "cpu" && !cpuTemp)
      rows.push(<HintRow key={`${d.id}/hint`} text={t("dash.monitor.cpu_temp.na")} />);
  }

  return (
    <Card className="frame-ticks animate-rise p-0" style={rise(5)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3">
        <h3 className="font-display text-[15px] font-semibold tracking-wide">{t("hw.all")}</h3>
        <span className="flex items-center gap-2 text-xs">
          <span aria-hidden className="size-2 rounded-full bg-success" />
          <span className="font-semibold tabular-nums">
            {tree ? t("hw.count", { count: tree.count }) : t("hw.reading")}
          </span>
          <span className="text-muted-foreground">{t("hw.every")}</span>
        </span>
        {external ? (
          <Badge tone="success">
            {t("hw.source", { name: t(`hw.source.${external}` as I18nKey) })}
          </Badge>
        ) : null}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!tree}
            onClick={() => setToggled(new Set(deviceIds(tree)))}
          >
            <ChevronsDownUp className="size-4" />
            {t("hw.collapse_all")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!tree}
            onClick={() => setToggled(new Set(groupIds(tree)))}
          >
            <ChevronsUpDown className="size-4" />
            {t("hw.expand_all")}
          </Button>
        </div>
      </div>
      {/* The list scrolls inside the frame so the column titles stay put (the banner above
          clips overflow, which would stop a sticky header from sticking to the page). */}
      <div className="max-h-[calc(100vh-11rem)] min-h-64 overflow-auto">
        <table
          aria-label={t("nav.hwmonitor")}
          aria-busy={!tree}
          className="w-full table-fixed select-text border-separate border-spacing-0 text-[13px]"
        >
          <colgroup>
            <col />
            <col className="w-48" />
            <col className="w-28" />
            <col className="w-28" />
          </colgroup>
          <thead>
            <tr className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <th className="sticky top-0 z-10 bg-surface px-4 py-2 text-left">
                {t("hw.col.sensor")}
              </th>
              {(["value", "min", "max"] as const).map((c) => (
                <th key={c} className="sticky top-0 z-10 bg-surface px-3 py-2 text-right">
                  {t(`hw.col.${c}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{tree ? rows : <SkeletonRows />}</tbody>
        </table>
      </div>
    </Card>
  );
}

function SkeletonRows() {
  return Array.from({ length: 8 }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder rows
    <tr key={i}>
      <td colSpan={4} className={cn(CELL, "px-4 py-2.5")}>
        <Skeleton className="h-3.5 w-full max-w-md" />
      </td>
    </tr>
  ));
}

/** A device (with its icon) or a group: a whole-width button that folds what is under it. */
function NodeRow({
  icon: Icon,
  name,
  count,
  open,
  onToggle,
}: {
  icon?: LucideIcon;
  name: string;
  count: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <tr className={cn(Icon && "bg-foreground/[0.04]")}>
      <td colSpan={4} className={cn(CELL, "p-0")}>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={cn(
            "press flex w-full items-center text-left transition-colors duration-200",
            Icon
              ? "gap-2.5 px-4 py-2 hover:bg-foreground/[0.04]"
              : "gap-2 py-1.5 pr-4 pl-9 text-xs font-semibold text-muted-foreground hover:text-foreground",
          )}
        >
          <ChevronRight
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200",
              open && "rotate-90",
            )}
          />
          {Icon ? (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
              <Icon className="size-3.5" />
            </span>
          ) : null}
          <span
            className={cn(
              "truncate",
              Icon && "min-w-0 flex-1 font-display text-[13px] font-semibold tracking-wide",
            )}
          >
            {name}
          </span>
          <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
            {count}
          </span>
        </button>
      </td>
    </tr>
  );
}

function HintRow({ text }: { text: string }) {
  return (
    <tr>
      <td colSpan={4} className={cn(CELL, "py-2 pr-4 pl-16 text-xs text-muted-foreground")}>
        <span className="flex items-start gap-2">
          <Thermometer aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {text}
        </span>
      </td>
    </tr>
  );
}

const SensorRow = memo(function SensorRow({
  live,
  id,
  unit,
  name,
  locale,
}: {
  live: HwLive;
  id: string;
  unit: string;
  name: string;
  locale: string;
}) {
  // The entry is replaced only when the reading, its minimum or its maximum changed.
  const stat = useSyncExternalStore(live.subscribe, () => live.stats.get(id));
  const text = (v: number | undefined) => (v === undefined ? "—" : formatSensor(v, unit, locale));
  const pos = stat ? position(stat.value, unit, stat) : null;
  return (
    <tr className="transition-colors duration-150 hover:bg-foreground/[0.035]">
      <td className={cn(CELL, "truncate py-1.5 pr-3 pl-16")} title={name}>
        {name}
      </td>
      <td className={cn(CELL, "px-3 py-1")}>
        <div className="flex items-center justify-end gap-2.5">
          <span aria-hidden className={cn("hw-bar tone-accent w-14", pos === null && "opacity-0")}>
            <span style={{ transform: `translateX(${((pos ?? 0) - 1) * 100}%)` }} />
          </span>
          <span className="py-0.5 font-semibold tabular-nums">{text(stat?.value)}</span>
        </div>
      </td>
      <td className={cn(CELL, "px-3 py-1.5 text-right text-xs text-muted-foreground tabular-nums")}>
        {text(stat?.min)}
      </td>
      <td className={cn(CELL, "px-3 py-1.5 text-right text-xs text-muted-foreground tabular-nums")}>
        {text(stat?.max)}
      </td>
    </tr>
  );
});
