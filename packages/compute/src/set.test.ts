import {
  abs,
  and,
  call,
  chain,
  constants,
  divide,
  eq,
  finiteSet,
  gt,
  le,
  lt,
  multiply,
  ne,
  or,
  piecewise,
  power,
  setBuilder,
  subtract,
  symbol,
  toDebugString,
  type Condition,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileSet, type SetSample } from "./set.js";
import { solveSet } from "./solveSet.js";

const x = symbol("x");
const cos = call(constants.cos, x);
const sin = call(constants.sin, x);
/** The numbers `condition` holds for. */
const where = (condition: Condition) =>
  setBuilder(x, [[x, constants.reals]], [condition]);

const rounded = (n: number) => String(Number(n.toFixed(4)));

/** What's listed, briefly: `(` for an end left out, and `<` for one cut off. */
function written({ intervals, numbers, crowded, dense }: SetSample): string {
  const bracket = (
    included: boolean | undefined,
    shut: string,
    open: string,
  ) => (included === undefined ? "|" : included ? shut : open);
  return [
    ...intervals.map(
      ({ from, to, fromIncluded, toIncluded }) =>
        `${bracket(fromIncluded, "[", "(")}${rounded(from)}, ${rounded(to)}${bracket(toIncluded, "]", ")")}`,
    ),
    ...numbers.map(({ at }) => rounded(at)),
    ...crowded.map(
      ([from, to]) => `crowded ${rounded(from)} to ${rounded(to)}`,
    ),
    ...dense.map(
      ({ from, to, share }) =>
        `${rounded(share)} of ${rounded(from)} to ${rounded(to)}`,
    ),
  ].join(" ");
}

const over = (condition: Condition, scope = {}) =>
  written(compileSet(where(condition), scope)([-5.3, 5.4], 0.02));

describe("sets that are solved", () => {
  test("are listed exactly, and not cut off", () => {
    const { set } = solveSet(gt(power(x, 2), 4), x);
    expect(written(compileSet(set!, {})([-5, 5], 0.1))).toBe(
      "(-Infinity, -2) (2, Infinity)",
    );
  });

  test("have every number in the range", () => {
    const { set } = solveSet(eq(sin, 0), x);
    expect(written(compileSet(set!, {})([-4, 4], 0.1))).toBe(
      "-3.1416 0 3.1416",
    );
  });

  test("are crowded where their numbers are too close together", () => {
    const { set } = solveSet(eq(call(constants.sin, multiply(1000, x)), 0), x);
    const sample = compileSet(set!, {})([-1, 1], 0.01);
    expect(sample.numbers).toEqual([]);
    expect(sample.crowded).toHaveLength(1);
  });

  test("can use names", () => {
    const set = finiteSet("a", multiply(2, "a"));
    expect(written(compileSet(set, { a: 3 })([0, 10], 0.1))).toBe("3 6");
  });
});

describe("conditions that can't be solved", () => {
  test.each<[Condition, string]>([
    [eq(cos, x), "0.7391"],
    [lt(abs(x), 2), "(-2, 2)"],
    [le(abs(x), 2), "[-2, 2]"],
    [ne(abs(x), 2), "|-5.3, -2) (-2, 2) (2, 5.4|"],
    [gt(sin, 0), "|-5.3, -3.1416) (0, 3.1416)"],
    // Only touching 0.
    [le(power(subtract(cos, 1), 2), 0), "0"],
    [eq(x, x), "|-5.3, 5.4|"],
    [chain(0, "lt", x, "eq", cos), "0.7391"],
    [and(gt(sin, 0), lt(cos, 0)), "(-4.7124, -3.1416) (1.5708, 3.1416)"],
    [or(gt(x, 5), eq(x, 1)), "(5, 5.4| 1"],
    // It has no value where x is 0.
    [gt(divide(1, x), -1), "|-5.3, -1) (0, 5.4|"],
  ])("%#", (condition, expected) => {
    expect(over(condition)).toBe(expected);
  });

  test("a fraction that's a solution is exact", () => {
    const sample = compileSet(where(eq(power(2, x), 8)), {})([-5, 5], 0.02);
    expect(sample.numbers.map(({ exact }) => toDebugString(exact!))).toEqual([
      "3",
    ]);
  });

  test.each<[string, Condition, string]>([
    [
      "a case that starts past its edge",
      lt(piecewise([[x, gt(x, 0)]], 2), 1),
      "(0, 1)",
    ],
    [
      "a case that includes its edge",
      gt(piecewise([[x, gt(x, 0)]], 2), 1),
      "|-5.3, 0] (1, 5.4|",
    ],
    [
      "no case past an edge",
      lt(piecewise([[x, chain(-2, "le", x, "lt", 3)]]), 5),
      "[-2, 3)",
    ],
    ["a case at one number", gt(piecewise([[1, eq(x, 2)]], 0), 0), "2"],
  ])("a piecewise function: %s", (_, condition, expected) => {
    expect(over(condition)).toBe(expected);
  });

  test("the scope gives values, but not the variable", () => {
    expect(over(gt(x, "a"), { a: 2, x: 7 })).toBe("(2, 5.4|");
  });

  test("numbers everywhere that aren't all of them are dense", () => {
    // Only fractions over an odd number have a value, and half are positive.
    const { intervals, dense } = compileSet(where(gt(power(-1, x), 0)), {})(
      [-1, 1],
      0.02,
    );
    expect(intervals).toEqual([]);
    expect(dense).toMatchObject([{ from: -1, to: 1 }]);
    expect(dense[0]!.share).toBeLessThan(0.5);
  });
});

test.each([
  setBuilder(
    x,
    [
      [x, constants.reals],
      ["y", constants.reals],
    ],
    [eq(x, "y")],
  ),
  power(x, 2),
])("what isn't a list of numbers throws", (set) => {
  expect(() => compileSet(set, {})([0, 1], 0.1)).toThrow(TypeError);
});
