import type { Node } from "./node.js";

/**
 * Whether two trees are the same, ignoring style: `decimal("0.5")` equals
 * `fraction(1, 2)`. This is structural, not mathematical: `x + 1` does not
 * equal `1 + x`.
 */
export function equals(a: Node, b: Node): boolean {
  return same(a, b, true);
}

/** Whether two trees are the same, including how they were written. */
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
