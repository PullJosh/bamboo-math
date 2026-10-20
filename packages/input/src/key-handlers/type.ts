import { bead } from "../bead-type.js";
import { char } from "../bead-types.js";
import { defineKeyHandler } from "../key-handler.js";
import type { Transaction } from "../transaction.js";

/**
 * Types the char `value` at the selection. Typing merges into a run of typing
 * for undo, except over a selection, which is an undo step of its own, so
 * that one undo brings back what it replaced. It can complete a shorthand.
 */
function typeChar(tx: Transaction, value: string): void {
  tx.insert([bead(char, { value })], {
    mergeTyping: true,
    applyShorthands: true,
  });
}

/**
 * A key handler that types the char `value` when `key` is pressed, in place
 * of whatever the key would type.
 */
export function typeKey(key: string, value: string) {
  return defineKeyHandler({
    keys: key,
    handle: (_press, tx) => typeChar(tx, value),
  });
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Whether `text` is one grapheme: what a reader sees as one character. */
function isGrapheme(text: string): boolean {
  const segments = graphemes.segment(text)[Symbol.iterator]();
  return !segments.next().done && segments.next().done === true;
}

/**
 * The catch-all key handler: types the char a key press names, when its key
 * is a single character other than Space and it isn't a shortcut.
 */
export const typeCharacter = defineKeyHandler({
  handle(press, tx) {
    const { key } = press;
    if (key === " " || !isGrapheme(key)) return;
    if (press.meta) return;
    // Ctrl with Alt is AltGr on Windows, which types characters.
    if (press.ctrl && !press.alt) return;
    typeChar(tx, key);
  },
});

/** `*` types a multiplication dot, ⋅. */
export const asteriskDot = typeKey("*", "⋅");

/** The built-in key handlers that type characters, catch-all last. */
export const typeKeyHandlers = [asteriskDot, typeCharacter];
