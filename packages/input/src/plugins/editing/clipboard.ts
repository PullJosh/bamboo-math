import { defineKeyHandler } from "../../key-handler.js";

// Copy, cut and paste only take presses that come with the clipboard, as
// from a copy, cut or paste event (ADR 0009). The DOM leaves a plain Mod+C,
// Mod+X or Mod+V keydown alone, so the browser fires that event.

/**
 * The key handler for Mod+C, which puts what the
 * selection covers on the clipboard as beads and in the input's clipboard formats.
 *
 * It only takes a key press that comes with the clipboard, as one from the
 * browser's `copy` event does, and ignores one with just a caret.
 */
export const copy = defineKeyHandler({
  keys: "Mod+c",
  handle: (press, tx) => {
    if (press.clipboard) tx.setClipboard();
  },
});

/**
 * The key handler for Mod+X, which puts what the
 * selection covers on the clipboard, as {@link copy} does, and then deletes
 * it.
 */
export const cut = defineKeyHandler({
  keys: "Mod+x",
  handle: (press, tx) => {
    if (press.clipboard && tx.setClipboard()) tx.delete();
  },
});

/**
 * The key handler for Mod+V, which pastes the
 * clipboard's beads, or math in one of the input's clipboard formats, at the
 * selection.
 *
 * The paste is an undo step of its own, and what it inserts never completes a
 * shorthand. It only takes a key press that comes with the clipboard, as one
 * from the browser's `paste` event does.
 */
export const paste = defineKeyHandler({
  keys: "Mod+v",
  handle: (press, tx) => {
    if (press.clipboard) tx.paste(press.clipboard);
  },
});

/**
 * {@link copy}, {@link cut} and {@link paste}, in
 * that order.
 */
export const clipboardKeyHandlers = [copy, cut, paste];
