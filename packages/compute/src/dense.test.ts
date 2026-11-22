import {
  abs,
  add,
  grouped,
  lt,
  multiply,
  negate,
  power,
  root,
  symbol,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { compileCurve } from "./curve.js";
import { denseBranches } from "./dense.js";
import { compileFloat } from "./float.js";

const x = symbol("x");

/** Each branch's values at `at`, rounded so float noise doesn't fail a test. */
const valuesAt = (node: Node, at: number) => {
  const found = denseBranches(node);
  if (!found || "problem" in found) throw new Error("no branches");
  return found.branches.map(
    (b) => Math.round(compileFloat(b.node)(at) * 1e9) / 1e9,
  );
};

describe("denseBranches", () => {
  test("(−2)^x is dense on 2^x and −2^x, everywhere", () => {
    const found = denseBranches(power(negate(2), x));
    expect(found && "branches" in found).toBe(true);
    if (!found || !("branches" in found)) return;
    expect(found.branches.map((b) => toDebugString(b.node))).toEqual([
      "2^x",
      "-2^x",
    ]);
    expect(found.where).toEqual([]);
    const written = denseBranches(power(grouped(-2), x));
    if (!written || !("branches" in written)) throw new Error("no branches");
    expect(toDebugString(written.branches[0]!.node)).toBe("2^x");
    expect(found.branches.map((b) => b.numerator)).toEqual(["even", "odd"]);
    expect(found.exponent).toEqual(x);
  });

  test("(−1)^x is dense on y = 1 and y = −1", () => {
    expect(valuesAt(power(negate(1), x), 0.3)).toEqual([1, -1]);
  });

  test("x^x is dense on ±|x|^x where x < 0", () => {
    const found = denseBranches(power(x, x));
    if (!found || !("branches" in found)) throw new Error("no branches");
    expect(found.where).toEqual([lt(x, 0)]);
    expect(found.branches[1]!.node).toEqual(negate(power(abs(x), x)));
    expect(valuesAt(power(x, x), -0.5)).toEqual([
      Math.round(Math.SQRT2 * 1e9) / 1e9,
      -Math.round(Math.SQRT2 * 1e9) / 1e9,
    ]);
  });

  test("a root with x in its index is the power it is", () => {
    const found = denseBranches(root(x, x));
    if (!found || !("branches" in found)) throw new Error("no branches");
    expect(toDebugString(found.exponent)).toBe("1 / x");
    // ˣ√x at −1/3 is (−1/3)^(−3) = −27, on the second branch.
    expect(valuesAt(root(x, x), -1 / 3)).toEqual([27, -27]);
  });

  test("the rest of the expression is kept around the power", () => {
    expect(valuesAt(add(3, power(negate(1), x)), 0.3)).toEqual([4, 2]);
  });

  test("powers with the same exponent share a sign", () => {
    const sum = add(power(negate(2), x), power(negate(3), x));
    expect(valuesAt(sum, 1)).toEqual([5, -5]);
    const square = multiply(power(negate(1), x), power(negate(1), x));
    expect(valuesAt(square, 0.3)).toEqual([1, 1]);
  });

  test("nothing for a positive base, or an exponent without x", () => {
    expect(denseBranches(power(2, x))).toBeUndefined();
    expect(denseBranches(power(x, 2))).toBeUndefined();
    expect(denseBranches(power(negate(2), 3))).toBeUndefined();
  });

  test("a parameter base is dense when the scope makes it negative", () => {
    const a = symbol("a");
    expect(denseBranches(power(a, x), { a: -2 })).toBeDefined();
    expect(denseBranches(power(a, x), { a: 2 })).toBeUndefined();
  });

  test("a problem for powers whose signs may be related", () => {
    const related = add(power(negate(1), x), power(negate(1), add(x, 1)));
    expect(denseBranches(related)).toEqual({ problem: "differentExponents" });
    expect(denseBranches(add(power(x, x), power(add(x, 1), x)))).toEqual({
      problem: "severalBases",
    });
  });
});

describe("compileCurve with where", () => {
  test("a branch of x^x stops at its edge, 0", () => {
    const found = denseBranches(power(x, x));
    if (!found || !("branches" in found)) throw new Error("no branches");
    const sample = compileCurve(found.branches[1]!.node, {}, "x", {
      where: found.where,
    })(-1, 1, 0.25);
    expect(sample.pieces).toHaveLength(1);
    const piece = sample.pieces[0]!;
    expect(piece[0]!.t).toBe(-1);
    expect(piece.at(-1)!.t).toBe(0);
    expect(piece.at(-1)!.v).toBeCloseTo(-1, 6);
    expect(piece.every((p) => p.t <= 0)).toBe(true);
  });
});
