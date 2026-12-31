import type { Node } from "./node.js";

/**
 * Checks whether two pieces of math are the same, no matter how each was
 * written. For example, ½ equals 0.5, and `(x)` equals `x`.
 *
 * It doesn't do any algebra, so math that's only equal once you work it out
 * doesn't count: `x + 1` doesn't equal `1 + x`.
 *
 * To also compare how the two were written, use {@link identical}. To look math
 * up in a `Map` or remove duplicates, use {@link keyOf}.
 *
 * @param a - The first piece of math.
 * @param b - The second piece of math.
 *
 * @example
 * ```ts
 * import { add, decimal, equals, fraction } from "@bamboo-math/structs";
 *
 * equals(decimal("0.5"), fraction(1, 2)); // → true
 * equals(add("x", 1), add(1, "x")); // → false
 * ```
 */
export function equals(a: Node, b: Node): boolean {
  return same(a, b, true);
}

/**
 * Checks whether two pieces of math are the same and were also written the same
 * way. For example, ½ and 0.5 have the same value, but they aren't identical,
 * and neither are `(x)` and `x`. To ignore how they were written, which is more
 * often what you want, use {@link equals}.
 *
 * @param a - The first piece of math.
 * @param b - The second piece of math.
 *
 * @example
 * ```ts
 * import { decimal, fraction, identical } from "@bamboo-math/structs";
 *
 * identical(decimal("0.5"), fraction(1, 2)); // → false
 * identical(decimal("0.5"), decimal("0.5")); // → true
 * ```
 */
export function identical(a: Node, b: Node): boolean {
  return same(a, b, false);
}

function same(a: unknown, b: unknown, ignoreStyle: boolean): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return (
      a.length === other.length &&
      a.every((item, i) => same(item, other[i], ignoreStyle))
    );
  }
  const keys = (record: object) =>
    Object.keys(record).filter(
      (key) =>
        (record as Record<string, unknown>)[key] !== undefined &&
        !(ignoreStyle && key === "style"),
    );
  const aKeys = keys(a);
  const bKeys = keys(b);
  return (
    aKeys.length === bKeys.length &&
    aKeys.every((key) =>
      same(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
        ignoreStyle,
      ),
    )
  );
}
