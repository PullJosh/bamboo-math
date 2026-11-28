import type { Node } from "@math-libraries/structs";

/**
 * AI-GENERATED DESCRIPTION: The values of the symbols and functions in an
 * expression, for the functions that evaluate one, such as
 * {@link evaluateFloat} and {@link evaluateExact}.
 *
 * Each key is a symbol's key from `symbolKey` in `@math-libraries/structs`,
 * which is its name, with `_` and the subscript after it for a subscripted
 * symbol: `x₁` is `"x_1"`. Each value is a number, or a node that is itself
 * evaluated in the same scope. A node can be an expression for a symbol, so
 * `a` can be `2b`, or a lambda for a function, so `f` can be `x ↦ x²`. A
 * number is read as it's written in decimal, so `0.1` is exactly `1/10`.
 *
 * @example
 * ```ts
 * import { evaluateFloat, type Scope } from "@math-libraries/compute";
 * import { add, call, lambda, multiply, power } from "@math-libraries/structs";
 *
 * const scope: Scope = { a: multiply(2, "b"), b: 3, f: lambda(["x"], power("x", 2)) };
 * evaluateFloat(add("a", call("f", 2)), scope); // → 10
 * ```
 */
export type Scope = Readonly<Record<string, number | Node>>;
