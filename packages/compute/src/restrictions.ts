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
 * Lists the conditions a variable must meet for an expression to have a real
 * value. For example, `1/x` needs `x ≠ 0`, and `√x` needs `x ≥ 0`.
 *
 * Use it to tell someone which values aren't allowed, or to find where a graph
 * might break. To get the allowed values as a single set, such as `(0, ∞)`, use
 * {@link domain}.
 *
 * The conditions are read from the expression as it's written. Nothing is
 * simplified or solved, so `x²/x` needs `x ≠ 0`, and `1/x²` gives `x² ≠ 0`.
 * Conditions that don't involve the variable are left out. They're listed in
 * the order they're found, with inner parts first.
 *
 * Conditions come from:
 *
 * - fractions and negative powers, where the bottom or the base can't be `0`
 * - square roots and other even roots, and powers such as `½`, where what's
 *   inside can't be negative. It also can't be `0` if the power is negative
 * - logarithms, which need a positive input, and a base that's positive and not
 *   `1`
 * - `tan`, `sec`, `cot` and `csc`, which have gaps where a cosine or sine is
 *   `0`
 * - `arcsin` and `arccos`, which need an input from `−1` to `1`
 * - powers and roots with the variable in the exponent or index, which need a
 *   positive base. An index also can't be `0`
 * - derivatives, where the original and its derivative both need a value
 *
 * Two kinds of expression need care:
 *
 * - **Piecewise functions** give no conditions here, since each case only
 *   matters where it applies. `domain` does handle them.
 * - **Sums and products over a range** have the conditions of all their terms
 *   if there are at most 100 and the bounds are whole numbers. A longer one, or
 *   one with the variable in its bounds, gives none. An endless geometric sum
 *   needs its ratio to be between `−1` and `1`, so `∑_{n=0}^∞ xⁿ` gives
 *   `−1 < x < 1`.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means).
 * @param scope - Definitions of any functions or letters the expression uses.
 *   If `f` is defined as `t ↦ ln t`, then `f(x)` needs `x > 0`.
 * @param variable - The name of the variable. Defaults to `"x"`.
 * @returns The conditions, all of which must be true. The list is empty if
 *   there are none, and also if a definition in `scope` refers back to itself.
 *
 * @example
 * ```ts
 * import { restrictions } from "@bamboo-math/compute";
 * import { add, divide, sqrt } from "@bamboo-math/structs";
 *
 * // √x + 1/x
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
