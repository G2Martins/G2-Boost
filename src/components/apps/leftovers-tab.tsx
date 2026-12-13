import {
  Check,
  ChevronDown,
  Folder,
  Lock,
  PackageOpen,
  RotateCcw,
  ScanSearch,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AppIcon,
  appsError,
  LeftoverItems,
  SWEEP_ID,
  undoLast,
} from "@/components/apps/leftovers-kit";
import { QuickClean } from "@/components/cleanup/quick-clean";
import { Analyzing, DriveVessel } from "@/components/cleanup/smart-view";
import { useErrorText } from "@/components/elevate-button";
import { rise } from "@/components/shell/page-header";
import { CountUp } from "@/components/ui/count-up";
import { ExeIcon } from "@/components/ui/exe-icon";
import { Badge, Button, Card, HelpHint, Modal } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import {
  backend,
  type CleanSource,
  type DriveInfo,
  inTauri,
  type Leftover,
  type LeftoverOutcome,
  type SourceEvent,
  type SweepGroup,
} from "@/lib/backend";
import { useI18n } from "@/lib/i18n";
import { inUseText } from "@/lib/in-use";
import { APPS_REMOVED } from "@/lib/nav";
import { groupLeftovers } from "@/lib/ram-apps";
import { cn, formatBytes } from "@/lib/utils";

type Phase = "idle" | "analyzing" | "plan" | "running" | "done";
/** One owner on the list: a removed app, or a folder name nobody owns. */
type Row = { key: string; app?: string; name: string; icon: string | null; items: Leftover[] };

/** Sure enough to go with one click. Saves, profiles and near misses wait for a look. */
const safe = (x: Leftover) => x.confidence !== "low" && !x.precious;
const sum = (items: Leftover[]) => items.reduce((s, x) => s + x.bytes, 0);

/**
 * What removed apps left behind, all of it at once: one analysis, how much each drive gets back,
 * one button, and the full list to check. Everything goes to the Recycle Bin, with undo.
 */
export function LeftoversTab({
  autostart,
  onStarted,
}: {
  autostart: boolean;
  onStarted: () => void;
}) {
  const { t, locale } = useI18n();
  const errorText = useErrorText();
  const [phase, setPhase] = useState<Phase>("idle");
  const [sources, setSources] = useState<Partial<Record<CleanSource, SourceEvent>>>({});
  const [since, setSince] = useState(0);
  const [groups, setGroups] = useState<SweepGroup[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [drives, setDrives] = useState<DriveInfo[]>([]);
  const [ask, setAsk] = useState(false);
  const [out, setOut] = useState<LeftoverOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void backend.listDrives().then((d) => d && setDrives(d));
    const off = backend.on<SourceEvent>("apps:sweep", (e) =>
      setSources((s) => ({ ...s, [e.source]: e })),
    );
    return () => void off.then((f) => f());
  }, []);

  const analyze = useCallback(async () => {
    setPhase("analyzing");
    setSources({});
    setSince(Date.now());
    setError(null);
    setOut(null);
    try {
      const found = await backend.appsSweep();
      setGroups(found);
      const all = found.flatMap((g) => g.items);
      setPicked(new Set(all.filter(safe).map((x) => x.id)));
      setPhase("plan");
    } catch (e) {
      setError(errorText(e));
      setPhase("idle");
    }
  }, [errorText]);

  useEffect(() => {
    if (!autostart || !inTauri) return;
    onStarted();
    void analyze();
  }, [autostart, onStarted, analyze]);

  const rows = useMemo<Row[]>(
    () =>
      groups
        .flatMap<Row>((g) =>
          g.app.id === SWEEP_ID
            ? groupLeftovers(g.items, true, "").map((f) => ({ ...f, key: `folder:${f.key}` }))
            : [
                {
                  key: g.app.id,
                  app: g.app.id,
                  name: g.app.name,
                  icon: g.items.find((x) => x.icon)?.icon ?? null,
                  items: g.items,
                },
              ],
        )
        .sort((a, b) => sum(b.items) - sum(a.items)),
    [groups],
  );
  const all = groups.flatMap((g) => g.items);
  const chosen = all.filter((x) => picked.has(x.id));
  const bytes = sum(chosen);
  const ready = rows.filter((r) => r.items.some(safe));
  const check = rows.filter((r) => !r.items.some(safe));
  const everySafe = all.filter(safe).every((x) => picked.has(x.id));
  const found = Object.values(sources).reduce((s, e) => s + (e?.bytes ?? 0), 0);

  // The drives that get something back, most first; before knowing, the Windows one.
  const onDrive = (d: DriveInfo, items: Leftover[]) =>
    sum(items.filter((x) => x.path.slice(0, 2).toUpperCase() === d.letter.slice(0, 2)));
  const target = phase === "done" ? [] : chosen;
  const gaining = drives
    .map((d) => ({ d, junk: onDrive(d, target) }))
    .filter((x) => x.junk > 0)
    .sort((a, b) => b.junk - a.junk)
    .slice(0, 2);
  const system = drives.find((d) => d.letter.toUpperCase().startsWith("C")) ?? drives[0] ?? null;
  const vessels = gaining.length > 0 ? gaining : [{ d: system, junk: 0 }];

  const toggle = (ids: number[], on: boolean) =>
    setPicked((cur) => {
      const n = new Set(cur);
      for (const id of ids) on ? n.add(id) : n.delete(id);
      return n;
    });

  const remove = async () => {
    setAsk(false);
    setPhase("running");
    setError(null);
    try {
      const ids = chosen.map((x) => x.id);
      const token = await backend.appsConfirm(ids);
      setOut(await backend.appsRemove(token.token, ids));
      setPhase("done");
      window.dispatchEvent(new Event(APPS_REMOVED));
    } catch (e) {
      setError(appsError(e, t, errorText));
      setPhase("plan");
    }
  };
  const gone = out ? out.recycled + out.registry + out.services : 0;
  const undo = async () => {
    toast(await undoLast(t, errorText));
    void analyze();
  };

  return (
    <>
      <Card className="frame-ticks animate-rise flex flex-col gap-6 p-6">
        <div className={cn("grid gap-6", vessels.length > 1 && "lg:grid-cols-2")}>
          {vessels.map(({ d, junk }) => (
            <DriveVessel
              key={d?.letter ?? "none"}
              drive={d}
              junk={phase === "analyzing" ? found : junk}
              scanning={phase === "analyzing" || phase === "running"}
            />
          ))}
        </div>

        {phase === "idle" ? (
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-xl">
              <h2 className="flex items-center gap-2 font-display text-xl font-semibold tracking-wide">
                {t("apps.sweep.idle")}
                <HelpHint text={t("apps.sweep.help")} />
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{t("apps.sweep.idle.body")}</p>
              {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
            </div>
            <Button variant="primary" size="lg" tactile disabled={!inTauri} onClick={analyze}>
              <ScanSearch className="size-4" />
              {t("clean.analyze")}
            </Button>
          </div>
        ) : null}

        {phase === "analyzing" ? (
          <Analyzing
            only={["leftovers", "unowned"]}
            sources={sources}
            found={found}
            since={since}
            elevated
            nameOf={(id) => id}
          />
        ) : null}

        {phase === "plan" || phase === "running" ? (
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-xs text-muted-foreground">
                {all.length === 0 ? t("apps.sweep.none.lead") : t("apps.sweep.lead")}
              </p>
              {all.length === 0 ? (
                <p className="mt-1 flex items-center gap-2 font-display text-xl font-semibold">
                  <Check className="size-5 text-success" />
                  {t("apps.sweep.none")}
                </p>
              ) : (
                <>
                  <CountUp
                    value={bytes}
                    format={(n) => formatBytes(n, locale)}
                    className="num font-display text-4xl font-semibold tracking-tight"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("apps.sweep.count", {
                      n: chosen.length,
                      total: all.length,
                      apps: rows.length,
                    })}
                  </p>
                </>
              )}
              {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" disabled={phase === "running"} onClick={analyze}>
                <RotateCcw className="size-4" />
                {t("clean.again")}
              </Button>
              {all.length > 0 ? (
                <Button
                  variant="primary"
                  size="lg"
                  tactile
                  disabled={chosen.length === 0 || phase === "running"}
                  onClick={() => setAsk(true)}
                >
                  <Trash2 className="size-4" />
                  {phase === "running"
                    ? t("apps.sweep.running")
                    : everySafe
                      ? t("apps.sweep.go")
                      : t(chosen.length === 1 ? "apps.sweep.go_some.one" : "apps.sweep.go_some", {
                          n: chosen.length,
                        })}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {phase === "done" && out ? (
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-xs text-muted-foreground">{t("apps.sweep.done.lead")}</p>
              <CountUp
                value={out.bytes}
                format={(n) => formatBytes(n, locale)}
                className="num font-display text-4xl font-semibold tracking-tight text-success"
              />
              <p className="mt-1 max-w-xl text-xs text-muted-foreground">
                {t(gone === 1 ? "apps.sweep.done.body.one" : "apps.sweep.done.body", { n: gone })}
                {out.failed
                  ? ` ${t(out.failed === 1 ? "apps.removed_failed.one" : "apps.removed_failed", { n: out.failed })}`
                  : ""}
                {out.needs_admin ? ` ${t("apps.removed_admin", { n: out.needs_admin })}` : ""}
              </p>
              {out.in_use.length > 0 ? (
                <p className="mt-2 flex max-w-xl items-start gap-2 text-sm text-warning">
                  <Lock className="mt-0.5 size-4 shrink-0" />
                  {inUseText(t, out.in_use)}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={() => void undo()}>
                <RotateCcw className="size-4" />
                {t("apps.undo.short")}
              </Button>
              <QuickClean ids={["recycle"]} label={t("apps.sweep.empty_bin")} />
              <Button variant="outline" onClick={analyze}>
                <ScanSearch className="size-4" />
                {t("clean.again")}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      {phase === "plan" || phase === "running" ? (
        <>
          <RowList
            title={t("apps.sweep.ready")}
            hint={t("apps.sweep.ready.hint")}
            rows={ready}
            picked={picked}
            onToggle={toggle}
            index={1}
          />
          <RowList
            title={t("apps.sweep.check")}
            hint={t("apps.sweep.check.hint")}
            rows={check}
            picked={picked}
            onToggle={toggle}
            index={2}
          />
        </>
      ) : null}

      <Modal
        open={ask}
        onClose={() => setAsk(false)}
        closeLabel={t("common.cancel")}
        title={t(chosen.length === 1 ? "apps.sweep.confirm.one" : "apps.sweep.confirm", {
          n: chosen.length,
          size: formatBytes(bytes, locale),
        })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAsk(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" onClick={remove}>
              <Trash2 className="size-4" />
              {t("apps.sweep.confirm.go")}
            </Button>
          </>
        }
      >
        {chosen.some((x) => x.precious) ? (
          <p className="mb-3 rounded-md bg-warning/10 px-3 py-2 text-warning ring-1 ring-inset ring-warning/25">
            {t("apps.confirm.precious")}
          </p>
        ) : null}
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>{t("apps.confirm.files")}</li>
          <li>{t("apps.confirm.registry")}</li>
          <li>{t("apps.confirm.services")}</li>
        </ul>
      </Modal>
    </>
  );
}

/** The list, with each owner's weight as a bar on one shared scale. */
function RowList({
  title,
  hint,
  rows,
  picked,
  onToggle,
  index,
}: {
  title: string;
  hint: string;
  rows: Row[];
  picked: Set<number>;
  onToggle: (ids: number[], on: boolean) => void;
  index: number;
}) {
  const { t, locale } = useI18n();
  if (rows.length === 0) return null;
  const max = Math.max(1, ...rows.map((r) => sum(r.items)));
  const ids = rows.flatMap((r) => r.items.map((x) => x.id));
  const every = ids.every((id) => picked.has(id));
  return (
    <Card className="animate-rise" style={rise(index)}>
      <header className="mb-2 flex items-center gap-3">
        <h3 className="flex items-center gap-2 font-display text-[15px] font-semibold tracking-wide">
          {title}
          <HelpHint text={hint} />
        </h3>
        <Badge tone="neutral">
          {t("apps.group.total", {
            n: ids.length,
            size: formatBytes(sum(rows.flatMap((r) => r.items)), locale),
          })}
        </Badge>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => onToggle(ids, !every)}>
          {t(every ? "apps.sweep.none_picked" : "apps.sweep.all_picked")}
        </Button>
      </header>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <OwnerRow key={r.key} r={r} max={max} picked={picked} onToggle={onToggle} />
        ))}
      </ul>
    </Card>
  );
}

function OwnerRow({
  r,
  max,
  picked,
  onToggle,
}: {
  r: Row;
  max: number;
  picked: Set<number>;
  onToggle: (ids: number[], on: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const ids = r.items.map((x) => x.id);
  const on = ids.filter((id) => picked.has(id)).length;
  const bytes = sum(r.items);
  return (
    <li>
      <div className="grid grid-cols-[auto_minmax(9rem,18rem)_1fr_auto_auto] items-center gap-3 py-2.5">
        <input
          type="checkbox"
          checked={on === ids.length}
          ref={(el) => {
            if (el) el.indeterminate = on > 0 && on < ids.length;
          }}
          onChange={() => onToggle(ids, on < ids.length)}
          aria-label={t("apps.group.select", { name: r.name })}
          className="size-4 accent-primary"
        />
        <span className="flex min-w-0 items-center gap-3">
          {r.app ? (
            <AppIcon id={r.app} name={r.name} size="size-8" fallbackExe={r.icon} />
          ) : (
            <ExeIcon
              path={r.icon}
              name={r.name}
              className="size-8 rounded-md text-[12px]"
              fallback={<Folder className="size-4" />}
            />
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{r.name}</span>
            <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              {r.app ? <PackageOpen className="size-3 shrink-0" /> : null}
              {t(r.app ? "apps.sweep.from_app" : "apps.sweep.no_owner")}
            </span>
          </span>
        </span>
        <span aria-hidden className={cn("meter", on > 0 ? "tone-accent" : "tone-neutral")}>
          <span style={{ "--v": bytes / max } as React.CSSProperties} />
        </span>
        <span className="num w-20 text-right text-xs font-semibold">
          {bytes > 0 ? formatBytes(bytes, locale) : t("apps.group.items", { n: r.items.length })}
        </span>
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-label={t("apps.sweep.details", { name: r.name })}
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
        </Button>
      </div>
      {open ? (
        <div className="unfold mb-3 ml-7 rounded-md border border-border/70 bg-foreground/3">
          <LeftoverItems items={r.items} picked={picked} onToggle={onToggle} />
        </div>
      ) : null}
    </li>
  );
}
