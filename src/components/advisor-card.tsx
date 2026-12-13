import {
  AlarmClock,
  ArrowUpRight,
  ChevronRight,
  CircleArrowUp,
  Gift,
  Lightbulb,
  type LucideIcon,
  MessageSquareReply,
  RefreshCw,
  ShieldAlert,
  Sparkle,
  Thermometer,
  Undo2,
  Wrench,
} from "lucide-react";
import { useEffect, useState } from "react";
import { LuliMark, useAskLuli } from "@/components/luli-card";
import { Badge, Button, Card, CardTitle } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { FIX_AT, REASONS } from "@/data/findings";
import { type Finding, type FindingKind, type FindingSeverity, inTauri } from "@/lib/backend";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { goTo } from "@/lib/jobs";
import { useLuli } from "@/lib/luli";
import { cn } from "@/lib/utils";
import { ptBR } from "@/locales/pt-BR";

const KIND_ICON: Record<FindingKind, LucideIcon> = {
  free_fix: Gift,
  upgrade: CircleArrowUp,
  temperature: Thermometer,
  security: ShieldAlert,
  maintenance: Wrench,
};
const TILE: Record<FindingSeverity, string> = {
  info: "bg-foreground/6 text-muted-foreground",
  warn: "bg-warning/12 text-warning",
  critical: "bg-destructive/12 text-destructive",
};
const LATER_DAYS = 30;
const keyOf = (f: Finding) => `${f.id}|${f.subject ?? ""}`;

/** Luli's local findings (rules, no AI call), each with the way to solve it and room to answer. */
export function AdvisorCard({ style }: { style?: React.CSSProperties }) {
  const { t } = useI18n();
  const { report, loadReport } = useLuli();
  const askLuli = useAskLuli();
  const [busy, setBusy] = useState(false);
  const [replying, setReplying] = useState<string | null>(null);
  const load = async (force: boolean) => {
    setBusy(true);
    await loadReport(force);
    setBusy(false);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once on mount (cached in the Luli session)
  useEffect(() => {
    void load(false);
  }, []);

  const g = report?.gaming;
  const open = (report?.findings ?? []).filter((f) => !f.user_answer);
  const answered = (report?.findings ?? []).filter((f) => f.user_answer);
  return (
    <Card className="animate-rise" style={style}>
      <CardTitle
        help={t("advisor.hint")}
        right={
          <span className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy || !inTauri}
              onClick={() => load(true)}
              aria-label={t("mypc.refresh")}
            >
              <RefreshCw className={cn("size-4", busy && "animate-spin")} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => askLuli({ label: "ai.quick.analyze" })}
            >
              <Sparkle className="size-4" />
              {t("advisor.ask_ai")}
            </Button>
          </span>
        }
      >
        <LuliMark className="size-6" />
        {t("advisor.title")}
      </CardTitle>
      {g?.tier ? (
        <p className="mb-3 text-sm">
          <span className="font-display font-semibold">{t(`advisor.tier.${g.tier}` as const)}</span>
          <span className="text-muted-foreground">
            {" · "}
            {t("advisor.target", { target: g.target ?? "—" })}
            {g.likely_bottleneck
              ? ` · ${t(`advisor.bottleneck.${g.likely_bottleneck}` as const)}`
              : ""}
          </span>
        </p>
      ) : null}
      {report && open.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t(answered.length > 0 ? "answer.all_done" : "advisor.none")}
        </p>
      ) : null}
      <ul className="divide-y divide-border">
        {open.map((f) => (
          <OpenRow
            key={keyOf(f)}
            f={f}
            replying={replying === keyOf(f)}
            onReply={(on) => setReplying(on ? keyOf(f) : null)}
          />
        ))}
      </ul>
      {answered.length > 0 ? (
        <details className="group mt-3 border-t border-border pt-3">
          <summary className="press flex w-fit cursor-pointer list-none items-center gap-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
            {t(answered.length === 1 ? "answer.done.one" : "answer.done", { n: answered.length })}
          </summary>
          <ul className="mt-2 space-y-3">
            {answered.map((f) => (
              <AnsweredRow key={keyOf(f)} f={f} />
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}

function OpenRow({
  f,
  replying,
  onReply,
}: {
  f: Finding;
  replying: boolean;
  onReply: (on: boolean) => void;
}) {
  const { t } = useI18n();
  const Icon = KIND_ICON[f.kind];
  const fix = FIX_AT[f.id];
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <span
          aria-hidden
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            TILE[f.severity],
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-56 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {t(`advisor.${f.id}.title` as I18nKey, f.params)}
            <Badge tone="neutral">{t(`advisor.kind.${f.kind}` as const)}</Badge>
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {t(`advisor.${f.id}.body` as I18nKey, f.params)}
          </p>
        </div>
        <span className="flex shrink-0 gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={replying}
            onClick={() => onReply(!replying)}
          >
            <MessageSquareReply className="size-3.5" />
            {t("answer.open")}
          </Button>
          {fix ? (
            <Button variant="outline" size="sm" onClick={() => goTo(fix.route, fix.tab)}>
              {t("answer.go")}
              <ArrowUpRight className="size-3.5" />
            </Button>
          ) : null}
        </span>
      </div>
      {replying ? <ReplyBox f={f} onDone={() => onReply(false)} /> : null}
    </li>
  );
}

function ReplyBox({ f, onDone }: { f: Finding; onDone: () => void }) {
  const { t } = useI18n();
  const { answerFinding } = useLuli();
  const [note, setNote] = useState("");
  const send = async (reply: "keep" | "later", reason = "") => {
    try {
      await answerFinding(f, { reply, reason, note: note.trim() });
      onDone();
      if (reply === "keep") toast(t("answer.toast"), { tone: "success" });
    } catch {
      toast(t("answer.error"), { tone: "warning" });
    }
  };
  return (
    <form
      className="unfold mt-3 rounded-md border border-border bg-foreground/3 p-3 sm:ml-11"
      onSubmit={(e) => {
        e.preventDefault();
        if (note.trim()) void send("keep");
      }}
    >
      <p className="text-xs font-semibold">{t("answer.lead")}</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{t("answer.lead.hint")}</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {(REASONS[f.id] ?? []).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => void send("keep", r)}
            className="press rounded-full border border-border-strong px-3 py-1.5 text-xs transition-colors hover:border-primary/60 hover:bg-primary/8"
          >
            {t(`answer.r.${r}` as I18nKey)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void send("keep")}
          className="press rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {t("answer.keep")}
        </button>
        <button
          type="button"
          onClick={() => void send("later")}
          className="press inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <AlarmClock className="size-3.5" />
          {t("answer.later")}
        </button>
      </div>
      <div className="mt-2.5 flex gap-2">
        <input
          type="text"
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("answer.note")}
          aria-label={t("answer.note")}
          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-3 text-xs outline-none focus:border-ring"
        />
        <Button type="submit" size="sm" variant="outline" disabled={!note.trim()}>
          {t("answer.save")}
        </Button>
      </div>
    </form>
  );
}

function AnsweredRow({ f }: { f: Finding }) {
  const { t, locale } = useI18n();
  const { answerFinding } = useLuli();
  const a = f.user_answer;
  if (!a) return null;
  const known = (k: string): k is I18nKey => k in ptBR;
  const reason = `answer.r.${a.reason}`;
  const tip = `${reason}.tip`;
  const said = a.note || (known(reason) ? t(reason) : "");
  const back = new Date((a.at + LATER_DAYS * 86_400) * 1000);
  return (
    <li className="flex items-start gap-3 text-xs">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground/85">
          {t(`advisor.${f.id}.title` as I18nKey, f.params)}
        </p>
        <p className="mt-0.5 text-muted-foreground">
          {a.reply === "later"
            ? t("answer.later.state", {
                date: back.toLocaleDateString(locale === "en" ? "en-US" : "pt-BR"),
              })
            : said || t("answer.keep")}
        </p>
        {known(tip) ? (
          <p className="mt-1.5 flex gap-2 rounded-md bg-primary/6 px-2.5 py-2 leading-relaxed">
            <Lightbulb className="mt-px size-3.5 shrink-0 text-primary" />
            {t(tip, f.params)}
          </p>
        ) : null}
      </div>
      <Button variant="ghost" size="sm" onClick={() => void answerFinding(f, null)}>
        <Undo2 className="size-3.5" />
        {t("answer.reopen")}
      </Button>
    </li>
  );
}
