import { expect, test } from "vitest";
import { exactStep, valueOf, type GraphNumber } from "./numbers.js";
import { comfortableStep, inline, thinned, ticksOf, written } from "./ticks.js";

test.each<[GraphNumber, number, number, string[]]>([
  [1, -2, 2, ["−2", "−1", "0", "1", "2"]],
  [0.1, 0, 0.3, ["0", "0.1", "0.2", "0.3"]],
  ["1/3", -1, 1, ["−1", "−2/3", "−1/3", "0", "1/3", "2/3", "1"]],
  ["pi/2", -Math.PI, Math.PI, ["−π", "−π/2", "0", "π/2", "π"]],
  ["2pi/3", 0, 2 * Math.PI, ["0", "2π/3", "4π/3", "2π"]],
  // A decimal stays one, even where it's a simple fraction.
  ["0.25", 0, 0.5, ["0", "0.25", "0.5"]],
])("every %s from %d to %d is numbered %j", (step, from, to, expected) => {
  const value = valueOf(step, "The step");
  const ticks = ticksOf([from, to], value, {
    given: true,
    exact: exactStep(step, value),
  });
  expect(ticks.lines.map(({ n }) => inline(written(ticks, n)))).toEqual(
    expected,
  );
});

test.each([
  [22, 1],
  [40, 1],
  [100, 0.2],
  [2, 10],
])("at %d pixels to a unit, grid lines are every %d", (scale, step) => {
  expect(comfortableStep(scale)).toBeCloseTo(step, 12);
});

test.each<[number, boolean, number, number]>([
  [1, false, 1.4, 2],
  [1, false, 3, 5],
  [1, false, 6, 10],
  // Halves are numbered in ones, unless halves were asked for.
  [0.5, false, 0.8, 2],
  [0.5, true, 0.8, 1],
])(
  "steps of %d (given: %s) needing %d have a number every %d",
  (step, given, needed, every) => {
    expect(thinned(ticksOf([0, 10], step, { given }), needed)).toBe(every);
  },
);

test.each<[GraphNumber, number]>([
  ["-3/4", -0.75],
  ["−2pi", -2 * Math.PI],
  ["sqrt(2)", Math.SQRT2],
  ["2.5e3", 2500],
  ["−1e-3", -0.001],
])("“%s” is %d", (text, value) => {
  expect(valueOf(text, "It")).toBeCloseTo(value, 12);
});

test("a step far too small for the window throws", () => {
  expect(() => ticksOf([0, 1000], 0.001, {})).toThrow(/too small/);
});
