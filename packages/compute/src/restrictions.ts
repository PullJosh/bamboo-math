import {
  call,
  chain,
  constants,
  equals,
  freeSymbols,
  ge,
  gt,
  ne,
  type Node,
  type Relation,
  symbolKey,
} from "@math-libraries/structs";
import { carryOut } from "./differentiate.js";
import { exactValue } from "./exact.js";
import { inline } from "./inline.js";
import { evaluateFloat } from "./float.js";
import * as Q from "./q.js";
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
 * The conditions `node` puts on `variable` to have a real value, inner ones
 * first, following definitions and functions in `scope`:
 *
 * - a denominator, or the base of a negative power, isn't 0;
 * - an even root's radicand, or the base of a power such as ½, isn't
 *   negative (and isn't 0 either for a power such as −½, a negative index,
 *   or a power or index with `variable` in it);
 * - a root's index with `variable` in it isn't 0;
 * - a logarithm's argument is positive, and its base positive and not 1;
 * - the cosine is not 0 under `tan` and `sec`, nor the sine under `cot` and
 *   `csc`;
 * - `arcsin` and `arccos` take values from −1 to 1;
 * - a derivative needs what's differentiated, and its result, to have
 *   values.
 *
 * Conditions without `variable` in them are left out. `restrictions(1/x²)`
 * is `[x² ≠ 0]`, and solving each one's boundary as an equation finds where
 * a graph of `node` may break.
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
  const valueOf = (n: Node) => {
    const exact = exactValue(n, scope);
    return "reason" in exact ? evaluateFloat(n, scope) : Q.toNumber(exact);
  };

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
