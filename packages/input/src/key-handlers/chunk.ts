import { caretAt } from "../edit.js";
import { defineKeyHandler } from "../key-handler.js";
import { samePosition, strandAt } from "../position.js";
import { chunkBoundary } from "../run-readers.js";

// The chunk keys (ADR 0017): the platform's keys for moving by word,
// Ctrl+Left/Right, or Option+Left/Right on a Mac, move past one chunk, a bead
// or a run of beads that a run reader reads as one, such as "120" or "sin".
// Chunks are found with `chunkBoundary` from the input's run readers, so what
// is read as one is moved as one.

const left = { key: "Ctrl+ArrowLeft", mac: "Alt+ArrowLeft" };
const right = { key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" };

/**
 * Move by chunk: moves the caret past one chunk, and the default
 * announcement reads what it crossed. From the middle of a run it stops at
 * the run's edge. At a strand's edge, or with a range selected, it does what
 * plain Left or Right does.
 */
export const moveByChunk = defineKeyHandler({
  keys: [left, right],
  handle: (press, tx) => {
    const key = press.key === "ArrowLeft" ? "ArrowLeft" : "ArrowRight";
    const { anchor, head } = tx.state.selection;
    const boundary = samePosition(anchor, head)
      ? chunkBoundary(
          strandAt(tx.state.root, head.path),
          head.gap,
          key === "ArrowLeft" ? "backward" : "forward",
          tx.runReaders,
        )
      : undefined;
    if (boundary === undefined) {
      tx.move(key);
      return;
    }
    tx.select(caretAt({ path: head.path, gap: boundary }));
  },
});

/** The chunk keys: moving, selecting and deleting by chunk. */
export const chunkKeyHandlers = [moveByChunk];
