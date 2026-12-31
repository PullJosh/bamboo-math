import type { BeadType } from "./bead-type.js";
import type { Bead } from "./strand.js";

/** The names of every bead type used anywhere in the beads. */
function typesIn(beads: readonly Bead[]): Set<string> {
  const types = new Set<string>();
  const visit = (value: unknown): void => {
    if (value === null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (isBead(value)) {
      types.add(value.type);
      Object.values(value.slots).forEach(visit);
      return;
    }
    // An item of a slot array: its slots, by name.
    Object.values(value).forEach(visit);
  };
  visit(beads);
  return types;
}

export function isBead(
  value: object,
): value is { type: string; slots: object } {
  return (
    typeof (value as { type?: unknown }).type === "string" &&
    typeof (value as { slots?: unknown }).slots === "object"
  );
}

/**
 * Finds a kind of bead that you don't support in a piece of typed math. Use it
 * on math from elsewhere, such as saved or pasted math, before you hand it to
 * code that only knows certain kinds.
 *
 * It looks at every bead, including those inside other beads, such as in a
 * fraction's numerator.
 *
 * @param beads The math to check.
 * @param beadTypes The kinds of bead you support, such as {@link char} and
 *   {@link fraction}.
 * @returns The name of an unsupported kind, such as `"matrix"`, or `undefined`
 *   if there's nothing you don't support. If there are several, you get one of
 *   them.
 *
 * @example
 * ```ts
 * import {
 *   bead,
 *   char,
 *   chars,
 *   fraction,
 *   matrix,
 *   unknownBeadType,
 * } from "@bamboo-math/strands";
 *
 * const supported = [char, fraction];
 *
 * unknownBeadType(chars("x+1"), supported); // → undefined
 * unknownBeadType([bead(matrix)], supported); // → "matrix"
 * ```
 */
export function unknownBeadType(
  beads: readonly Bead[],
  beadTypes: readonly BeadType[],
): string | undefined {
  const known = new Set(beadTypes.map((type) => type.name));
  return [...typesIn(beads)].find((type) => !known.has(type));
}

// Input ADR 0011.
/**
 * Checks that every bead, at any depth, has one of
 * `beadTypes`, and throws if one doesn't. Use it to catch beads made by
 * code, such as a key handler or shorthand, whose bead type the input
 * wasn't given.
 *
 * @throws {Error} If any bead's type isn't among `beadTypes`. The message
 * names the type.
 */
export function checkKnownBeadTypes(
  beads: readonly Bead[],
  beadTypes: readonly BeadType[],
): void {
  const type = unknownBeadType(beads, beadTypes);
  if (type !== undefined) {
    throw new Error(
      `The bead type "${type}" isn't in the config's bead types.`,
    );
  }
}
