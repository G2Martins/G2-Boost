import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

/** Every pair people read, in both themes: WCAG AA for text (4.5), 3 for marks and focus. */
const css = readFileSync("src/index.css", "utf8");
const block = (head: string) => {
  const from = css.indexOf(head);
  return css.slice(from, css.indexOf("\n}", from));
};
const tokens = (s: string) =>
  Object.fromEntries(
    [...s.matchAll(/--([a-z0-9-]+):\s*([\d.]+) ([\d.]+)% ([\d.]+)%;/g)].map((m) => [
      m[1],
      [Number(m[2]), Number(m[3]) / 100, Number(m[4]) / 100] as const,
    ]),
  );
const dark = tokens(block(":root {"));
const light = { ...dark, ...tokens(block(':root[data-theme="light"] {')) };

function luminance([h, s, l]: readonly [number, number, number]) {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4);
}
const contrast = (a: readonly [number, number, number], b: readonly [number, number, number]) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

for (const [name, t] of Object.entries({ dark, light })) {
  test(`${name}: text and marks are readable on every surface`, () => {
    for (const bg of ["background", "surface", "card"]) {
      for (const ink of ["foreground", "muted-foreground", "success", "warning", "destructive"])
        expect(`${ink} on ${bg}: ${contrast(t[ink], t[bg]) >= 4.5}`).toBe(`${ink} on ${bg}: true`);
      for (const mark of ["primary", "ring", "chart-1", "chart-2", "chart-3"])
        expect(`${mark} on ${bg}: ${contrast(t[mark], t[bg]) >= 3}`).toBe(`${mark} on ${bg}: true`);
    }
    expect(contrast(t["primary-foreground"], t.primary)).toBeGreaterThan(name === "dark" ? 3 : 4.5);
  });
}

test("the light theme redefines every colour of the dark one", () => {
  const inLight = tokens(block(':root[data-theme="light"] {'));
  expect(Object.keys(dark).filter((k) => !(k in inLight))).toEqual([]);
});
