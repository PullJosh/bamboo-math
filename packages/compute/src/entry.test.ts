import { eq, multiply, power, subtract } from "@math-libraries/structs";
import { expect, test } from "vitest";
import * as compute from "./index.js";
import { factor, solveFor, solveSet } from "./index.js";

// Issue #224 decided which names the entry keeps. Types are checked below
// with `@ts-expect-error`, since only values exist at run time.
test("the entry exports exactly the values it keeps", () => {
  expect(Object.keys(compute).sort()).toEqual(
    [
      "simplifyArithmetic",
      "combineLikeTerms",
      "expand",
      "collect",
      "factor",
      "cancel",
      "cancelWhere",
      "differentiate",
      "findLimit",
      "solveFor",
      "solveSet",
      "elementsBetween",
      "conditionOf",
      "evaluateExact",
      "evaluateFloat",
      "compileFloat",
      "holds",
      "compileHolds",
      "relationsOf",
      "evaluationProblems",
      "restrictions",
      "compileCurve",
      "specialPoints",
      "compileKeyPoints",
      "compileDenseShare",
      "denseBranches",
    ].sort(),
  );
});

// The types an app writes stay public.
export type Public = [
  compute.Scope,
  compute.Solving,
  compute.SetSolving,
  compute.SolveProblem,
  compute.Conditional,
  compute.EvaluationProblem,
  compute.CurvePoint,
  compute.CurveSample,
  compute.SpecialPoint,
  compute.KeyPoint,
  compute.DenseBranch,
  compute.DenseBranches,
  compute.SetElement,
  compute.LimitProblem,
  compute.LimitResult,
];

// Each line names a type that went private; it must not resolve.
export type Private = [
  // @ts-expect-error FactoringMethod is private: factor has no methods option.
  compute.FactoringMethod,
  // @ts-expect-error FactoringSettings is private.
  compute.FactoringSettings,
  // @ts-expect-error SolvingWhere is gone: Solving always has where.
  compute.SolvingWhere,
  // @ts-expect-error SetSolvingWhere is gone: SetSolving always has where.
  compute.SetSolvingWhere,
  // @ts-expect-error OperationOptions is private.
  compute.OperationOptions,
  // @ts-expect-error ExpandOptions is private.
  compute.ExpandOptions,
  // @ts-expect-error FactorOptions is private.
  compute.FactorOptions,
  // @ts-expect-error DifferentiateOptions is private.
  compute.DifferentiateOptions,
  // @ts-expect-error FindLimitOptions is private.
  compute.FindLimitOptions,
  // @ts-expect-error EvaluationProblemsOptions is private.
  compute.EvaluationProblemsOptions,
  // @ts-expect-error CurveOptions is private.
  compute.CurveOptions,
  // @ts-expect-error KeyPointKind is private: read it off KeyPoint.
  compute.KeyPointKind,
];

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
