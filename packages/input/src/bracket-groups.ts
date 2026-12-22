import {
  strandAt,
  type Bead,
  type BeadPair,
  type Strand,
  type StructsParseResult,
} from "@bamboo-math/strands";

// Brackets that grow (ADR 0041). Brackets are chars of their own, typed one at
// a time, so nothing in the contents says which go together: the parse does.
// Whatever draws a strand (dom/draw.ts or static.ts) puts each grown pair and
// what's between them in one element, a bracket group, so that CSS can stretch
// the brackets to it. The contents stay flat; only the drawing is nested.

/** A pair of brackets to draw grown: their strand, and their indexes in it. */
export type BracketGroup = BeadPair;

/**
 * The pairs of brackets to draw grown: every pair the parse found, whatever
 * its brackets, with anything but chars between them. The innermost come
 * first, so a group is made before the one it's in.
 *
 * `parse` is called only when the contents have something a pair could grow
 * around.
 */
export function bracketGroups(
  root: Strand,
  parse: () => StructsParseResult | undefined,
): readonly BracketGroup[] {
  if (!mayGroup(root)) return [];
  return (parse()?.pairs ?? []).filter(({ path, open, close }) => {
    const strand = strandAt(root, path);
    return (
      !isStructure(strand[open]!) &&
      !isStructure(strand[close]!) &&
      strand.slice(open + 1, close).some(isStructure)
    );
  });
}

/** Whether any strand has a bead that isn't a char between two that are. */
function mayGroup(strand: Strand): boolean {
  const chars = [...strand.keys()].filter((i) => !isStructure(strand[i]!));
  // With only chars from the first to the last, there'd be this many of them.
  const count = chars.length && chars.at(-1)! - chars[0]! + 1;
  return (
    chars.length < count || strand.some((bead) => slotsOf(bead).some(mayGroup))
  );
}

/**
 * Whether a bead isn't a char. A pair with only chars between its brackets is
 * left as text, which is exactly as the font has it, kerning included.
 */
function isStructure(bead: Bead): boolean {
  return bead.type !== "char";
}

/** Every strand in a bead's slots, slot arrays included. */
function slotsOf(bead: Bead): Strand[] {
  const strands: Strand[] = [];
  const visit = (contents: unknown): void => {
    if (contents === null || typeof contents !== "object") return;
    if (!Array.isArray(contents)) Object.values(contents).forEach(visit);
    // An array is a strand of beads, or a slot array's items or rows.
    else if (contents.every(isBead)) strands.push(contents as Strand);
    else contents.forEach(visit);
  };
  Object.values(bead.slots).forEach(visit);
  return strands;
}

function isBead(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    "slots" in value
  );
}
