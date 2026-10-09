import { defineKeyHandler } from "../key-handler.js";
import { moveSelection, type MoveKey } from "../selection.js";

/**
 * A key handler that moves the selection for one move key, and extends it
 * with Shift. Named `"move:<key>"`.
 */
function moveKey(key: MoveKey) {
  return defineKeyHandler({
    name: `move:${key}`,
    keys: [key, `Shift+${key}`],
    beadTypes: [],
    undo: "none",
    handle: (press, state, { config }) =>
      moveSelection(state, { key, shift: press.shift }, config),
  });
}

/** The arrow keys, Home and End, with and without Shift. */
export const moveKeyHandlers = [
  moveKey("ArrowLeft"),
  moveKey("ArrowRight"),
  moveKey("ArrowUp"),
  moveKey("ArrowDown"),
  moveKey("Home"),
  moveKey("End"),
];
