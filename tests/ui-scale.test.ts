import { expect, test } from "bun:test";
import { uiScale } from "../src/lib/ui-scale";

test("the interface grows only on big windows, and never past what the height allows", () => {
  for (const [w, h] of [[560, 480], [1280, 820], [1366, 768], [1600, 900]]) expect(uiScale(w, h)).toBe(1);
  expect(uiScale(1920, 1040)).toBe(1.1);
  expect(uiScale(2560, 1400)).toBe(1.35);
  expect(uiScale(3840, 2100)).toBe(1.5); // 4K with Windows at 100 %
  expect(uiScale(3440, 1000)).toBe(1.25); // wide and short: the height decides
  expect(uiScale(2560, 700)).toBe(1);
  expect(uiScale(Number.NaN, 900)).toBe(1);
  // What is left for the layout never gets smaller as the window grows.
  let last = 0;
  for (let w = 1300; w <= 3840; w += 20) {
    const room = w / uiScale(w, 2160);
    expect(room).toBeGreaterThan(last - 80);
    last = Math.max(last, room);
  }
});
