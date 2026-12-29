import {
  areNext,
  take,
  type BrailleReader,
  type BrailleToken,
} from "@bamboo-math/braille";
import { defineScope, type Parselet } from "@bamboo-math/parse";
import {
  bead,
  chars,
  fraction,
  type FormatReadContext,
  type Strand,
} from "@bamboo-math/strands";
import { digitOf, spacedSigns } from "./table.js";

/** A parselet that reads UEB's cells and builds the beads they write. */
export type UebParselet = Parselet<BrailleToken, Strand, FormatReadContext>;

/**
 * What's being read, where some cells mean something else: in a row, a space
 * ends an entry, and an indicator applies to only one symbol of a name.
 */
export type Place = "slot" | "item" | "entry" | "row" | "condition";

const placeScope = defineScope<Place>("slot");

export const placeOf = (reader: BrailleReader) => reader.scope(placeScope);

export const valueAt = (reader: BrailleReader, offset = 0) =>
  reader.peek(offset)?.value;

/** Whether nothing, or a space, is `offset` ahead. */
export const isGap = (reader: BrailleReader, offset: number) => {
  const value = valueAt(reader, offset);
  return value === undefined || value === " ";
};

/** Takes the next cells while they pass `test`, and returns them. */
export function takeWhile(
  reader: BrailleReader,
  test: (value: string) => boolean,
): string {
  let cells = "";
  let token;
  while ((token = reader.consume(({ value }) => test(value)))) {
    cells += token.value;
  }
  return cells;
}

/**
 * Takes the sign for an empty slot, if it's next. Without the `:` that ends a
 * shape, it's only one where the slot could end.
 */
const takeEmpty = (reader: BrailleReader): boolean =>
  take(reader, "$#d:") ||
  (/^[ .)>+,59]$/.test(valueAt(reader, 3) ?? " ") && take(reader, "$#d"));

/**
 * Reads what's next as the contents of a slot: everything up to a cell that
 * can't go on in it, such as the indicator that ends the slot. It's empty if
 * the sign for an empty slot is there, or nothing is. Read the indicator that
 * ends the slot yourself afterwards.
 */
export const parseUebSlot = (reader: BrailleReader): Strand =>
  parseIn(reader, "slot");

/** {@link parseUebSlot}, for a slot in which some cells mean something else. */
export const parseIn = (reader: BrailleReader, place: Place): Strand =>
  reader.withScope(placeScope, place, () => {
    if (takeEmpty(reader)) return [];
    return reader.peek() === undefined ? [] : (reader.parseRight() ?? []);
  });

/**
 * Whether `ok`, or it doesn't matter because the format is recovering. If not,
 * something that ends a construct is missing, and it's reported.
 */
export function closes(reader: BrailleReader, ok: boolean): boolean {
  if (ok || reader.context.recovering) return true;
  reader.decline("unmatchedBracket");
  return false;
}

/** Takes grade 1 indicators, which say nothing here. */
export function takeGrade1(reader: BrailleReader): boolean {
  if (takeWhile(reader, (value) => value === ";") === "") return false;
  take(reader, "'");
  return true;
}

const pairs: Readonly<Record<string, string>> = {
  '"<': '">',
  ".<": ".>",
  "_<": "_>",
};

/**
 * Reads the one item an indicator such as a superscript's applies to: a whole
 * number, a fraction, a radical, what's between brackets or grouping
 * indicators, or a single symbol. It's empty if there's none, and `undefined` if
 * its grouping indicators don't end.
 */
export function parseUebItem(reader: BrailleReader): Strand | undefined {
  takeGrade1(reader);
  if (take(reader, "<")) {
    const contents = parseIn(reader, "slot");
    return closes(reader, take(reader, ">")) ? contents : undefined;
  }
  if (takeEmpty(reader) || isGap(reader, 0)) return [];
  const one = (place: Place = "slot") =>
    reader.withScope(
      placeScope,
      place,
      () => reader.parseRight({ bindingPower: 0 }) ?? [],
    );
  const open = Object.keys(pairs).find((cells) => areNext(reader, cells));
  if (open === undefined) return one("item");
  // Everything up to the bracket that matches the one that's next.
  const close = pairs[open]!;
  const contents: Strand[] = [one()];
  let depth = 1;
  while (depth > 0) {
    if (areNext(reader, open)) depth++;
    if (areNext(reader, close)) depth--;
    const next = one();
    if (next.length === 0 && reader.peek() === undefined) break;
    // A space or a grade 1 indicator reads as nothing.
    if (next.length === 0 && !/^[ ;]$/.test(valueAt(reader, -1) ?? "")) break;
    contents.push(next);
  }
  return contents.flat();
}

/** Whether a digit, or a decimal point and one, is `offset` ahead. */
const isDigitAt = (reader: BrailleReader, offset: number): boolean =>
  digitOf(valueAt(reader, offset)) !== undefined ||
  (valueAt(reader, offset) === "4" &&
    digitOf(valueAt(reader, offset + 1)) !== undefined);

/** Reads digits, with the points and commas inside the number they are. */
function parseDigits(reader: BrailleReader): Strand {
  let number = "";
  for (;;) {
    const value = valueAt(reader);
    const digit = digitOf(value);
    if (digit !== undefined) number += digit;
    else if (/^[41]$/.test(value ?? "") && isDigitAt(reader, 1)) {
      number += value === "4" ? "." : ",";
    } else break;
    reader.consume();
  }
  return chars(number);
}

/** Reads a number and its indicator, or a numeric fraction such as `#a/b`. */
export function parseNumber(reader: BrailleReader): Strand | undefined {
  if (valueAt(reader) !== "#" || !isDigitAt(reader, 1)) return undefined;
  const start = reader.gap + 1;
  reader.consume();
  const numerator = parseDigits(reader);
  reader.giveRange(numerator, { start, end: reader.gap });
  // A new strand, so the number's own range includes its indicator.
  if (valueAt(reader) !== "/" || !isDigitAt(reader, 1)) return [...numerator];
  reader.consume();
  const from = reader.gap;
  const denominator = parseDigits(reader);
  reader.giveRange(denominator, { start: from, end: reader.gap });
  return [bead(fraction, {}, { numerator, denominator })];
}

/** Whether a row of a system or cases, or what ends them, is `offset` ahead. */
export const isRowAt = (reader: BrailleReader, offset: number): boolean =>
  areNext(reader, ",_<", offset) ||
  areNext(reader, ",_>", offset) ||
  valueAt(reader, offset) === "⣍";

/** Whether the next cell is inside brackets opened since the row started. */
export function isBracketed(reader: BrailleReader): boolean {
  let open = 0;
  for (let i = -1; valueAt(reader, i) !== undefined; i--) {
    const value = valueAt(reader, i)!;
    if (value === "⣍") break;
    if (!/^[<>]$/.test(value) || !/^[".@_]$/.test(valueAt(reader, i - 1)!)) {
      continue;
    }
    // Those of the row itself.
    if (valueAt(reader, i - 2) === ",") break;
    // `<` and `>` aren't brackets.
    if (valueAt(reader, i - 1) === "@") continue;
    open += value === "<" ? 1 : -1;
  }
  return open > 0;
}

/** Whether the space that's next separates two parts of a row. */
export function isSeparator(reader: BrailleReader): boolean {
  const place = placeOf(reader);
  if (place === "slot" || place === "item") return false;
  if (place !== "entry" && isRowAt(reader, 1)) return true;
  if (place === "row" && isWordAt(reader, 1)) return !isBracketed(reader);
  return place !== "condition" && !isBracketed(reader) && !isSpacedSign(reader);
}

/** Whether the space that's next is beside a sign that's spaced as in print. */
const isSpacedSign = (reader: BrailleReader): boolean =>
  spacedSigns.some(
    (cells) =>
      areNext(reader, cells, 1) || areNext(reader, cells, -cells.length),
  );

/** Takes the space after a name, before a letter that isn't part of it. */
export function takeNameSpace(reader: BrailleReader): void {
  if (valueAt(reader) !== " ") return;
  if (placeOf(reader) === "condition" && isRowAt(reader, 1)) return;
  if (placeOf(reader) === "row" && isWordAt(reader, 1)) return;
  if (/^[a-z]$/.test(valueAt(reader, 1) ?? "")) reader.consume();
}

/** Whether a word that belongs to cases is `offset` ahead. */
export const isWordAt = (reader: BrailleReader, offset: number): boolean =>
  ["if", "otherwise", "else"].some(
    (word) =>
      areNext(reader, word, offset) &&
      !/^[a-z]$/.test(valueAt(reader, offset + word.length) ?? ""),
  );

/** Whether the cell before is a letter, and not a digit of a number. */
export function isAfterLetter(reader: BrailleReader): boolean {
  if (!/^[a-z]$/.test(valueAt(reader, -1) ?? "")) return false;
  let start = -1;
  while (/^[a-j14/]$/.test(valueAt(reader, start) ?? "")) start--;
  return valueAt(reader, start) !== "#";
}
