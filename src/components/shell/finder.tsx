import { CornerDownLeft, Search, Sparkle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NAV } from "@/components/shell/app-shell";
import { Button, Modal } from "@/components/ui/primitives";
import { DESTINATIONS, destLabel, destWords, pageHint, score } from "@/data/destinations";
import { useI18n } from "@/lib/i18n";
import { goTo } from "@/lib/jobs";
import { useLuli } from "@/lib/luli";
import { navigate } from "@/lib/nav";
import { cn } from "@/lib/utils";

const OPEN = "g2boost:finder";
/** Open the search from anywhere (the dashboard's last tile). */
export const openFinder = () => window.dispatchEvent(new Event(OPEN));

/** "What do you want to do?": search in the person's own words, from any screen (Ctrl+K). */
export function Finder() {
  const { t } = useI18n();
  const luli = useLuli();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const show = () => {
      setQuery("");
      setAt(0);
      setOpen(true);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      // Another dialog is asking something: it goes first.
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
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // Before typing: the same goals as the dashboard. Then only the best matches, tasks first.
  const asked = query.trim() !== "";
  const found = [
    ...DESTINATIONS.map((d) => ({
      key: d.id,
      icon: d.icon,
      label: t(destLabel(d.id)),
      route: d.route,
      tab: d.tab,
      hit: asked ? score(query, `${t(destLabel(d.id))} ${t(destWords(d.id))}`) : Number(!!d.goal),
    })),
    ...NAV.flatMap((g) => g.items).map((i) => ({
      key: i.route as string,
      icon: i.icon,
      label: t(i.label),
      route: i.route,
      tab: undefined,
      hit: asked ? score(query, `${t(i.label)} ${t(pageHint(i.route))}`) : 0,
    })),
  ];
  const best = Math.max(1, ...found.map((r) => r.hit));
  const rows = found.filter((r) => r.hit === best);
  const go = (i: number) => {
    const r = rows[i];
    if (!r) return;
    setOpen(false);
    goTo(r.route, r.tab);
  };
  const ask = () => {
    setOpen(false);
    void luli.ask(query.trim());
    navigate("ai");
  };

  return (
    <>
      <button
        type="button"
        onClick={openFinder}
        className="press flex h-8 w-full max-w-80 items-center gap-2 rounded-md border border-border bg-background/60 px-2.5 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
      >
        <Search className="size-3.5 shrink-0" />
        <span className="truncate">{t("find.open")}</span>
        <kbd className="num ml-auto shrink-0 rounded border border-border px-1.5 py-px text-[10px]">
          Ctrl K
        </kbd>
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("find.open")}
        closeLabel={t("common.close")}
      >
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-expanded
          aria-controls="finder-list"
          aria-activedescendant={rows[at] ? `finder-${at}` : undefined}
          aria-label={t("find.open")}
          value={query}
          maxLength={120}
          placeholder={t("find.placeholder")}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              go(at);
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const n = rows.length;
              if (n) setAt((v) => (v + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
            }
          }}
          className="h-11 w-full rounded-md border border-border-strong bg-background px-3 text-sm outline-none focus:border-ring"
        />
        <div
          id="finder-list"
          role="listbox"
          aria-label={t("find.open")}
          className="mt-3 max-h-[52vh] overflow-y-auto"
        >
          {rows.map((r, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard stays in the field above (arrows and Enter)
            <div
              key={r.key}
              id={`finder-${i}`}
              role="option"
              tabIndex={-1}
              aria-selected={i === at}
              onClick={() => go(i)}
              onPointerMove={() => setAt(i)}
              ref={(el) => {
                if (i === at) el?.scrollIntoView({ block: "nearest" });
              }}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2",
                i === at && "bg-foreground/7",
              )}
            >
              <r.icon className={cn("size-4.5 shrink-0", i === at && "text-primary")} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.label}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {t(pageHint(r.route))}
                </span>
              </span>
              {i === at ? <CornerDownLeft className="size-3.5 text-muted-foreground" /> : null}
            </div>
          ))}
        </div>
        {rows.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="text-muted-foreground">{t("find.empty")}</p>
            <Button size="sm" variant="outline" disabled={luli.busy} onClick={ask}>
              <Sparkle className="size-3.5" />
              {t("find.ask")}
            </Button>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
