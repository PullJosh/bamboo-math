import {
  add,
  canonicalShape,
  equals,
  freeSymbols,
  integer,
  multiply,
  substitute,
  substituteAll,
  symbol,
  type Node,
  type SymbolNode,
  symbolKey,
} from "@bamboo-math/structs";
import { carryOut } from "./differentiate.js";
import { evaluateFloat } from "./float.js";
import { termCount, type OverIndex } from "./overIndex.js";
import type { Scope } from "./scope.js";
import { mapChildren, rewriteBottomUp } from "./walk.js";

/**
 * The most terms of sums and products over an index that are written out in
 * one expression, all told.
 */
const maxWritten = 100;

/**
 * `node` with every definition and function from `scope` written out:
 * `f(2x)` with `f(t) = 1/t` is `1/(2x)`, and `f′` with `f(t) = t³` is
 * `t ↦ 3t²`'s body put in. Symbols the scope gives as numbers stay as they
 * are, and so do the symbols in `hidden`, such as a variable a compiled
 * function is given, which hides any value the scope gives it.
 *
 * A function's body has its derivatives carried out before its arguments
 * are put in, since `d/dt t³` at t = 2x is not `d/d(2x) (2x)³`. A
 * derivative's variables hide the scope inside it too. A definition that
 * refers back to itself gives nothing.
 *
 * A sum or a product over an index is written out term by term, `∑_{n=1}^3
 * xⁿ` as `x¹ + x² + x³`, so that what reads the result needs to know nothing
 * of them. One with too many terms, or with bounds that aren't whole numbers
 * or depend on `hidden`, stays as it is, with its definitions written out.
 */
export function inline(
  node: Node,
  scope: Scope,
  hidden: readonly string[] = [],
): Node | undefined {
  /** Thrown to stop at a definition that refers back to itself. */
  const circular = Symbol("circular");

  const walk = (
    n: Node,
    hide: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ): Node => {
    const each = (nodes: readonly Node[]) =>
      nodes.map((child) => walk(child, hide, pending));
    switch (n.kind) {
      case "symbol": {
        const name = symbolKey(n);
        if (hide.has(name)) return n;
        const value = scope[name];
        if (value === undefined || typeof value === "number") return n;
        if (value.kind === "lambda") return n;
        if (pending.has(name)) throw circular;
        return walk(value, base, new Set(pending).add(name));
      }
      case "apply":
      case "relation":
        return mapChildren(n, (child) => walk(child, hide, pending));
      case "summation":
      case "product":
        return overIndex(n, hide, pending);
      case "derivative": {
        const inner = new Set([...hide, ...n.variables.map(symbolKey)]);
        return { ...n, body: walk(n.body, inner, pending) };
      }
      case "functionDerivative": {
        const fn = functionOf(n.function, hide, pending);
        return fn ? { ...n, function: fn } : n;
      }
      case "call": {
        const args = each(n.args);
        const fn =
          n.function.kind === "functionDerivative"
            ? walk(n.function, hide, pending)
            : functionOf(n.function, hide, pending);
        if (fn?.kind !== "lambda" || fn.params.length !== args.length) {
          return { ...n, function: fn ?? n.function, args };
        }
        // Derivatives in the body are carried out before its arguments go
        // in, which `substituteAll` refuses to do inside one.
        const body = carryOut(fn.body);
        return substituteAll(
          body,
          fn.params.map((p, i) => [p, args[i]!] as const),
        );
      }
      default:
        return n;
    }
  };

  /** How many more terms may be written out. */
  let room = maxWritten;

  const overIndex = (
    n: OverIndex,
    hide: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ): Node => {
    const lower = walk(n.bounds.lower, hide, pending);
    const upper = walk(n.bounds.upper, hide, pending);
    const terms = termsOf(n, lower, upper, hide);
    if (terms) {
      room -= terms.length;
      const written = terms.map((term) => walk(term, hide, pending));
      if (written.length === 1) return written[0]!;
      if (n.kind === "summation") {
        return written.length === 0 ? integer(0) : add(...written);
      }
      return written.length === 0 ? integer(1) : multiply(...written);
    }
    const [variable, body] = unclashing(n);
    const inner = new Set([...hide, symbolKey(variable)]);
    return {
      ...n,
      variable,
      bounds: { lower, upper },
      body: walk(body, inner, pending),
    };
  };

  /** The terms of a sum or a product, if it can be written out. */
  const termsOf = (
    n: OverIndex,
    lower: Node,
    upper: Node,
    hide: ReadonlySet<string>,
  ): Node[] | undefined => {
    const inBounds = [lower, upper].flatMap((bound) => freeSymbols(bound));
    if (inBounds.some((s) => hide.has(symbolKey(s)))) return undefined;
    const [from, to] = [lower, upper].map((b) => evaluateFloat(b, scope)) as [
      number,
      number,
    ];
    if (!Number.isInteger(from) || !Number.isInteger(to)) return undefined;
    if (termCount(from, to) > room) return undefined;
    try {
      return Array.from({ length: termCount(from, to) }, (_, i) =>
        // A number in place of the index can leave a −n as a −(2).
        rewriteBottomUp(
          substitute(n.body, n.variable, integer(from + i)),
          canonicalShape,
        ),
      );
    } catch (error) {
      // A number can't go in for a derivative's variable, as in ∑ d/dn n².
      if (error instanceof TypeError) return undefined;
      throw error;
    }
  };

  /**
   * The index and body of a sum or a product, with the index renamed if a
   * definition that may be written out in the body has the same symbol in it.
   */
  const unclashing = (n: OverIndex): [SymbolNode, Node] => {
    const defined = Object.values(scope).flatMap((value) =>
      typeof value === "number" ? [] : freeSymbols(value),
    );
    if (!defined.some((s) => equals(s, n.variable)))
      return [n.variable, n.body];
    const taken = [...defined, ...freeSymbols(n.body)];
    for (let i = 1; ; i++) {
      const renamed = symbol(n.variable.name, i);
      if (taken.some((s) => equals(s, renamed))) continue;
      if (scope[symbolKey(renamed)] !== undefined) continue;
      try {
        return [renamed, substitute(n.body, n.variable, renamed)];
      } catch (error) {
        if (error instanceof TypeError) return [n.variable, n.body];
        throw error;
      }
    }
  };

  /**
   * The function `fn` names, as a lambda with its body written out, if it
   * names one from the scope or is one; a known constant as it is.
   */
  const functionOf = (
    fn: Node,
    hide: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ): Node | undefined => {
    let lambda: Node | undefined = fn;
    let name: string | undefined;
    if (fn.kind === "symbol") {
      name = symbolKey(fn);
      if (hide.has(name)) return undefined;
      const value = scope[name];
      lambda = typeof value === "number" ? undefined : value;
      if (lambda && pending.has(name)) throw circular;
    }
    if (lambda?.kind !== "lambda")
      return fn.kind === "constant" ? fn : undefined;
    // A definition's body sees its own parameters, but nothing else hidden.
    const params = new Set([...base, ...lambda.params.map(symbolKey)]);
    const inner = name ? new Set(pending).add(name) : pending;
    return { ...lambda, body: walk(lambda.body, params, inner) };
  };

  const base: ReadonlySet<string> = new Set(hidden);
  try {
    return walk(node, base, new Set());
  } catch (error) {
    if (error === circular) return undefined;
    throw error;
  }
}
