import {
  add,
  call,
  constants,
  emptySet,
  eq,
  finiteSet,
  freeSymbols,
  integer,
  substitute,
  multiply,
  negate,
  setBuilder,
  subtract,
  symbol,
  divide,
  union,
  type Condition,
  type Node,
  type SetBuilder,
  type SymbolNode,
  symbolKey,
} from "@math-libraries/structs";
import { exactlyKnown, exactlyWritten } from "./exact.js";
import * as E from "./exactNumber.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { tidyConditions } from "./conditions.js";
import { holds } from "./holds.js";
import { tidied } from "./likeTerms.js";
import { restrictions } from "./restrictions.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";
import { solveForWhere, type SolveProblem } from "./solve.js";
import { isApply } from "./polynomial.js";

// Solving an equation for every value of a variable, as a set: a finite set
// for what `solveFor` solves, and a set-builder over the integers for the
// endless solutions of a trigonometric equation, such as
// `{π/2 + kπ | k ∈ ℤ}` for `cos x = 0`.

/**
 * AI-GENERATED DESCRIPTION: What {@link solveSet} returns: either the
 * `set` of solutions, or the `problem` that kept the equation from being
 * solved. Check `problem` first.
 */
export type SetSolving =
  | {
      /**
       * AI-GENERATED DESCRIPTION: Every solution, as a set node: a finite
       * set, possibly empty, a set-builder over the integers, or a union of
       * these.
       */
      readonly set: Node;
      readonly problem?: undefined;
    }
  | {
      readonly set?: undefined;
      /** AI-GENERATED DESCRIPTION: Why the equation couldn't be solved. */
      readonly problem: SolveProblem;
    };

/** The integer `node` is exactly, if it's one. */
function integerOf(node: Node): bigint | undefined {
  const value = exactlyKnown(node, {});
  const q = value && E.rationalOf(value);
  return q && Q.isInteger(q) ? q.n : undefined;
}

/**
 * A number in its one exact spelling (`√8/2` is `√2`), or `node` as it is
 * when it has symbols in it or no exact value.
 */
const exactly = (node: Node): Node =>
  (freeSymbols(node).length === 0 && exactlyWritten(node, {})) || node;

/** `a` and `b`'s solutions together, as one set. */
function unionOf(sets: readonly Node[]): Node {
  const nonEmpty = sets.filter(
    (s) => !(s.kind === "finiteSet" && s.elements.length === 0),
  );
  if (nonEmpty.length === 0) return emptySet();
  if (nonEmpty.length === 1) return nonEmpty[0]!;
  return union(...nonEmpty);
}

/**
 * AI-GENERATED DESCRIPTION: Solves an equation for `variable` and returns
 * all of its solutions as one set, including the endless solutions of a
 * trigonometric equation. For example `x² = 4` gives `{2, −2}` and
 * `cos x = 0` gives `{π/2 + kπ | k ∈ ℤ}`.
 *
 * It solves what {@link solveFor} solves, giving a finite set, and also:
 *
 * - `sin u = c`, `cos u = c` and `tan u = c`, where `c` doesn't contain the
 *   variable, as a set-builder over the integers. Any condition the integer
 *   needs goes in the set-builder, so `sin(x²) = 0` gives
 *   `{±√(kπ) | k ∈ ℤ, k ≥ 0}`.
 * - `|u| = 0`, and `ⁿ√u = 0` or `uⁿ = 0` for a positive `n`, by solving
 *   `u = 0`. A root `ⁿ√u = 0` whose index is `0`, negative, or contains the
 *   variable has no solutions.
 * - `u/w = 0`, by solving `u = 0`, and a product equal to `0`, as the union
 *   of the solutions of each factor equal to `0`.
 *
 * In each case `u` must be something {@link solveFor} can solve. Solutions
 * where the equation has no value are left out, so `x²/x = 0` gives the empty
 * set. The set-builder's integer is named `k`, or `k₁`, `k₂` and so on when
 * the equation already uses `k`. To list the solutions in a range, pass the
 * set to {@link elementsBetween}.
 *
 * Like {@link solveFor}, it doesn't check that solutions are real, so
 * `x² + 1 = 0` gives `{√(−1), −√(−1)}`. {@link elementsBetween} leaves such
 * solutions out.
 *
 * @param variable - The variable to solve for, as a symbol or its name.
 *
 * @example
 * ```ts
 * import { elementsBetween, solveSet } from "@math-libraries/compute";
 * import { call, constants, eq } from "@math-libraries/structs";
 *
 * const { set } = solveSet(eq(call(constants.cos, "x"), 0), "x");
 * // set → {π/2 + kπ | k ∈ ℤ}
 * if (set) elementsBetween(set, {}, -4, 4)?.map((e) => e.exact);
 * // → [−π/2, π/2]
 * ```
 */
export function solveSet(
  equation: Node,
  variable: SymbolNode | string,
): SetSolving {
  const { where: _, ...solving } = solveSetWhere(equation, variable);
  return solving;
}

/**
 * AI-GENERATED DESCRIPTION: What {@link solveSetWhere} returns: the same
 * result as {@link solveSet}, with the conditions under which it holds.
 */
export type SetSolvingWhere = SetSolving & {
  /**
   * AI-GENERATED DESCRIPTION: The conditions on symbols other than the
   * variable under which `set` is the equation's solutions. For example
   * `ax = 1` gives `{1/a}` where `a ≠ 0`. Conditions on a set-builder's
   * integer are in the set-builder itself, not here.
   */
  readonly where: readonly Condition[];
};

/**
 * AI-GENERATED DESCRIPTION: Solves an equation like {@link solveSet}, and
 * also returns the conditions on the other symbols under which the set is
 * right, as in `ax = 1` giving `{1/a}` where `a ≠ 0`.
 *
 * @param variable - The variable to solve for, as a symbol or its name.
 */
export function solveSetWhere(
  equation: Node,
  variable: SymbolNode | string,
): SetSolvingWhere {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  const solving = solveAll(equation, v);
  if (!solving.set) return solving;
  return { ...solving, set: withinDomain(solving.set, equation, v) };
}

/**
 * `set` without the finite solutions where `equation` has no value, as 0
 * for `x²/x = 0`. A solution with other symbols in it, where that can't be
 * told, is kept.
 */
function withinDomain(set: Node, equation: Node, v: SymbolNode): Node {
  if (equation.kind !== "relation") return set;
  const name = symbolKey(v);
  const domain = equation.operands.flatMap((side) =>
    restrictions(side, {}, name),
  );
  if (domain.length === 0) return set;
  const keep = (element: Node) =>
    domain.every((r) => holds(r, { [name]: element }) !== false);
  const filtered = (s: Node): Node => {
    if (s.kind === "finiteSet") {
      const kept = s.elements.filter(keep);
      return kept.length === s.elements.length ? s : finiteSet(...kept);
    }
    if (isApply(s, "union")) {
      return unionOf(s.args.map(filtered));
    }
    return s;
  };
  return filtered(set);
}

/** `solveSetWhere` before solutions outside the domain are left out. */
function solveAll(equation: Node, v: SymbolNode): SetSolvingWhere {
  const solving = solveForWhere(equation, v);
  if (!solving.problem) {
    return {
      set: finiteSet(...solving.solutions.map(exactly)),
      where: solving.where,
    };
  }
  const unsolved: SetSolvingWhere = { problem: solving.problem, where: [] };
  if (equation.kind !== "relation" || equation.operators.join() !== "eq") {
    return unsolved;
  }
  const has = (n: Node) =>
    freeSymbols(n).some((s) => symbolKey(s) === symbolKey(v));
  let [left, right] = equation.operands as [Node, Node];
  if (has(right) && !has(left)) [left, right] = [right, left];
  if (has(right)) return unsolved;

  const used = freeSymbols(equation).map(symbolKey);
  let k = symbol("k");
  for (let i = 1; used.includes(symbolKey(k)); i++) k = symbol("k", i);
  const kKey = symbolKey(k);
  const hasK = (c: Condition) =>
    freeSymbols(c).some((s) => symbolKey(s) === kKey);

  /** The union of `parts`' sets with all their conditions, or the first problem. */
  const together = (parts: readonly SetSolvingWhere[]): SetSolvingWhere => {
    const sets: Node[] = [];
    const where: Condition[] = [];
    for (const part of parts) {
      if (part.problem) return part;
      sets.push(part.set);
      where.push(...part.where);
    }
    return { set: unionOf(sets), where: tidyConditions(where) };
  };
  /**
   * Solves `u = value`, with `value` holding `k`, over the integers. What
   * solving needs of `k` goes in each set-builder's conditions.
   */
  const family = (u: Node, value: Node): SetSolvingWhere => {
    const inner = solveForWhere(eq(u, value), v);
    if (inner.problem) return { problem: inner.problem, where: [] };
    const sets = inner.solutions.map((s) =>
      setBuilder(s, [[k, constants.integers]], inner.where.filter(hasK)),
    );
    return {
      set: unionOf(sets),
      where: inner.where.filter((c) => !hasK(c)),
    };
  };
  const families = (u: Node, values: readonly Node[]): SetSolvingWhere =>
    together(values.map((value) => family(u, value)));
  const pi = constants.pi;
  const kPi = multiply(k, pi);
  const twoKPi = multiply(2, k, pi);

  if (left.kind === "call" && left.function.kind === "constant") {
    const [u] = left.args;
    if (!u || left.args.length !== 1) return unsolved;
    const c = right;
    const n = integerOf(c);
    switch (left.function.name) {
      case "sin":
        if (n === 0n) return family(u, kPi);
        if (n === 1n) return family(u, add(divide(pi, 2), twoKPi));
        if (n === -1n) return family(u, add(negate(divide(pi, 2)), twoKPi));
        return families(u, [
          add(call(constants.arcsin, c), twoKPi),
          add(subtract(pi, call(constants.arcsin, c)), twoKPi),
        ]);
      case "cos":
        if (n === 0n) return family(u, add(divide(pi, 2), kPi));
        if (n === 1n) return family(u, twoKPi);
        if (n === -1n) return family(u, add(pi, twoKPi));
        return families(u, [
          add(call(constants.arccos, c), twoKPi),
          add(negate(call(constants.arccos, c)), twoKPi),
        ]);
      case "tan":
        if (n === 0n) return family(u, kPi);
        return family(u, add(call(constants.arctan, c), kPi));
    }
    return unsolved;
  }
  if (left.kind === "apply" && integerOf(right) === 0n) {
    const [a, b] = left.args;
    switch (left.operator) {
      case "abs":
      case "sign":
        return solveAll(eq(a!, 0), v);
      case "divide":
        // Where the denominator is 0 is left out with the domain.
        return solveAll(eq(a!, 0), v);
      case "root":
      case "power": {
        // ⁿ√u is u^(1/n), so both are 0 where u is when the index or exponent
        // is positive. They're never 0 when it's zero or negative, nor with
        // the variable in it, which needs a positive base.
        const value = exactlyKnown(b!, {});
        const sign = value && E.signOf(value);
        if (sign === 1) return solveAll(eq(a!, 0), v);
        return has(b!) || sign !== undefined
          ? { set: emptySet(), where: [] }
          : unsolved;
      }
      case "multiply":
        return together(
          left.args.filter(has).map((factor) => solveAll(eq(factor, 0), v)),
        );
    }
  }
  return unsolved;
}
/** AI-GENERATED DESCRIPTION: One element of a set, from {@link elementsBetween}. */
export interface SetElement {
  /** AI-GENERATED DESCRIPTION: The element's value, as a float. */
  readonly at: number;
  /**
   * AI-GENERATED DESCRIPTION: The element as a node, with any set-builder
   * integer replaced by its value. It's written as {@link evaluateExact}
   * writes an exact number when it has an exact value, so `π/2 + kπ` at
   * `k = 1` is `3π/2`. Otherwise the arithmetic is done as far as it goes.
   */
  readonly exact: Node;
}

/**
 * Elements already written exactly, so a graph listing the same set frame
 * after frame writes each once: a finite set's by element, and a
 * set-builder's by scope, set-builder and integer.
 */
const writtenElements = new WeakMap<Node, Node>();
const writtenFamilies = new WeakMap<Scope, WeakMap<Node, Map<number, Node>>>();

/** A finite set's element in its one exact spelling, as `exactly` gives it. */
function writtenElement(element: Node): Node {
  let written = writtenElements.get(element);
  if (!written) writtenElements.set(element, (written = exactly(element)));
  return written;
}

/** A set-builder's element at the integer `k`, exactly. */
function familyElement(set: SetBuilder, k: number, scope: Scope): Node {
  let sets = writtenFamilies.get(scope);
  if (!sets) writtenFamilies.set(scope, (sets = new WeakMap()));
  let byK = sets.get(set);
  if (!byK) sets.set(set, (byK = new Map()));
  let written = byK.get(k);
  if (!written) {
    const element = substitute(
      set.element,
      set.bindings[0]!.variable,
      integer(k),
    );
    written = exactlyWritten(element, scope) ?? tidied(element);
    byK.set(k, written);
  }
  return written;
}

/**
 * AI-GENERATED DESCRIPTION: Lists the elements of a set of numbers that lie
 * between `from` and `to`, inclusive, in increasing order and without
 * repeats. The set's symbols are valued by `scope`.
 *
 * It handles the sets {@link solveSet} gives: finite sets, unions, and
 * set-builders whose element is evenly spaced in one integer, such as
 * `{π/2 + kπ | k ∈ ℤ}`. Elements with no real value, such as `arcsin 2`,
 * are left out.
 *
 * Returns `undefined` when the elements can't be listed: for a set-builder
 * that isn't evenly spaced, such as `{±√(kπ) | k ∈ ℤ}`, for any other kind
 * of set, or when there are more than `limit` elements in the range.
 *
 * @param limit - The most elements to list. Defaults to 4096.
 */
export function elementsBetween(
  set: Node,
  scope: Scope,
  from: number,
  to: number,
  limit = 4096,
): SetElement[] | undefined {
  const found: SetElement[] = [];
  const collect = (s: Node): boolean => {
    switch (s.kind) {
      case "finiteSet":
        for (const element of s.elements) {
          const at = evaluateFloat(element, scope);
          if (Number.isFinite(at) && at >= from && at <= to) {
            found.push({ at, exact: writtenElement(element) });
          }
        }
        return found.length <= limit;
      case "apply":
        return s.operator === "union" && s.args.every(collect);
      case "setBuilder": {
        const [binding] = s.bindings;
        const integers =
          binding?.domain?.kind === "constant" &&
          binding.domain.name === "integers";
        if (s.bindings.length !== 1 || !integers || s.conditions.length > 0) {
          return false;
        }
        const at = compileFloat(s.element, scope, symbolKey(binding.variable));
        const [x0, x1, x2] = [at(0), at(1), at(2)];
        if ([x0, x1, x2].some(Number.isNaN)) return true;
        const step = x1 - x0;
        const even =
          Math.abs(x2 - x1 - step) <= 1e-9 * Math.max(1, Math.abs(step));
        if (!even || step === 0 || !Number.isFinite(step)) return false;
        const [a, b] = [(from - x0) / step, (to - x0) / step];
        const [first, last] = [
          Math.ceil(Math.min(a, b)),
          Math.floor(Math.max(a, b)),
        ];
        if (last - first + 1 + found.length > limit) return false;
        for (let k = first; k <= last; k++) {
          const value = at(k);
          if (value < from || value > to) continue;
          found.push({ at: value, exact: familyElement(s, k, scope) });
        }
        return true;
      }
      default:
        return false;
    }
  };
  if (!collect(set)) return undefined;
  // A union can give one element twice, as x sin x = 0 does 0.
  const sorted = found.sort((a, b) => a.at - b.at);
  return sorted.filter(
    (e, i) =>
      i === 0 ||
      Math.abs(e.at - sorted[i - 1]!.at) > 1e-12 * Math.max(1, Math.abs(e.at)),
  );
}
