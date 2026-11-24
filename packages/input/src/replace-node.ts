import {
  bead,
  char,
  charOf,
  samePath,
  samePosition,
  strandAt,
  type Bead,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/strands";
import {
  equals,
  replaceAt,
  type Node,
  type PathStep as StructsPathStep,
} from "@math-libraries/structs";
import { replaceRange } from "./edit.js";
import type { Snapshot } from "./state.js";

/** Options for `replaceNode`. */
export interface ReplaceNodeOptions {
  /**
   * The parse result's root the path is in: the complete result, by default,
   * or a fragment's result when the contents didn't parse as a whole, as
   * `rangeAt` takes it.
   */
  root?: Node;
  /**
   * Whether a minus at the start of the replacement may turn the `+` before
   * the node into a `−`, and a replacement without one turn a `−` before or
   * at the start of the node into a `+`, as `2−3` becomes `2+1` rather than
   * `21`, and `2+3` becomes `2−1` rather than `2+−1`. Tried before writing the
   * replacement as it is.
   */
  flipOperator?: boolean;
}

/**
 * Replaces the beads a parsed node was written with by `beads`, so that the
 * contents parse as they did with the node replaced by what `beads` parse to
 * on their own (input ADR 0032). It tries, in order: with `flipOperator`,
 * folding a sign into the operator before the node; the beads as they are;
 * and the beads in round brackets, as `2^x` with −3 for its 2 is `(−3)^x`,
 * not `−3^x`. The first whose parse is the intended struct, ignoring how
 * things were written, is kept. A node already in brackets has what's inside
 * them replaced. The selection keeps its place, as with `replaceRange`.
 *
 * `parse` parses a root strand as the input does. Returns `undefined` when
 * there's no such node, its beads aren't in one strand, `beads` don't parse
 * on their own, or no way of writing them gives the intended struct.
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
