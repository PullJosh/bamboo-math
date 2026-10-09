import { defineKeyHandler } from "../key-handler.js";

/**
 * Undo, with Mod+Z: brings back the contents and selection from before the
 * latest undo step, and keeps the state it leaves to redo. Does nothing, but
 * still takes the press, when there is nothing to undo.
 */
export const undo = defineKeyHandler({
  name: "undo",
  keys: "Mod+z",
  beadTypes: [],
  undo: "none",
  handle(_press, state) {
    const { undo, redo } = state.history;
    const step = undo.at(-1);
    if (!step) return state;
    return {
      root: step.root,
      selection: step.selection,
      history: {
        undo: undo.slice(0, -1),
        redo: [...redo, { root: state.root, selection: state.selection }],
      },
    };
  },
});

/**
 * Redo, with Mod+Shift+Z or Ctrl+Y: brings back the contents and selection
 * the latest undo took back. Does nothing, but still takes the press, when
 * there is nothing to redo.
 */
export const redo = defineKeyHandler({
  name: "redo",
  keys: ["Mod+Shift+z", "Ctrl+y"],
  beadTypes: [],
  undo: "none",
  handle(_press, state) {
    const { undo, redo } = state.history;
    const step = redo.at(-1);
    if (!step) return state;
    return {
      root: step.root,
      selection: step.selection,
      history: {
        undo: [...undo, { root: state.root, selection: state.selection }],
        redo: redo.slice(0, -1),
      },
    };
  },
});

/** Undo and redo. */
export const undoKeyHandlers = [undo, redo];
