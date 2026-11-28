import type { Node } from "./node.js";

/**
 * AI-GENERATED DESCRIPTION: Whether `a` and `b` are the same tree, ignoring
 * how they were written. Style is ignored at every level, so
 * `decimal("0.5")` equals `fraction(1, 2)` and `(x)` equals `x`.
 *
 * The comparison is structural. Trees that are equal as math but differ in
 * shape aren't equal: `x + 1` doesn't equal `1 + x`. Use {@link identical}
 * to compare style too, or {@link keyOf} for a string with the same notion
 * of equality.
 */
export function equals(a: Node, b: Node): boolean {
  return same(a, b, true);
}

/**
 * AI-GENERATED DESCRIPTION: Whether `a` and `b` are the same tree written
 * the same way, style included. `decimal("0.5")` and `fraction(1, 2)` aren't
 * identical, though they're {@link equals}.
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
