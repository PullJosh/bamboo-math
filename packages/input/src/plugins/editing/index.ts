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
 * The plugin with the key handlers for ordinary
 * caret editing: the arrow keys, Home and End, the chunk keys, Backspace and
 * Delete, undo and redo, select all, copy, cut and paste, and the keys that
 * add rows and columns to slot arrays, and Alt+Shift+F, which goes to the
 * input's next editing mode.
 *
 * It has no options, and its key handlers come only as this one unit. Tab
 * isn't handled, so it moves focus out of the input as it would from a
 * text field.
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
