import {
  BrushCleaning,
  Gamepad2,
  HardDrive,
  History,
  MemoryStick,
  Play,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  Wifi,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { ElevateButton } from "@/components/elevate-button";
import { rise } from "@/components/shell/page-header";
import { Columns } from "@/components/ui/charts";
import { CountUp } from "@/components/ui/count-up";
import { ExeIcon, ExeName } from "@/components/ui/exe-icon";
import { Button, Card, Skeleton } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import {
  type AppMem,
  backend,
  type DriveInfo,
  type GameEntry,
  inTauri,
  type RestoreStatus,
  type RunRecord,
} from "@/lib/backend";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { goTo } from "@/lib/jobs";
import { navigate } from "@/lib/nav";
import { cn, formatBytes } from "@/lib/utils";

/**
 * The dashboard's answers: six questions a person has about the PC, each told by one number and
 * one small picture, with the next step on the card.
 */
function Tile({
  icon: Icon,
  label,
  right,
  index,
  className,
  children,
}: {
  icon: typeof HardDrive;
  label: string;
  right?: ReactNode;
  index: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card
      className={cn("panel-hover halo animate-rise flex min-w-0 flex-col gap-3", className)}
      style={rise(index)}
    >
      <header className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <Icon className="size-4 text-primary" />
          {label}
        </h3>
        {right}
      </header>
      {children}
    </Card>
  );
}

const Lead = ({ children }: { children: ReactNode }) => (
  <p className="font-display text-[17px] leading-snug font-semibold">{children}</p>
);

/** Under 15 % or 20 GB free Windows itself starts to suffer (the same rule as the cleanup's). */
const tight = (d: DriveInfo) =>
  d.free_bytes < 0.15 * d.total_bytes || d.free_bytes < 20 * 1024 ** 3;

export function DrivesTile({ index }: { index: number }) {
  const { t, locale } = useI18n();
  const [drives, setDrives] = useState<DriveInfo[] | null>(null);
  useEffect(() => {
    void backend.listDrives().then((d) => d && setDrives(d.filter((x) => x.kind === "fixed")));
  }, []);
  const free = (d: DriveInfo) => Math.round((100 * d.free_bytes) / Math.max(1, d.total_bytes));
  const worst = [...(drives ?? [])].sort((a, b) => free(a) - free(b))[0];
  return (
    <Tile
      icon={HardDrive}
      label={t("insight.drives")}
      index={index}
      className="lg:col-span-5"
      right={
        <Button variant="ghost" size="sm" onClick={() => navigate("disk")}>
          {t("insight.drives.go")}
        </Button>
      }
    >
      {worst ? (
        <Lead>
          {t(tight(worst) ? "insight.drives.tight" : "insight.drives.ok", {
            drive: worst.letter,
            pct: free(worst),
          })}
        </Lead>
      ) : (
        <Skeleton className="h-6 w-3/5" />
      )}
      <ul className="mt-auto space-y-2.5">
        {(drives ?? []).slice(0, 4).map((d) => (
          <li key={d.letter} className="grid grid-cols-[2rem_1fr_auto] items-center gap-3 text-xs">
            <span className="num font-semibold">{d.letter}</span>
            <span aria-hidden className={cn("meter", tight(d) ? "tone-warning" : "tone-neutral")}>
              <span
                style={
                  { "--v": 1 - d.free_bytes / Math.max(1, d.total_bytes) } as React.CSSProperties
                }
              />
            </span>
            <span className="num text-right text-muted-foreground">
              {t("insight.drives.free", { size: formatBytes(d.free_bytes, locale) })}
            </span>
          </li>
        ))}
      </ul>
    </Tile>
  );
}

export function HeavyTile({
  index,
  ramPct,
  onPurge,
  busy,
}: {
  index: number;
  ramPct: number | null;
  /** Absent without administrator. */
  onPurge?: () => void;
  busy: boolean;
}) {
  const { t, locale } = useI18n();
  const [apps, setApps] = useState<AppMem[] | null>(null);
  useEffect(() => {
    const load = () =>
      document.visibilityState === "visible" &&
      void backend.ramApps().then((a) => a && setApps(a.filter((x) => !x.system).slice(0, 4)));
    load();
    const id = window.setInterval(load, 10_000);
    return () => window.clearInterval(id);
  }, []);
  const max = Math.max(1, ...(apps ?? []).map((a) => a.private_bytes));
  return (
    <Tile
      icon={MemoryStick}
      label={t("dash.kpi.ram")}
      index={index}
      className="lg:col-span-4"
      right={
        onPurge ? (
          <Button variant="ghost" size="sm" disabled={busy} onClick={onPurge}>
            <BrushCleaning className="size-3.5" />
            {t("dash.kpi.ram.action")}
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => goTo("boost", "ram")}>
            {t("insight.more")}
          </Button>
        )
      }
    >
      <p className="flex items-baseline gap-2">
        {ramPct === null ? (
          <Skeleton className="h-8 w-20" />
        ) : (
          <CountUp
            value={ramPct}
            format={(n) => `${Math.round(n)}%`}
            className={cn(
              "num font-display text-3xl font-semibold tracking-tight",
              ramPct > 85 && "text-destructive",
            )}
          />
        )}
        <span className="text-xs text-muted-foreground">{t("insight.heavy.in_use")}</span>
      </p>
      <ul className="mt-auto space-y-2">
        {(apps ?? []).map((a) => (
          <li key={a.name}>
            <button
              type="button"
              onClick={() => goTo("boost", "ram")}
              className="press grid w-full grid-cols-[1.25rem_minmax(5rem,8rem)_1fr_auto] items-center gap-2.5 text-left text-xs"
            >
              <ExeIcon path={a.path} name={a.name} className="size-5" />
              <span className="truncate font-medium">
                <ExeName path={a.path} name={a.name} />
              </span>
              <span aria-hidden className="meter tone-accent">
                <span style={{ "--v": a.private_bytes / max } as React.CSSProperties} />
              </span>
              <span className="num text-muted-foreground">
                {formatBytes(a.private_bytes, locale, 1)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Tile>
  );
}

const PINGS = 24;
/** Position on the scale below: 0 to 30 ms, 30 to 80 ms, then up to 150 ms. */
const place = (ms: number) =>
  ms <= 30
    ? (ms / 30) * 45
    : ms <= 80
      ? 45 + ((ms - 30) / 50) * 30
      : Math.min(98, 75 + ((ms - 80) / 70) * 25);

export function NetTile({ index }: { index: number }) {
  const { t } = useI18n();
  const [pings, setPings] = useState<(number | null)[]>([]);
  useEffect(() => {
    let alive = true;
    const one = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await backend.pingHost("1.1.1.1", 1, 1500, 0).catch(() => undefined);
      if (alive && r !== undefined)
        setPings((p) => [...p.slice(1 - PINGS), r?.stats.avg_ms ?? null]);
    };
    void one();
    const id = window.setInterval(() => void one(), 5000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  const seen = pings.filter((p): p is number => p !== null);
  const now = pings.at(-1);
  const avg = seen.length ? seen.reduce((s, p) => s + p, 0) / seen.length : null;
  const state: I18nKey =
    pings.length > 0 && now === null
      ? "insight.net.lost"
      : (avg ?? 0) <= 30
        ? "insight.net.good"
        : (avg ?? 0) <= 80
          ? "insight.net.ok"
          : "insight.net.slow";
  return (
    <Tile
      icon={Wifi}
      label={t("insight.net")}
      index={index}
      className="lg:col-span-3"
      right={
        <Button variant="ghost" size="sm" onClick={() => goTo("network", "diagnosis")}>
          {t("insight.net.go")}
        </Button>
      }
    >
      <p className="flex items-baseline gap-2">
        <span className="num font-display text-3xl font-semibold tracking-tight">
          {now === undefined ? "—" : now === null ? "×" : `${Math.max(1, Math.round(now))} ms`}
        </span>
        <span className="text-xs text-muted-foreground">
          {pings.length > 0 ? t(state) : t("dash.monitor.waiting")}
        </span>
      </p>
      {/* The scale a player feels: the dot is now, the faint marks are the last two minutes. */}
      <div aria-hidden className="mt-auto pb-1">
        <div className="relative flex h-2 gap-0.5">
          <span className="w-[45%] rounded-l-full bg-success/30" />
          <span className="w-[30%] bg-warning/30" />
          <span className="flex-1 rounded-r-full bg-destructive/30" />
          {seen.map((p, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: marks without identity
              key={i}
              className="absolute -top-1 h-4 w-px bg-foreground/25"
              style={{ left: `${place(p)}%` }}
            />
          ))}
          {now ? (
            <span className="net-dot" key={pings.length} style={{ left: `${place(now)}%` }} />
          ) : null}
        </div>
        <div className="num mt-2 flex text-[10px] text-muted-foreground">
          <span className="w-[45%]">0</span>
          <span className="w-[30%]">30 ms</span>
          <span>80 ms</span>
        </div>
      </div>
    </Tile>
  );
}

const DAYS = 30;

export function FreedTile({ index, now }: { index: number; now: number | null }) {
  const { t, locale } = useI18n();
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  useEffect(() => {
    void backend.cleanupHistory().then((h) => setRuns(h ?? []));
  }, []);
  const freed = (r: RunRecord) => r.items.reduce((s, i) => s + i.bytes_freed, 0);
  const today = Math.floor(Date.now() / 86_400_000);
  const perDay = Array.from({ length: DAYS }, (_, i) => {
    const day = today - (DAYS - 1 - i);
    const value = (runs ?? [])
      .filter((r) => Math.floor(r.at / 86_400) === day)
      .reduce((s, r) => s + freed(r), 0);
    return { day, value };
  });
  const total = perDay.reduce((s, d) => s + d.value, 0);
  const best = perDay.reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <Tile
      icon={BrushCleaning}
      label={t("dash.kpi.cleanup")}
      index={index}
      className="lg:col-span-5"
      right={
        <Button variant={now ? "outline" : "ghost"} size="sm" onClick={() => navigate("cleanup")}>
          <BrushCleaning className="size-3.5" />
          {now
            ? t("insight.freed.go", { size: formatBytes(now, locale) })
            : t("dash.kpi.cleanup.action")}
        </Button>
      }
    >
      {runs === null ? (
        <Skeleton className="h-6 w-3/5" />
      ) : (
        <Lead>
          {total > 0
            ? t("insight.freed", { size: formatBytes(total, locale), days: DAYS })
            : t("insight.freed.none", { days: DAYS })}
        </Lead>
      )}
      {total > 0 ? (
        <div className="mt-auto">
          <Columns
            label={t("insight.freed", { size: formatBytes(total, locale), days: DAYS })}
            data={perDay.map((d) => ({
              id: String(d.day),
              value: d.value,
              focus: d === best,
              tip: (
                <span className="num">
                  {new Date(d.day * 86_400_000).toLocaleDateString(locale, { timeZone: "UTC" })}
                  {" · "}
                  {formatBytes(d.value, locale)}
                </span>
              ),
            }))}
          />
        </div>
      ) : null}
    </Tile>
  );
}

/** The game to open next: the one running, then the ones Game Mode is on for, then any with a cover. */
const nextGame = (list: GameEntry[]) =>
  list.find((g) => g.running) ??
  list.find((g) => g.enabled) ??
  list.find((g) => g.launcher === "steam") ??
  list[0];

export function PlayTile({ index }: { index: number }) {
  const { t } = useI18n();
  const [games, setGames] = useState<GameEntry[] | null>(null);
  const [cover, setCover] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void backend.gamesList(false).then((g) => setGames(g ?? []));
  }, []);
  const g = games ? nextGame(games) : undefined;
  const art = g && inTauri ? `http://cover.localhost/${encodeURIComponent(g.id)}` : null;
  const play = async () => {
    if (!g) return;
    setBusy(true);
    try {
      await backend.gameLaunch(g.id);
      toast(t("games.play.started", { game: g.name }), { tone: "accent" });
    } catch {
      toast(t("games.play.error.launch_failed"), { tone: "danger" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Tile
      icon={Gamepad2}
      label={t("insight.play")}
      index={index}
      className="relative lg:col-span-4"
      right={
        <Button variant="ghost" size="sm" onClick={() => navigate("games")}>
          {t("insight.play.go")}
        </Button>
      }
    >
      {art && cover ? (
        <img
          src={art}
          alt=""
          aria-hidden
          draggable={false}
          onError={() => setCover(false)}
          className="play-art"
        />
      ) : null}
      <div className="relative mt-auto flex items-end gap-4">
        {art && cover ? (
          <img
            src={art}
            alt=""
            draggable={false}
            className="h-28 w-auto rounded-md shadow-lg ring-1 ring-border-strong"
          />
        ) : null}
        <div className="min-w-0 flex-1 pb-1">
          {games === null ? (
            <Skeleton className="h-6 w-3/4" />
          ) : g ? (
            <>
              <p className="text-[11px] text-muted-foreground">
                {t(
                  g.running
                    ? "insight.play.running"
                    : g.enabled
                      ? "insight.play.mode"
                      : "insight.play.ready",
                )}
              </p>
              <p className="line-clamp-2 font-display text-[17px] leading-snug font-semibold">
                {g.name}
              </p>
              {g.running ? null : (
                <Button
                  variant="primary"
                  size="sm"
                  className="mt-2.5"
                  disabled={busy}
                  onClick={play}
                >
                  <Play className="size-3.5" />
                  {t("games.play")}
                </Button>
              )}
            </>
          ) : (
            <p className="text-xs text-muted-foreground">{t("insight.play.none")}</p>
          )}
        </div>
      </div>
    </Tile>
  );
}

export function SafetyTile({
  index,
  restore,
  elevated,
  busy,
  onCreate,
}: {
  index: number;
  restore: RestoreStatus | null;
  elevated: boolean;
  busy: boolean;
  onCreate: () => void;
}) {
  const { t } = useI18n();
  const off = restore?.enabled === false;
  return (
    <Tile
      icon={History}
      label={t("dash.kpi.restore")}
      index={index}
      className="lg:col-span-3"
      right={
        off || restore?.count === 0 ? (
          <ShieldOff className="size-4 text-warning" />
        ) : (
          <ShieldCheck className="size-4 text-success" />
        )
      }
    >
      <p className="flex items-baseline gap-2">
        {restore && restore.count !== null ? (
          <CountUp
            value={restore.count}
            format={(n) => String(Math.round(n))}
            className="num font-display text-3xl font-semibold tracking-tight"
          />
        ) : (
          <span className="num font-display text-3xl font-semibold">—</span>
        )}
        <span className="text-xs text-muted-foreground">
          {t(
            off
              ? "insight.safety.off"
              : restore?.count === 1
                ? "insight.safety.on.one"
                : "insight.safety.on",
          )}
        </span>
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {elevated ? (
          <Button variant="outline" size="sm" disabled={busy || off} onClick={onCreate}>
            <RotateCcw className={cn("size-3.5", busy && "animate-spin")} />
            {t("dash.kpi.restore.action")}
          </Button>
        ) : (
          <ElevateButton route="dashboard" />
        )}
        {restore?.last ? (
          <span className="text-[11px] text-muted-foreground">
            {t("dash.kpi.restore.last", { when: restore.last })}
          </span>
        ) : null}
      </div>
    </Tile>
  );
}
