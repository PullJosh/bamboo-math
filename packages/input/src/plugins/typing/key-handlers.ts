import { bead, char } from "@math-libraries/strands";
import { defineKeyHandler } from "../../key-handler.js";
import type { Transaction } from "../../transaction.js";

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
 * AI-GENERATED DESCRIPTION: Makes a key handler that types the character
 * `value` when `key` is pressed, in place of what the key would type.
 *
 * What it types is handled like any typed character: consecutive ones undo
 * together, and they can complete a shorthand. Typing over a selection is an
 * undo step of its own.
 *
 * @example
 * ```ts
 * import { typeKey } from "@math-libraries/input";
 *
 * const typeTimes = typeKey("*", "×");
 * ```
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
 * AI-GENERATED DESCRIPTION: The key handler that types the character of any
 * key press that names one character, other than Space.
 *
 * It ignores presses with Meta held, or Ctrl without Alt, since those are
 * shortcuts; Ctrl with Alt is AltGr on Windows, which types characters. It
 * takes any key, so {@link typing} adds it with `fallback: true` to try it
 * after every other key handler. A plugin that reuses it should do the same.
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
