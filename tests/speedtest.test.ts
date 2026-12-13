import { expect, test } from "bun:test";
import { gradeOf, pickProbe } from "../src/lib/speedtest";

test("latency under load is an ICMP echo, not a request queued behind the test's own upload", async () => {
  const http = async () => 517;
  const answers = [2, 2, 3, null];
  const probe = await pickProbe(async () => answers.shift() ?? null, http);
  expect(await probe()).toBe(2);
  expect(await probe()).toBe(3);
  // Lost while the line is full: as bad as the timeout, never skipped.
  expect(await probe()).toBe(2000);
  // Outside the app, or on a network that drops ICMP: the request it always was.
  expect(await (await pickProbe(null, http))()).toBe(517);
  expect(await (await pickProbe(async () => null, http))()).toBe(517);
});

test("bufferbloat grade follows how much the delay grows", () => {
  expect([0, 29, 59, 199, 399, 400].map(gradeOf)).toEqual(["A+", "A", "B", "C", "D", "F"]);
});
