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

function isBead(value: object): value is { type: string; slots: object } {
  return (
    typeof (value as { type?: unknown }).type === "string" &&
    typeof (value as { slots?: unknown }).slots === "object"
  );
}

/**
 * AI-GENERATED DESCRIPTION: The name of a bead type that some bead uses but
 * that isn't among `beadTypes`, or `undefined` when every bead's type is
 * known. Beads inside slots are checked too, at any depth. When several
 * types are unknown, it returns one of them.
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
 * AI-GENERATED DESCRIPTION: Checks that every bead, at any depth, has one of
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
