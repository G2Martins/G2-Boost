import { expect, test } from "bun:test";
import { DESTINATIONS, destLabel, destWords, score } from "@/data/destinations";
import { en } from "@/locales/en";
import { ptBR } from "@/locales/pt-BR";

const t = (dict: Record<string, string>) => (k: string) => dict[k] ?? k;
const best = (query: string, dict: Record<string, string> = ptBR) =>
  DESTINATIONS.map((d) => ({
    id: d.id,
    s: Math.max(score(query, t(dict)(destLabel(d.id))), score(query, t(dict)(destWords(d.id)))),
  })).sort((a, b) => b.s - a.s)[0];

test("everyday words find the right screen", () => {
  for (const [q, id] of [
    ["internet lenta", "slow_net"],
    ["navegador lento", "slow_browser"],
    ["disco cheio", "full_disk"],
  ] as const)
    expect(best(q)).toMatchObject({ id });
  expect(best("slow internet", en)?.id).toBe("slow_net");
});

test("nonsense finds nothing", () => {
  expect(best("xqzwv")?.s).toBe(0);
});
