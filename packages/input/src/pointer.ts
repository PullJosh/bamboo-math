import type { Context } from "@math-libraries/structs";
import { chunkBoundary, type ChunkConfig } from "./run-readers.js";
import {
  samePath,
  strandAt,
  type PathStep,
  type Position,
  type Strand,
} from "@math-libraries/strands";
import { sharedDepth } from "./strand-helpers.js";
import { compare } from "./range.js";
import type { Selection } from "./selection.js";

// What pointer gestures do to the selection, given positions already found on
// the drawn page (ADR 0024). Finding them is left to `@math-libraries/input/dom`.

/**
 * The selection a drag or Shift+click from `anchor` to `hit` makes. Where
 * `hit` is inside a bead off the anchor's path, the head goes to the gap
 * beside that bead in the anchor's path, on the side away from the anchor,
 * as a Shift move would (ADR 0005, ADR 0006). In a different slot of the
 * anchor's own bead, which gives a slot range, it stays where it hit.
 */
export function selectTo(anchor: Position, hit: Position): Selection {
  const depth = sharedDepth(anchor.path, hit.path);
  const into = hit.path[depth];
  if (!into) return { anchor, head: hit };
  const from = anchor.path[depth];
  if (from?.bead === into.bead) return { anchor, head: hit };
  const after = from ? from.bead < into.bead : anchor.gap <= into.bead;
  const head = {
    path: hit.path.slice(0, depth),
    gap: after ? into.bead + 1 : into.bead,
  };
  return { anchor, head };
}

/**
 * Selects the chunk holding the bead at `index` in the strand at `path`, as a
 * double-click does: that bead, or the run of beads a run reader reads as one
 * with it.
 */
export function selectChunk(
  root: Strand,
  path: readonly PathStep[],
  index: number,
  config: ChunkConfig,
  structsContext?: Context,
): Selection {
  const strand = strandAt(root, path);
  const start = chunkBoundary(
    strand,
    index + 1,
    "backward",
    config,
    structsContext,
  )!;
  const end = chunkBoundary(strand, index, "forward", config, structsContext)!;
  return {
    anchor: { path: [...path], gap: start },
    head: { path: [...path], gap: end },
  };
}

/**
 * The selection a drag to `hit` makes after a double-click or triple-click
 * selected `unit`, a run of one strand: the unit stays selected, and the
 * selection grows from it to `hit` by whole chunks, from its start going
 * forward and from its end going backward.
 */
export function growTo(
  root: Strand,
  unit: Selection,
  hit: Position,
  config: ChunkConfig,
  structsContext?: Context,
): Selection {
  const path = unit.anchor.path;
  const start = { path, gap: Math.min(unit.anchor.gap, unit.head.gap) };
  const end = { path, gap: Math.max(unit.anchor.gap, unit.head.gap) };
  // Positions in different slots of one bead compare as level: either way,
  // their range covers both slots whole.
  const backward = compare(hit, start, sharedDepth(hit.path, start.path)) < 0;
  const anchor = backward ? end : start;
  const { head } = selectTo(anchor, hit);
  if (!backward && samePath(head.path, path) && head.gap <= end.gap) {
    return { anchor: start, head: end };
  }
  const strand = strandAt(root, head.path);
  return {
    anchor,
    head: {
      path: head.path,
      gap: chunkEdge(strand, head.gap, backward, config, structsContext),
    },
  };
}

/**
 * The gap itself if it's between chunks, or else the edge of the chunk it's
 * in: its start if `backward`, its end otherwise.
 */
function chunkEdge(
  strand: Strand,
  gap: number,
  backward: boolean,
  config: ChunkConfig,
  structsContext?: Context,
): number {
  const boundary = (offset: number, direction: "forward" | "backward") =>
    chunkBoundary(strand, offset, direction, config, structsContext)!;
  if (backward) {
    if (gap === 0) return gap;
    const end = boundary(gap - 1, "forward");
    return end > gap ? boundary(gap, "backward") : gap;
  }
  if (gap === strand.length) return gap;
  const start = boundary(gap + 1, "backward");
  return start < gap ? boundary(gap, "forward") : gap;
}
