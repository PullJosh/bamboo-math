import { clipboardOf } from "../../clipboard.js";
import { defineKeyHandler } from "../../key-handler.js";

// Copy, cut and paste only take presses that come with the clipboard, as
// from a copy, cut or paste event (ADR 0009). The DOM leaves a plain Mod+C,
// Mod+X or Mod+V keydown alone, so the browser fires that event.

/**
 * AI-GENERATED DESCRIPTION: The key handler for Mod+C, which puts what the
 * selection covers on the clipboard as beads, LaTeX and plain text.
 *
 * It only takes a key press that comes with the clipboard, as one from the
 * browser's `copy` event does, and ignores one with just a caret.
 */
export const copy = defineKeyHandler({
  keys: "Mod+c",
  handle: (press, tx) => {
    const clipboard =
      press.clipboard && clipboardOf(tx.state, tx.config, tx.structsContext);
    if (clipboard) tx.setClipboard(clipboard);
  },
});

/**
 * AI-GENERATED DESCRIPTION: The key handler for Mod+X, which puts what the
 * selection covers on the clipboard, as {@link copy} does, and then deletes
 * it.
 */
export const cut = defineKeyHandler({
  keys: "Mod+x",
  handle: (press, tx) => {
    const clipboard =
      press.clipboard && clipboardOf(tx.state, tx.config, tx.structsContext);
    if (!clipboard) return;
    tx.setClipboard(clipboard);
    tx.delete();
  },
});

/**
 * AI-GENERATED DESCRIPTION: The key handler for Mod+V, which pastes the
 * clipboard's beads, LaTeX or plain text at the selection.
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
 * AI-GENERATED DESCRIPTION: {@link copy}, {@link cut} and {@link paste}, in
 * that order.
 */
export const clipboardKeyHandlers = [copy, cut, paste];
