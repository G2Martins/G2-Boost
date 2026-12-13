import { Activity, ChevronRight, RefreshCw, ShieldAlert, Wifi, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ElevateButton } from "@/components/elevate-button";
import { BarList, Story } from "@/components/ui/charts";
import { ExeIcon, ExeName, useExeName } from "@/components/ui/exe-icon";
import { Badge, Button, Card, CardTitle, EmptyState, Skeleton } from "@/components/ui/primitives";
import { backend, inTauri, type NetUsage, type ProcNet, type WifiView } from "@/lib/backend";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { cn, formatBytes } from "@/lib/utils";

/* ================= Who is using the network ================= */

export function NetUsageTab() {
  const { t, locale } = useI18n();
  const [data, setData] = useState<NetUsage | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true);
    setData(
      (await backend.netUsage()) ?? { processes: [], tcp: 0, udp: 0, bytes_available: false },
    );
    setBusy(false);
  }, []);
  useEffect(() => {
    void load();
    // Rates are per interval: refresh faster when they are available (elevated).
    const id = setInterval(() => {
      if (!document.hidden) void load();
    }, 3_000);
    // Hidden in the tray the tab stays mounted: no tracing while nobody looks (the next poll
    // starts the session again).
    const onHide = () => {
      if (document.hidden) void backend.netUsageStop();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onHide);
      void backend.netUsageStop(); // stop the ETW session with the tab
    };
  }, [load]);
  const rates = !!data?.bytes_available;
  const rows = (data?.processes ?? [])
    .filter(
      (p) =>
        p.established + p.listening_ports.length + p.udp_endpoints > 0 || (p.down_bps ?? 0) > 0,
    )
    .sort((a, b) =>
      rates
        ? (b.down_bps ?? 0) + (b.up_bps ?? 0) - ((a.down_bps ?? 0) + (a.up_bps ?? 0))
        : b.established - a.established,
    );
  const rate = (v: number | null) => (v ? `${formatBytes(v, locale, 1)}/s` : "—");
  const bps = (p: ProcNet) => (p.down_bps ?? 0) + (p.up_bps ?? 0);
  const hidden = (p: ProcNet) => /^pid \d+$/.test(p.process);
  const nameOf = (p: ProcNet) =>
    hidden(p) ? (
      t("net.usage.protected", { pid: p.process.slice(4) })
    ) : (
      <ExeName path={p.exe_path} name={p.process} />
    );
  const top = rows[0];
  const topName = useExeName(top?.exe_path, top?.process ?? "");
  const total = rows.reduce((sum, p) => sum + bps(p), 0);
  // Under ~50 KB/s in total nobody is using the line: say so instead of naming a culprit.
  const quiet = rates && total < 50_000;
  return (
    <Card className="animate-rise">
      <div className="mb-4 flex items-center gap-3">
        {data === null ? (
          <Skeleton className="h-9 w-80" />
        ) : !top ? null : (
          <Story
            icon={<Activity className="size-4.5" />}
            tone={quiet ? "success" : "accent"}
            note={t("net.usage.help")}
          >
            {quiet
              ? t("net.usage.story.quiet")
              : rates
                ? t("net.usage.story.rate", {
                    app: topName,
                    pct: Math.round((100 * bps(top)) / total),
                    rate: rate(total),
                  })
                : t("net.usage.story.conns", { app: topName })}
          </Story>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          disabled={busy || !inTauri}
          onClick={load}
          aria-label={t("common.refresh")}
          title={t("common.refresh")}
        >
          <RefreshCw className={cn("size-4", busy && "animate-spin")} />
        </Button>
      </div>
      {data === null ? (
        [0, 1, 2].map((k) => <Skeleton key={k} className="my-2 h-9 w-full" />)
      ) : rows.length === 0 ? (
        <EmptyState icon={<Activity className="size-5" />} title={t("net.usage.empty")} body="" />
      ) : (
        <>
          <BarList
            rows={rows.slice(0, 8).map((p) => ({
              id: p.exe_path || p.process,
              icon: <ExeIcon path={p.exe_path} name={p.process} />,
              name: nameOf(p),
              title: p.exe_path || p.process,
              sub: rates
                ? `↓ ${rate(p.down_bps)}  ↑ ${rate(p.up_bps)}`
                : hidden(p)
                  ? null
                  : p.process,
              value: rates ? bps(p) : p.established,
              text: rates
                ? rate(bps(p))
                : t(p.established === 1 ? "net.usage.conns.one" : "net.usage.conns", {
                    n: p.established,
                  }),
              focus: p === top && !quiet,
            }))}
          />
          <details className="group mt-3 border-t border-border pt-3">
            <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
              {t("net.usage.details")}
              <span className="num font-normal text-muted-foreground">
                {t("net.usage.totals", { tcp: data.tcp, udp: data.udp })}
              </span>
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="py-2 text-left font-medium">{t("net.usage.col.app")}</th>
                    <th className="py-2 text-right font-medium">{t("net.usage.col.active")}</th>
                    <th className="py-2 text-right font-medium">{t("net.usage.col.internet")}</th>
                    <th className="py-2 text-right font-medium">{t("net.usage.col.listening")}</th>
                    <th className="py-2 text-right font-medium">{t("net.usage.col.udp")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 60).map((p) => (
                    <tr
                      key={p.exe_path || p.process}
                      className="border-b border-border/60 last:border-0"
                    >
                      <td className="max-w-80 truncate py-1.5" title={p.exe_path || p.process}>
                        {p.process}
                      </td>
                      <td className="num py-1.5 text-right">{p.established || "—"}</td>
                      <td className="num py-1.5 text-right">{p.public_remotes || "—"}</td>
                      <td
                        className="num py-1.5 text-right"
                        title={p.listening_ports.join(", ") || undefined}
                      >
                        {p.listening_ports.length
                          ? `${p.listening_ports.slice(0, 4).join(", ")}${
                              p.listening_ports.length > 4
                                ? ` +${p.listening_ports.length - 4}`
                                : ""
                            }`
                          : "—"}
                      </td>
                      <td className="num py-1.5 text-right">{p.udp_endpoints || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      {rates || !data ? null : (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          {t("net.usage.note")}
          <ElevateButton route="network" tab="usage" />
        </div>
      )}
    </Card>
  );
}

/* ================= Wi-Fi: security, signal, channels ================= */

const BAND_LABEL: Record<string, string> = { ghz_2_4: "2,4 GHz", ghz_5: "5 GHz", ghz_6: "6 GHz" };

function SignalBars({ quality }: { quality: number }) {
  return (
    <span className="flex items-end gap-0.5" aria-hidden>
      {[25, 50, 75, 100].map((step, i) => (
        <span
          key={step}
          className={cn("w-1.5 rounded-sm", quality >= step - 12 ? "bg-primary" : "bg-border")}
          style={{ height: 6 + i * 4 }}
        />
      ))}
    </span>
  );
}

export function WifiTab() {
  const { t } = useI18n();
  const [data, setData] = useState<WifiView | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (refresh: boolean) => {
    setBusy(true);
    setData(await backend.wifiReport(refresh));
    setBusy(false);
  }, []);
  useEffect(() => {
    void load(false);
  }, [load]);

  if (data?.error === "no_service" || (data && !data.status && !data.error)) {
    return (
      <Card className="animate-rise">
        <EmptyState
          icon={<WifiOff className="size-5" />}
          title={data.error ? t("wifi.none.title") : t("wifi.disconnected")}
          body={data.error ? t("wifi.none.body") : ""}
        />
      </Card>
    );
  }
  if (data?.error === "location_denied") {
    return (
      <Card className="animate-rise">
        <EmptyState
          icon={<ShieldAlert className="size-5" />}
          title={t("wifi.location.title")}
          body={t("wifi.location.body")}
        />
      </Card>
    );
  }
  const s = data?.status;
  const maxLoad = Math.max(1, ...(data?.channels ?? []).map((c) => c.load));
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card className="animate-rise">
        <CardTitle
          help={t("wifi.help")}
          right={
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || !inTauri}
              onClick={() => load(true)}
            >
              <RefreshCw className={cn("size-4", busy && "animate-spin")} />
              {t("wifi.rescan")}
            </Button>
          }
        >
          <Wifi className="size-4" />
          {t("wifi.title")}
        </CardTitle>
        {!s ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <>
            <div className="flex items-center gap-4">
              <SignalBars quality={s.signal_quality} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-semibold">{s.ssid || "—"}</p>
                <p className="num text-xs text-muted-foreground">
                  {s.signal_quality}%{s.rssi_dbm !== null ? ` · ${s.rssi_dbm} dBm` : ""}
                  {s.band ? ` · ${BAND_LABEL[s.band]}` : ""}
                  {s.channel ? ` · ${t("wifi.channel", { n: s.channel })}` : ""}
                  {` · ${s.phy.toUpperCase()}`}
                  {s.rx_mbps ? ` · ${s.rx_mbps} Mbps` : ""}
                </p>
              </div>
              <Badge tone={["open", "wep"].includes(s.auth) ? "warning" : "neutral"}>
                {s.auth.replaceAll("_", " ").toUpperCase()}
              </Badge>
            </div>
            <ul className="mt-4 space-y-2">
              {data?.issues.length === 0 ? (
                <li className="text-sm text-success">{t("wifi.ok")}</li>
              ) : null}
              {data?.issues.map((i) => (
                <li
                  key={i.kind}
                  className={cn(
                    "rounded-md px-3 py-2 text-xs ring-1 ring-inset",
                    i.severity === "critical"
                      ? "bg-destructive/10 text-destructive ring-destructive/25"
                      : i.severity === "warning"
                        ? "bg-warning/10 text-warning ring-warning/25"
                        : "bg-foreground/4 text-foreground/90 ring-border",
                  )}
                >
                  {t(`wifi.issue.${i.kind}` as I18nKey)}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card className="animate-rise">
        <CardTitle help={t("wifi.channels.help")}>{t("wifi.channels.title")}</CardTitle>
        {data && data.channels.length > 0 ? (
          <>
            <div className="flex h-36 items-end gap-1">
              {data.channels.map((c) => (
                <div key={c.channel} className="flex flex-1 flex-col items-center gap-1">
                  <span
                    className={cn(
                      "w-full rounded-t-sm",
                      c.channel === s?.channel
                        ? "bg-primary"
                        : c.channel === data.best_channel
                          ? "bg-success/70"
                          : "bg-foreground/20",
                    )}
                    style={{ height: `${Math.max(4, (c.load / maxLoad) * 112)}px` }}
                    title={t("wifi.channel.networks", { n: c.networks })}
                  />
                  <span className="num text-[9px] text-muted-foreground">{c.channel}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs">
              {data.best_channel && s?.channel && data.best_channel !== s.channel
                ? t("wifi.best", { best: data.best_channel, now: s.channel })
                : t("wifi.best.same")}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t("wifi.networks.count", { n: data.networks.length })}
            </p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">{t("wifi.channels.empty")}</p>
        )}
      </Card>
    </div>
  );
}
