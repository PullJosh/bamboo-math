import type { StepOf } from "./rule.js";
import { arithmeticRules } from "./rules/arithmetic.js";
import { collectRule } from "./rules/collect.js";
import {
  distribute,
  expandNegation,
  expandPower,
  multiplyMonomialsRule,
  multiplyOut,
} from "./rules/expand.js";
import {
  factorCompletelyRule,
  factoringMethods,
} from "./rules/factor/completely.js";
import { commonBinomial, groupPairs } from "./rules/factor/grouping.js";
import { splitMiddle } from "./rules/factor/trinomials.js";
import { combineLikeTermsRule } from "./rules/likeTerms.js";
import { solvingRules } from "./rules/solve.js";

/** Every rule compute defines, used to describe built-in steps. */
export const builtinRules = [
  ...arithmeticRules,
  combineLikeTermsRule,
  expandPower,
  expandNegation,
  distribute,
  multiplyOut,
  multiplyMonomialsRule,
  collectRule,
  ...factoringMethods,
  splitMiddle,
  groupPairs,
  commonBinomial,
  factorCompletelyRule,
  ...solvingRules,
] as const;

/**
 * A step of a built-in rule. Checking `step.rule` narrows `step.details`. For
 * custom rules, use `StepOf<typeof myRule>`.
 */
export type Step = StepOf<(typeof builtinRules)[number]>;

/** The id of a built-in rule. */
export type BuiltinRuleId = Step["rule"];
