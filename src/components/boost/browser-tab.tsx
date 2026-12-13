import { Check, Copy, Eraser, Globe, MonitorCog, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useTweakErrorText, useTweakStates } from "@/components/boost/tweak-kit";
import { ElevateButton } from "@/components/elevate-button";
import { rise } from "@/components/shell/page-header";
import { BarList, Story } from "@/components/ui/charts";
import { ExeIcon } from "@/components/ui/exe-icon";
import { Button, Card, EmptyState, Skeleton, Switch } from "@/components/ui/primitives";
import { type Browser, backend, inTauri } from "@/lib/backend";
import { useI18n } from "@/lib/i18n";
import { goTo } from "@/lib/jobs";
import { cn, formatBytes, formatMs } from "@/lib/utils";

/** Where each browser keeps its graphics switch. Windows cannot open these: the user pastes it. */
const SETTINGS: Partial<Record<Browser["id"], string>> = {
  edge: "edge://settings/system",
  chrome: "chrome://settings/system",
  brave: "brave://settings/system",
  opera: "opera://settings/system",
  vivaldi: "vivaldi://settings/webpages",
};
/** The ones the `browser_gpu_on` tweak reaches. */
const BY_POLICY = new Set(["edge", "chrome", "brave"]);
/** An answer under this means the line is not what makes a page slow. */
const FAST_LINE_MS = 60;

/** Why pages feel slow: who draws them, what the extensions hold, and whether it is the line. */
export function BrowserTab({ elevated }: { elevated: boolean }) {
  const { t, locale } = useI18n();
  const errorText = useTweakErrorText();
  const { states, put } = useTweakStates();
  const [list, setList] = useState<Browser[] | null>(null);
  const [line, setLine] = useState<{ ms: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    const [b, p] = await Promise.all([
      backend.browserReport(),
      inTauri ? backend.pingHost("1.1.1.1", 4, 1000, 50).catch(() => null) : null,
    ]);
    setList(b ?? []);
    if (p) setLine({ ms: p.stats.avg_ms });
    setBusy(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const flip = async (id: string, on: boolean, done: string) => {
    setMsg(null);
    try {
      put(await backend.boostApply(id, on));
      setMsg(done);
    } catch (e) {
      setMsg(errorText(e));
    }
  };

  if (list === null) {
    return (
      <>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-56 w-full" />
      </>
    );
  }
  const open = list.filter((b) => b.processes > 0);
  const slow = open.find((b) => b.gpu === false);
  const drawn = open.find((b) => b.gpu === true);
  const forced = states?.browser_gpu_on?.status === "on";
  const preload = states?.edge_background_off;

  return (
    <>
      <Card className="animate-rise flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Story
            icon={<MonitorCog className="size-4.5" />}
            tone={slow ? "warning" : drawn ? "success" : "neutral"}
            note={t(slow ? "browser.slow.note" : drawn ? "browser.good.note" : "browser.none.note")}
          >
            {slow
              ? t("browser.slow", { name: slow.name })
              : drawn
                ? t("browser.good", { name: drawn.name })
                : inTauri
                  ? t("browser.none")
                  : t("common.app_only")}
          </Story>
          <Button
            variant="outline"
            className="ml-auto"
            disabled={busy || !inTauri}
            onClick={load}
            aria-label={t("dns.measure")}
            title={t("dns.measure")}
          >
            <RefreshCw className={cn("size-4", busy && "animate-spin")} />
          </Button>
        </div>

        {slow && forced ? (
          <p className="border-t border-border pt-3 text-sm">
            {t("browser.restart", { name: slow.name })}
          </p>
        ) : slow ? (
          <div className="grid gap-5 border-t border-border pt-4 lg:grid-cols-[1.4fr_1fr]">
            <ol className="space-y-3 text-[13px]">
              <Step n={1}>
                {t("browser.step.open", { name: slow.name })}
                <CopyLine text={SETTINGS[slow.id] ?? ""} />
              </Step>
              <Step n={2}>{t("browser.step.switch")}</Step>
              <Step n={3}>{t("browser.step.restart")}</Step>
            </ol>
            {BY_POLICY.has(slow.id) ? (
              <div className="flex flex-col items-start gap-2 lg:border-l lg:border-border lg:pl-5">
                <p className="text-[13px] font-semibold">{t("browser.auto")}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("browser.auto.note")}
                </p>
                {elevated ? (
                  <Button
                    variant="primary"
                    onClick={() =>
                      flip("browser_gpu_on", true, t("browser.restart", { name: slow.name }))
                    }
                  >
                    {t("browser.auto.button")}
                  </Button>
                ) : (
                  <ElevateButton route="boost" tab="browser" />
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {line ? (
          <p className="flex flex-wrap items-center gap-2.5 border-t border-border pt-3 text-xs text-muted-foreground">
            {line.ms === null ? (
              <WifiOff className="size-4 text-warning" />
            ) : (
              <Wifi className="size-4" />
            )}
            {line.ms === null
              ? t("browser.line.off")
              : t(line.ms < FAST_LINE_MS ? "browser.line.fast" : "browser.line.slow", {
                  ms: formatMs(line.ms, locale),
                })}
            {line.ms === null || line.ms >= FAST_LINE_MS ? (
              <Button size="sm" variant="ghost" onClick={() => goTo("network", "diagnosis")}>
                {t("browser.line.go")}
              </Button>
            ) : null}
          </p>
        ) : null}
        {msg ? (
          <p role="status" className="text-xs">
            {msg}
          </p>
        ) : null}
      </Card>

      {list.length === 0 && inTauri ? (
        <Card className="animate-rise">
          <EmptyState icon={<Globe className="size-5" />} title={t("browser.missing")} body="" />
        </Card>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {list.map((b, i) => (
          <Card key={b.id} className="animate-rise flex flex-col" style={rise(i + 1)}>
            <div className="mb-2 flex items-center gap-3">
              <ExeIcon path={b.path} name={b.name} className="size-8" />
              <div className="min-w-0">
                <h3 className="font-display text-[15px] font-semibold">{b.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {b.processes > 0
                    ? t("browser.memory", {
                        size: formatBytes(
                          b.pages_bytes + b.extensions_bytes + b.other_bytes,
                          locale,
                        ),
                      })
                    : t("browser.closed")}
                </p>
              </div>
            </div>
            {b.processes > 0 ? (
              <BarList
                rows={(
                  [
                    ["pages", b.pages_bytes, b.pages],
                    ["extensions", b.extensions_bytes, b.extensions],
                    ["other", b.other_bytes, 0],
                  ] as const
                )
                  .filter(([, bytes]) => bytes > 0)
                  .map(([k, bytes, n]) => ({
                    id: k,
                    name: t(`browser.mem.${k}`, { n }),
                    sub: k === "extensions" ? t("browser.mem.extensions.tip") : null,
                    value: bytes,
                    text: formatBytes(bytes, locale),
                    focus: k === "extensions",
                  }))}
              />
            ) : null}
            <div className="mt-auto space-y-2.5 border-t border-border pt-3 text-xs empty:hidden">
              {b.id === "edge" && preload && preload.status !== "unavailable" ? (
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{t("browser.preload")}</span>
                    <span className="block text-muted-foreground">{t("browser.preload.note")}</span>
                  </span>
                  <Switch
                    checked={preload.status === "off"}
                    disabled={!elevated}
                    title={elevated ? undefined : t("common.admin_required")}
                    onCheckedChange={(on) =>
                      flip("edge_background_off", !on, t("browser.restart", { name: b.name }))
                    }
                    aria-label={t("browser.preload")}
                  />
                </div>
              ) : null}
              {b.cache_bytes < 50e6 ? null : (
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">
                      {t("browser.cache", { size: formatBytes(b.cache_bytes, locale) })}
                    </span>
                    <span className="block text-muted-foreground">{t("browser.cache.note")}</span>
                  </span>
                  <Button size="sm" variant="outline" onClick={() => goTo("cleanup", "monthly")}>
                    <Eraser className="size-3.5" />
                    {t("browser.cache.go")}
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground/8 text-xs font-semibold">
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </li>
  );
}

function CopyLine({ text }: { text: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <span className="mt-1.5 flex w-fit items-center gap-1 rounded-md border border-border bg-background py-0.5 pr-0.5 pl-3">
      <code className="num text-xs select-text">{text}</code>
      <Button
        size="sm"
        variant="ghost"
        aria-label={t("claude.copy")}
        title={t("claude.copy")}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setDone(true),
            () => {},
          )
        }
      >
        {done ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      </Button>
    </span>
  );
}
