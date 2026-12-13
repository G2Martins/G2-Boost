import { expect, test } from "bun:test";
import type { DnsRankEntry } from "@/lib/backend";
import { dnsVerdict } from "@/lib/dns";

const row = (id: string, median_ms: number | null): DnsRankEntry => ({
  id,
  name: id,
  primary: "1.1.1.1",
  secondary: "1.0.0.1",
  median_ms,
  loss_pct: 0,
});

test("a difference nobody feels is not advice", () => {
  const v = dnsVerdict([row("quad9", 3.6), row("cloudflare", 4.7)], "cloudflare");
  expect(v.mine?.id).toBe("cloudflare");
  expect(v.fastest?.id).toBe("quad9");
  expect(v.worthIt).toBe(false);
});

test("a slow router DNS is compared by its own measurement and never offered as a switch", () => {
  const rank = [row("current", 48), row("quad9", 3.6)];
  expect(dnsVerdict(rank, null)).toMatchObject({ mine: { id: "current" }, worthIt: true });
  expect(dnsVerdict([row("current", 2), row("quad9", 3.6)], null).fastest?.id).toBe("quad9");
  expect(dnsVerdict([row("current", 2), row("quad9", 3.6)], null).worthIt).toBe(false);
});

test("no answer from the current DNS is a reason to switch; nothing measured is not", () => {
  expect(dnsVerdict([row("quad9", 3.6), row("google", null)], "google").worthIt).toBe(true);
  expect(dnsVerdict([row("quad9", null)], null)).toEqual({ mine: null, fastest: null, worthIt: false });
});
