import { bead } from "../bead-type.js";
import { char } from "../bead-types.js";
import { insert } from "../edit.js";
import { defineKeyHandler } from "../key-handler.js";

/**
 * A key handler that types the char `value` when `key` is pressed, in place
 * of whatever the key would type. Named `"typeKey:<key>"`.
 */
export function typeKey(key: string, value: string) {
  return defineKeyHandler({
    name: `typeKey:${key}`,
    keys: key,
    beadTypes: [char],
    handle: (_press, state, { config }) =>
      insert(state, [bead(char, { value })], config),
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
  handle(press, state, { config }) {
    const { key } = press;
    if (key === " " || !isGrapheme(key)) return undefined;
    if (press.meta) return undefined;
    // Ctrl with Alt is AltGr on Windows, which types characters.
    if (press.ctrl && !press.alt) return undefined;
    return insert(state, [bead(char, { value: key })], config);
  },
});

/** The built-in key handlers that type characters, catch-all last. */
export const typeKeyHandlers = [typeKey("*", "⋅"), typeCharacter];
