import { Gauge } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { ElevateButton, useErrorText } from "@/components/elevate-button";
import { rise } from "@/components/shell/page-header";
import { Button, Card, CardTitle } from "@/components/ui/primitives";
import { backend, inTauri, type WinSat } from "@/lib/backend";
import { useI18n } from "@/lib/i18n";
import { SCORES, weakest } from "@/lib/mypc";

const STATE = ["unknown", "valid", "incoherent", "never", "invalid"] as const;

/** The scale Windows uses: 1.0 to 9.9. */
const onScale = (v: number) => Math.min(1, Math.max(0, (v - 1) / 8.9));

/**
 * Windows' own scores. The lowest one is the whole PC's score, so a line crosses the chart at its
 * height: what stands above the line is strength the weakest part does not let through.
 */
export function ScoreCard({
  sat,
  elevated,
  index,
}: {
  sat: WinSat | null;
  elevated: boolean;
  index: number;
}) {
  const { t, locale } = useI18n();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const score = (v: number) =>
    v.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const weak = weakest(sat);
  const base = sat?.base ?? null;

  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await backend.winsatStart();
      setMsg(t("mypc.winsat.started"));
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="animate-rise flex flex-col" style={rise(index)}>
      <CardTitle help={t("mypc.winsat.hint")}>
        <Gauge className="size-4 shrink-0" />
        {t("mypc.winsat")}
      </CardTitle>
      <div className="flex items-center gap-4">
        <p className="shrink-0">
          <span className="block font-display text-[44px] leading-none font-semibold tabular-nums">
            {base === null ? "—" : score(base)}
          </span>
          <span className="text-[11px] text-muted-foreground">{t("mypc.winsat.base")}</span>
        </p>
        <div className="min-w-0">
          {weak ? (
            <p className="font-display text-[15px] leading-snug font-semibold">
              {t("mypc.winsat.weak", { part: t(`mypc.winsat.${weak}` as const) })}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            {t(`mypc.winsat.state.${STATE[sat?.state ?? 0] ?? "unknown"}` as const)}
            {sat?.taken ? ` · ${t("mypc.winsat.taken", { when: sat.taken })}` : ""}
          </p>
        </div>
      </div>
      <dl
        className="scores"
        style={base === null ? undefined : ({ "--base": onScale(base) } as CSSProperties)}
        data-empty={base === null || undefined}
      >
        {SCORES.map((id) => {
          const v = sat?.[id] ?? null;
          return (
            <div key={id} data-weak={id === weak || undefined}>
              <dd>
                <span
                  className="col"
                  style={{ "--v": v === null ? 1 : onScale(v) } as CSSProperties}
                >
                  <span className="cap">{v === null ? "" : score(v)}</span>
                </span>
              </dd>
              <dt>{t(`mypc.winsat.${id}` as const)}</dt>
            </div>
          );
        })}
      </dl>
      <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
        {elevated ? (
          <Button variant="outline" size="sm" disabled={busy || !inTauri} onClick={run}>
            {busy ? t("mypc.winsat.running") : t("mypc.winsat.run")}
          </Button>
        ) : (
          <>
            <span className="text-xs text-muted-foreground">{t("mypc.winsat.run")}</span>
            <ElevateButton route="dashboard" tab="mypc" />
          </>
        )}
        {msg ? <p className="animate-rise text-xs text-foreground/90">{msg}</p> : null}
      </div>
    </Card>
  );
}
