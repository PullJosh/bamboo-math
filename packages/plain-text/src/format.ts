import {
  defineFormat,
  type Bead,
  type Strand,
  type WrittenBead,
} from "@bamboo-math/strands";
import { tokenizePlainText } from "./tokens.js";

/** What a plain text writer returns, and what its `write` returns for a slot. */
export interface PlainTextPart {
  /** The plain text, in AsciiMath's spellings where it has one. */
  readonly text: string;
  /**
   * Whether nothing written beside the text can split it. `12.5`, `x`, `pi`,
   * `(x+1)` and `sqrt(x+1)` are closed; `2x`, `1/2` and `x+1` are not. A bead
   * that isn't closed is put in parentheses where it would run into what's
   * beside it.
   */
  readonly closed: boolean;
}

/**
 * The text of a written slot, in parentheses unless it's closed. Use it in a
 * writer for a slot that must read as one unit, such as a fraction's
 * numerator. Empty text becomes `()`.
 */
export function grouped(written: PlainTextPart): string {
  return written.closed && written.text !== ""
    ? written.text
    : `(${written.text})`;
}

/** Plain text as a flat format, before it's given its pieces. */
export const plainTextFormat = defineFormat("plainText", {
  tokenize: tokenizePlainText,
  join: joined,
  contents(slots): PlainTextPart {
    if (slots.length === 1) return slots[0]!;
    return {
      text: `(${slots.map(({ text }) => text).join(" ")})`,
      closed: true,
    };
  },
  text: ({ text }) => text,
});

/**
 * Defines a piece of plain text, with the parselets that read a construct into
 * beads and the writers that write its beads back, and returns the piece's
 * factory. Call the factory to make the piece, even when it takes no options.
 *
 * A word its parselets read, such as `bar`, goes in `words`, so that it's found
 * among other letters: `"alone"` finds it only where the whole run of letters
 * is the word, and `"anywhere"` inside a run too, as in `2xbar(y)`.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import {
 *   defaultPlainText,
 *   definePlainTextPiece,
 *   isWord,
 *   parseOperand,
 *   plainText,
 * } from "@bamboo-math/plain-text";
 * import { bead, defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 *   serialize: {
 *     plainText: (_, write) => write({ slot: "body" }),
 *     latex: (_, write) => `\\overline{${write({ slot: "body" })}}`,
 *   },
 * });
 *
 * const overlinePlainText = definePlainTextPiece("overline", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         if (!reader.consume(isWord("bar"))) return undefined;
 *         const body = parseOperand(reader);
 *         return body && [bead(overline, {}, { body })];
 *       },
 *     }),
 *   ],
 *   words: { bar: "anywhere" },
 *   writers: {
 *     overline: (_, write) => ({ text: `bar(${write("body").text})`, closed: true }),
 *   },
 * }));
 *
 * const format = plainText([defaultPlainText(), overlinePlainText()]);
 * const { result } = format.read("bar(x+1)");
 * ```
 */
export const definePlainTextPiece = plainTextFormat.definePiece;

/**
 * Defines a piece of plain text made of other pieces, in the order they're
 * listed. Its options have one key per piece: `false` leaves that piece out,
 * and anything else is passed to the piece's factory.
 */
export const definePlainTextPreset = plainTextFormat.definePreset;

/**
 * Defines a plain text writer for the beads of one bead type, so that the
 * bead's properties and the slots it writes are checked against the type.
 */
export const definePlainTextWriter = plainTextFormat.defineWriter;

/**
 * Plain text that a bead that isn't closed beside it doesn't stick to: an
 * operator looser than a product, a relation, or a separator.
 */
const loose = new Set([
  "+",
  "-",
  "+-",
  "-+",
  "=",
  "!=",
  "<",
  ">",
  "<=",
  ">=",
  "~~",
  "->",
  ",",
  ";",
  ":",
  "|",
]);
/** Operators written with two characters, which two chars side by side can look like. */
const pairs = new Set([...loose].filter((text) => text.length === 2));
const opening = new Set(["(", "[", "{"]);
const closing = new Set([")", "]", "}"]);

const isDigits = (strand: Strand) =>
  strand.length > 0 &&
  strand.every(
    (bead) =>
      bead.type === "char" && /^\d$/.test(bead.properties.value as string),
  );

const isDigitChar = (bead: Bead | undefined) =>
  bead?.type === "char" && /^\d$/.test(bead.properties.value as string);

/** The strand a slot holds, or an empty one if the slot is absent. */
const slotOf = (bead: Bead, slot: string) => (bead.slots[slot] ?? []) as Strand;

/**
 * A fraction of digits right after a digit, which the grammar reads as a
 * mixed number, as in 2⅓.
 */
const isMixedFraction = (
  beads: readonly WrittenBead<PlainTextPart>[],
  index: number,
) => {
  const { bead } = beads[index]!;
  return (
    bead.type === "fraction" &&
    isDigitChar(beads[index - 1]?.bead) &&
    isDigits(slotOf(bead, "numerator")) &&
    isDigits(slotOf(bead, "denominator"))
  );
};

/** Whether `text` is wholly one bracketed group, as `(x+1)` is but `(a)(b)` isn't. */
function isBracketed(text: string): boolean {
  if (!opening.has(text[0]!)) return false;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (opening.has(text[i]!)) depth++;
    else if (closing.has(text[i]!)) depth--;
    if (depth === 0) return i === text.length - 1;
  }
  return false;
}

const isAlphanumeric = (character: string | undefined) =>
  character !== undefined && /^[\p{L}\p{N}]$/u.test(character);

/**
 * Joins written beads. Parentheses are added where a bead that isn't closed
 * would run into its neighbors, and a space where two names or operators
 * would run together, as in `pi x`, or `x+ -2`, where `+-` is ±.
 */
function joined(beads: readonly WrittenBead<PlainTextPart>[]): PlainTextPart {
  const texts = beads.map(({ written }) => written.text);
  // Chars that each write one character are written as typed. Elsewhere, two
  // pieces that would run together into one word are spaced: `pi x`.
  const typed = (i: number) =>
    beads[i]!.bead.type === "char" && [...beads[i]!.written.text].length === 1;
  const sticksBefore = (i: number) => {
    const previous = texts[i - 1];
    return (
      previous !== undefined &&
      !loose.has(previous) &&
      !opening.has(previous.at(-1)!)
    );
  };
  const sticksAfter = (i: number) => {
    const next = texts[i + 1];
    return next !== undefined && !loose.has(next) && !closing.has(next[0]!);
  };
  for (let i = 0; i < beads.length; i++) {
    if (isMixedFraction(beads, i)) {
      // A mixed number is written `2 1/3`, and in parentheses, digits and
      // all, if what follows would stick to it.
      texts[i] = ` ${texts[i]}`;
      if (sticksAfter(i)) {
        let start = i - 1;
        while (start > 0 && isDigitChar(beads[start - 1]?.bead)) start--;
        texts[start] = `(${texts[start]}`;
        texts[i] = `${texts[i]})`;
      }
      continue;
    }
    if (!beads[i]!.written.closed && (sticksBefore(i) || sticksAfter(i))) {
      texts[i] = `(${texts[i]})`;
    }
  }
  let text = "";
  for (let i = 0; i < texts.length; i++) {
    const spaced =
      i > 0 &&
      (typed(i - 1) && typed(i)
        ? // `x+−2` is written `x+ -2`, since `+-` is ±.
          pairs.has(texts[i - 1]! + texts[i]!)
        : isAlphanumeric(text.at(-1)) && isAlphanumeric(texts[i]![0]));
    text += (spaced ? " " : "") + texts[i];
  }
  const closed =
    (beads.length === 1 && beads[0]!.written.closed) ||
    (beads.every(({ bead }) => bead.type === "char") &&
      /^(\d+\.?\d*|\.\d+)$/.test(text)) ||
    isBracketed(text);
  return { text, closed };
}
