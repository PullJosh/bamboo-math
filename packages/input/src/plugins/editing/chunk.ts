import { caretAt } from "../../edit.js";
import { defineKeyHandler } from "../../key-handler.js";
import { editingSection, movingSection } from "../../shortcuts.js";
import { samePath, samePosition, strandAt } from "@math-libraries/strands";
import { chunkBoundary } from "../../run-readers.js";
import { backspace, forwardDelete } from "./delete.js";

// The chunk keys (ADR 0017): the platform's keys for moving by word,
// Ctrl+Left/Right, or Option+Left/Right on a Mac, move past one chunk, a bead
// or a run of beads that a run reader reads as one, such as "120" or "sin".
// Chunks are found with `chunkBoundary` from the input's run readers,
// grammar and structs context, so what is read as one is moved as one.

const left = { key: "Ctrl+ArrowLeft", mac: "Alt+ArrowLeft" };
const right = { key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" };

/**
 * Move by chunk: moves the caret past one chunk, and the default
 * announcement reads what it crossed. From the middle of a run it stops at
 * the run's edge. At a strand's edge, or with a range selected, it does what
 * plain Left or Right does.
 */
export const moveByChunk = defineKeyHandler({
  help: { name: "Move by chunk", section: movingSection },
  keys: [left, right],
  handle: (press, tx) => {
    const key = press.key === "ArrowLeft" ? "ArrowLeft" : "ArrowRight";
    const { anchor, head } = tx.state.selection;
    const boundary = samePosition(anchor, head)
      ? chunkBoundary(
          strandAt(tx.state.root, head.path),
          head.gap,
          key === "ArrowLeft" ? "backward" : "forward",
          tx.config,
          tx.structsContext,
        )
      : undefined;
    if (boundary === undefined) {
      tx.move(key);
      return;
    }
    tx.select(caretAt({ path: head.path, gap: boundary }));
  },
});

/**
 * Select by chunk: extends the selection by one chunk, moving its head past
 * it in the head's strand. The head goes one Shift+Left or Shift+Right at a
 * time, so the selection follows the same rules as with the arrows (ADR
 * 0005, ADR 0006). At a strand's edge, it does what Shift+Left or
 * Shift+Right does.
 */
export const selectByChunk = defineKeyHandler({
  help: { name: "Select by chunk", section: movingSection },
  keys: [
    { key: `Shift+${left.key}`, mac: `Shift+${left.mac}` },
    { key: `Shift+${right.key}`, mac: `Shift+${right.mac}` },
  ],
  handle: (press, tx) => {
    const key = press.key === "ArrowLeft" ? "ArrowLeft" : "ArrowRight";
    const { head } = tx.state.selection;
    const boundary = chunkBoundary(
      strandAt(tx.state.root, head.path),
      head.gap,
      key === "ArrowLeft" ? "backward" : "forward",
      tx.config,
      tx.structsContext,
    );
    if (boundary === undefined) {
      tx.move(key, { shift: true });
      return;
    }
    for (let steps = Math.abs(boundary - head.gap); steps > 0; steps--) {
      tx.move(key, { shift: true });
      const moved = tx.state.selection.head;
      if (!samePath(moved.path, head.path) || moved.gap === boundary) return;
    }
  },
});

/**
 * Delete chunk: Ctrl+Backspace/Delete, or Option on a Mac, deletes the chunk
 * beside the caret, as one undo step. From the middle of a run, it deletes
 * up to the run's edge. At a strand's edge, or with a range selected, it
 * does what plain Backspace or Delete does.
 */
export const deleteChunk = defineKeyHandler({
  help: { name: "Delete chunk", section: editingSection },
  keys: [
    { key: "Ctrl+Backspace", mac: "Alt+Backspace" },
    { key: "Ctrl+Delete", mac: "Alt+Delete" },
  ],
  handle: (press, tx) => {
    const forward = press.key === "Delete";
    const { anchor, head } = tx.state.selection;
    const boundary = samePosition(anchor, head)
      ? chunkBoundary(
          strandAt(tx.state.root, head.path),
          head.gap,
          forward ? "forward" : "backward",
          tx.config,
          tx.structsContext,
        )
      : undefined;
    if (boundary === undefined) {
      (forward ? forwardDelete : backspace).handle(press, tx);
      return;
    }
    tx.delete({
      kind: "strand",
      path: head.path,
      start: Math.min(head.gap, boundary),
      end: Math.max(head.gap, boundary),
      direction: "ltr",
    });
  },
});

/** The chunk keys: moving, selecting and deleting by chunk. */
export const chunkKeyHandlers = [moveByChunk, selectByChunk, deleteChunk];
