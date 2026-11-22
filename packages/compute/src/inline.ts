import { substituteAll, type Node, symbolKey } from "@math-libraries/structs";
import { carryOut } from "./differentiate.js";
import type { Scope } from "./scope.js";
import { mapChildren } from "./walk.js";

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
