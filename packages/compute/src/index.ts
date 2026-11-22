export type { OperationOptions } from "./walk.js";
export { simplifyArithmetic } from "./arithmetic.js";
export { combineLikeTerms } from "./likeTerms.js";
export { expand, type ExpandOptions } from "./expand.js";
export { collect } from "./collect.js";
export { factor, type FactorOptions } from "./factor/index.js";
export {
  factorByGrouping,
  factorDifferenceOfCubes,
  factorDifferenceOfSquares,
  factorGcf,
  factoringMethods,
  factorPerfectSquare,
  factorSumOfCubes,
  factorTrinomial,
} from "./factor/methods.js";
export type { FactoringMethod, FactoringSettings } from "./factor/shared.js";
export { solveFor, type SolveProblem, type Solving } from "./solve.js";
export { evaluateExact } from "./exact.js";
export { compileFloat, evaluateFloat } from "./float.js";
export { compileHolds, holds, relationsOf } from "./holds.js";
export {
  evaluationProblems,
  type EvaluationProblem,
  type EvaluationProblemsOptions,
} from "./problems.js";
export type { Scope } from "./scope.js";
export { restrictions } from "./restrictions.js";
export {
  compileCurve,
  specialPoints,
  type CurveOptions,
  type CurvePoint,
  type CurveSample,
  type Limit,
  type SpecialPoint,
} from "./curve.js";
export {
  compileKeyPoints,
  type KeyPoint,
  type KeyPointKind,
} from "./keyPoints.js";
export {
  compileDenseShare,
  denseBranches,
  type DenseBranch,
  type DenseBranches,
} from "./dense.js";
export {
  elementsBetween,
  solveSet,
  type SetElement,
  type SetSolving,
} from "./solveSet.js";
export { cancel } from "./cancel.js";
export { differentiate, type DifferentiateOptions } from "./differentiate.js";
export {
  findLimit,
  type FindLimitOptions,
  type LimitProblem,
  type LimitResult,
} from "./limit.js";
