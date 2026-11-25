import { clipboardOf } from "../../clipboard.js";
import { defineKeyHandler } from "../../key-handler.js";

// Copy, cut and paste only take presses that come with the clipboard, as
// from a copy, cut or paste event (ADR 0009). The DOM leaves a plain Mod+C,
// Mod+X or Mod+V keydown alone, so the browser fires that event.

/** Mod+C puts what the selection covers on the clipboard. */
export const copy = defineKeyHandler({
  keys: "Mod+c",
  handle: (press, tx) => {
    const clipboard =
      press.clipboard && clipboardOf(tx.state, tx.config, tx.structsContext);
    if (clipboard) tx.setClipboard(clipboard);
  },
});

/** Mod+X puts what the selection covers on the clipboard, and deletes it. */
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
 * Mod+V pastes what the clipboard holds (see `pasteClipboard`), as an undo
 * step of its own that never triggers a shorthand.
 */
export const paste = defineKeyHandler({
  keys: "Mod+v",
  handle: (press, tx) => {
    if (press.clipboard) tx.paste(press.clipboard);
  },
});

/** Copy, cut and paste. */
export const clipboardKeyHandlers = [copy, cut, paste];
