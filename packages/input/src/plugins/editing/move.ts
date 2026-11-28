import { defineKeyHandler } from "../../key-handler.js";
import type { MoveKey } from "../../selection.js";

/**
 * A key handler that moves the selection for one move key, and extends it
 * with Shift.
 */
function moveKey(key: MoveKey) {
  return defineKeyHandler({
    keys: [key, `Shift+${key}`],
    handle: (press, tx) => tx.move(key, { shift: press.shift }),
  });
}

/**
 * AI-GENERATED DESCRIPTION: The key handler for Left, which moves the caret
 * one position to the left, and for Shift+Left, which moves only the head of
 * the selection.
 *
 * Whether it follows the layout or reading order is the user's
 * `arrowMovementStyle` preference. With a range selected and no Shift, it
 * collapses the selection to the range's left edge.
 */
export const moveLeft = moveKey("ArrowLeft");
/**
 * AI-GENERATED DESCRIPTION: The key handler for Right and Shift+Right, the
 * mirror of {@link moveLeft}.
 */
export const moveRight = moveKey("ArrowRight");
/**
 * AI-GENERATED DESCRIPTION: The key handler for Up, which moves the caret to
 * the slot above in a column, such as from a denominator to its numerator,
 * and for Shift+Up, which moves only the head of the selection.
 *
 * Where no column has a slot above, the caret stays put, or goes to the start
 * of the input if the user's `upDownToEdges` preference is on.
 */
export const moveUp = moveKey("ArrowUp");
/**
 * AI-GENERATED DESCRIPTION: The key handler for Down and Shift+Down, the
 * mirror of {@link moveUp}. With `upDownToEdges` on, it goes to the end of the
 * input where no column has a slot below.
 */
export const moveDown = moveKey("ArrowDown");
/**
 * AI-GENERATED DESCRIPTION: The key handler for Home, which moves the caret to
 * the start of the strand it's in, and for Shift+Home, which moves only the
 * head of the selection.
 *
 * Pressed again at the start of a slot, it goes on to the start of the whole
 * input.
 */
export const moveHome = moveKey("Home");
/**
 * AI-GENERATED DESCRIPTION: The key handler for End and Shift+End, the mirror
 * of {@link moveHome}.
 */
export const moveEnd = moveKey("End");

/**
 * AI-GENERATED DESCRIPTION: The key handlers for the arrow keys, Home and End,
 * each with and without Shift.
 */
export const moveKeyHandlers = [
  moveLeft,
  moveRight,
  moveUp,
  moveDown,
  moveHome,
  moveEnd,
];
