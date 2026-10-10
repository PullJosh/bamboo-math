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
 * The name of a bead type used in the beads, however deeply, that isn't
 * among `beadTypes`, or `undefined` if there's none.
 */
export function unknownBeadType(
  beads: readonly Bead[],
  beadTypes: readonly BeadType[],
): string | undefined {
  const known = new Set(beadTypes.map((type) => type.name));
  return [...typesIn(beads)].find((type) => !known.has(type));
}

/**
 * Throws if the beads hold a bead whose bead type isn't among `beadTypes`, as
 * when a key handler or shorthand creates a bead of a bead type the input
 * doesn't have (ADR 0011).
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
