import { defineKeyHandler } from "../key-handler.js";
import type { History, InputState } from "../state.js";

/**
 * Brings back the contents and selection of the latest step on one stack of
 * the history, keeping the state it leaves on the other stack, so that undo
 * and redo take each other back. The state as it was, with nothing to bring
 * back.
 */
function travel(state: InputState, from: keyof History): InputState {
  const { undo, redo } = state.history;
  const [source, target] = from === "undo" ? [undo, redo] : [redo, undo];
  const step = source.at(-1);
  if (!step) return state;
  const taken = source.slice(0, -1);
  const kept = [...target, { root: state.root, selection: state.selection }];
  return {
    root: step.root,
    selection: step.selection,
    history:
      from === "undo"
        ? { undo: taken, redo: kept }
        : { undo: kept, redo: taken },
  };
}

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
  handle: (_press, state) => travel(state, "undo"),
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
  handle: (_press, state) => travel(state, "redo"),
});

/** Undo and redo. */
export const undoKeyHandlers = [undo, redo];
