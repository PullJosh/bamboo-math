import { defineKeyHandler } from "../../key-handler.js";

/**
 * AI-GENERATED DESCRIPTION: The key handler for Mod+Z, which restores the
 * contents and selection from before the latest undo step.
 *
 * The state it undoes is kept for {@link redo}. With nothing to undo, it
 * still takes the key press, so no later key handler sees it.
 */
export const undo = defineKeyHandler({
  keys: "Mod+z",
  handle: (_press, tx) => tx.undo(),
});

/**
 * AI-GENERATED DESCRIPTION: The key handler for Mod+Shift+Z and Ctrl+Y, which
 * restores the contents and selection that the latest {@link undo} took back.
 *
 * With nothing to redo, it still takes the key press.
 */
export const redo = defineKeyHandler({
  keys: ["Mod+Shift+z", "Ctrl+y"],
  handle: (_press, tx) => tx.redo(),
});

/** AI-GENERATED DESCRIPTION: {@link undo} and {@link redo}, in that order. */
export const undoKeyHandlers = [undo, redo];
