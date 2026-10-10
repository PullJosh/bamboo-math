import type { BeadType } from "./bead-type.js";
import type { Bead } from "./strand.js";

/** The names of every bead type used anywhere in the contents. */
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
 * Throws if the contents hold a bead whose bead type isn't among
 * `beadTypes`, as when a key handler or shorthand creates a bead of a bead
 * type the input doesn't have (ADR 0011).
 */
export function checkKnownBeadTypes(
  contents: readonly Bead[],
  beadTypes: readonly BeadType[],
): void {
  const known = new Set(beadTypes.map((type) => type.name));
  for (const type of typesIn(contents)) {
    if (!known.has(type)) {
      throw new Error(
        `The bead type "${type}" isn't in the config's bead types.`,
      );
    }
  }
}
