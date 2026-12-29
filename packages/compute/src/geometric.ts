import {
  apply,
  constants,
  equals,
  freeSymbols,
  substituteAll,
  symbolKey,
  type Node,
  type Summation,
  type SymbolNode,
} from "@bamboo-math/structs";
import { one, over, sum, times, zero } from "./building.js";
import { negated, product } from "./output.js";
import type { Scope } from "./scope.js";

// Sums to infinity whose terms are geometric: each is the one before it
// times a ratio r without the index in it. One adds up to its first term over
// 1 − r where |r| < 1, and diverges otherwise, unless every term is 0. The
// ratio is read from how the term is written, never guessed from values, so
// no other series is taken for a geometric one.

/**
 * How near 1 the size of a ratio in floating point may be before its sum
 * counts as diverging, since rounding can leave a 1 a little below itself.
 */
export const ratioMargin = 1e-12;

/** Whether `bound` is ∞, or a symbol `scope` gives as ∞. */
function isInfinite(
  bound: Node,
  scope: Scope,
  hidden: readonly string[],
  pending: ReadonlySet<string> = new Set(),
): boolean {
  if (bound.kind === "constant") return bound.name === "infinity";
  if (bound.kind !== "symbol") return false;
  const name = symbolKey(bound);
  if (hidden.includes(name) || pending.has(name)) return false;
  const value = scope[name];
  if (typeof value !== "object") return value === Infinity;
  return isInfinite(value, scope, [], new Set(pending).add(name));
}

/**
 * What each term of a sum to infinity is the one before it times, if the sum
 * is geometric. The names in `hidden`, such as a lambda's parameters or a
 * compiled function's variables, hide the scope's values for them.
 */
export function geometricRatio(
  node: Node,
  scope: Scope,
  hidden: readonly string[] = [],
): Node | undefined {
  return node.kind === "summation" &&
    isInfinite(node.bounds.upper, scope, hidden)
    ? ratioOf(node, scope, hidden)
    : undefined;
}

/** What each term of `series` is the one before it times, if that's constant. */
function ratioOf(
  series: Summation,
  scope: Scope,
  hidden: readonly string[],
): Node | undefined {
  const index: SymbolNode = series.variable;
  const has = (n: Node) => freeSymbols(n).some((s) => equals(s, index));
  const bound = [...hidden, symbolKey(index)];

  /** How much `n` goes up by when the index goes up by 1, if it's constant. */
  const slope = (n: Node): Node | undefined => {
    if (!has(n)) return zero();
    if (n.kind === "symbol") return one();
    if (n.kind !== "apply") return undefined;
    const [a, b] = n.args as [Node, Node];
    switch (n.operator) {
      case "add": {
        const slopes = every(n.args, slope);
        return slopes && sum(...slopes);
      }
      case "negate": {
        const inner = slope(a);
        return inner && negated(inner);
      }
      case "multiply": {
        const varying = n.args.filter(has);
        const inner = varying.length === 1 ? slope(varying[0]!) : undefined;
        return inner && times(...n.args.filter((arg) => !has(arg)), inner);
      }
      case "divide": {
        const top = has(b) ? undefined : slope(a);
        return top && over(top, b);
      }
      default:
        return undefined;
    }
  };

  const ratio = (n: Node, pending: ReadonlySet<string>): Node | undefined => {
    if (!has(n)) return one();
    const of = (part: Node) => ratio(part, pending);
    if (n.kind === "apply") {
      const [a, b] = n.args as [Node, Node];
      switch (n.operator) {
        case "negate":
          return of(a);
        case "multiply": {
          const ratios = every(n.args, of);
          const others = ratios?.filter((r) => !equals(r, one()));
          return others && product(others);
        }
        case "divide": {
          const [top, bottom] = [of(a), of(b)];
          if (!top || !bottom) return undefined;
          // Not reduced: a ratio of 0/0 has no value, as the terms have none.
          return equals(bottom, one()) ? top : apply("divide", [top, bottom]);
        }
        case "power": {
          if (has(a) && has(b)) return undefined;
          const [base, by] = has(b) ? [a, slope(b)] : [of(a), b];
          return base && by && raised(base, by);
        }
        case "root": {
          const base = has(b) ? undefined : of(a);
          return base && apply("root", [base, b]);
        }
        case "abs": {
          const inner = of(a);
          return inner && apply("abs", [inner]);
        }
        default:
          return undefined;
      }
    }
    if (n.kind !== "call") return undefined;
    const fn = n.function;
    if (fn.kind === "constant") {
      const by = fn.name === "exp" ? slope(n.args[0]!) : undefined;
      return by && raised(constants.e, by);
    }
    // A function from the scope, with its arguments put into its body.
    const name = fn.kind === "symbol" ? symbolKey(fn) : undefined;
    if (name && (bound.includes(name) || pending.has(name))) return undefined;
    const given = name ? scope[name] : fn;
    if (typeof given !== "object" || given.kind !== "lambda") return undefined;
    if (given.params.length !== n.args.length) return undefined;
    // A symbol in a definition means the scope's, which one bound here would
    // be taken for.
    if (name && freeSymbols(given).some((s) => bound.includes(symbolKey(s)))) {
      return undefined;
    }
    try {
      const body = substituteAll(
        given.body,
        given.params.map((p, i) => [p, n.args[i]!] as const),
      );
      return ratio(body, name ? new Set(pending).add(name) : pending);
    } catch (error) {
      // An argument can't go in for a derivative's variable.
      if (error instanceof TypeError) return undefined;
      throw error;
    }
  };

  return ratio(series.body, new Set());
}

/** `base` to the power `by`, or `base` itself to the power 1. */
const raised = (base: Node, by: Node): Node =>
  equals(by, one()) ? base : apply("power", [base, by]);

/** What `f` gives for each of `nodes`, or nothing if it gives nothing for one. */
function every(
  nodes: readonly Node[],
  f: (n: Node) => Node | undefined,
): Node[] | undefined {
  const results: Node[] = [];
  for (const n of nodes) {
    const result = f(n);
    if (!result) return undefined;
    results.push(result);
  }
  return results;
}
