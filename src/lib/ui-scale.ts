import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect } from "react";
import { inTauri } from "@/lib/backend";

/**
 * Zoom for a window of this size, in Windows' own pixels (its display scale already taken out).
 * Up to about 1080p nothing changes; from there the interface grows with the window, so a big
 * monitor shows bigger text and not just longer lines. A short window (ultrawide) holds it back.
 */
export function uiScale(width: number, height: number): number {
  const z = Math.min(1 + (width - 1700) / 2600, height / 800, 1.5);
  return Number.isFinite(z) ? Math.max(1, Math.round(z * 20) / 20) : 1;
}

/** Keeps the page's zoom on {@link uiScale}. `exact`: a screen that draws real pixels stays at 1. */
export function useUiScale(exact: boolean) {
  useEffect(() => {
    if (!inTauri) return;
    let alive = true;
    let timer = 0;
    let now = 0;
    const fit = async () => {
      try {
        // The window's physical size: unlike innerWidth, the zoom we set does not change it.
        const win = getCurrentWindow();
        const [size, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
        const z = exact ? 1 : uiScale(size.width / scale, size.height / scale);
        if (!alive || z === now) return;
        now = z;
        await getCurrentWebview().setZoom(z);
      } catch {
        // No such window (tests) or the call was refused: the page stays as it is.
      }
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void fit(), 160); // once the drag settles
    };
    void fit();
    window.addEventListener("resize", later);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener("resize", later);
    };
  }, [exact]);
}
