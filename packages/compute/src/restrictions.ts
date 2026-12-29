import {
  call,
  chain,
  constants,
  equals,
  freeSymbols,
  ge,
  gt,
  ne,
  substitute,
  type Node,
  type Relation,
  symbolKey,
} from "@bamboo-math/structs";
import { carryOut } from "./differentiate.js";
import { numberValue } from "./exact.js";
import { geometricRatio } from "./geometric.js";
import { inline } from "./inline.js";
import {
  baseNeeds,
  powerExponent,
  rootExponent,
  type RealExponent,
} from "./realPower.js";
import type { Scope } from "./scope.js";

// The domain of an expression in one variable, as the conditions its parts
// put on it: a denominator isn't 0, a square root's radicand isn't negative,
// and so on. These match where `compileFloat` gives NaN, so solving them
// finds where a graph can start, stop, or break.

/**
 * Lists the conditions an expression puts on
 * `variable` to have a real value, such as `x ≠ 0` from `1/x` or `x ≥ 0`
 * from `√x`. Each is a relation, in the order the parts are met, inner parts
 * first. Definitions and functions given in `scope` are followed.
 *
 * The conditions come from:
 *
 * - a denominator, or the base of a negative power, which can't be `0`;
 * - an even root's radicand, or the base of a power such as `½`, which can't
 *   be negative, nor `0` when the power or index is negative or contains
 *   `variable`;
 * - a root's index that contains `variable`, which can't be `0`;
 * - a logarithm, whose argument must be positive and whose base must be
 *   positive and not `1`;
 * - `tan` and `sec`, under which the cosine can't be `0`, and `cot` and
 *   `csc`, under which the sine can't;
 * - `arcsin` and `arccos`, whose argument must be from `−1` to `1`;
 * - a derivative, where both what's differentiated and the result need
 *   values.
 *
 * A sum or a product over an index has the conditions of each of its terms,
 * when its bounds are whole numbers and it has at most 100 of them. A longer
 * one, or one with `variable` in its bounds, has none listed. A geometric sum
 * to `∞` has its first term's conditions, and its ratio must be between `−1`
 * and `1`: `∑_{n=0}^∞ xⁿ` gives `−1 < x < 1`.
 *
 * A piecewise function has none listed, since what its values need only
 * matters where their conditions hold. {@link domain} takes them into account.
 *
 * The domain is read from the expression as written, so `x²/x` has the
 * restriction `x ≠ 0` even though it simplifies to `x`. Conditions that
 * don't contain `variable` are left out, and nothing is simplified: `1/x²`
 * gives `x² ≠ 0`. The conditions match where {@link compileFloat} gives
 * `NaN`, so solving each one as an equation finds where a graph of the
 * expression may break.
 *
 * @param variable - The name of the variable. Defaults to `"x"`.
 *
 * @example
 * ```ts
 * import { restrictions } from "@bamboo-math/compute";
 * import { add, divide, sqrt } from "@bamboo-math/structs";
 *
 * restrictions(add(sqrt("x"), divide(1, "x"))); // → [x ≥ 0, x ≠ 0]
 * ```
 */
export function restrictions(
  node: Node,
  scope: Scope = {},
  variable = "x",
): Relation[] {
  const inlined = inline(node, scope, [variable]);
  if (!inlined) return [];
  const found: Relation[] = [];
  const has = (n: Node) =>
    freeSymbols(n).some((s) => symbolKey(s) === variable);
  const add = (relation: Relation) => {
    if (!relation.operands.some(has)) return;
    if (found.some((r) => equals(r, relation))) return;
    found.push(relation);
  };
  const zero = 0;

  const walk = (n: Node): void => {
    const isDerivative =
      n.kind === "derivative" ||
      (n.kind === "call" && n.function.kind === "functionDerivative");
    if (isDerivative) {
      // What's differentiated needs a value, and so does its derivative:
      // d/dx ln x needs x > 0 from ln x, and x ≠ 0 from 1/x.
      if (n.kind === "derivative") walk(n.body);
      else n.args.forEach(walk);
      let out: Node = n;
      try {
        out = carryOut(n);
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
      }
      if (out !== n) walk(out);
      return;
    }
    if (n.kind === "apply") {
      n.args.forEach(walk);
      const [a, b] = n.args;
      switch (n.operator) {
        case "divide":
          add(ne(b!, zero));
          return;
        case "root":
          // There is no zeroth root, and an index with `variable` in it is a
          // power with `variable` in it, which needs a positive base.
          if (has(b!)) {
            add(gt(a!, zero));
            if (!equals(a!, b!)) add(ne(b!, zero));
          } else baseRestriction(a!, rootExponent(valueOf(b!)));
          return;
        case "power":
          if (has(b!)) add(gt(a!, zero));
          else baseRestriction(a!, powerExponent(b!, valueOf(b!)));
          return;
      }
      return;
    }
    const ratio = geometricRatio(n, scope, [variable]);
    if (ratio && n.kind === "summation") {
      // Its first term and its ratio need values, and so does the whole sum.
      try {
        walk(substitute(n.body, n.variable, n.bounds.lower));
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
      }
      walk(ratio);
      add(chain(-1, "lt", ratio, "lt", 1));
      return;
    }
    if (n.kind === "call") {
      n.args.forEach(walk);
      const fn = n.function;
      if (fn.kind !== "constant") return;
      const [arg, base] = n.args;
      switch (fn.name) {
        case "ln":
        case "log":
          add(gt(arg!, zero));
          if (base) {
            add(gt(base, zero));
            add(ne(base, 1));
          }
          return;
        case "tan":
        case "sec":
          add(ne(call(constants.cos, arg!), zero));
          return;
        case "cot":
        case "csc":
          add(ne(call(constants.sin, arg!), zero));
          return;
        case "arcsin":
        case "arccos":
          add(chain(-1, "le", arg!, "le", 1));
          return;
      }
    }
  };

  /** A value without `variable` in it, exactly where it can be. */
  const valueOf = (n: Node) => numberValue(n, scope);

  /** What a power's base needs, as `compileFloat` evaluates it. */
  const baseRestriction = (base: Node, exponent: RealExponent) => {
    switch (baseNeeds(exponent)) {
      case "nonzero":
        return add(ne(base, zero));
      case "nonnegative":
        return add(ge(base, zero));
      case "positive":
        return add(gt(base, zero));
    }
  };

  walk(inlined);
  return found;
}
