import { chunkKeyHandlers } from "./chunk.js";
import { clipboardKeyHandlers } from "./clipboard.js";
import { deleteKeyHandlers } from "./delete.js";
import { moveKeyHandlers } from "./move.js";
import { selectAll } from "./select-all.js";
import { slotArrayKeyHandlers } from "./slot-arrays.js";
import { undoKeyHandlers } from "./undo.js";
import { definePlugin } from "../../plugin.js";

// The `editing` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its key handlers are building blocks, one
// file per concern beside this one.

/**
 * AI-GENERATED DESCRIPTION: The plugin with the key handlers for ordinary
 * caret editing: the arrow keys, Home and End, the chunk keys, Backspace and
 * Delete, undo and redo, select all, copy, cut and paste, and the keys that
 * add rows and columns to slot arrays.
 *
 * It has no options. Each of its key handlers is exported on its own, such
 * as {@link undo} or {@link moveByChunk}, so a plugin can reuse one, and an
 * input author can leave one out by filtering it from the list by reference.
 * Tab isn't handled, so it moves focus out of the input as it would from a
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
  ],
}));
