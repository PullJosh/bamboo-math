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
 * Braille ASCII as Unicode braille, one cell for each character. Capital
 * letters are the same cells as small ones. Characters that aren't Braille
 * ASCII, Unicode braille among them, stay as they are, so text that mixes the
 * two can be converted, and every character keeps its place.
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
 * Unicode braille as Braille ASCII, one character for each cell, with small
 * letters. Cells with dot 7 or 8, which Braille ASCII doesn't have, and
 * characters that aren't braille stay as they are.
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
