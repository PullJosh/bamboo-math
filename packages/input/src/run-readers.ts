import type { Bead } from "@math-libraries/strands";
import type { Context } from "@math-libraries/structs";
import type { ReadingConfig } from "./config.js";
import type { EditDirection } from "./structure-edits.js";

// Run-reader machinery shared by the chunk keys and pointer gestures. The
// built-in run readers are in the `screenReader` plugin
// (`plugins/screen-reader/run-readers.ts`).

/**
 * AI-GENERATED DESCRIPTION: The parts of an {@link InputConfig} that
 * {@link chunkBoundary} uses: the run readers and the grammar.
 */
export type ChunkConfig = Pick<ReadingConfig, "runReaders" | "grammar">;

// ADR 0017.
/**
 * AI-GENERATED DESCRIPTION: Finds the next chunk boundary from a gap in a
 * strand, in `direction`, for the chunk keys.
 *
 * A chunk is a run of beads that a run reader reads as one, such as "120"
 * or "sin", or else a single bead. Runs are found the same way reading finds
 * them, scanning from the start of the strand, so a name is a chunk exactly
 * when it's read as one. From inside a run, the boundary is that run's edge.
 * Returns `undefined` when `offset` is already at the edge of the strand in
 * that direction.
 *
 * @param offset - The gap the caret is at.
 * @param structsContext - Decides which names are functions. Defaults to the
 *   known functions.
 */
export function chunkBoundary(
  strand: readonly Bead[],
  offset: number,
  direction: EditDirection,
  config: ChunkConfig,
  structsContext?: Context,
): number | undefined {
  const { runReaders, grammar } = config;
  const context = {
    verbosity: "verbose" as const,
    ancestors: [],
    ...(grammar && { grammar }),
    ...(structsContext && { structsContext }),
  };
  // The bead the caret moves across first.
  const crossed = direction === "forward" ? offset : offset - 1;
  if (crossed < 0 || crossed >= strand.length) return undefined;
  let start = 0;
  for (;;) {
    let length = 1;
    for (const runReader of runReaders) {
      const run = runReader.read(strand, start, context);
      if (run && run.length > 0) {
        length = run.length;
        break;
      }
    }
    const end = Math.min(start + length, strand.length);
    if (crossed < end) return direction === "forward" ? end : start;
    start = end;
  }
}
