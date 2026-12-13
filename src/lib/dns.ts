import type { DnsRankEntry } from "@/lib/backend";

/** The core's row for the DNS in use when it is none of the providers (`dns::CURRENT`). */
export const CURRENT_DNS = "current";
/** Below this difference nobody notices: the advice is to leave it alone. */
const SAME_MS = 8;

/** The DNS in use against the best provider; `worthIt` = switching is worth a click. */
export function dnsVerdict(rank: DnsRankEntry[], provider: string | null | undefined) {
  const mine = rank.find((r) => r.id === (provider ?? CURRENT_DNS)) ?? null;
  const fastest =
    rank
      .filter((r) => r.median_ms !== null && r.id !== CURRENT_DNS)
      .sort((a, b) => (a.median_ms ?? 0) - (b.median_ms ?? 0))[0] ?? null;
  const worthIt =
    !!fastest &&
    fastest.id !== provider &&
    (mine?.median_ms == null || mine.median_ms - (fastest.median_ms ?? 0) >= SAME_MS);
  return { mine, fastest, worthIt };
}
