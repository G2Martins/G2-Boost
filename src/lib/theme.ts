import { getCurrentWindow } from "@tauri-apps/api/window";
import { useSyncExternalStore } from "react";
import { reducedMotion } from "@/components/ui/count-up";
import { inTauri } from "@/lib/backend";
import { pref, setPref } from "@/lib/prefs";

export const THEMES = ["dark", "light", "system"] as const;
export type Theme = (typeof THEMES)[number];

const KEY = "g2boost.theme";
const CHANGED = "g2boost:theme";
const system = window.matchMedia("(prefers-color-scheme: light)");

export const savedTheme = (): Theme => THEMES.find((t) => t === pref(KEY)) ?? "dark";
const shown = () => document.documentElement.dataset.theme ?? "dark";

/** Put the saved theme on the page and on the window's title bar (before the first paint, too). */
export function applyTheme() {
  const t = savedTheme();
  document.documentElement.dataset.theme = t === "system" ? (system.matches ? "light" : "dark") : t;
  window.dispatchEvent(new Event(CHANGED));
  if (inTauri)
    void getCurrentWindow()
      .setTheme(t === "system" ? null : t)
      .catch(() => undefined);
}
system.addEventListener("change", () => {
  if (savedTheme() === "system") applyTheme();
});

/** Change the theme; the new one opens like an iris from the button that was pressed. */
export function setTheme(t: Theme, from?: Element | null) {
  const go = () => {
    setPref(KEY, t);
    applyTheme();
  };
  const before = shown();
  if (!document.startViewTransition || reducedMotion()) return go();
  const r = from?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : innerWidth / 2;
  const y = r ? r.top + r.height / 2 : 0;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement;
  root.classList.add("theme-iris");
  const vt = document.startViewTransition(go);
  vt.ready
    .then(() => {
      if (shown() === before) return;
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
        { duration: 480, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => undefined);
  vt.finished.finally(() => root.classList.remove("theme-iris"));
}

const subscribe = (f: () => void) => {
  window.addEventListener(CHANGED, f);
  return () => window.removeEventListener(CHANGED, f);
};
/** The theme on screen, for what CSS cannot recolour (canvases, the toggle). */
export const useTheme = () => useSyncExternalStore(subscribe, shown) as "dark" | "light";
