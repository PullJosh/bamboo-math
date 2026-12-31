import { chunkKeyHandlers } from "./chunk.js";
import { clipboardKeyHandlers } from "./clipboard.js";
import { deleteKeyHandlers } from "./delete.js";
import { moveKeyHandlers } from "./move.js";
import { nextEditingMode } from "./next-editing-mode.js";
import { selectAll } from "./select-all.js";
import { slotArrayKeyHandlers } from "./slot-arrays.js";
import { undoKeyHandlers } from "./undo.js";
import { definePlugin } from "../../plugin.js";

// The `editing` plugin (ADR 0029), made with the same extension API plugin
// authors use. Its key handlers are private pieces, one file per concern
// beside this one.

/**
 * Makes the usual editing keys work in a math input, such as the arrow keys,
 * Backspace, copy and paste, and undo. Any input that people type in will want
 * this plugin, and `defaults()` already includes it.
 *
 * These are the keys it handles. On a Mac, use Cmd in place of Ctrl, except
 * where noted.
 *
 * - The arrow keys, Home and End move the caret. Hold Shift to select.
 * - Ctrl+Left and Ctrl+Right (Option on a Mac) move by a larger step: past a
 *   whole number, a function name such as `sin`, or a whole fraction.
 * - Backspace and Delete delete. With Ctrl (Option on a Mac), they delete by
 *   the same larger step.
 * - Ctrl+Z undoes. Ctrl+Shift+Z redoes, and so does Ctrl+Y (Ctrl on a Mac too).
 * - Ctrl+A selects everything, and Ctrl+C, Ctrl+X and Ctrl+V copy, cut and
 *   paste.
 * - Enter or `;` adds a row to a matrix, or a line to a system of equations or
 *   a piecewise function. `,` adds a column to a matrix.
 * - Alt+Shift+F (Option on a Mac) switches to the input's next editing mode,
 *   such as from drawn math to LaTeX text.
 *
 * Tab isn't handled, so it moves to the next field on the page, as it does from
 * a text field.
 *
 * The plugin has no options, so you can't turn off one of its keys by itself.
 * To change what a key does, add a plugin of your own after this one, with a
 * key handler for that key. Yours is tried first.
 */
export const editing = definePlugin("editing", () => ({
  keyHandlers: [
    ...moveKeyHandlers,
    ...chunkKeyHandlers,
    ...undoKeyHandlers,
    selectAll,
    ...clipboardKeyHandlers,
    ...slotArrayKeyHandlers,
    ...deleteKeyHandlers,
    nextEditingMode,
  ],
}));
