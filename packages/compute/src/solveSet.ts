import {
  add,
  call,
  constants,
  emptySet,
  eq,
  finiteSet,
  freeSymbols,
  integer,
  mapNodes,
  multiply,
  negate,
  setBuilder,
  subtract,
  symbol,
  divide,
  union,
  type Node,
  type SymbolNode,
  symbolKey,
} from "@math-libraries/structs";
import { simplifyArithmetic } from "./arithmetic.js";
import { exactlyWritten, exactValue } from "./exact.js";
import { evaluateFloat } from "./float.js";
import { combineLikeTerms } from "./likeTerms.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";
import { solveFor, type SolveProblem } from "./solve.js";

// Solving an equation for every value of a variable, as a set: a finite set
// for what `solveFor` solves, and a set-builder over the integers for the
// endless solutions of a trigonometric equation, such as
// `{π/2 + kπ | k ∈ ℤ}` for `cos x = 0`.

/** What `solveSet` returns: the set of solutions, or why there isn't one. */
export type SetSolving =
  | { readonly set: Node; readonly problem?: undefined }
  | { readonly set?: undefined; readonly problem: SolveProblem };

const isZero = (node: Node) => {
  const value = exactValue(node, {});
  return !("reason" in value) && Q.isZero(value);
};

/** Whether `node` is exactly the number `n`. */
const isExactly = (node: Node, n: bigint) => {
  const value = exactValue(node, {});
  return !("reason" in value) && value.n === n && value.d === 1n;
};

const isPositive = (node: Node) => {
  const value = exactValue(node, {});
  return !("reason" in value) && value.n > 0n;
};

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
 * Solves an equation for every value of `variable`, as a set. What
 * `solveFor` solves comes back as a finite set of its solutions. Beyond
 * that, it solves:
 *
 * - `sin u = c`, `cos u = c` and `tan u = c`, for `c` without the
 *   variable, as set-builders over the integers: `cos x = 0` is
 *   `{π/2 + kπ | k ∈ ℤ}`;
 * - `|u| = 0`, `ⁿ√u = 0` and `uⁿ = 0`, for a positive `n`, as `u = 0`;
 * - `ⁿ√u = 0` as having no solutions when `n` is 0 or negative, or has the
 *   variable in it;
 * - a product equal to 0, as the union of each factor equal to 0.
 *
 * `u` must then be one `solveFor` can solve. The integer is named `k`, or
 * `k₁`, `k₂` and so on when `k` is already in the equation. Use
 * `elementsBetween` to list the solutions in a range.
 */
export function solveSet(
  equation: Node,
  variable: SymbolNode | string,
): SetSolving {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  const solving = solveFor(equation, v);
  if (!solving.problem) {
    return { set: finiteSet(...solving.solutions.map(exactly)) };
  }
  if (equation.kind !== "relation" || equation.operators.join() !== "eq") {
    return solving;
  }
  const has = (n: Node) =>
    freeSymbols(n).some((s) => symbolKey(s) === symbolKey(v));
  let [left, right] = equation.operands as [Node, Node];
  if (has(right) && !has(left)) [left, right] = [right, left];
  if (has(right)) return solving;

  const used = freeSymbols(equation).map(symbolKey);
  let k = symbol("k");
  for (let i = 1; used.includes(symbolKey(k)); i++) k = symbol("k", i);

  /** Solves `u = value`, with `value` holding `k`, over the integers. */
  const family = (u: Node, value: Node): SetSolving => {
    const inner = solveFor(eq(u, value), v);
    if (inner.problem) return inner;
    const sets = inner.solutions.map((s) =>
      setBuilder(s, [[k, constants.integers]]),
    );
    return { set: unionOf(sets) };
  };
  const families = (u: Node, values: readonly Node[]): SetSolving => {
    const sets: Node[] = [];
    for (const value of values) {
      const solved = family(u, value);
      if (solved.problem) return solved;
      sets.push(solved.set);
    }
    return { set: unionOf(sets) };
  };
  const pi = constants.pi;
  const kPi = multiply(k, pi);
  const twoKPi = multiply(2, k, pi);

  if (left.kind === "call" && left.function.kind === "constant") {
    const [u] = left.args;
    if (!u || left.args.length !== 1) return solving;
    const c = right;
    switch (left.function.name) {
      case "sin":
        if (isZero(c)) return family(u, kPi);
        if (isExactly(c, 1n)) return family(u, add(divide(pi, 2), twoKPi));
        if (isExactly(c, -1n)) {
          return family(u, add(negate(divide(pi, 2)), twoKPi));
        }
        return families(u, [
          add(call(constants.arcsin, c), twoKPi),
          add(subtract(pi, call(constants.arcsin, c)), twoKPi),
        ]);
      case "cos":
        if (isZero(c)) return family(u, add(divide(pi, 2), kPi));
        if (isExactly(c, 1n)) return family(u, twoKPi);
        if (isExactly(c, -1n)) return family(u, add(pi, twoKPi));
        return families(u, [
          add(call(constants.arccos, c), twoKPi),
          add(negate(call(constants.arccos, c)), twoKPi),
        ]);
      case "tan":
        if (isZero(c)) return family(u, kPi);
        return family(u, add(call(constants.arctan, c), kPi));
    }
    return solving;
  }
  if (left.kind === "apply" && isZero(right)) {
    const [a, b] = left.args;
    switch (left.operator) {
      case "abs":
      case "sign":
        return solveSet(eq(a!, 0), v);
      case "root":
      case "power": {
        // ⁿ√u is u^(1/n), so both are 0 where u is when the index or exponent
        // is positive. They're never 0 when it's zero or negative, nor with
        // the variable in it, which needs a positive base.
        if (isPositive(b!)) return solveSet(eq(a!, 0), v);
        const known = exactValue(b!, {});
        return has(b!) || !("reason" in known) ? { set: emptySet() } : solving;
      }
      case "multiply": {
        const sets: Node[] = [];
        for (const factor of left.args.filter(has)) {
          const solved = solveSet(eq(factor, 0), v);
          if (solved.problem) return solved;
          sets.push(solved.set);
        }
        return { set: unionOf(sets) };
      }
    }
  }
  return solving;
}

/** A solution in a range, from `elementsBetween`. */
export interface SetElement {
  /** Its value, in floating point. */
  readonly at: number;
  /**
   * It exactly, with the set-builder's integer put in, in the one spelling
   * of an exact number where it has one: `π/2 + kπ` at k = 1 is `3π/2`,
   * and at k = −1 is `−π/2`. Otherwise the arithmetic is done as far as it
   * goes.
   */
  readonly exact: Node;
}

/** `node` with the symbol named `name` replaced by `value`. */
const substitute = (node: Node, name: string, value: Node) =>
  mapNodes(node, (n) =>
    n.kind === "symbol" && symbolKey(n) === name ? value : n,
  );

/**
 * The elements of a set of numbers between `from` and `to`, inclusive, in
 * order and each once, valued with `scope`: a finite set, a union of sets, or a
 * set-builder whose element runs evenly over one integer, as `solveSet`
 * gives them. Elements with no real value, such as `arcsin 2`, are left
 * out.
 *
 * Nothing comes back when it can't be told, or when there are more than
 * `limit` (4096 unless given): for a set-builder whose element isn't
 * evenly spaced in its integer, such as `{±√(kπ) | k ∈ ℤ}`, or any other
 * kind of set.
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
            found.push({ at, exact: exactly(element) });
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
        const name = symbolKey(binding.variable);
        const at = (k: number) =>
          evaluateFloat(s.element, { ...scope, [name]: k });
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
          const element = substitute(s.element, name, integer(k));
          found.push({
            at: value,
            exact:
              exactlyWritten(element, scope) ??
              combineLikeTerms(simplifyArithmetic(element)),
          });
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
