import { eq, multiply, power, subtract } from "@math-libraries/structs";
import { expect, test } from "vitest";
import * as compute from "./index.js";
import { factor, solveFor, solveSet } from "./index.js";

// A key point's kind, read off the key point rather than named.
export const zero: compute.KeyPoint["kinds"][number] = "zero";

test("solveFor always carries where, empty when nothing was assumed", () => {
  const solving: compute.Solving = solveFor(eq(multiply(2, "x"), 6), "x");
  expect(solving.where).toEqual([]);
  expect(solveFor(eq(multiply("x", "y"), 1), "y").where).toHaveLength(1);
});

test("solveSet always carries where, empty when nothing was assumed", () => {
  const solving: compute.SetSolving = solveSet(eq(multiply(2, "x"), 6), "x");
  expect(solving.where).toEqual([]);
  expect(solveSet(eq(multiply("a", "x"), 1), "x").where).toHaveLength(1);
});

test("factor takes no methods, only the common-factor settings", () => {
  const node = subtract(multiply(-2, power("x", 2)), 18);
  // @ts-expect-error factor has no methods option.
  factor(node, { methods: [] });
  expect(factor(node, { negativeGcf: false, rationalGcf: false })).toEqual(
    factor(node, { negativeGcf: false }),
  );
});
