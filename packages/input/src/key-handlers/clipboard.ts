import { clipboardOf } from "../clipboard.js";
import { defineKeyHandler } from "../key-handler.js";
import { rangeOf } from "../range.js";

// Copy, cut and paste only take presses that come with the clipboard, as
// from a copy, cut or paste event (ADR 0009). The DOM leaves a plain Mod+C,
// Mod+X or Mod+V keydown alone, so the browser fires that event.

/** Mod+C puts what the selection covers on the clipboard. */
export const copy = defineKeyHandler({
  keys: "Mod+c",
  undo: "none",
  handle: (press, state, { config }) => {
    const clipboard = press.clipboard && clipboardOf(state, config);
    return clipboard && { state, clipboard };
  },
});

/** Mod+X puts what the selection covers on the clipboard, and deletes it. */
export const cut = defineKeyHandler({
  keys: "Mod+x",
  handle: (press, state, { config, edit }) => {
    const clipboard = press.clipboard && clipboardOf(state, config);
    if (!clipboard) return undefined;
    const range = rangeOf(state.root, state.selection, config);
    return { state: edit.deleteRange(state, range), clipboard };
  },
});

/**
 * Mod+V pastes what the clipboard holds (see `pasteClipboard`), as an undo step of its
 * own that never triggers a shorthand.
 */
export const paste = defineKeyHandler({
  keys: "Mod+v",
  shorthands: false,
  handle: (press, state, { config, edit }) =>
    press.clipboard && edit.pasteClipboard(state, press.clipboard, config),
});

/** Copy, cut and paste. */
export const clipboardKeyHandlers = [copy, cut, paste];
