import type { Node } from "@bamboo-math/structs";

/**
 * Gives values to the letters in an expression, so it can be evaluated. To find
 * `a + 1` when `a` is `3`, the scope is `{ a: 3 }`. You pass one to
 * {@link evaluateFloat}, {@link evaluateExact} and many other functions.
 *
 * It's a plain object. Each key is a name, and each value is one of these:
 *
 * - a number, such as `3`. Decimals are taken exactly as written, so `0.1`
 *   means exactly 1/10 where an exact answer is worked out.
 * - an expression, such as `2b`. Letters in it get their values from the same
 *   scope.
 * - a function, made with `lambda` from `@bamboo-math/structs`, such as
 *   `x ↦ x²`.
 *
 * For a letter with a subscript, put `_` between them: the key for `x₁` is
 * `"x_1"`. `symbolKey` in `@bamboo-math/structs` gives you the key for any
 * symbol.
 *
 * @example
 * ```ts
 * import { evaluateFloat, type Scope } from "@bamboo-math/compute";
 * import { add, call, lambda, multiply, power } from "@bamboo-math/structs";
 *
 * const scope: Scope = {
 *   b: 3,
 *   a: multiply(2, "b"), // a = 2b
 *   f: lambda(["x"], power("x", 2)), // f(x) = x²
 * };
 * // a + f(2)
 * evaluateFloat(add("a", call("f", 2)), scope); // → 10
 * ```
 */
export type Scope = Readonly<Record<string, number | Node>>;
