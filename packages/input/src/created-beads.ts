import type { KeyHandler } from "./key-handler.js";
import type { Shorthand } from "./shorthand.js";
import type { Bead, Strand } from "./strand.js";

/** How many beads of each bead type, by name, are anywhere in the contents. */
function countBeads(root: Strand): Map<string, number> {
  const counts = new Map<string, number>();
  const visit = (value: unknown): void => {
    if (!Array.isArray(value)) {
      // An item of a slot array: its slots, by name.
      if (value !== null && typeof value === "object") {
        Object.values(value).forEach(visit);
      }
      return;
    }
    for (const element of value) {
      if (isBead(element)) {
        counts.set(element.type, (counts.get(element.type) ?? 0) + 1);
        Object.values(element.slots).forEach(visit);
      } else {
        // A row of a grid, or an item of a slot array.
        visit(element);
      }
    }
  };
  visit(root);
  return counts;
}

function isBead(value: unknown): value is Bead {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as Bead).type === "string" &&
    typeof (value as Bead).slots === "object"
  );
}

/**
 * Throws if an edit created a bead whose bead type the key handler or
 * shorthand that made it didn't declare. Beads are plain data with no
 * identity, so a bead counts as created when the edit leaves more beads of
 * its type than there were.
 */
export function checkCreatedBeads(
  before: Strand,
  after: Strand,
  maker: KeyHandler | Shorthand,
  kind: "key handler" | "shorthand",
): void {
  if (before === after) return;
  // Counting per bead type has a blind spot: an edit that deletes one bead
  // and creates another of the same type leaves the count unchanged, so the
  // created bead goes unnoticed even if its type isn't declared.
  const was = countBeads(before);
  const declared = new Set(maker.beadTypes.map((type) => type.name));
  for (const [type, count] of countBeads(after)) {
    if (count > (was.get(type) ?? 0) && !declared.has(type)) {
      throw new Error(
        `The ${kind} "${maker.name}" created a bead of the bead type "${type}", which it doesn't declare.`,
      );
    }
  }
}
