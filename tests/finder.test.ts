import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { DESTINATIONS, destLabel, destWords, score } from "@/data/destinations";
import { aboutKey, byMatch, FEATURES, match, TABS } from "@/data/features";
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

/* ---------- every feature of the app is in the search ---------- */

const names = new Set<string>(FEATURES.map((f) => f.name));

test("every name the search shows exists in both languages", () => {
  const missing = [...names].filter((k) => !(k in ptBR) || !(k in en));
  expect(missing).toEqual([]);
});

test("a new tab, setting or check cannot be left out", () => {
  const tabs = new Set<string>(Object.values(TABS).flatMap((t) => Object.values(t ?? {})));
  const missing: string[] = [];
  for (const file of readdirSync("src/pages")) {
    const code = readFileSync(`src/pages/${file}`, "utf8");
    for (const [, key] of code.matchAll(/<TabsTrigger value="[^"]+">\{t\("([^"]+)"\)\}/g))
      if (key && !tabs.has(key)) missing.push(`${file}: ${key}`);
  }
  // Families of one name per item, straight from the texts the screens use.
  for (const family of [
    /^boost\.tweak\.[a-z0-9_]+$/,
    /^cleanup\.cat\.(?!app_leftovers)[a-z0-9_]+$/,
    /^volcache\.h\.sys_[a-z_]+$/,
    /^security\.check\.[a-z0-9_]+\.title$/,
    /^power\.setting\.(?!error)[a-z_]+$/,
    /^overlay\.metric\.[a-z0-9_]+$/,
    /^gpu\.nv\.[a-z_]+$/,
  ])
    missing.push(...Object.keys(ptBR).filter((k) => family.test(k) && !names.has(k)));
  expect(missing).toEqual([]);
});

test("the name asked for comes first", () => {
  const top = (query: string) =>
    FEATURES.map((f) => {
      const label = t(ptBR)(f.name);
      const about = aboutKey(f.name);
      const id = f.name.split(".").slice(2).join(" ");
      return { f, label, tier: 2, m: match(query, label, `${about ? t(ptBR)(about) : ""} ${id}`) };
    }).sort(byMatch)[0]?.f.name;
  expect(top("firewall")).toBe("security.check.firewall.title");
  expect(top("hags")).toBe("boost.tweak.hags");
  expect(top("lixeira")).toBe("cleanup.cat.recycle");
  expect(top("iniciar com o windows")).toBe("settings.autostart");
  expect(top("destravar impressora")).toBe("maint3.fix.print_queue.title");
});
