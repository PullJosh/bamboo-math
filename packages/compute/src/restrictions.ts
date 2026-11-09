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
} from "@math-libraries/structs";
import { exactValue } from "./exact.js";
import { evaluateFloat } from "./float.js";
import * as Q from "./q.js";
import { scopeName, type Scope } from "./scope.js";

// The domain of an expression in one variable, as the conditions its parts
// put on it: a denominator isn't 0, a square root's radicand isn't negative,
// and so on. These match where `compileFloat` gives NaN, so solving them
// finds where a graph can start, stop, or break.

/**
 * `node` with every definition and function from `scope` written out in
 * terms of `variable`: `f(2x)` with `f(t) = 1/t` is `1/(2x)`. Symbols the
 * scope gives as numbers stay as they are. A definition that refers back
 * to itself gives nothing.
 */
export function inline(
  node: Node,
  scope: Scope,
  variable: string,
): Node | undefined {
  const walk = (
    n: Node,
    bound: ReadonlyMap<string, Node>,
    pending: ReadonlySet<string>,
  ): Node | undefined => {
    const each = (nodes: readonly Node[]) => {
      const mapped = nodes.map((child) => walk(child, bound, pending));
      return mapped.every((m) => m !== undefined) ? mapped : undefined;
    };
    switch (n.kind) {
      case "symbol": {
        const name = scopeName(n);
        const argument = bound.get(name);
        if (argument) return argument;
        if (name === variable) return n;
        const value = scope[name];
        if (value === undefined || typeof value === "number") return n;
        if (value.kind === "lambda") return n;
        if (pending.has(name)) return undefined;
        return walk(value, new Map(), new Set(pending).add(name));
      }
      case "apply": {
        const args = each(n.args);
        return args && { ...n, args };
      }
      case "call": {
        const args = each(n.args);
        if (!args) return undefined;
        const fn = n.function;
        if (fn.kind === "constant") return { ...n, args };
        let lambda: Node | undefined = fn;
        let name: string | undefined;
        if (fn.kind === "symbol") {
          name = scopeName(fn);
          const value = scope[name];
          lambda = typeof value === "number" ? undefined : value;
          if (pending.has(name)) return undefined;
        }
        if (lambda?.kind !== "lambda" || lambda.params.length !== args.length) {
          return { ...n, args };
        }
        const params = new Map(
          lambda.params.map((p, i) => [scopeName(p), args[i]!]),
        );
        const inner = name ? new Set(pending).add(name) : pending;
        return walk(lambda.body, params, inner);
      }
      default:
        return n;
    }
  };
  return walk(node, new Map(), new Set());
}

/**
 * The conditions `node` puts on `variable` to have a real value, inner ones
 * first, following definitions and functions in `scope`:
 *
 * - a denominator, or the base of a negative power, isn't 0;
 * - an even root's radicand, or the base of a power such as ½, isn't
 *   negative (and isn't 0 either for a power such as −½, or a power with
 *   `variable` in it);
 * - a logarithm's argument is positive, and its base positive and not 1;
 * - the cosine is not 0 under `tan` and `sec`, nor the sine under `cot` and
 *   `csc`;
 * - `arcsin` and `arccos` take values from −1 to 1.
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
  const inlined = inline(node, scope, variable);
  if (!inlined) return [];
  const found: Relation[] = [];
  const has = (n: Node) =>
    freeSymbols(n).some((s) => scopeName(s) === variable);
  const add = (relation: Relation) => {
    if (!relation.operands.some(has)) return;
    if (found.some((r) => equals(r, relation))) return;
    found.push(relation);
  };
  const zero = 0;

  const walk = (n: Node): void => {
    if (n.kind === "apply") {
      n.args.forEach(walk);
      const [a, b] = n.args;
      switch (n.operator) {
        case "divide":
          add(ne(b!, zero));
          return;
        case "root": {
          const index = exactValue(b!, scope);
          const even =
            !("reason" in index) && Q.isInteger(index)
              ? index.n % 2n === 0n
              : true;
          if (even) add(ge(a!, zero));
          return;
        }
        case "power":
          powerRestriction(a!, b!);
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

  /** What a power needs of its base, as `compileFloat` evaluates it. */
  const powerRestriction = (base: Node, exponent: Node) => {
    if (has(exponent)) {
      add(gt(base, zero));
      return;
    }
    const exact = exactValue(exponent, scope);
    if ("reason" in exact) {
      const value = evaluateFloat(exponent, scope);
      if (Number.isInteger(value)) {
        if (value < 0) add(ne(base, zero));
      } else add(value < 0 ? gt(base, zero) : ge(base, zero));
      return;
    }
    const negative = Q.isNegative(exact);
    if (Q.isInteger(exact)) {
      if (negative) add(ne(base, zero));
      return;
    }
    // Only an exponent written as a rational with an odd denominator is
    // real for a negative base.
    const oddRational =
      exponent.kind === "rational" && BigInt(exponent.denominator) % 2n === 1n;
    if (oddRational) {
      if (negative) add(ne(base, zero));
      return;
    }
    add(negative ? gt(base, zero) : ge(base, zero));
  };

  walk(inlined);
  return found;
}
