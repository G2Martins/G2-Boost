import { openUrl } from "@tauri-apps/plugin-opener";
import {
  BookOpen,
  Check,
  ChevronDown,
  CircleDollarSign,
  ExternalLink as ExternalIcon,
  Gift,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { rise } from "@/components/shell/page-header";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Badge, Button, Card, HelpHint, selectClass } from "@/components/ui/primitives";
import {
  type CheckState,
  claudeWorkspace,
  DEFAULT_MODELS,
  keyProblem,
  PROVIDER_WEB,
  PROVIDERS,
  type Provider,
  setClaudeWorkspace,
  validModel,
  validWorkspace,
} from "@/lib/ai";
import { inTauri } from "@/lib/backend";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { useLuli } from "@/lib/luli";
import { cn } from "@/lib/utils";

const CLAUDE_KEYS = "https://platform.claude.com/keys/api-keys";
const CLAUDE_WORKSPACES = "https://platform.claude.com/settings/workspaces";

/**
 * The walkthrough of each provider: one entry per step (texts in `conn.prov.steps.<p>.<n>`), with
 * the page it happens on. `key` marks the step people get wrong.
 */
const STEPS: Record<Provider, { url?: string; key?: boolean }[]> = {
  anthropic: [
    { url: CLAUDE_KEYS },
    {},
    { key: true },
    { url: "https://platform.claude.com/settings/billing" },
    {},
  ],
  openai: [
    { url: "https://platform.openai.com/api-keys" },
    {},
    { url: "https://platform.openai.com/settings/organization/billing/overview" },
    {},
  ],
  gemini: [{ url: "https://aistudio.google.com/apikey" }, {}, {}],
  nvidia: [{ url: "https://build.nvidia.com/settings/api-keys" }, {}, {}],
};
const FREE: Record<Provider, boolean> = {
  anthropic: false,
  openai: false,
  gemini: true,
  nvidia: true,
};

type Shown = CheckState | "none" | "unchecked";

const LED: Record<Shown, string> = {
  none: "bg-muted-foreground/40",
  unchecked: "bg-muted-foreground/70",
  testing: "bg-foreground/70 motion-safe:animate-pulse",
  ok: "bg-success shadow-[0_0_8px_hsl(var(--success)/0.7)]",
  unverified: "bg-success/70",
  invalid: "bg-destructive shadow-[0_0_8px_hsl(var(--destructive)/0.6)]",
  workspace: "bg-warning shadow-[0_0_8px_hsl(var(--warning)/0.5)]",
  quota: "bg-warning",
  offline: "bg-warning/80",
  error: "bg-destructive",
};

const TEXT: Record<Shown, string> = {
  none: "text-muted-foreground",
  unchecked: "text-muted-foreground",
  testing: "text-foreground",
  ok: "text-success",
  unverified: "text-success",
  invalid: "text-destructive",
  workspace: "text-warning",
  quota: "text-warning",
  offline: "text-warning",
  error: "text-destructive",
};

const inputClass =
  "h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 font-mono text-xs outline-none focus:border-ring";

/** Conexões › Provedores: one port per AI provider (logo, live status, walkthrough, key, model). */
export function ProvidersTab() {
  const { t } = useI18n();
  return (
    <>
      <p className="flex max-w-3xl items-center gap-2 text-xs text-muted-foreground">
        <Lock className="size-3.5 shrink-0" />
        {t("conn.prov.intro")}
      </p>
      <div className="grid items-start gap-4 md:grid-cols-2">
        {PROVIDERS.map((p, i) => (
          <ProviderCard key={p} p={p} i={i} />
        ))}
      </div>
    </>
  );
}

function ProviderCard({ p, i }: { p: Provider; i: number }) {
  const { t, locale } = useI18n();
  const luli = useLuli();
  const name = t(`ai.provider.${p}` as const);
  const has = !!luli.keys[p];
  const check = luli.checks[p];
  const shown: Shown = !has ? "none" : (check?.state ?? "unchecked");
  const active = luli.provider === p;
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const test = () => {
    setMsg(null);
    void luli.testKey(p);
  };
  const save = async () => {
    const problem = keyProblem(p, draft.trim());
    if (problem) return setMsg(t(`conn.prov.key_${problem}` as const, { provider: name }));
    const err = await luli.saveKey(p, draft);
    setMsg(err);
    if (!err) {
      setDraft("");
      void luli.testKey(p); // a new key is checked at once
    }
  };

  const when = check?.at
    ? new Date(check.at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" })
    : null;
  const settled = shown !== "none" && shown !== "testing" && shown !== "unchecked";

  return (
    <Card
      className={cn(
        "animate-rise flex flex-col gap-4",
        active && "shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.45)]",
      )}
      style={rise(i)}
      data-provider={p}
    >
      <header className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-background/70">
          <BrandIcon id={p} name={name} className="size-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[15px] font-semibold tracking-wide">{name}</h3>
          <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              {FREE[p] ? <Gift className="size-3.5" /> : <CircleDollarSign className="size-3.5" />}
              {t(FREE[p] ? "conn.prov.cost.free" : "conn.prov.cost.paid")}
              <HelpHint text={t(`conn.prov.get.${p}` as const)} />
            </span>
            {PROVIDER_WEB[p] ? (
              <span className="inline-flex items-center gap-1">
                <Globe className="size-3.5" />
                {t("conn.prov.web.yes")}
              </span>
            ) : null}
          </p>
        </div>
        {active ? (
          <Badge tone="accent">{t("conn.prov.active")}</Badge>
        ) : has ? (
          <Button size="sm" variant="outline" onClick={() => luli.switchProvider(p)}>
            {t("conn.prov.use")}
          </Button>
        ) : null}
      </header>

      {/* status: what the last check (or question) said, and when */}
      <div aria-live="polite">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cn("size-2 shrink-0 rounded-full transition-colors", LED[shown])}
            aria-hidden
          />
          <span className={cn("text-[13px] font-semibold", TEXT[shown])}>
            {shown === "error"
              ? t("conn.prov.state.error", { status: String(check?.status ?? "?") })
              : t(`conn.prov.state.${shown}` as const)}
          </span>
          {when && settled ? (
            <span className="num ml-auto text-[11px] text-muted-foreground">{when}</span>
          ) : null}
        </p>
        {settled && shown !== "ok" && shown !== "workspace" ? (
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {t(`conn.prov.state.${shown}.hint` as const)}
            {check?.detail ? (
              <span className="mt-1 block border-l-2 border-border-strong pl-2 font-mono text-[10.5px]">
                {check.detail}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>

      {shown === "workspace" ? <WorkspaceFix onSaved={test} /> : null}

      <Guide p={p} open={!has} />

      <div>
        <p className="flex min-h-8 items-center gap-2 text-xs">
          {has ? (
            <Lock className="size-3.5 text-success" />
          ) : (
            <KeyRound className="size-3.5 text-muted-foreground" />
          )}
          <span className={has ? "text-success" : "text-muted-foreground"}>
            {has ? t("ai.key.stored") : t("ai.key.none")}
          </span>
          {has ? (
            <span className="ml-auto flex gap-1">
              <Button
                size="sm"
                variant="outline"
                disabled={shown === "testing" || !inTauri}
                onClick={test}
              >
                <RefreshCw
                  className={cn("size-3.5", shown === "testing" && "motion-safe:animate-spin")}
                />
                {t("conn.prov.test")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("ai.key.delete")}
                title={t("ai.key.delete")}
                onClick={() => void luli.deleteKey(p)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </span>
          ) : null}
        </p>
        <form
          className="mt-1.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void save();
          }}
        >
          <input
            type="password"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setMsg(null);
            }}
            placeholder={t(has ? "conn.prov.paste_new" : "conn.prov.paste")}
            aria-label={t("conn.prov.key_label", { provider: name })}
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />
          <Button
            type="submit"
            size="sm"
            variant={has ? "outline" : "primary"}
            className="h-9"
            disabled={!draft.trim() || !inTauri}
          >
            {has ? t("conn.prov.replace") : t("ai.key.save")}
          </Button>
        </form>
        {msg ? (
          <p role="alert" className="mt-2 text-[11px] text-destructive">
            {msg}
          </p>
        ) : null}
        {p === "anthropic" && has && shown !== "workspace" && claudeWorkspace() ? (
          <p className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
            {t("conn.prov.ws.using")}
            <span className="num truncate text-foreground/80">{claudeWorkspace()}</span>
            <button
              type="button"
              className="press ml-auto shrink-0 text-primary hover:underline"
              onClick={() => {
                setClaudeWorkspace("");
                test();
              }}
            >
              {t("conn.prov.ws.forget")}
            </button>
          </p>
        ) : null}
      </div>

      {has ? <ModelPicker p={p} listed={check?.models ?? []} /> : null}
    </Card>
  );
}

/** A button that opens a provider page in the system browser, showing which site it is. */
function PageButton({ url, label }: { url: string; label: string }) {
  return (
    <Button
      size="sm"
      variant="outline"
      title={url}
      onClick={() => {
        if (inTauri) void openUrl(url);
      }}
    >
      <ExternalIcon className="size-3.5" />
      {label}
      <span className="num text-[10px] font-normal text-muted-foreground">
        {new URL(url).hostname}
      </span>
    </Button>
  );
}

/** How to get a key, step by step. Open while there is none, one click away afterwards. */
function Guide({ p, open }: { p: Provider; open: boolean }) {
  const { t } = useI18n();
  return (
    <details open={open} className="group rounded-md border border-border bg-background/40">
      <summary className="press flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-xs font-semibold [&::-webkit-details-marker]:hidden">
        <BookOpen className="size-3.5 text-primary" />
        {t("conn.prov.guide")}
        <ChevronDown className="ml-auto size-3.5 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      {/* One hairline down the numbers: the order is the point. */}
      <ol className="relative px-3 pb-3 before:absolute before:top-2 before:bottom-8 before:left-[23px] before:w-px before:bg-border-strong">
        {STEPS[p].map((s, n) => {
          const k = `conn.prov.steps.${p}.${n + 1}`;
          return (
            <li key={k} className="relative flex gap-3 py-1.5">
              <span
                className={cn(
                  "num z-10 grid size-[23px] shrink-0 place-items-center rounded-full border text-[11px]",
                  s.key
                    ? "border-warning/60 bg-surface text-warning"
                    : "border-border-strong bg-surface text-muted-foreground",
                )}
              >
                {n + 1}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[12.5px] font-semibold">{t(k as I18nKey)}</p>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {t(`${k}.d` as I18nKey)}
                </p>
                {s.url ? (
                  <div className="mt-1.5">
                    <PageButton url={s.url} label={t("conn.prov.open_page")} />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

/** The key covers the whole organization: make a one-workspace key, or say which workspace to use. */
function WorkspaceFix({ onSaved }: { onSaved: () => void }) {
  const { t } = useI18n();
  const [id, setId] = useState(claudeWorkspace());
  const bad = id.trim() !== "" && !validWorkspace(id.trim());
  return (
    <div className="rounded-md border border-warning/35 bg-warning/5 p-3">
      <p className="text-xs leading-relaxed">{t("conn.prov.ws.why")}</p>
      <div className="mt-3 grid gap-3">
        <Way
          title={t("conn.prov.ws.new")}
          badge={t("conn.prov.ws.recommended")}
          body={t("conn.prov.ws.new.d")}
        >
          <PageButton url={CLAUDE_KEYS} label={t("conn.prov.open_page")} />
        </Way>
        <Way title={t("conn.prov.ws.keep")} body={t("conn.prov.ws.keep.d")}>
          <PageButton url={CLAUDE_WORKSPACES} label={t("conn.prov.open_page")} />
          <form
            className="flex w-full gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!validWorkspace(id.trim())) return;
              setClaudeWorkspace(id.trim());
              onSaved();
            }}
          >
            <input
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="wrkspc_…"
              aria-label={t("conn.prov.ws.label")}
              aria-invalid={bad}
              spellCheck={false}
              className={cn(inputClass, bad && "border-destructive/60")}
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="h-9"
              disabled={!validWorkspace(id.trim())}
            >
              <Check className="size-3.5" />
              {t("conn.prov.ws.use")}
            </Button>
          </form>
          {bad ? <p className="text-[11px] text-destructive">{t("conn.prov.ws.invalid")}</p> : null}
        </Way>
      </div>
    </div>
  );
}

function Way({
  title,
  badge,
  body,
  children,
}: {
  title: string;
  badge?: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-md border border-border bg-background/60 p-3">
      <h4 className="flex items-center gap-2 text-[12.5px] font-semibold">
        {title}
        {badge ? <Badge tone="success">{badge}</Badge> : null}
      </h4>
      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{body}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">{children}</div>
    </section>
  );
}

/** The listed chat models when a test listed them; free text (validated) otherwise or on demand. */
function ModelPicker({ p, listed }: { p: Provider; listed: string[] }) {
  const { t } = useI18n();
  const luli = useLuli();
  const current = luli.models[p];
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState(current);
  useEffect(() => setDraft(current), [current]);
  const valid = validModel(p, draft.trim());
  const id = `model-${p}`;
  const options = listed.includes(current) ? listed : [current, ...listed];
  return (
    <div>
      <label
        className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
        htmlFor={id}
      >
        {t("ai.model")}
      </label>
      {listed.length > 0 && !custom ? (
        <select
          id={id}
          className={cn(selectClass, "mt-1 w-full font-mono text-xs")}
          value={current}
          onChange={(e) => {
            if (e.target.value === "") setCustom(true);
            else luli.setModel(p, e.target.value);
          }}
        >
          {options.map((m) => (
            <option key={m} value={m}>
              {m === DEFAULT_MODELS[p] ? `${m} · ${t("conn.prov.default")}` : m}
            </option>
          ))}
          <option value="">{t("conn.prov.custom")}</option>
        </select>
      ) : (
        <div className="mt-1 flex gap-2">
          <input
            id={id}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = e.target.value.trim();
              if (validModel(p, v)) luli.setModel(p, v);
            }}
            spellCheck={false}
            maxLength={80}
            aria-invalid={!valid}
            className={cn(
              "h-9 min-w-0 flex-1 rounded-md border bg-background px-3 font-mono text-xs outline-none focus:border-ring",
              valid ? "border-border" : "border-destructive/60",
            )}
          />
          {listed.length > 0 ? (
            <Button size="sm" variant="ghost" className="h-9" onClick={() => setCustom(false)}>
              {t("conn.prov.list")}
            </Button>
          ) : null}
        </div>
      )}
      <p className={cn("mt-1 text-[11px]", valid ? "text-muted-foreground" : "text-destructive")}>
        {!valid
          ? t("conn.prov.model_invalid")
          : listed.length > 0
            ? t("conn.prov.models_listed", { count: String(listed.length) })
            : t("conn.prov.models_hint")}
      </p>
    </div>
  );
}
