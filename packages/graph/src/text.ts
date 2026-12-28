// Text in an image, drawn as outlines, so that it's the same everywhere.
import { glyphs } from "./glyphs.js";
import type { Written } from "./ticks.js";

/** Something to write, and how much room it takes around where it's put. */
export interface Lettering {
  readonly width: number;
  /** How far it goes above and below the middle of its digits. */
  readonly above: number;
  readonly below: number;
  /** Its outline, with its left end and the middle of its digits at a place. */
  at(left: number, middle: number): string;
}

const round = (value: number) => String(Math.round(value * 100) / 100);

/** Characters written the same way as one an image can draw. */
const alike: Readonly<Record<string, string>> = { "-": "−", "–": "−" };

function glyphOf(character: string) {
  const glyph = glyphs[alike[character] ?? character];
  if (!glyph) {
    throw new RangeError(`An image can't draw the character “${character}”.`);
  }
  return glyph;
}

/** The outline of a glyph, moved and sized. */
function placed(path: string, x: number, y: number, size: number): string {
  let i = 0;
  return path.replace(
    /([A-Z])|(-?\d+) ?/g,
    (_, letter?: string, number = "") => {
      if (letter) {
        i = 0;
        return letter;
      }
      const value = (Number(number) * size) / 1000 + (i++ % 2 ? y : x);
      return `${round(value)} `;
    },
  );
}

/** Half the height of a digit, for text one unit high. */
const halfDigit = 0.33;

/** One line of text. A space is a third of its size wide. */
export function line(text: string, size: number): Lettering {
  const parts = [...text].map((character) =>
    character === " " ? ([333, ""] as const) : glyphOf(character),
  );
  const width = parts.reduce((sum, [w]) => sum + (w * size) / 1000, 0);
  return {
    width,
    above: size * 0.45,
    below: size * 0.5,
    at(left, middle) {
      let x = left;
      return parts
        .map(([w, path]) => {
          const drawn = placed(path, x, middle + halfDigit * size, size);
          x += (w * size) / 1000;
          return drawn;
        })
        .join("");
    },
  };
}

/** A number, with a fraction's parts above and below a bar. */
export function lettering(number: Written, size: number): Lettering {
  if ("text" in number) return line(number.text, size);
  const small = size * 0.85;
  const [sign, over, under] = [
    line(number.sign, size),
    line(number.over, small),
    line(number.under, small),
  ];
  const bar = Math.max(over.width, under.width) + 2;
  const gap = small * 0.5 + 1.5;
  return {
    width: sign.width + bar,
    above: gap + over.above,
    below: gap + under.below,
    at(left, middle) {
      const from = left + sign.width;
      const [x, end] = [round(from), round(from + bar)];
      const [top, bottom] = [round(middle - 0.45), round(middle + 0.45)];
      return [
        sign.at(left, middle),
        over.at(from + (bar - over.width) / 2, middle - gap),
        under.at(from + (bar - under.width) / 2, middle + gap),
        `M${x} ${top}H${end}V${bottom}H${x}Z`,
      ].join("");
    },
  };
}
