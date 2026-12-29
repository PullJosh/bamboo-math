import { defineKeyHandler } from "../../key-handler.js";

/**
 * The key handler for Mod+Z, which restores the
 * contents and selection from before the latest undo step.
 *
 * The state it undoes is kept for {@link redo}. With nothing to undo, it
 * still takes the key press, so no later key handler sees it.
 */
export const undo = defineKeyHandler({
  keys: "Mod+z",
  inTextModes: true,
  handle: (_press, tx) => tx.undo(),
});

/**
 * The key handler for Mod+Shift+Z and Ctrl+Y, which
 * restores the contents and selection that the latest {@link undo} took back.
 *
 * With nothing to redo, it still takes the key press.
 */
export const redo = defineKeyHandler({
  keys: ["Mod+Shift+z", "Ctrl+y"],
  inTextModes: true,
  handle: (_press, tx) => tx.redo(),
});

/** {@link undo} and {@link redo}, in that order. */
export const undoKeyHandlers = [undo, redo];
