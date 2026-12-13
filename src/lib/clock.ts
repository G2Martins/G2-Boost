import { useEffect, useReducer } from "react";

/** Re-render once a second while `on` (elapsed times of a job in flight). */
export function useTick(on = true) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [on]);
}

/** `m:ss` of a duration in milliseconds. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
