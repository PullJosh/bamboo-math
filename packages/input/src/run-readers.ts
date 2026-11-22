import type { Bead } from "@math-libraries/strands";
import type { Context } from "@math-libraries/structs";
import type { ReadingConfig } from "./config.js";
import type { EditDirection } from "./structure-edits.js";

// Run-reader machinery shared by the chunk keys and pointer gestures. The
// built-in run readers are in the `screenReader` plugin
// (`plugins/screen-reader/run-readers.ts`).

/**
 * What finding chunks needs from a config: the run readers, and the grammar
 * they find names with.
 */
export type ChunkConfig = Pick<ReadingConfig, "runReaders" | "grammar">;

/**
 * The next chunk boundary from a caret offset in a strand, for the chunk
 * keys (ADR 0017). A chunk is a run that a run reader reads as one, or else
 * one bead; runs are found as reading finds them, names with the config's
 * grammar and the structs context's functions, scanning from the strand's
 * start with the first matching run reader taking each run. From inside a
 * run, the boundary is the run's edge. Returns `undefined` at the strand's
 * edge in that direction.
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
