import {
  call,
  freeSymbols,
  isCondition,
  lambda,
  toDebugString,
  type Node,
  type SymbolNode,
  symbolKey,
} from "@bamboo-math/structs";
import { carriedOut } from "./differentiate.js";
import { findLimit } from "./limit.js";
import { integrate } from "./integrate/index.js";
import { exactNumber, numberValue } from "./exact.js";
import { evaluateFloat, realFunctions } from "./float.js";
import { geometricRatio, ratioMargin } from "./geometric.js";
import { maxIndexTerms, termCount } from "./overIndex.js";
import type { Scope } from "./scope.js";

/**
 * Describes one reason an expression can't be evaluated. You get a list of
 * these from {@link evaluationProblems}, and can use them to write a helpful
 * error message. The `kind` says what's wrong:
 *
 * - `unknown`: `symbol` has no value in the scope. It's a letter, or the name
 *   of a function that's called.
 * - `circular`: the definition of `symbol` refers back to itself, as when `a`
 *   is `b + 1` and `b` is `a`.
 * - `arity`: the function `symbol` is called with the wrong number of
 *   arguments. It takes `expected`, and was `given` another number.
 * - `notANumber`: `node` can't be a real number, as an equation, a set or `i`
 *   can't. This is also the kind for a limit or integral that has no value, for
 *   a sum whose bounds aren't whole numbers, and for an endless sum that isn't
 *   geometric, since those aren't worked out.
 * - `diverges`: `node` is an endless geometric sum that doesn't approach any
 *   number, such as `∑_{n=0}^∞ 2ⁿ`.
 * - `tooLarge`: `node` is a sum or product with more than 10,000 terms, which
 *   isn't worked out at all.
 *
 * If you ask for the `exact` option, there are more reasons, about why there's
 * no exact value. `node` is the first part of the expression without one:
 *
 * - `inexact`: its value is only known approximately, as for `∛2`, `e` or
 *   `sin 1`.
 * - `noValue`: it has no real value, as for `1/0`.
 * - `tooLarge`: it's too large to work out exactly.
 *
 * For `inexact`, and for a value that's only too large to be exact,
 * {@link evaluateExact} still gives you an approximate number.
 */
export type EvaluationProblem =
  | { readonly kind: "unknown"; readonly symbol: SymbolNode }
  | { readonly kind: "circular"; readonly symbol: SymbolNode }
  | {
      readonly kind: "arity";
      readonly symbol: SymbolNode;
      readonly expected: number;
      readonly given: number;
    }
  | { readonly kind: "notANumber"; readonly node: Node }
  | { readonly kind: "diverges"; readonly node: Node }
  | {
      readonly kind: "inexact" | "noValue" | "tooLarge";
      readonly node: Node;
    };

/** Options for {@link evaluationProblems}. */
export interface EvaluationProblemsOptions {
  /**
   * Names that don't need a value yet, because you'll supply it later. If
   * you're going to call `compileFloat(node, scope, "x")`, pass `["x"]` here so
   * that `x` isn't reported as unknown. Any value the scope gives these names
   * is ignored.
   */
  readonly variables?: readonly string[];
  /**
   * Whether to also explain why {@link evaluateExact} can't give an exact
   * answer. This adds at most one problem, and only if there are no others. It
   * can't be combined with `variables`.
   *
   * @defaultValue `false`
   */
  readonly exact?: boolean;
}

/**
 * Tells you what's stopping an expression from being evaluated, such as a
 * letter with no value. Use it to show a helpful message instead of just
 * "error" or `NaN`.
 *
 * It finds letters and functions that `scope` doesn't define, definitions that
 * refer back to themselves, functions called with the wrong number of
 * arguments, and things that can't be numbers, such as an equation. It looks
 * through the definitions in the scope too. Each problem is listed once, in the
 * order it's found.
 *
 * An empty list means nothing is missing or misused. The expression can still
 * have no value for particular numbers, as `1/x` has none at `0`, and those
 * aren't reported unless you use the `exact` option. So if you're going to
 * evaluate at many points with {@link compileFloat}, check once with this
 * first, and name the variables in the `variables` option. After that, a `NaN`
 * means there's no value at that point.
 *
 * @param node - The expression to check, as a struct (an object that describes
 *   what math means).
 * @param scope - The values you plan to evaluate it with, such as `{ x: 1 }`.
 * @param options - Lets you name letters that will get values later, or ask why
 *   the answer isn't exact.
 * @returns The problems, or an empty list if there are none.
 * @throws {TypeError} When `exact` and `variables` are both given.
 *
 * @example
 * ```ts
 * import { evaluationProblems } from "@bamboo-math/compute";
 * import { add } from "@bamboo-math/structs";
 *
 * // x + y, with only x known
 * evaluationProblems(add("x", "y"), { x: 1 });
 * // → [{ kind: "unknown", symbol: y }]
 * ```
 */
export function evaluationProblems(
  node: Node,
  scope: Scope = {},
  options: EvaluationProblemsOptions = {},
): EvaluationProblem[] {
  const { variables = [], exact = false } = options;
  if (exact && variables.length > 0) {
    throw new TypeError("evaluationProblems can't check variables exactly.");
  }
  const { problems, walk } = checkerFor(scope, variables);
  walk(node, new Set(), new Set());
  if (exact && problems.length === 0) {
    const value = exactNumber(node, scope);
    if ("reason" in value)
      problems.push({ kind: value.reason, node: value.node });
  }
  return problems;
}

/**
 * Whether everything in `condition` is known, so that a side with no value at
 * a point has none there, rather than one that isn't worked out. `bound` has
 * the names bound around it, which definitions don't see.
 */
export function isConditionKnown(
  condition: Node,
  scope: Scope,
  variables: readonly string[],
  bound: readonly string[],
): boolean {
  const checker = checkerFor(scope, variables);
  checker.walkCondition(condition, new Set(bound), new Set());
  // A sum that diverges is known to have no value.
  return (
    !checker.isUnsettled() &&
    checker.problems.every(({ kind }) => kind === "diverges")
  );
}

/** Looks for problems in what it walks, adding them to `problems`. */
function checkerFor(scope: Scope, variables: readonly string[]) {
  // The scope without the values it gives the variables, which are ignored.
  const withoutVariables = Object.fromEntries(
    Object.entries(scope).filter(([name]) => !variables.includes(name)),
  );
  const problems: EvaluationProblem[] = [];
  const seen = new Set<string>();
  /**
   * Whether a limit, an integral or a sum depends on a variable's value, so
   * that it may turn out not to be worked out.
   */
  let unsettled = false;
  const report = (key: string, problem: EvaluationProblem) => {
    if (seen.has(key)) return;
    seen.add(key);
    problems.push(problem);
  };
  /** Checks a definition's value, unless it's already pending. */
  const define = (
    symbol: SymbolNode,
    value: Node,
    bound: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ) => {
    const name = symbolKey(symbol);
    if (pending.has(name)) {
      report(`circular ${name}`, { kind: "circular", symbol });
      return;
    }
    walk(value, bound, new Set(pending).add(name));
  };
  /** A derivative's problems are those of what it is once carried out. */
  const derivativeOf = (
    n: Node,
    bound: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ) => {
    const out = carriedOut(n, scope, [...bound, ...variables]);
    if (out) walk(out, bound, pending);
    else report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
  };
  const walk = (
    n: Node,
    bound: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ): void => {
    const each = (nodes: readonly Node[]) =>
      nodes.forEach((child) => walk(child, bound, pending));
    switch (n.kind) {
      case "rational":
      case "approximate":
        return;
      case "symbol": {
        const name = symbolKey(n);
        if (bound.has(name) || variables.includes(name)) return;
        const value = scope[name];
        if (value === undefined) {
          report(`unknown ${name}`, { kind: "unknown", symbol: n });
        } else if (typeof value !== "number") {
          define(n, value, new Set(), pending);
        }
        return;
      }
      case "constant":
        if (!["pi", "e", "infinity"].includes(n.name)) {
          report(`nan ${n.name}`, { kind: "notANumber", node: n });
        }
        return;
      case "apply":
        if (!numericOperators.has(n.operator)) {
          report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
        }
        each(n.args);
        return;
      case "derivative":
        derivativeOf(n, bound, pending);
        return;
      case "limit": {
        const before = problems.length;
        walk(n.point, bound, pending);
        walk(n.body, new Set(bound).add(symbolKey(n.variable)), pending);
        // With everything it needs, a limit that doesn't exist has no value.
        const free = freeSymbols(n).map(symbolKey);
        const given = !free.some((s) => bound.has(s) || variables.includes(s));
        unsettled ||= !given;
        if (problems.length === before && given) {
          if (findLimit(n, { scope }).problem) {
            report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
          }
        }
        return;
      }
      case "integral": {
        const before = problems.length;
        if (!n.bounds) {
          // An indefinite integral is a family of functions, not a number.
          report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
          return;
        }
        walk(n.bounds.lower, bound, pending);
        walk(n.bounds.upper, bound, pending);
        walk(n.body, new Set(bound).add(symbolKey(n.variable)), pending);
        // With everything it needs, an integral with no value has none.
        const free = freeSymbols(n).map(symbolKey);
        const given = !free.some((s) => bound.has(s) || variables.includes(s));
        unsettled ||= !given;
        if (problems.length === before && given) {
          if (integrate(n, { scope }).problem) {
            report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
          }
        }
        return;
      }
      case "summation":
      case "product": {
        const before = problems.length;
        const hidden = [...bound, ...variables];
        walk(n.bounds.lower, bound, pending);
        walk(n.bounds.upper, bound, pending);
        const geometric = geometricRatio(n, scope, hidden);
        const given = ![n.bounds.lower, n.bounds.upper]
          .flatMap((b) => freeSymbols(b).map(symbolKey))
          .some((s) => bound.has(s) || variables.includes(s));
        unsettled ||= !given;
        if (problems.length === before && given) {
          // A bound with no value itself, as √−1, isn't reported, like any
          // other part of the expression.
          const values = [n.bounds.lower, n.bounds.upper].map((b) =>
            evaluateFloat(b, withoutVariables),
          ) as [number, number];
          const whole = geometric ? values.slice(0, 1) : values;
          if (whole.some((v) => !Number.isNaN(v) && !Number.isInteger(v))) {
            report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
          } else if (!geometric && termCount(...values) > maxIndexTerms) {
            report(`large ${toDebugString(n)}`, { kind: "tooLarge", node: n });
          }
        }
        walk(n.body, new Set(bound).add(symbolKey(n.variable)), pending);
        if (geometric && problems.length === before) {
          const free = freeSymbols(n).map(symbolKey);
          if (free.some((s) => hidden.includes(s))) return;
          // Terms with no value aren't reported, like any other part.
          const first = numberValue(
            call(lambda([n.variable], n.body), n.bounds.lower),
            withoutVariables,
          );
          const ratio = numberValue(geometric, withoutVariables);
          const large = Math.abs(ratio) >= 1 - ratioMargin;
          if (
            large &&
            Number.isFinite(ratio) &&
            Number.isFinite(first) &&
            first !== 0 &&
            Number.isNaN(numberValue(n, withoutVariables))
          ) {
            report(`diverges ${toDebugString(n)}`, {
              kind: "diverges",
              node: n,
            });
          }
        }
        return;
      }
      case "piecewise":
        for (const { value, condition } of n.cases) {
          walk(value, bound, pending);
          walkCondition(condition, bound, pending);
        }
        if (n.otherwise) walk(n.otherwise, bound, pending);
        return;
      case "call": {
        if (n.function.kind === "functionDerivative") {
          derivativeOf(n, bound, pending);
          return;
        }
        each(n.args);
        const fn = n.function;
        if (fn.kind === "constant") {
          if (!realFunctions[fn.name]) {
            report(`nan ${fn.name}`, { kind: "notANumber", node: fn });
          }
          return;
        }
        if (fn.kind !== "symbol") {
          walk(fn, bound, pending);
          return;
        }
        const name = symbolKey(fn);
        const value = scope[name];
        if (value === undefined || typeof value === "number") {
          report(`unknown ${name}`, { kind: "unknown", symbol: fn });
          return;
        }
        if (value.kind === "lambda" && value.params.length !== n.args.length) {
          report(`arity ${name}`, {
            kind: "arity",
            symbol: fn,
            expected: value.params.length,
            given: n.args.length,
          });
          return;
        }
        if (pending.has(name)) {
          report(`circular ${name}`, { kind: "circular", symbol: fn });
          return;
        }
        if (value.kind !== "lambda") {
          report(`unknown ${name}`, { kind: "unknown", symbol: fn });
          return;
        }
        const params = new Set(value.params.map(symbolKey));
        walk(value.body, params, new Set(pending).add(name));
        return;
      }
      default:
        report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
    }
  };
  /** A condition isn't a number, but the sides of its relations are. */
  const walkCondition = (
    n: Node,
    bound: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ): void => {
    if (n.kind === "relation") {
      n.operands.forEach((side) => walk(side, bound, pending));
    } else if (n.kind === "system") {
      n.relations.forEach((each) => walkCondition(each, bound, pending));
    } else if (n.kind === "apply" && isCondition(n)) {
      n.args.forEach((each) => walkCondition(each, bound, pending));
    } else {
      report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
    }
  };
  return { problems, walk, walkCondition, isUnsettled: () => unsettled };
}

const numericOperators = new Set([
  "add",
  "multiply",
  "divide",
  "negate",
  "power",
  "root",
  "abs",
  "sign",
  "factorial",
]);
