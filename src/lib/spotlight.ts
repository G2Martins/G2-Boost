import { reducedMotion } from "@/components/ui/count-up";

/** The element showing exactly `name` inside the page (not its title, not a tab). */
function find(name: string): HTMLElement | null {
  const main = document.querySelector("main");
  if (!main) return null;
  const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement;
    if (walk.currentNode.nodeValue?.trim() !== name || !el) continue;
    if (!el.closest("h1,[role=tab],option") && el.checkVisibility()) return el;
  }
  return null;
}

let quit = () => {};

/**
 * Show where `name` is on the screen that is opening: bring it to the middle and ring its card.
 * Waits a few seconds for data; the person scrolling, clicking or typing ends it.
 */
export function spotlight(name: string) {
  quit();
  const until = performance.now() + 6000;
  const mine = new AbortController();
  let timer = 0;
  quit = () => {
    window.clearTimeout(timer);
    mine.abort();
  };
  for (const e of ["wheel", "pointerdown", "keydown"])
    window.addEventListener(e, quit, { capture: true, passive: true, signal: mine.signal });

  const centre = (el: HTMLElement) =>
    el.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
  const look = () => {
    const el = find(name);
    if (!el) {
      if (performance.now() < until) timer = window.setTimeout(look, 80);
      else quit();
      return;
    }
    centre(el);
    const card = el.closest<HTMLElement>("li,label,.panel") ?? el.parentElement ?? el;
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--primary");
    const ring = (alpha: number) => `2px solid hsl(${accent} / ${alpha})`;
    card.animate([{ outline: ring(1) }, { outline: ring(1), offset: 0.65 }, { outline: ring(0) }], {
      duration: 2600,
    });
    // The page may still be swapping (same screen, other tab) or growing as data arrives.
    timer = window.setTimeout(() => {
      if (!el.isConnected) return look();
      centre(el);
      quit();
    }, 600);
  };
  timer = window.setTimeout(look, 80);
}
