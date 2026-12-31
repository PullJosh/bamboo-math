/** North American Braille ASCII by dot pattern, where dot 1 is the lowest bit. */
const asciiByDots =
  " a1b'k2l@cif/msp\"e3h9o6r^djg>ntq,*5<-u8v.%[$+x!&;:4\\0z7(_?w]#y)=";

const firstCell = 0x2800;

/** The characters some tables use for the same cells as others. */
const sameCell: Readonly<Record<string, string>> = {
  "`": "@",
  "{": "[",
  "|": "\\",
  "}": "]",
  "~": "^",
};

const cells = new Map(
  [...asciiByDots].map((character, dots) => [
    character,
    String.fromCharCode(firstCell + dots),
  ]),
);
for (const [character, same] of Object.entries(sameCell)) {
  cells.set(character, cells.get(same)!);
}

/**
 * Converts Braille ASCII into Unicode braille. Use it to show braille on a page
 * or a braille display when what you have is text such as `?1/2#`.
 *
 * Braille is made of cells, each a pattern of raised dots. Computers spell a
 * cell in two ways. Unicode braille has a character that looks like each cell,
 * such as `⠹`. Braille ASCII is an older spelling that uses an ordinary
 * keyboard character for each one, such as `?` for that same cell. Braille
 * embossers and older software often use it.
 *
 * Capital and small letters give the same cells. The result is always as long
 * as the text, with each cell where its character was. Characters that aren't
 * Braille ASCII, including any that are already Unicode braille, stay as they
 * are, so you can convert text that mixes the two.
 *
 * This only changes how the cells are spelled. To turn braille into math, use
 * `nemeth` from `@bamboo-math/nemeth` or `ueb` from `@bamboo-math/ueb`.
 *
 * @param text The Braille ASCII to convert.
 *
 * @example
 * ```ts
 * import { toUnicodeBraille } from "@bamboo-math/braille";
 *
 * toUnicodeBraille("?1/2#"); // → "⠹⠂⠌⠆⠼"
 * ```
 */
export function toUnicodeBraille(text: string): string {
  // By code unit, so that the result is as long as the text.
  return text.replace(
    /[ -~]/g,
    (character) => cells.get(character.toLowerCase()) ?? character,
  );
}

/**
 * Converts Unicode braille into Braille ASCII. Use it to give braille to an
 * embosser or to software that doesn't understand Unicode braille, or to get
 * braille you can type and read in a code editor.
 *
 * Unicode braille has a character that looks like each braille cell, such as
 * `⠹`. Braille ASCII spells the same cells with ordinary keyboard characters,
 * such as `?` for that one.
 *
 * Letters come out as small letters, and the result is always as long as the
 * text. Two kinds of character stay as they are: cells that use dot 7 or 8,
 * which Braille ASCII has no characters for, and anything that isn't braille.
 *
 * @param text The Unicode braille to convert.
 *
 * @example
 * ```ts
 * import { toBrailleAscii } from "@bamboo-math/braille";
 *
 * toBrailleAscii("⠹⠂⠌⠆⠼"); // → "?1/2#"
 * ```
 */
export function toBrailleAscii(text: string): string {
  return text.replace(
    /[\u2800-\u283F]/g,
    (cell) => asciiByDots[cell.charCodeAt(0) - firstCell]!,
  );
}
