import {
  defineFormat,
  type Bead,
  type Strand,
  type WrittenBead,
} from "@bamboo-math/strands";
import { tokenizePlainText } from "./tokens.js";

/**
 * A `PlainTextPart` is some math written as plain text, along with whether it
 * needs parentheses when something is beside it. When you write your own
 * notation with {@link definePlainTextPiece}, it's what your writer returns,
 * and what `write` gives you for the math inside.
 */
export interface PlainTextPart {
  /**
   * The text itself. The built-in notation uses the spellings of AsciiMath, a
   * common way of typing math, such as `sqrt(x)`.
   */
  readonly text: string;
  /**
   * Whether the text stays in one piece when other math is written right beside
   * it. For example, `1/2` isn't closed, because `x` after it gives `1/2x`,
   * where it's no longer clear what's in the fraction. So it's put in
   * parentheses there: `(1/2)x`.
   *
   * `12.5`, `x`, `pi`, `(x+1)` and `sqrt(x+1)` are closed. `2x`, `1/2` and
   * `x+1` aren't. If your notation ends with a closing bracket, as `bar(x)`
   * does, it's closed.
   */
  readonly closed: boolean;
}

/**
 * Puts parentheses around written math if it needs them to stay in one piece.
 * `x+1` becomes `(x+1)`, and `x` stays `x`. Use it when you write your own
 * notation as plain text, for a part that has to be read as one unit, as the
 * top of a fraction does.
 *
 * If there's no text at all, it returns `()`.
 *
 * @param written The written math, which is what `write` returned for a part of
 *   your structure.
 *
 * @example
 * ```ts
 * import { grouped } from "@bamboo-math/plain-text";
 *
 * grouped({ text: "x+1", closed: false }); // → "(x+1)"
 * grouped({ text: "x", closed: true }); // → "x"
 * ```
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
  // Closed, so nothing is ever added around it.
  unread: (text) => ({ text, closed: true }),
  text: ({ text }) => text,
});

/**
 * Teaches the plain text format a new kind of notation. Use it when you've made
 * a type of math structure of your own, such as a bar over an expression, and
 * want people to be able to type it as text, copy it and paste it. The notation
 * Bamboo has built in is already covered by {@link defaultPlainText}.
 *
 * Give it a name and a function that returns what the piece adds:
 *
 * - `parselets` are the rules that turn text into your structure.
 * - `words` are the words those rules look for, such as `bar`. Without this,
 *   `bar` is only three letters. `"alone"` finds the word only when no other
 *   letters touch it. `"anywhere"` also finds it among other letters, as in
 *   `2xbar(y)`.
 * - `writers` turn your structure back into text, with one function for each
 *   bead type. A bead is one item in a line of typed math, such as a character
 *   or a whole fraction, and its type is what kind of item it is.
 *
 * You get back a function that makes the piece. Call it, even if it takes no
 * options, and give the result to {@link plainText}.
 *
 * A rule looks for words and symbols with {@link isWord} and {@link isSymbol},
 * and reads the math after them with {@link parseOperand} or
 * {@link parseArguments}. A writer returns a {@link PlainTextPart}. It doesn't
 * need to put parentheses around the whole structure, since the format adds
 * them where they're needed.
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
 * Bundles several kinds of plain text notation into one, so people can add them
 * all at once and turn off the ones they don't want. {@link defaultPlainText}
 * is made this way. Use it if you share a set of notation of your own.
 *
 * Give it a name and a list of the functions that make the pieces, without
 * calling them. If two pieces handle the same notation, the one later in the
 * list wins.
 *
 * You get back a function that makes the bundle. Its options have a key for
 * each piece, by the piece's name: `false` leaves that piece out, and an object
 * is passed on to the piece as its options.
 *
 * @example
 * ```ts
 * import {
 *   definePlainTextPreset,
 *   fractionsPlainText,
 *   groupsPlainText,
 *   plainText,
 *   symbolsPlainText,
 * } from "@bamboo-math/plain-text";
 *
 * const basics = definePlainTextPreset("basics", [
 *   symbolsPlainText,
 *   groupsPlainText,
 *   fractionsPlainText,
 * ]);
 *
 * const everything = plainText([basics()]);
 * const noFractions = plainText([basics({ fractions: false })]);
 * ```
 */
export const definePlainTextPreset = plainTextFormat.definePreset;

/**
 * Helps TypeScript check a function that writes one kind of math structure as
 * plain text. The function works the same without it, but with it a misspelled
 * property or slot is a type error. A slot is a place inside a structure that
 * holds more math, such as a numerator.
 *
 * Pass the bead type, which says what kind of structure it is, and your
 * function. Your function gets the bead to write and a `write` function that
 * writes one of its slots, and returns a {@link PlainTextPart}. Put the result
 * in the `writers` of {@link definePlainTextPiece}, under the bead type's name.
 *
 * @example
 * ```ts
 * import {
 *   definePlainTextPiece,
 *   definePlainTextWriter,
 * } from "@bamboo-math/plain-text";
 * import { defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 * });
 *
 * const overlinePlainText = definePlainTextPiece("overline", () => ({
 *   writers: {
 *     overline: definePlainTextWriter(overline, (_, write) => ({
 *       text: `bar(${write("body").text})`, // write("boddy") would be a type error
 *       closed: true,
 *     })),
 *   },
 * }));
 * ```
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
