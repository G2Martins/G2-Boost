import { CornerDownLeft, type LucideIcon, Search, Sparkle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NAV, type Route } from "@/components/shell/app-shell";
import { tweakById } from "@/data/catalogs";
import { DESTINATIONS, destLabel, destWords, pageHint } from "@/data/destinations";
import { aboutKey, byMatch, FEATURES, isTab, type Match, match, TABS } from "@/data/features";
import { type I18nKey, useI18n } from "@/lib/i18n";
import { goTo } from "@/lib/jobs";
import { useLuli } from "@/lib/luli";
import { navigate } from "@/lib/nav";
import { spotlight } from "@/lib/spotlight";
import { cn } from "@/lib/utils";

const OPEN = "g2boost:finder";
/** Put the cursor in the search from anywhere (the dashboard's button). */
export const openFinder = () => window.dispatchEvent(new Event(OPEN));

/** More than this is a word too common to choose from: the person types another one. */
const MAX_ROWS = 40;

type Row = {
  key: string;
  icon: LucideIcon;
  label: string;
  /** Where it is, as the person would walk there: "PC Boost › Energia". */
  path: string;
  /** Everything else it can be found by. */
  words: string;
  route: Route;
  tab?: string;
  /** Ring this name on the screen that opens. */
  show?: string;
  goal?: boolean;
  /** Tasks first, then screens and tabs, then what is inside them. */
  tier: number;
};

function index(t: (k: I18nKey) => string): Row[] {
  // Read here, never at module load: app-shell imports this file, so NAV may not exist yet.
  const pages = NAV.flatMap((g) => g.items);
  const page = (r: Route) => pages.find((p) => p.route === r);
  const path = (r: Route, inside?: I18nKey) =>
    [page(r)?.label, inside]
      .filter((k) => k !== undefined)
      .map(t)
      .join(" › ");
  return [
    ...DESTINATIONS.map((d) => ({
      key: `task:${d.id}`,
      icon: d.icon,
      label: t(destLabel(d.id)),
      path: path(d.route, d.tab ? TABS[d.route]?.[d.tab] : undefined),
      words: t(destWords(d.id)),
      route: d.route,
      tab: d.tab,
      goal: d.goal,
      tier: 0,
    })),
    ...pages.map((p) => ({
      key: `page:${p.route}`,
      icon: p.icon,
      label: t(p.label),
      path: t(pageHint(p.route)),
      words: "",
      route: p.route,
      tier: 1,
    })),
    ...FEATURES.map((f) => {
      const about = aboutKey(f.name);
      const tab = f.tab ? TABS[f.route]?.[f.tab] : undefined;
      const id = f.name.split(".").slice(2).join(" ");
      return {
        key: `${f.route}:${f.name}`,
        icon: tweakById(f.name.replace("boost.tweak.", ""))?.icon ?? page(f.route)?.icon ?? Search,
        label: t(f.name),
        path: path(f.route, f.behind ?? (isTab(f) ? undefined : tab)),
        words: `${about ? t(about) : ""} ${id}`,
        route: f.route,
        tab: f.tab,
        show: isTab(f) || f.behind ? undefined : t(f.name),
        tier: isTab(f) ? 1 : 2,
      };
    }),
  ];
}

/** Before typing: the dashboard's goals. Then whatever matches the most words, best first. */
export function search(rows: Row[], query: string): Row[] {
  if (!query.trim()) return rows.filter((r) => r.goal);
  const found = rows
    .map((r) => ({ ...r, m: match(query, r.label, `${r.words} ${r.path}`) as Match }))
    .sort(byMatch);
  const best = found[0]?.m.hit ?? 0;
  if (best === 0) return [];
  const top = found.filter((r) => r.m.hit === best);
  // A task and the tab it opens are one answer.
  const seen = new Set<string>();
  return top
    .filter((r) => {
      if (r.tier > 1 || !r.tab) return true;
      const at = `${r.route}/${r.tab}`;
      return !seen.has(at) && !!seen.add(at);
    })
    .slice(0, MAX_ROWS);
}

/** The search bar: any feature of the app, by its name or in the person's own words (Ctrl+K). */
export function Finder() {
  const { t } = useI18n();
  const luli = useLuli();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const all = useMemo(() => index(t), [t]);
  const rows = useMemo(() => (open ? search(all, query) : []), [open, all, query]);

  useEffect(() => {
    const show = () => {
      input.current?.focus();
      input.current?.select();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      // A dialog is asking something: it goes first.
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      show();
    };
    window.addEventListener(OPEN, show);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener(OPEN, show);
      window.removeEventListener("keydown", key);
    };
  }, []);

  const close = () => {
    setOpen(false);
    setQuery("");
    setAt(0);
    input.current?.blur();
  };
  const go = (r: Row | undefined) => {
    if (!r) return;
    close();
    goTo(r.route, r.tab);
    if (r.show) spotlight(r.show);
  };
  const ask = () => {
    const q = query.trim();
    close();
    void luli.ask(q);
    navigate("ai");
  };

  return (
    <search className="relative w-full min-w-0 max-w-md max-lg:mr-auto">
      <Search
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 transition-colors",
          open ? "text-primary" : "text-muted-foreground",
        )}
      />
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls="finder-list"
        aria-activedescendant={open && rows[at] ? `finder-${at}` : undefined}
        aria-label={t("find.open")}
        autoComplete="off"
        spellCheck={false}
        value={query}
        maxLength={120}
        placeholder={t("find.placeholder")}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (!e.repeat) go(rows[at]);
          } else if (e.key === "Escape") {
            e.preventDefault();
            close();
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const n = rows.length;
            if (n) setAt((v) => (v + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
          }
        }}
        className="h-8 w-full rounded-md border border-border-strong bg-background/70 pr-14 pl-8 text-xs outline-none transition-colors placeholder:text-muted-foreground hover:bg-background focus:border-ring focus:bg-background"
      />
      <kbd
        aria-hidden
        className="num pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border px-1.5 py-px text-[10px] text-muted-foreground"
      >
        {open ? "Esc" : "Ctrl K"}
      </kbd>

      {open ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: keeps the cursor in the field while the mouse picks a row
        <div
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          className="pop-in absolute top-full left-0 mt-1.5 w-[min(34rem,calc(100vw-5.5rem))] rounded-card lg:left-1/2 lg:[transform:translateX(-50%)] border border-border-strong bg-surface p-1.5 shadow-2xl"
        >
          <div
            id="finder-list"
            role="listbox"
            aria-label={t("find.open")}
            className="max-h-[60vh] overflow-y-auto"
          >
            {rows.map((r, i) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard stays in the field above (arrows and Enter)
              <div
                key={r.key}
                id={`finder-${i}`}
                role="option"
                tabIndex={-1}
                aria-selected={i === at}
                onClick={() => go(r)}
                onPointerMove={() => setAt(i)}
                ref={(el) => {
                  if (i === at) el?.scrollIntoView({ block: "nearest" });
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5",
                  i === at && "bg-foreground/7",
                )}
              >
                <r.icon
                  className={cn(
                    "size-4.5 shrink-0",
                    i === at ? "text-primary" : "text-muted-foreground",
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{r.label}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{r.path}</span>
                </span>
                {i === at ? (
                  <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
                ) : null}
              </div>
            ))}
          </div>
          {rows.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("find.empty")}</p>
          ) : null}
          {query.trim() ? (
            <button
              type="button"
              tabIndex={-1}
              disabled={luli.busy}
              onClick={ask}
              className="mt-1 flex w-full items-center gap-3 rounded-md border-t border-border px-2.5 py-2 text-left text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
            >
              <Sparkle className="size-4.5 shrink-0" />
              {t("find.ask")}
            </button>
          ) : null}
        </div>
      ) : null}
    </search>
  );
}
