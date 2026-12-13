import { CircuitBoard, FileSpreadsheet, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { LivePanels } from "@/components/hw/panels";
import { SensorTable } from "@/components/hw/sensor-table";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button, Card, EmptyState } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { backend, type HwSnapshot, inTauri } from "@/lib/backend";
import { csvRows, HwLive, type Labelled, type Scope } from "@/lib/hw";
import { type I18nKey, useI18n } from "@/lib/i18n";

/** "Monitor de hardware": the machine right now on top, every sensor below. */
export function HwMonitorPage() {
  const { t, locale } = useI18n();
  const [live] = useState(() => new HwLive());
  // Only "is there a sample yet": the page itself does not render every second.
  const ready = useSyncExternalStore(live.subscribe, () => live.snap !== null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    let off: (() => void) | null = null;
    let running = false;
    // A window hidden in the tray keeps this page mounted: sample only while it can be seen.
    const sync = () => {
      const visible = document.visibilityState !== "hidden";
      if (visible && !running) backend.hwStart();
      else if (!visible && running) backend.hwStop();
      running = visible;
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    backend
      .on<HwSnapshot>("hw:tick", (s) => {
        if (alive) live.push(s);
      })
      .then((u) => {
        if (alive) off = u;
        else u();
      });
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", sync);
      off?.();
      if (running) backend.hwStop();
    };
  }, [live]);

  const label = useCallback(
    (scope: Scope, x: Labelled) =>
      x.key ? t(`hw.${scope}.${x.key}` as I18nKey, { n: x.n ?? 0 }) : x.label,
    [t],
  );
  const exportCsv = async () => {
    if (!live.snap) return;
    setSaving(true);
    try {
      const path = await backend.hwExportCsv({
        locale,
        header: [
          t("hw.csv.device"),
          t("hw.csv.group"),
          t("hw.col.sensor"),
          t("hw.col.value"),
          t("hw.col.min"),
          t("hw.col.max"),
          t("hw.csv.unit"),
        ],
        rows: csvRows(live.snap, live.stats, label),
      });
      toast(t("hw.csv.saved", { name: path.split("\\").pop() ?? path }), { tone: "success" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast(
        msg === "too_many_rows"
          ? t("hw.csv.error.too_many_rows")
          : t("hw.csv.error", { error: msg }),
        { tone: "danger" },
      );
    } finally {
      setSaving(false);
    }
  };

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={!ready}
        title={t("hw.reset.hint")}
        onClick={() => live.reset()}
      >
        <RotateCcw className="size-4" />
        {t("hw.reset")}
      </Button>
      <Button size="sm" variant="primary" disabled={!ready || saving} onClick={exportCsv}>
        <FileSpreadsheet className="size-4" />
        {t("hw.csv")}
      </Button>
    </div>
  );

  return (
    <PageHeader
      title={t("nav.hwmonitor")}
      subtitle={t("hw.subtitle")}
      tabs={
        <PageBody className="px-0 pb-0">
          {inTauri ? (
            <>
              <LivePanels live={live} actions={actions} />
              <SensorTable live={live} label={label} />
            </>
          ) : (
            <Card className="animate-rise">
              <EmptyState icon={<CircuitBoard className="size-5" />} title={t("common.app_only")} />
            </Card>
          )}
        </PageBody>
      }
    />
  );
}
