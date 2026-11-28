import { caretAt } from "../../edit.js";
import { defineKeyHandler } from "../../key-handler.js";
import { editingSection, movingSection } from "../../shortcuts.js";
import { samePath, strandAt } from "@math-libraries/strands";
import { samePosition } from "../../strand-helpers.js";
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
 * AI-GENERATED DESCRIPTION: The key handler for Ctrl+Left and Ctrl+Right
 * (Option on a Mac), which moves the caret past one chunk, such as a whole
 * number, a function name or a fraction.
 *
 * The announcement reads the chunk it crossed. From inside a chunk it stops
 * at the chunk's edge. At the edge of a strand, or with a range selected, it
 * does what plain Left or Right does. The help screen lists it as "Move by
 * chunk".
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

// The head moves one Shift+arrow at a time, so the selection keeps the
// arrows' rules (ADR 0005, ADR 0006).
/**
 * AI-GENERATED DESCRIPTION: The key handler for Ctrl+Shift+Left and
 * Ctrl+Shift+Right (Option+Shift on a Mac), which extends the selection by
 * one chunk.
 *
 * The selection grows as it would from pressing Shift+Left or Shift+Right
 * until the head is past the chunk. At the edge of a strand, it does what
 * Shift+Left or Shift+Right does. The help screen lists it as "Select by
 * chunk".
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
 * AI-GENERATED DESCRIPTION: The key handler for Ctrl+Backspace and
 * Ctrl+Delete (Option on a Mac), which deletes the chunk before or after the
 * caret as one undo step.
 *
 * From inside a chunk it deletes up to the chunk's edge. At the edge of a
 * strand, or with a range selected, it does what {@link backspace} or
 * {@link forwardDelete} does. The help screen lists it as "Delete chunk".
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

/**
 * AI-GENERATED DESCRIPTION: The chunk keys: {@link moveByChunk},
 * {@link selectByChunk} and {@link deleteChunk}, in that order.
 */
export const chunkKeyHandlers = [moveByChunk, selectByChunk, deleteChunk];
