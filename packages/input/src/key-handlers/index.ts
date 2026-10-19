import type { KeyHandler } from "../key-handler.js";
import { chunkKeyHandlers } from "./chunk.js";
import { clipboardKeyHandlers } from "./clipboard.js";
import { deleteKeyHandlers } from "./delete.js";
import { slashFraction } from "./fraction.js";
import { moveKeyHandlers } from "./move.js";
import { reviewKeyHandlers } from "./review.js";
import { scriptKeyHandlers } from "./scripts.js";
import { selectAll } from "./select-all.js";
import { slotArrayKeyHandlers } from "./slot-arrays.js";
import { tabKeyHandler } from "./tab.js";
import { typeKeyHandlers } from "./type.js";
import { undoKeyHandlers } from "./undo.js";

// The built-in key handlers, one module per group. Each group is spread in
// on its own line, in order of precedence: earlier key handlers see a key
// press first, and the catch-all that types characters goes last.

/** The built-in key handlers, in order. */
export const defaultKeyHandlers: readonly KeyHandler[] = [
  // Moving the selection.
  ...moveKeyHandlers,
  // Moving, selecting and deleting by chunk.
  ...chunkKeyHandlers,
  // Undo and redo.
  ...undoKeyHandlers,
  // Mod+A selects everything.
  selectAll,
  // Copy, cut and paste.
  ...clipboardKeyHandlers,
  // Review commands and cycling verbosity, on Alt+Shift+letter.
  ...reviewKeyHandlers,
  // Tab and Shift+Tab between slots.
  tabKeyHandler,
  // Growing slot arrays with Enter, `;` and `,`.
  ...slotArrayKeyHandlers,
  // `/` makes a fraction.
  slashFraction,
  // ^ and _ for superscripts and subscripts.
  ...scriptKeyHandlers,
  // Backspace and Delete.
  ...deleteKeyHandlers,
  // Typing characters, ending with the catch-all `typeCharacter`.
  ...typeKeyHandlers,
];
