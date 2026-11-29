import {
  bead,
  char,
  samePath,
  strandAt,
  type Bead,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/strands";
import { charOf, samePosition } from "./strand-helpers.js";
import {
  equals,
  replaceAt,
  type Node,
  type PathStep as StructsPathStep,
} from "@math-libraries/structs";
import { replaceRange } from "./edit.js";
import type { Snapshot } from "./state.js";

/** AI-GENERATED DESCRIPTION: Options for {@link replaceNode}. */
export interface ReplaceNodeOptions {
  /**
   * AI-GENERATED DESCRIPTION: The struct that `path` starts from. Defaults to
   * the root of the complete parse result. Pass a fragment's root when the
   * contents didn't parse as a whole.
   */
  root?: Node;
  /**
   * AI-GENERATED DESCRIPTION: Whether the sign before the node may change to
   * absorb the replacement's sign. With it, replacing the 3 in `2+3` with
   * −1 gives `2−1` rather than `2+−1`, and replacing the 3 in `2−3` with −1
   * gives `2+1`. When the sign can't change, the replacement is written as
   * it is. Defaults to `false`.
   */
  flipOperator?: boolean;
}

// Input ADR 0032.
/**
 * AI-GENERATED DESCRIPTION: Replaces the beads one parsed node was written
 * with, so the contents mean what they did with that node swapped for what
 * `beads` mean on their own.
 *
 * It's for edits made by meaning rather than by typing, such as a drag that
 * changes a number. It tries these in order and keeps the first that parses
 * to the intended struct, ignoring how things were written:
 *
 * 1. With `options.flipOperator`, folding the replacement's sign into the
 *    operator before the node.
 * 2. The beads as they are.
 * 3. The beads in round brackets, so putting −3 in place of the 2 in `2^x`
 *    gives `(−3)^x`, not `−3^x`.
 *
 * When the node is already in brackets, only what's inside them is replaced.
 * The selection keeps its place, as with {@link replaceRange}.
 *
 * Returns `undefined` when there's no node at `path`, the node's beads aren't
 * all in one strand, `beads` don't parse on their own, or none of the ways of
 * writing them parses as intended.
 *
 * @param path - The path to the node in the parse result's struct.
 * @param parse - Parses a root strand the way the input does.
 */
export function replaceNode<S extends Snapshot>(
  state: S,
  path: readonly StructsPathStep[],
  beads: readonly Bead[],
  parse: (root: Strand) => StructsParseResult | undefined,
  options: ReplaceNodeOptions = {},
): S | undefined {
  const parsed = parse(state.root);
  const top = options.root ?? parsed?.result;
  if (!parsed || !top) return undefined;
  const found = parsed.rangeAt(path, top);
  if (!found) return undefined;
  const { start, end } = found.inner ?? found;
  if (!samePath(start.path, end.path)) return undefined;
  const replacement = parse([...beads])?.result;
  if (!replacement) return undefined;
  const intended = replaceAt(top, path, replacement);
  /** Where the root the path is in starts, for a fragment's. */
  const fragmentStart = parsed.fragments.find((f) => f.result === top)?.range
    .start;

  const strand = strandAt(state.root, start.path);
  const at = (gap: number) => charOf(strand[gap]);
  const signed = isMinus(charOf(beads[0]));
  const candidates: { from: number; to: number; beads: readonly Bead[] }[] = [];
  if (options.flipOperator) {
    const before = at(start.gap - 1);
    if (signed && before === "+") {
      candidates.push({ from: start.gap - 1, to: end.gap, beads });
    }
    if (signed && isMinus(before)) {
      candidates.push({
        from: start.gap - 1,
        to: end.gap,
        beads: [plus(), ...beads.slice(1)],
      });
    }
    if (!signed && isMinus(at(start.gap)) && start.gap > 0) {
      candidates.push({
        from: start.gap,
        to: end.gap,
        beads: [plus(), ...beads],
      });
    }
  }
  candidates.push(
    { from: start.gap, to: end.gap, beads },
    {
      from: start.gap,
      to: end.gap,
      beads: [charBead("("), ...beads, charBead(")")],
    },
  );

  for (const candidate of candidates) {
    if (candidate.from < 0) continue;
    const next = replaceRange(
      state,
      { path: start.path, start: candidate.from, end: candidate.to },
      candidate.beads,
    );
    const reparsed = parse(next.root);
    const result =
      fragmentStart === undefined
        ? reparsed?.result
        : reparsed?.fragments.find((f) =>
            samePosition(f.range.start, fragmentStart),
          )?.result;
    if (result && equals(result, intended)) return next;
  }
  return undefined;
}

const isMinus = (value: string | undefined) => value === "−" || value === "-";
const charBead = (value: string) => bead(char, { value });
const plus = () => charBead("+");
