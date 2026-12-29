import type { Parselet, Reader } from "@bamboo-math/parse";
import {
  chars,
  type Bead,
  type FormatReadContext,
  type Strand,
} from "@bamboo-math/strands";
import { scriptIn, type PlainTextToken } from "./tokens.js";

// What plain text parselets are written with. What a piece of an author's own
// needs is public, so it reads just as the built-in ones do (root ADR 0004).

/** A parselet that reads plain text tokens and builds the beads they write. */
export type PlainTextParselet = Parselet<
  PlainTextToken,
  Strand,
  FormatReadContext
>;

/** What a plain text parselet reads its tokens through. */
export type PlainTextReader = Reader<PlainTextToken, Strand, FormatReadContext>;

// How far a slash reaches is all that binding powers decide here. To its
// left it takes everything back to an operator, so `2x/3` is one fraction;
// to its right, one number, name or group, so `1/2x` is ½x.
export const operatorPower = 10;
export const slashPower = 20;
export const sequencePower = 30;

/** Symbols written as other characters, as the input types them. */
const symbolChars: Readonly<Record<string, string>> = {
  "-": "−",
  "*": "⋅",
  "'": "′",
  "+-": "±",
  "-+": "∓",
  "!=": "≠",
  "<=": "≤",
  ">=": "≥",
  "~~": "≈",
  "->": "→",
  "...": "…",
  "⩽": "≤",
  "≦": "≤",
  "⩾": "≥",
  "≧": "≥",
  "‐": "−",
  "‑": "−",
  "∙": "⋅",
  "’": "′",
  "″": "′′",
  "‴": "′′′",
  // The variants, which are characters of their own in a math input.
  "𝜖": "ϵ",
  "𝜙": "ϕ",
};

/**
 * Copies of letters that a math input draws the same as the letter: italic
 * ones, as math copied from a page has, and the micro and ohm signs. Bold and
 * other styles aren't, since those can mean something else.
 */
const letterCopies =
  /^[\u{1D434}-\u{1D467}\u{1D6E2}-\u{1D6FA}\u{1D6FC}-\u{1D714}ℎⅆⅇⅈµΩ]$/u;

/** Characters, as written in beads, that a slash or a sum never reaches past. */
const operatorChars = new Set("+−±∓×⋅·∗÷=≠<>≤≥≈~→↦∈∪∩∖∧∨,;:|");

/** A symbol as it's written in beads. */
export const written = ({ value }: PlainTextToken) =>
  symbolChars[value] ??
  (letterCopies.test(value) ? value.normalize("NFKC") : value);

/** A bar with a partner is an absolute value's, not an operator. */
export const isOperator = (token: PlainTextToken) =>
  token.partner === undefined && operatorChars.has(written(token));

/**
 * Makes a test for a word with any of the given names, such as
 * `isWord("sqrt", "root")`. Pass it to a reader's `consume`. The tokenizer
 * finds only the words that pieces list in their `words`.
 */
export function isWord(...names: string[]): (token: PlainTextToken) => boolean {
  return ({ kind, value }) => kind === "word" && names.includes(value);
}

/** Makes a test for a symbol with any of the given values, such as `"^"`. */
export function isSymbol(
  ...values: string[]
): (token: PlainTextToken) => boolean {
  return ({ kind, value }) => kind === "symbol" && values.includes(value);
}

export const isSlash = isSymbol("/", "⁄", "∕");

/** Primes and factorials, which go on what's before them. */
export const isPostfix = isSymbol("!", "'", "’", "′", "″", "‴");

/** Whether a token is a script, or a `^` or `_` that starts one. */
export const isScript = (token: PlainTextToken) =>
  token.kind === "script" || isSymbol("^", "_")(token);

/** `^` for a token that writes or starts a superscript, and `_` for a subscript. */
export const scriptSign = (token: PlainTextToken) =>
  token.kind === "script" ? scriptIn(token).sign : token.value;

/** Whether `next` can't start an operand: the end, a closer, or an operator. */
export const endsOperand = (reader: PlainTextReader) => {
  const next = reader.peek();
  return (
    next === undefined ||
    (next.partner !== undefined && next.partner < reader.gap) ||
    isOperator(next) ||
    isSlash(next)
  );
};

export const charOf = (one: Bead | undefined) =>
  one?.type === "char" ? (one.properties.value as string) : undefined;

/**
 * The beads of a slot: `strand` without the brackets that only group it, as
 * `x+1` for `(x+1)`.
 */
export function ungrouped(strand: Strand, [open, close] = "()"): Strand {
  if (charOf(strand[0]) !== open || charOf(strand.at(-1)) !== close) {
    return strand;
  }
  let depth = 0;
  for (const [i, one] of strand.entries()) {
    if (charOf(one) === open) depth++;
    if (charOf(one) === close) depth--;
    if (depth === 0 && i < strand.length - 1) return strand;
  }
  return strand.slice(1, -1);
}

/**
 * Parses one number, letter, name or group that's next, without any script
 * after it. If there's none, it's empty when the format is recovering.
 */
export const parseAtom = (reader: PlainTextReader): Strand | undefined =>
  endsOperand(reader)
    ? reader.context.recovering
      ? []
      : reader.decline("missingOperand")
    : reader.parseRight({ bindingPower: Infinity });

/** {@link parseAtom}, with a sign allowed in front, as in `x^-1`. */
export function parseSignedAtom(reader: PlainTextReader): Strand | undefined {
  const sign = reader.consume(isSymbol("-", "−", "+"));
  const atom = parseAtom(reader);
  return atom && [...(sign ? chars(written(sign)) : []), ...atom];
}

/** The token at `index` of the source. */
export const tokenAt = (reader: PlainTextReader, index: number) =>
  reader.peek(index - reader.gap);

/** The range of tokens inside a bracket, or of an item in a comma list. */
export type Range = readonly [start: number, end: number];

/** The items, split at commas, between the bracket at `index` and its partner. */
export function itemsIn(reader: PlainTextReader, index: number): Range[] {
  const end = tokenAt(reader, index)!.partner!;
  const items: Range[] = [];
  let start = index + 1;
  for (let i = start; i < end; i++) {
    const token = tokenAt(reader, i)!;
    if (token.partner !== undefined) i = token.partner;
    else if (token.value === ",") {
      items.push([start, i]);
      start = i + 1;
    }
  }
  return [...items, [start, end]];
}

/**
 * The cells of a group of groups, such as `[[a,b],[c,d]]`: one list for each
 * inner group, which must open with `open` and close with `close` and all be
 * as long. `undefined` if the bracket at the reader's gap isn't one.
 */
export function cellsIn(
  reader: PlainTextReader,
  open: string,
  close: string,
): Range[][] | undefined {
  const rows: Range[][] = [];
  for (const [start, end] of itemsIn(reader, reader.gap)) {
    const first = tokenAt(reader, start);
    if (first?.value !== open || first.partner !== end - 1) return undefined;
    if (tokenAt(reader, end - 1)!.value !== close) return undefined;
    rows.push(itemsIn(reader, start));
  }
  return rows.every((row) => row.length === rows[0]!.length) ? rows : undefined;
}

const skipTo = (reader: PlainTextReader, index: number) => {
  while (reader.gap < index) reader.consume();
};

/** Parses all of `range`, which is ahead, or nothing at all if it's empty. */
export function parseRange(
  reader: PlainTextReader,
  [start, end]: Range,
): Strand | undefined {
  skipTo(reader, start);
  if (start === end) return [];
  const result = reader.parseRight({ bindingPower: -Infinity, end });
  return reader.gap === end ? result : undefined;
}

/** Parses each of `rows` of cells, and takes the bracket that ends them. */
export function parseCells(
  reader: PlainTextReader,
  rows: readonly Range[][],
): Strand[][] | undefined {
  const end = reader.peek()!.partner!;
  const parsed: Strand[][] = [];
  for (const row of rows) {
    const cells: Strand[] = [];
    for (const range of row) {
      const cell = parseRange(reader, range);
      if (cell === undefined) return undefined;
      cells.push(cell);
    }
    parsed.push(cells);
  }
  skipTo(reader, end + 1);
  return parsed;
}

/** Whether a paired `(` is next, `offset` tokens ahead. */
export const isGroupNext = (reader: PlainTextReader, offset = 0) => {
  const next = reader.peek(offset);
  return (
    next?.value === "(" && (next.partner ?? -Infinity) > reader.gap + offset
  );
};

/**
 * Reads the operand that's next: one number, letter, name or group, without
 * any script after it. Parentheses around it are dropped, so `bar(x+1)` and
 * `bar x` both read with it after `bar`. With no operand there, it declines
 * with `missingOperand`, or returns no beads if the format is recovering.
 */
export function parseOperand(reader: PlainTextReader): Strand | undefined {
  const operand = parseAtom(reader);
  return operand && ungrouped(operand);
}

/**
 * Reads the arguments that are next, in parentheses with commas between them,
 * such as the `(n, k)` of `binom(n, k)`, and returns one strand for each. `()`
 * is one empty argument. It returns `undefined`, and reads nothing, if there's
 * no group in parentheses there.
 */
export function parseArguments(reader: PlainTextReader): Strand[] | undefined {
  if (!isGroupNext(reader)) return undefined;
  const items = itemsIn(reader, reader.gap);
  return parseCells(reader, [items])?.[0];
}
