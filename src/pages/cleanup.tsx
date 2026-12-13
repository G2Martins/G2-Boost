import { ChevronRight, History, ScanSearch, SlidersHorizontal } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { DETAIL_TABS, DetailedMode, type DetailTab } from "@/components/cleanup/detailed";
import { SmartView } from "@/components/cleanup/smart-view";
import { LuliCard } from "@/components/luli-card";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Columns, Story } from "@/components/ui/charts";
import {
  Badge,
  Card,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/primitives";
import { backend, type RunRecord } from "@/lib/backend";
import { boot, takeStartTab } from "@/lib/boot";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { cn, formatBytes } from "@/lib/utils";

type Mode = "smart" | "detailed";

/**
 * Limpeza: the smart view (Analyze → three buckets → Clean) by default; the switches per
 * category stay one click away in the detailed mode. `startTab` picks a detailed tab (`system`
 * from the disk page's essentials) or `analyze` (back from Elevate: analyze right away).
 */
export function CleanupPage() {
  const { t } = useI18n();
  const [arrival] = useState(takeStartTab);
  const [mode, setMode] = useState<Mode>(() =>
    DETAIL_TABS.includes(arrival as DetailTab) ? "detailed" : "smart",
  );
  const [tab, setTab] = useState<DetailTab>(() =>
    DETAIL_TABS.includes(arrival as DetailTab) ? (arrival as DetailTab) : "daily",
  );
  const [history, setHistory] = useState<RunRecord[]>([]);
  const [elevated, setElevated] = useState(false);

  useEffect(() => {
    backend.appInfo().then((i) => i && setElevated(i.elevated));
    backend.cleanupHistory().then((h) => h && setHistory(h));
  }, []);

  const detailed = (next?: string) => {
    if (next && DETAIL_TABS.includes(next as DetailTab)) setTab(next as DetailTab);
    setMode("detailed");
  };

  return (
    <>
      <PageHeader
        title={t("cleanup.title")}
        subtitle={t(mode === "smart" ? "clean.subtitle" : "cleanup.subtitle")}
        actions={
          <fieldset className="flex gap-1.5" aria-label={t("clean.mode.label")}>
            <ModeChip pressed={mode === "smart"} onClick={() => setMode("smart")}>
              <ScanSearch className="size-3.5" />
              {t("clean.mode.smart")}
            </ModeChip>
            <ModeChip pressed={mode === "detailed"} onClick={() => setMode("detailed")}>
              <SlidersHorizontal className="size-3.5" />
              {t("clean.mode.detailed")}
            </ModeChip>
          </fieldset>
        }
        tabs={
          mode === "detailed" ? (
            <Tabs value={tab} onValueChange={(v) => setTab(v as DetailTab)}>
              <TabsList>
                <TabsTrigger value="daily">{t("cleanup.tab.daily")}</TabsTrigger>
                <TabsTrigger value="monthly">{t("cleanup.tab.monthly")}</TabsTrigger>
                <TabsTrigger value="advanced">{t("cleanup.tab.advanced")}</TabsTrigger>
                <TabsTrigger value="system">{t("volcache.tab")}</TabsTrigger>
              </TabsList>
              {DETAIL_TABS.map((d) => (
                <TabsContent key={d} value={d} />
              ))}
            </Tabs>
          ) : undefined
        }
      />
      <PageBody>
        <LuliCard
          findings={["system_disk_full"]}
          asks={[
            { label: "luli.ask.cleanup.worth", data: ["cleanup"] },
            { label: "luli.ask.cleanup.often" },
          ]}
        />
        {mode === "smart" ? (
          <SmartView
            elevated={elevated}
            autostart={arrival === "analyze"}
            onHistory={setHistory}
            onDetailed={detailed}
          />
        ) : (
          <DetailedMode
            tab={tab}
            elevated={elevated}
            autorun={!!boot.autorun}
            onHistory={setHistory}
          />
        )}

        <RunHistory history={history} />
      </PageBody>
    </>
  );
}

const freed = (r: RunRecord) => r.items.reduce((s, i) => s + i.bytes_freed, 0);

/** What the cleanups gave back so far, one column per run, and what keeps coming back. */
function RunHistory({ history }: { history: RunRecord[] }) {
  const { t, locale } = useI18n();
  if (history.length === 0) {
    return (
      <Card className="animate-rise">
        <EmptyState
          icon={<History className="size-5" />}
          title={t("cleanup.history.empty")}
          body={t("clean.history.empty")}
        />
      </Card>
    );
  }
  const byItem = new Map<string, number>();
  for (const i of history.flatMap((r) => r.items))
    byItem.set(i.id, (byItem.get(i.id) ?? 0) + i.bytes_freed);
  const [top, topBytes] = [...byItem].reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]);
  const recent = history.slice(-30);
  const best = recent.reduce((a, b) => (freed(b) > freed(a) ? b : a));
  const line = (r: RunRecord) => (
    <>
      <span className="num">{new Date(r.at * 1000).toLocaleString(locale)}</span>
      <Badge tone="neutral">{t(`cleanup.trigger.${triggerKey(r.trigger)}` as const)}</Badge>
      <span className="num ml-auto font-semibold text-foreground">
        {formatBytes(freed(r), locale)}
      </span>
    </>
  );
  return (
    <Card className="animate-rise">
      <Story
        icon={<History className="size-4.5" />}
        tone="success"
        note={
          topBytes > 0
            ? t("cleanup.history.top", {
                name: t(`cleanup.cat.${top}` as I18nKey),
                size: formatBytes(topBytes, locale),
              })
            : undefined
        }
      >
        {t(history.length === 1 ? "cleanup.history.story.one" : "cleanup.history.story", {
          size: formatBytes(
            history.reduce((s, r) => s + freed(r), 0),
            locale,
          ),
          n: history.length,
        })}
      </Story>
      {recent.length > 2 ? (
        <div className="mt-5">
          <Columns
            label={t("cleanup.history")}
            data={recent.map((r) => ({
              id: `${r.at}-${r.trigger}`,
              value: freed(r),
              focus: r === best,
              tip: <span className="flex items-center gap-3">{line(r)}</span>,
            }))}
          />
          <div className="num mt-1.5 flex justify-between text-[11px] text-muted-foreground">
            <span>{new Date((recent[0]?.at ?? 0) * 1000).toLocaleDateString(locale)}</span>
            <span>{new Date((recent.at(-1)?.at ?? 0) * 1000).toLocaleDateString(locale)}</span>
          </div>
        </div>
      ) : null}
      <details className="group mt-3">
        <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
          <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
          {t("cleanup.history.each")}
        </summary>
        <ul className="mt-1 divide-y divide-border text-xs text-muted-foreground">
          {history
            .slice(-10)
            .reverse()
            .map((r) => (
              <li key={`${r.at}-${r.trigger}`} className="flex items-center gap-3 py-2">
                {line(r)}
              </li>
            ))}
        </ul>
      </details>
    </Card>
  );
}

/** Segmented toggle (aria-pressed), like the other pages' filters. */
function ModeChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "press flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors",
        pressed
          ? "border-border-strong bg-foreground/8 text-foreground"
          : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function triggerKey(trigger: string): "manual" | "routine" | "game" | "test" {
  return trigger === "routine" || trigger === "game" || trigger === "test" ? trigger : "manual";
}
