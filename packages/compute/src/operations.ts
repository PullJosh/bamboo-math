import {
  nodeAt,
  symbol,
  type Context,
  type Node,
  type SymbolNode,
} from "@math-libraries/structs";
import type { Step } from "./builtins.js";
import { andThen, applyRule, applyUntilDone } from "./engine.js";
import type { Rule, RuleSettings, StepOf } from "./rule.js";
import { arithmeticRules } from "./rules/arithmetic.js";
import { collectRule } from "./rules/collect.js";
import { expandRules } from "./rules/expand.js";
import {
  factorCompletelyRule,
  factoringMethods,
} from "./rules/factor/completely.js";
import { differenceOfCubes, sumOfCubes } from "./rules/factor/cubes.js";
import { gcf } from "./rules/factor/gcf.js";
import { grouping } from "./rules/factor/grouping.js";
import { differenceOfSquares, perfectSquare } from "./rules/factor/squares.js";
import { ac, trinomial } from "./rules/factor/trinomials.js";
import { combineLikeTermsRule } from "./rules/likeTerms.js";
import type { Computation, Path } from "./trace.js";

// Operations are rules run by the engine. Each acts on every subexpression of
// the node it is given, or only inside the subtree at `at`.

export interface OperationOptions {
  /** Only act inside the subtree at this path. */
  readonly at?: Path;
  readonly context?: Context;
}

const run = (options: OperationOptions, settings?: RuleSettings) => ({
  within: options.at,
  context: settings ? { ...options.context, settings } : options.context,
});

/** Evaluates numbers and drops trivial parts: `2·3 → 6`, `x·1 → x`, `x + 0 → x`, `-(-a) → a`. */
export function simplifyArithmetic(
  node: Node,
  options: OperationOptions = {},
): Computation<Step> {
  return applyUntilDone(node, arithmeticRules, run(options));
}

/**
 * Combines like terms in every sum: `3x + 5 + 2x → 5x + 5`. Arithmetic left
 * behind, such as a `0x` from terms that cancel, is cleaned up in later steps.
 */
export function combineLikeTerms(
  node: Node,
  options: OperationOptions = {},
): Computation<Step> {
  const combined = applyRule(node, combineLikeTermsRule, run(options));
  return insideEach(
    combined,
    combined.steps.map((s) => s.at),
    (n, at) => simplifyArithmetic(n, { ...options, at }),
  );
}

/**
 * Runs `next` after `done`, inside each of `paths`, once: an outer path
 * covers the paths inside it.
 */
function insideEach(
  done: Computation<Step>,
  paths: readonly Path[],
  next: (node: Node, at: Path) => Computation<Step>,
): Computation<Step> {
  const outermost = paths.filter(
    (p) =>
      !paths.some((q) => q.length < p.length && q.every((s, i) => s === p[i])),
  );
  return outermost.reduce<Computation<Step>>(
    (sofar, at) =>
      nodeAt(sofar.result, at) ? andThen(sofar, (n) => next(n, at)) : sofar,
    done,
  );
}

export interface ExpandOptions extends OperationOptions {
  /** Combine like terms at the end, as in "expand and simplify". Defaults to true. */
  readonly combine?: boolean;
}

/**
 * Multiplies out products and powers of sums: `(x + 2)(x - 3) → x² - x - 6`.
 * Factors are multiplied out two at a time. Each distribution has substeps
 * for multiplying out and tidying each product; after each one, the signs
 * and numbers left behind are cleaned up and like terms combined.
 */
export function expand(
  node: Node,
  options: ExpandOptions = {},
): Computation<Step> {
  let done: Computation<Step> = { result: node, steps: [] };
  for (let round = 0; ; round++) {
    if (round > 1000) throw new Error("Expanding did not finish");
    const pass = applyRule(done.result, expandRules, run(options));
    if (pass.steps.length === 0) return done;
    const rewritten = pass.steps.map((s) => s.at);
    let next = insideEach(pass, rewritten, (n, at) =>
      simplifyArithmetic(n, { ...options, at }),
    );
    if (options.combine !== false) {
      next = insideEach(next, rewritten, (n, at) =>
        combineLikeTerms(n, { ...options, at }),
      );
    }
    done = { result: next.result, steps: [...done.steps, ...next.steps] };
  }
}

/**
 * Groups terms by powers of `variable`, treating every other symbol as part
 * of a coefficient: `ax + bx + c → (a + b)x + c`.
 */
export function collect(
  node: Node,
  variable: SymbolNode | string,
  options: OperationOptions = {},
): Computation<Step> {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  return applyRule(node, collectRule, run(options, { variable: v }));
}

export interface FactorOptions<M extends Rule = Rule> extends OperationOptions {
  /**
   * Factoring rules to try, in order. Defaults to the built-in methods in
   * textbook order (`factoringMethods`). Custom rules may be included.
   */
  readonly methods?: readonly M[];
  /** Factor a negative leading coefficient out as a negative GCF. Defaults to true. */
  readonly negativeGcf?: boolean;
  /**
   * Factor out a rational GCF (gcd of numerators over lcm of denominators)
   * from rational coefficients. Defaults to true.
   */
  readonly rationalGcf?: boolean;
}

const settingsOf = (options: FactorOptions): RuleSettings => ({
  negativeGcf: options.negativeGcf ?? true,
  rationalGcf: options.rationalGcf ?? true,
  methods: options.methods ?? factoringMethods,
});

/**
 * Factors completely over the integers, in textbook order: GCF first, then
 * special patterns and trinomials, repeated on each new factor. Something
 * already prime gives the same node and no steps. A polynomial factored by
 * one method gets that method's step; by several, a `factor.completely` step
 * with one substep per method.
 */
export function factor<M extends Rule = never>(
  node: Node,
  options: FactorOptions<M> = {},
): Computation<Step | StepOf<M>> {
  const done = applyRule(
    node,
    factorCompletelyRule,
    run(options, settingsOf(options)),
  );
  return {
    result: done.result,
    steps: done.steps.map((step) =>
      step.substeps?.length === 1
        ? (step.substeps[0] as Step | StepOf<M>)
        : step,
    ),
  };
}

/** A factoring operation that applies one method, once, to every polynomial it fits. */
function method<R extends Rule>(rule: R) {
  return (
    node: Node,
    options: FactorOptions<never> = {},
  ): Computation<StepOf<R>> =>
    applyRule(node, rule, run(options, settingsOf(options)));
}

/** Factors out the greatest common factor: `6x³ + 9x² → 3x²(2x + 3)`. */
export const factorGcf = method(gcf);
/** `x² - 9 → (x - 3)(x + 3)` */
export const factorDifferenceOfSquares = method(differenceOfSquares);
/** `x² + 6x + 9 → (x + 3)²` */
export const factorPerfectSquare = method(perfectSquare);
/** `x³ + 8 → (x + 2)(x² - 2x + 4)` */
export const factorSumOfCubes = method(sumOfCubes);
/** `x³ - 8 → (x - 2)(x² + 2x + 4)` */
export const factorDifferenceOfCubes = method(differenceOfCubes);
/** `x² + 5x + 6 → (x + 2)(x + 3)` */
export const factorTrinomial = method(trinomial);
/** `2x² - 7x + 3 → (2x - 1)(x - 3)`, splitting the middle term and grouping. */
export const factorAc = method(ac);
/** `x³ + 2x² + 3x + 6 → (x + 2)(x² + 3)` */
export const factorByGrouping = method(grouping);
