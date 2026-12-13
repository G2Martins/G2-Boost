import { Gauge, RefreshCw, Router, TriangleAlert, Undo2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ElevateButton, useErrorText } from "@/components/elevate-button";
import { rise } from "@/components/shell/page-header";
import { BrandIcon } from "@/components/ui/brand-icon";
import { BarList, Story } from "@/components/ui/charts";
import {
  Badge,
  Button,
  Card,
  CardTitle,
  HelpHint,
  Skeleton,
  selectClass,
} from "@/components/ui/primitives";
import { backend, type DnsAdapter, type DnsRankEntry, inTauri } from "@/lib/backend";
import { CURRENT_DNS, dnsVerdict } from "@/lib/dns";
import { useI18n } from "@/lib/i18n";
import { cn, formatMs } from "@/lib/utils";

/** Which resolver answers fastest from here, against the one in use, and a switch with undo. */
export function DnsTab({ elevated }: { elevated: boolean }) {
  const { t, locale } = useI18n();
  const errorText = useErrorText();
  const [adapters, setAdapters] = useState<DnsAdapter[] | null>(null);
  const [rank, setRank] = useState<DnsRankEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Multi-NIC / VPN: the user picks; default = the routed adapter (sorted first by the core).
  const [picked, setPicked] = useState<string | null>(null);

  const measure = useCallback(async () => {
    setBusy(true);
    const [a, r] = await Promise.all([backend.dnsAdapters(), backend.dnsRank(6)]);
    if (a) setAdapters(a);
    if (r) setRank(r);
    setBusy(false);
  }, []);
  useEffect(() => {
    void measure();
  }, [measure]);

  const main = adapters?.find((a) => a.guid === picked) ?? adapters?.[0] ?? null;
  const { mine, fastest, worthIt } = dnsVerdict(rank ?? [], main?.provider);
  const nameOf = (r: DnsRankEntry) => (r.id === CURRENT_DNS ? t("dns.yours") : r.name);
  const ms = (r: DnsRankEntry | null) =>
    r?.median_ms == null ? "" : formatMs(r.median_ms, locale);
  // Windows also asks the IPv6 servers: with only IPv4 changed, part of the lookups skip the choice.
  const bypass = main?.provider && main.dns6.length > 0 && main.provider6 !== main.provider;

  const run = async (action: () => Promise<unknown>, done: string) => {
    setMsg(null);
    setBusy(true);
    try {
      await action();
      setMsg(done);
      setAdapters(await backend.dnsAdapters());
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const apply = (provider: string) =>
    main &&
    run(() => backend.dnsApply(main.guid, provider), t("boost.dns.applied", { name: main.name }));

  return (
    <>
      <Card className="animate-rise flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {rank === null ? (
            <Story icon={<Gauge className="size-4.5" />}>
              {inTauri ? t("boost.dns.measuring") : t("common.app_only")}
            </Story>
          ) : !fastest ? (
            <Story icon={<TriangleAlert className="size-4.5" />} tone="warning">
              {t("dns.story.offline")}
            </Story>
          ) : !worthIt ? (
            <Story icon={<Gauge className="size-4.5" />} tone="success" note={t("dns.story.why")}>
              {t("dns.story.good", { name: mine ? nameOf(mine) : "", ms: ms(mine) })}
            </Story>
          ) : mine?.median_ms != null ? (
            <Story icon={<Gauge className="size-4.5" />} tone="accent" note={t("dns.story.why")}>
              {t("dns.story.slow", {
                name: fastest.name,
                ms: ms(fastest),
                mine: ms(mine),
              })}
            </Story>
          ) : (
            <Story icon={<Gauge className="size-4.5" />} tone="accent" note={t("dns.story.why")}>
              {t("dns.story.unknown", { name: fastest.name, ms: ms(fastest) })}
            </Story>
          )}
          <div className="ml-auto flex items-center gap-2">
            {!elevated ? <ElevateButton route="boost" tab="dns" /> : null}
            {fastest && worthIt && elevated ? (
              <Button variant="primary" disabled={!main || busy} onClick={() => apply(fastest.id)}>
                {t("dns.use", { name: fastest.name })}
              </Button>
            ) : null}
            <Button
              variant="outline"
              disabled={busy || !inTauri}
              onClick={measure}
              aria-label={t("dns.measure")}
              title={t("dns.measure")}
            >
              <RefreshCw className={cn("size-4", busy && "animate-spin")} />
            </Button>
          </div>
        </div>

        {bypass && main ? (
          <div className="flex flex-wrap items-center gap-3 rounded-md bg-warning/8 p-3 text-xs ring-1 ring-warning/25 ring-inset">
            <TriangleAlert className="size-4 shrink-0 text-warning" />
            <p className="min-w-0 flex-1 leading-relaxed">
              {t("dns.ipv6", { servers: main.dns6.join(", ") })}
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={!elevated || busy}
              onClick={() => main.provider && apply(main.provider)}
            >
              {t("dns.ipv6.fix")}
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
          {adapters && adapters.length > 1 ? (
            <select
              aria-label={t("boost.dns.adapter_pick")}
              value={main?.guid ?? ""}
              onChange={(e) => setPicked(e.target.value)}
              className={selectClass}
            >
              {adapters.map((a) => (
                <option key={a.guid} value={a.guid}>
                  {a.primary ? `${a.name} · ${t("boost.dns.routed")}` : a.name}
                </option>
              ))}
            </select>
          ) : null}
          <span>
            {main
              ? t("boost.dns.adapter", {
                  name: main.name,
                  servers: main.dns.join(", ") || "—",
                  mode: main.static_dns.length > 0 ? t("boost.dns.static") : t("boost.dns.auto"),
                })
              : adapters
                ? t("boost.dns.no_adapter")
                : null}
          </span>
          {main?.backup_servers != null ? (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              disabled={!elevated || busy}
              title={t("boost.dns.restore_to", {
                servers: main.backup_servers.split(",").join(", ") || t("boost.dns.auto"),
              })}
              onClick={() => run(() => backend.dnsRestore(main.guid), t("boost.dns.restored"))}
            >
              <Undo2 className="size-3.5" />
              {t("dns.undo")}
            </Button>
          ) : null}
        </div>
        {msg ? (
          <p role="status" className="text-xs">
            {msg}
          </p>
        ) : null}
      </Card>

      <Card className="animate-rise" style={rise(1)}>
        <CardTitle className="mb-1">
          {t("dns.chart")}
          <HelpHint text={t("boost.dns.help")} />
        </CardTitle>
        {rank === null ? (
          [0, 1, 2, 3, 4].map((k) => <Skeleton key={k} className="my-3 h-7" />)
        ) : (
          <BarList
            rows={rank.map((r) => ({
              id: r.id,
              icon:
                r.id === CURRENT_DNS ? (
                  <Router className="size-6 shrink-0 text-muted-foreground" />
                ) : (
                  <BrandIcon id={r.id} name={r.name} className="size-6" />
                ),
              name: nameOf(r),
              sub: `${r.primary}${r.loss_pct > 0 ? ` · ${t("boost.dns.loss", { loss: Math.round(r.loss_pct) })}` : ""}`,
              value: r.median_ms,
              text: ms(r) || t("boost.dns.timeout"),
              focus: r === mine,
              end:
                r === mine ? (
                  <Badge tone="accent">{t("boost.dns.current")}</Badge>
                ) : r.id === CURRENT_DNS || !elevated ? null : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!main || busy}
                    onClick={() => apply(r.id)}
                  >
                    {t("boost.dns.pick")}
                  </Button>
                ),
            }))}
          />
        )}
      </Card>
    </>
  );
}
