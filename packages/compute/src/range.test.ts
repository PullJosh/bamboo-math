import {
  abs,
  add,
  call,
  constants,
  divide,
  fraction,
  integral,
  multiply,
  power,
  root,
  subtract,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { expect, test } from "vitest";
import { compileRange } from "./range.js";

const x = symbol("x");
const { sin, cos, tan, ln, arcsin, cosh } = constants;

test.each<[string, Node, [number, number], [number, number, boolean]]>([
  ["a line", subtract(multiply(2, x), 1), [0, 3], [-1, 5, true]],
  ["a square across 0", power(x, 2), [-2, 1], [0, 4, true]],
  ["a cube across 0", power(x, 3), [-2, 1], [-8, 1, true]],
  ["a cube root", power(x, fraction(1, 3)), [-8, 1], [-2, 1, true]],
  ["an odd root", root(x, 3), [-8, 1], [-2, 1, true]],
  ["a square root in part", root(x, 2), [-1, 4], [0, 2, false]],
  ["a negative power", power(x, -2), [1, 2], [0.25, 1, true]],
  ["a pole", divide(1, x), [-1, 1], [-Infinity, Infinity, false]],
  ["one side of a pole", divide(1, x), [0, 2], [0.5, Infinity, false]],
  ["an absolute value", abs(x), [-3, 2], [0, 3, true]],
  ["a crest", call(sin, x), [1, 2], [Math.sin(1), 1, true]],
  ["a trough", call(cos, x), [3, 3.5], [-1, Math.cos(3.5), true]],
  ["a whole wave", call(sin, x), [0, 7], [-1, 1, true]],
  ["between poles", call(tan, x), [-1, 1], [-Math.tan(1), Math.tan(1), true]],
  ["poles of tan", call(tan, x), [1, 2], [-Infinity, Infinity, false]],
  ["a logarithm", call(ln, x), [1, Math.E], [0, 1, true]],
  ["an arcsine", call(arcsin, x), [0, 3], [0, Math.PI / 2, false]],
  ["cosh across 0", call(cosh, x), [-1, 0], [1, Math.cosh(1), true]],
  ["an exponential", power(2, x), [-1, 3], [0.5, 8, true]],
  // Too large to work out, though its cosine is still from −1 to 1.
  ["what overflows", call(cos, power(2, x)), [2000, 2001], [-1, 1, true]],
  // Each x is bounded on its own.
  ["too wide", subtract(x, x), [0, 1], [-1, 1, true]],
])("%s", (_, node, [from, to], [low, high, whole]) => {
  const range = compileRange(node, {}, "x")!(from, to);
  expect(range.low).toBeCloseTo(low, 10);
  expect(range.high).toBeCloseTo(high, 10);
  expect(range.whole).toBe(whole);
});

test("a square root with nothing under it has no values", () => {
  const { low, high } = compileRange(root(x, 2), {}, "x")!(-2, -1);
  expect(low).toBeGreaterThan(high);
});

test("definitions and numbers come from the scope", () => {
  const scope = { a: 3, u: add(x, symbol("a")) };
  const range = compileRange(power(symbol("u"), 2), scope, "x")!;
  expect(range(0, 1)).toEqual({ low: 9, high: 16, whole: true });
});

test("nothing for what can't be bounded", () => {
  const area = integral(power(symbol("t"), symbol("t")), "t", 1, x);
  expect(compileRange(area, {}, "x")).toBeUndefined();
});
