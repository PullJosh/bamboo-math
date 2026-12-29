import { defineKeyHandler, type KeyHandler } from "./key-handler.js";

/**
 * The key handler for Alt+Shift+O (Option+Shift+O on a Mac), which every text
 * mode has whose format has another spelling, such as Nemeth's Braille ASCII.
 * It copies the text in that spelling. The help screen lists it by the
 * spelling's name, as in "Copy as Braille ASCII".
 */
export const copyOtherSpelling = (spelling: string): KeyHandler =>
  defineKeyHandler({
    help: { name: `Copy as ${spelling}`, section: "Editing" },
    keys: "Alt+Shift+KeyO",
    inTextModes: true,
    handle: (_press, tx) => tx.copyOtherSpelling(),
  });
