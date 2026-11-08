export type * from "./trace.js";
export {
  defineRule,
  type Rewrite,
  type Rule,
  type RuleContext,
  type RuleSettings,
  type StepOf,
} from "./rule.js";
export {
  andThen,
  applyRule,
  applyUntilDone,
  findMatches,
  type ApplyOptions,
  type FindOptions,
  type Rules,
  type UntilDoneOptions,
} from "./engine.js";
export {
  describeStep,
  describeStepText,
  type DescribeOptions,
} from "./describe.js";
export { builtinRules, type BuiltinRuleId, type Step } from "./builtins.js";
export { factoringMethods } from "./rules/factor/completely.js";
export {
  collect,
  combineLikeTerms,
  expand,
  factor,
  factorAc,
  factorByGrouping,
  factorDifferenceOfCubes,
  factorDifferenceOfSquares,
  factorGcf,
  factorPerfectSquare,
  factorSumOfCubes,
  factorTrinomial,
  simplifyArithmetic,
  type ExpandOptions,
  type FactorOptions,
  type OperationOptions,
} from "./operations.js";
export { evaluateExact } from "./exact.js";
export { compileFloat, evaluateFloat } from "./float.js";
export {
  evaluationProblems,
  type EvaluationProblem,
  type EvaluationProblemsOptions,
} from "./problems.js";
export { scopeName, type Scope } from "./scope.js";
export {
  solveFor,
  type SolveOptions,
  type SolveProblem,
  type Solving,
} from "./solve.js";
