import { defineKeyHandler } from "../key-handler.js";
import type { MoveKey } from "../selection.js";

/**
 * A key handler that moves the selection for one move key, and extends it
 * with Shift.
 */
function moveKey(key: MoveKey) {
  return defineKeyHandler({
    keys: [key, `Shift+${key}`],
    undo: "none",
    handle: (press, state, { config, edit }) =>
      edit.moveSelection(state, { key, shift: press.shift }, config),
  });
}

export const moveLeft = moveKey("ArrowLeft");
export const moveRight = moveKey("ArrowRight");
export const moveUp = moveKey("ArrowUp");
export const moveDown = moveKey("ArrowDown");
export const moveHome = moveKey("Home");
export const moveEnd = moveKey("End");

/** The arrow keys, Home and End, with and without Shift. */
export const moveKeyHandlers = [
  moveLeft,
  moveRight,
  moveUp,
  moveDown,
  moveHome,
  moveEnd,
];
