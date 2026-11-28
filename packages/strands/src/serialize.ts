import type { BeadType } from "./bead-type.js";
import { longestNameAt } from "./function-names.js";
import { slotStrand, type SlotAddress } from "./position.js";
import type { Bead, Strand } from "./strand.js";

// Beads → plain text and LaTeX, as typed, whether or not they parse (root
// ADR 0003). Each bead type serializes its own beads; these join them up.

/**
 * AI-GENERATED DESCRIPTION: A bead or strand written as plain text, with
 * whether it's closed. What a {@link BeadSerializers}' `plainText` returns,
 * and what its `write` returns for a slot.
 */
export interface PlainText {
  /** AI-GENERATED DESCRIPTION: The plain text, in AsciiMath's spellings. */
  readonly text: string;
  /**
   * AI-GENERATED DESCRIPTION: Whether nothing written beside the text can
   * split it. `12.5`, `x`, `pi`, `(x+1)` and `sqrt(x+1)` are closed; `2x`,
   * `1/2` and `x+1` are not.
   */
  readonly closed: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: The text of a written slot or strand, wrapped in
 * parentheses unless it's closed. Use it in a plain text serializer for a
 * slot that must read as one unit, such as a fraction's numerator. Empty
 * text becomes `()`.
 *
 * @example
 * ```ts
 * import { grouped } from "@math-libraries/strands";
 *
 * grouped({ text: "x+1", closed: false }); // → "(x+1)"
 * grouped({ text: "x", closed: true }); // → "x"
 * grouped({ text: "", closed: true }); // → "()"
 * ```
 */
export function grouped(written: PlainText): string {
  return written.closed && written.text !== ""
    ? written.text
    : `(${written.text})`;
}

/** AI-GENERATED DESCRIPTION: Options for {@link serializeLatex}. */
export interface SerializeLatexOptions {
  /**
   * AI-GENERATED DESCRIPTION: The multi-letter names to find in runs of
   * letters, so they are written as names instead of products of letters.
   * Names are found the way the name parselet finds them, longest first,
   * with a symbol winning over a function of the same length. Without this
   * option every letter is written on its own.
   *
   * Pass the function names from the structs `Context` (`functionsOf`) as
   * `functions`. They are written as `\sin` when LaTeX has a command for
   * them and as `\operatorname{lcm}` when it doesn't. Pass the grammar's
   * `names.symbols` as `symbols`; they are written as `\mathrm{cost}`.
   */
  names?: {
    readonly functions?: readonly string[];
    readonly symbols?: readonly string[];
  };
}

type Lookup = (name: string) => BeadType;

function lookupOf(beadTypes: readonly BeadType[]): Lookup {
  const byName = new Map(beadTypes.map((type) => [type.name, type]));
  return (name) => {
    const type = byName.get(name);
    if (!type) {
      throw new Error(`The bead type "${name}" isn't among the bead types.`);
    }
    return type;
  };
}

/** The strand a slot holds, or an empty one if the slot is absent. */
const slotOf = (bead: Bead, address: SlotAddress): Strand =>
  slotStrand(bead, address) ?? [];

// Plain text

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

/**
 * A fraction of digits right after a digit, which the grammar reads as a
 * mixed number, as in 2⅓.
 */
const isMixedFraction = (strand: Strand, index: number) => {
  const bead = strand[index]!;
  return (
    bead.type === "fraction" &&
    isDigitChar(strand[index - 1]) &&
    isDigits(slotOf(bead, { slot: "numerator" })) &&
    isDigits(slotOf(bead, { slot: "denominator" }))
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

function plainTextOf(strand: Strand, lookup: Lookup): PlainText {
  const pieces = strand.map((bead) => {
    const type = lookup(bead.type);
    return type.serialize.plainText(bead as never, (address) =>
      plainTextOf(slotOf(bead, address as SlotAddress), lookup),
    );
  });
  const texts = pieces.map((piece) => piece.text);
  // Chars that each write one character are written as typed. Elsewhere, two
  // pieces that would run together into one word are spaced: `pi x`.
  const typed = (i: number) =>
    strand[i]!.type === "char" && [...pieces[i]!.text].length === 1;
  const before = (i: number) => texts.slice(0, i).join("").at(-1);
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
  for (let i = 0; i < pieces.length; i++) {
    if (isMixedFraction(strand, i)) {
      // A mixed number is written `2 1/3`, and in parentheses, digits and
      // all, if what follows would stick to it.
      texts[i] = ` ${texts[i]}`;
      if (sticksAfter(i)) {
        let start = i - 1;
        while (start > 0 && isDigitChar(strand[start - 1])) start--;
        texts[start] = `(${texts[start]}`;
        texts[i] = `${texts[i]})`;
      }
      continue;
    }
    if (!pieces[i]!.closed && (sticksBefore(i) || sticksAfter(i))) {
      texts[i] = `(${texts[i]})`;
    }
  }
  let text = "";
  for (let i = 0; i < texts.length; i++) {
    const spaced =
      i > 0 &&
      !(typed(i - 1) && typed(i)) &&
      isAlphanumeric(before(i)) &&
      isAlphanumeric(texts[i]![0]);
    text += (spaced ? " " : "") + texts[i];
  }
  const closed =
    (pieces.length === 1 && pieces[0]!.closed) ||
    (strand.every((bead) => bead.type === "char") &&
      /^(\d+\.?\d*|\.\d+)$/.test(text)) ||
    isBracketed(text);
  return { text, closed };
}

/**
 * AI-GENERATED DESCRIPTION: Writes a strand as ASCII plain text in
 * AsciiMath's spellings, such as `(x+1)/2` or `sqrt(x)`, using each bead
 * type's serializer. The strand is written as typed, whether or not it
 * parses. Parentheses are added where a bead that isn't closed would
 * otherwise run into its neighbors, and a space is added where two names
 * would run together, as in `pi x`.
 *
 * @throws {Error} If a bead's type isn't among `beadTypes`.
 *
 * @example
 * ```ts
 * import {
 *   bead,
 *   char,
 *   fraction,
 *   serializePlainText,
 * } from "@math-libraries/strands";
 * import { chars } from "@math-libraries/strands/fixtures";
 *
 * const strand = [
 *   bead(fraction, {}, { numerator: chars("x+1"), denominator: chars("2") }),
 * ];
 * serializePlainText(strand, [char, fraction]); // → "(x+1)/2"
 * ```
 */
export function serializePlainText(
  strand: Strand,
  beadTypes: readonly BeadType[],
): string {
  return plainTextOf(strand, lookupOf(beadTypes)).text;
}

// LaTeX

/** Functions LaTeX has a command for, written `\sin`. */
const latexFunctions = new Set([
  "arccos",
  "arcsin",
  "arctan",
  "arg",
  "cos",
  "cosh",
  "cot",
  "coth",
  "csc",
  "deg",
  "det",
  "dim",
  "exp",
  "gcd",
  "hom",
  "inf",
  "ker",
  "lg",
  "lim",
  "ln",
  "log",
  "max",
  "min",
  "sec",
  "sin",
  "sinh",
  "sup",
  "tan",
  "tanh",
]);

function latexOf(
  strand: Strand,
  lookup: Lookup,
  options: SerializeLatexOptions,
): string {
  const functions = options.names?.functions ?? [];
  const symbols = options.names?.symbols ?? [];
  // Declared symbols come first, as in the name parselet: of names the same
  // length, a symbol wins.
  const names = [...symbols, ...functions];
  const pieces: string[] = [];
  for (let i = 0; i < strand.length;) {
    const name = longestNameAt(strand, i, names);
    if (name !== undefined && [...name].length > 1) {
      pieces.push(
        symbols.includes(name)
          ? `\\mathrm{${name}}`
          : latexFunctions.has(name)
            ? `\\${name}`
            : `\\operatorname{${name}}`,
      );
      i += [...name].length;
      continue;
    }
    const bead = strand[i]!;
    pieces.push(
      lookup(bead.type).serialize.latex(bead as never, (address) =>
        latexOf(slotOf(bead, address as SlotAddress), lookup, options),
      ),
    );
    i++;
  }
  let text = "";
  for (const piece of pieces) {
    // A command's name ends at the first character that isn't a letter.
    const spaced = /\\[A-Za-z]+$/.test(text) && /^[A-Za-z]/.test(piece);
    text += (spaced ? " " : "") + piece;
  }
  return text;
}

/**
 * AI-GENERATED DESCRIPTION: Writes a strand as LaTeX, such as
 * `\frac{x+1}{2}`, using each bead type's serializer. The result has no `$`
 * delimiters around it. The strand is written as typed, whether or not it
 * parses.
 *
 * @throws {Error} If a bead's type isn't among `beadTypes`.
 *
 * @example
 * ```ts
 * import { char, serializeLatex } from "@math-libraries/strands";
 * import { chars } from "@math-libraries/strands/fixtures";
 *
 * serializeLatex(chars("sinx"), [char]); // → "sinx"
 * serializeLatex(chars("sinx"), [char], {
 *   names: { functions: ["sin"] },
 * }); // → "\sin x"
 * ```
 */
export function serializeLatex(
  strand: Strand,
  beadTypes: readonly BeadType[],
  options: SerializeLatexOptions = {},
): string {
  return latexOf(strand, lookupOf(beadTypes), options);
}
