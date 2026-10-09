import { bead } from "../bead-type.js";
import { char } from "../bead-types.js";
import type { InputConfig } from "../config.js";
import { insert } from "../edit.js";
import { defineKeyHandler, type EditResult } from "../key-handler.js";
import { samePosition } from "../position.js";
import type { InputState } from "../state.js";

/**
 * Types the char `value` at the selection. Typing merges into a run of typing
 * for undo, except over a selection, which is an undo step of its own, so
 * that one undo brings back what it replaced.
 */
function typeChar(
  state: InputState,
  value: string,
  config: InputConfig,
): EditResult {
  const { anchor, head } = state.selection;
  return {
    state: insert(state, [bead(char, { value })], config),
    undo: samePosition(anchor, head) ? "merge-typing" : "own-step",
  };
}

/**
 * A key handler that types the char `value` when `key` is pressed, in place
 * of whatever the key would type. Named `"typeKey:<key>"`.
 */
export function typeKey(key: string, value: string) {
  return defineKeyHandler({
    name: `typeKey:${key}`,
    keys: key,
    beadTypes: [char],
    undo: "merge-typing",
    handle: (_press, state, { config }) => typeChar(state, value, config),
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
  name: "typeCharacter",
  beadTypes: [char],
  undo: "merge-typing",
  handle(press, state, { config }) {
    const { key } = press;
    if (key === " " || !isGrapheme(key)) return undefined;
    if (press.meta) return undefined;
    // Ctrl with Alt is AltGr on Windows, which types characters.
    if (press.ctrl && !press.alt) return undefined;
    return typeChar(state, key, config);
  },
});

/** The built-in key handlers that type characters, catch-all last. */
export const typeKeyHandlers = [typeKey("*", "⋅"), typeCharacter];
