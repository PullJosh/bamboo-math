import {
  samePath,
  strandAt,
  type Bead,
  type LocatedNode,
  type PathStep,
  type Strand,
  type StructsParseResult,
} from "@bamboo-math/strands";
import { charOf } from "./strand-helpers.js";
import { bracketPairs, type BeadAnchor } from "./view.js";

// Brackets that grow (ADR 0041). Brackets are chars of their own, typed one at
// a time, so nothing in the contents says which go together: the parse does.
// Whatever draws a strand (dom/draw.ts or static.ts) puts each grown pair and
// what's between them in one element, a bracket group, so that CSS can stretch
// the brackets to it. The contents stay flat; only the drawing is nested.

/** A pair of brackets to draw grown: their strand, and their indexes in it. */
export interface BracketGroup {
  path: readonly PathStep[];
  open: number;
  close: number;
}

/** The chars that open a pair, and the chars that close one. */
const opening = new Set(["(", "[", "{", "|"]);
const closing = new Set([")", "]", "}"]);

/**
 * A node's pairs of brackets, each its opening bead and its closing bead:
 * the brackets around it, and any among its own beads, as in `|a|` and
 * `sin(x)`, or `−(1/2)`, which is one number.
 */
function pairsOf(root: Strand, n: LocatedNode): [BeadAnchor, BeadAnchor][] {
  const pairs = bracketPairs(n);
  const { path } = n.range.start;
  const strand = strandAt(root, path);
  /** The own brackets opened and not yet closed. */
  const open: number[] = [];
  for (const { start, end } of n.own.runs) {
    if (!samePath(start.path, path)) continue;
    for (let index = start.gap; index < end.gap; index++) {
      const value = charOf(strand[index]) ?? "";
      const last = open.at(-1);
      // A bar closes the bar it follows, or else opens.
      const closes =
        value === "|"
          ? last !== undefined && charOf(strand[last]) === "|"
          : closing.has(value);
      if (closes && last !== undefined) {
        open.pop();
        pairs.push([
          { path, index: last },
          { path, index },
        ]);
      } else if (opening.has(value)) {
        open.push(index);
      }
    }
  }
  return pairs;
}

/**
 * The pairs of brackets to draw grown: those the parse pairs up around
 * anything but chars. The innermost come first, so a group
 * is made before the one it's in.
 *
 * `parse` is called only when the contents have such brackets to look for.
 */
export function bracketGroups(
  root: Strand,
  parse: () => StructsParseResult | undefined,
): BracketGroup[] {
  if (!mayGroup(root)) return [];
  const groups = new Map<string, BracketGroup>();
  for (const n of parse()?.nodes() ?? []) {
    for (const [{ path, index: open }, { index: close }] of pairsOf(root, n)) {
      if (
        !strandAt(root, path)
          .slice(open + 1, close)
          .some(isStructure)
      )
        continue;
      groups.set(JSON.stringify([path, open, close]), { path, open, close });
    }
  }
  return [...groups.values()].sort(
    (a, b) => a.close - a.open - (b.close - b.open),
  );
}

/** Whether any strand has an opening bracket and a bead that isn't a char after it. */
function mayGroup(strand: Strand): boolean {
  const open = strand.findIndex((bead) => opening.has(charOf(bead) ?? ""));
  if (open !== -1 && strand.slice(open + 1).some(isStructure)) return true;
  return strand.some((bead) => slotsOf(bead).some(mayGroup));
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
