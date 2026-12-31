import { areNext, take, type BrailleReader } from "../shared/symbols.js";
import { type BrailleToken } from "../shared/tokens.js";
import { defineScope, type Parselet } from "@bamboo-math/parse";
import {
  bead,
  chars,
  subsup,
  type Bead,
  type FormatReadContext,
  type Strand,
} from "@bamboo-math/strands";
import type { NemethLevel } from "./parts.js";
import { comparisons, operations } from "./table.js";

/**
 * A `NemethParselet` is one rule for turning Nemeth braille into math, such as
 * "this cell starts a fraction". You write one when you add notation of your
 * own with {@link defineNemethPiece}. Naming this type is only useful if you
 * define the rule outside that call, so that TypeScript knows what its `reader`
 * is.
 *
 * Make one with a function such as `defineLeafParselet` from
 * `@bamboo-math/parse`. Its `parse` gets a `reader` that moves through the
 * braille cells, and returns the beads they stand for: a list of characters and
 * structures such as fractions. It returns `undefined` if the cells aren't its
 * notation, and the next rule is tried.
 */
export type NemethParselet = Parselet<BrailleToken, Strand, FormatReadContext>;

/** The level being read, which the baseline isn't on when it's not empty. */
const levelScope = defineScope<NemethLevel>("");

/**
 * What's being read, where some cells mean something else: the line of a
 * fraction ends its numerator, and a space ends a grid's entry.
 */
export type Place =
  | "slot"
  | "numerator"
  | "denominator"
  | "index"
  | "lower limit"
  | "entry"
  | "row"
  | "condition";

const placeScope = defineScope<Place>("slot");

export const levelOf = (reader: BrailleReader) => reader.scope(levelScope);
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

/** Takes any number of `prefix`, then `cells`, or nothing at all. */
export function takePrefixed(
  reader: BrailleReader,
  prefix: string,
  cells: string,
): boolean {
  let count = 0;
  while (valueAt(reader, count) === prefix) count++;
  if (!areNext(reader, cells, count)) return false;
  return take(reader, prefix.repeat(count) + cells);
}

/**
 * Reads the math inside a piece of Nemeth braille notation, such as what's
 * under a bar. Use it in a parsing rule of your own, right after you've taken
 * the cells that start the notation. {@link defineNemethPiece} has a full
 * example.
 *
 * It reads as far as it can, and stops at the first cell that can't be part of
 * the math, which should be the one that ends your notation. Check for that
 * cell yourself afterwards, with {@link take}.
 *
 * It returns the math as a list of beads: characters, and structures such as
 * fractions. The list is empty if there's nothing to read, or if the next cell
 * is Nemeth's sign for an empty place.
 *
 * @param reader The reader your parsing rule was given.
 */
export const parseNemethSlot = (reader: BrailleReader): Strand =>
  parseIn(reader, "slot");

/** {@link parseNemethSlot}, for a slot in which some cells mean something else. */
export function parseIn(
  reader: BrailleReader,
  place: Place,
  level: NemethLevel = levelOf(reader),
): Strand {
  return reader.withScope(placeScope, place, () =>
    reader.withScope(levelScope, level, () => {
      if (take(reader, "=")) return [];
      return reader.peek() === undefined ? [] : (reader.parseRight() ?? []);
    }),
  );
}

/**
 * Whether `ok`, or it doesn't matter because the format is recovering. If not,
 * something that ends a construct is missing, and it's reported.
 */
export function closes(reader: BrailleReader, ok: boolean): boolean {
  if (ok || reader.context.recovering) return true;
  reader.decline("unmatchedBracket");
  return false;
}

/**
 * The level the next cells say to go to, if they're a level indicator, and
 * how many they are.
 */
export function indicatorAt(
  reader: BrailleReader,
  offset = 0,
): { level: NemethLevel; length: number } | undefined {
  if (valueAt(reader, offset) === '"') return { level: "", length: 1 };
  let level = "";
  for (;;) {
    const value = valueAt(reader, offset + level.length);
    if (value !== "^" && value !== ";") break;
    level += value;
  }
  return level === "" ? undefined : { level, length: level.length };
}

/**
 * Reads the scripts that are next, at most one of each kind. `sub` is a
 * subscript that was already read. It's `undefined` if there are none at all.
 */
export function parseScripts(
  reader: BrailleReader,
  sub: Strand | null = null,
): { sub: Strand | null; sup: Strand | null } | undefined {
  const level = levelOf(reader);
  const scripts = { sub, sup: null as Strand | null };
  for (;;) {
    const next = indicatorAt(reader);
    if (!next || next.level === level || !next.level.startsWith(level)) break;
    const sign = next.level[level.length]!;
    const kind = sign === "^" ? "sup" : "sub";
    if (scripts[kind] !== null) break;
    // A longer indicator starts a script of this script, which has no base.
    if (next.length === level.length + 1) {
      for (let i = 0; i < next.length; i++) reader.consume();
    }
    scripts[kind] = parseIn(reader, placeOf(reader), level + sign);
  }
  return scripts.sub === null && scripts.sup === null ? undefined : scripts;
}

/** Scripts as beads: none, a subsup bead, or the sign for degrees. */
export function scriptBeads(
  scripts: { sub: Strand | null; sup: Strand | null } | undefined,
): Strand {
  if (!scripts) return [];
  const { sub, sup } = scripts;
  if (sub === null && sup?.length === 1 && isChar(sup[0], "∘")) {
    return chars("°");
  }
  return [bead(subsup, {}, { sub, sup })];
}

const isChar = (one: Bead | undefined, value: string) =>
  one?.type === "char" && one.properties.value === value;

const digit = /^\d$/;

/** Whether a numeral starts `offset` ahead, without a numeric indicator. */
export const isNumeralAt = (reader: BrailleReader, offset = 0) =>
  digit.test(valueAt(reader, offset) ?? "") ||
  (valueAt(reader, offset) === "." &&
    digit.test(valueAt(reader, offset + 1) ?? ""));

/** Reads the digits that are next, with their decimal point and commas. */
export function parseNumeral(reader: BrailleReader): Strand | undefined {
  if (!isNumeralAt(reader)) return undefined;
  let numeral = "";
  while (
    digit.test(valueAt(reader) ?? "") ||
    (/^[.,]$/.test(valueAt(reader) ?? "") &&
      digit.test(valueAt(reader, 1) ?? ""))
  ) {
    numeral += reader.consume()!.value;
  }
  return chars(numeral);
}

/**
 * Reads what can go on a letter or a function's name: a numeral, which is its
 * subscript, and scripts.
 */
export function parseAttached(reader: BrailleReader): Strand {
  const start = reader.gap;
  const sub = levelOf(reader) === "" ? (parseNumeral(reader) ?? null) : null;
  if (sub) reader.giveRange(sub, { start, end: reader.gap });
  return scriptBeads(parseScripts(reader, sub));
}

/** Whether what's after `offset` could be the first thing in its slot. */
const isStart = (reader: BrailleReader, offset: number): boolean =>
  isGap(reader, offset) || /^[(?/<>%]$/.test(valueAt(reader, offset)!);

/**
 * Signs of comparison whose cells mean something else where there's no space
 * before them: kappa, a decimal, or a return to the baseline before a k.
 */
const spacedSigns = new Set([".k", ".1", '"k', '"k:']);

/**
 * The sign of comparison `offset` ahead. Where its cells could also be
 * something else, the spaces around them decide.
 */
export function comparisonAt(
  reader: BrailleReader,
  offset = 0,
): { character: string; cells: string } | undefined {
  const found = comparisons.next(reader, offset);
  if (!found) return undefined;
  const { cells } = found;
  if (cells.startsWith("/")) {
    // In a numerator, that's the line, unless it's spaced as a comparison is.
    const isSpacedSign =
      isGap(reader, offset - 1) && isGap(reader, offset + cells.length);
    const isLine = placeOf(reader) === "numerator" && !isSpacedSign;
    return isLine ? undefined : found;
  }
  if (!spacedSigns.has(cells)) return found;
  let before = offset - 1;
  // An indicator between the space and the sign puts the sign at its level.
  while (/^[;^"]$/.test(valueAt(reader, before) ?? "")) before--;
  if (!isStart(reader, before)) return undefined;
  if (cells.startsWith('"')) return found;
  const after = offset + cells.length;
  const isCut = areNext(reader, '" ', after);
  if (!isCut && !/^[ ),]$/.test(valueAt(reader, after) ?? " ")) {
    return undefined;
  }
  // With a space on both sides, only a sign that's there for what's after it,
  // or nothing at all, would make it anything else.
  const next = after + 1;
  const isSpaced =
    valueAt(reader, after) === " " &&
    valueAt(reader, next) !== undefined &&
    !comparisons.next(reader, next) &&
    !isEllipsisAt(reader, next) &&
    !isRowAt(reader, next);
  if (isSpaced) return found;
  // After a comma, or where a condition starts, an item does.
  if (
    valueAt(reader, before - 1) === "," ||
    areNext(reader, "_2", before - 2) ||
    areNext(reader, ",'if", before - 4)
  ) {
    return undefined;
  }
  if (cells === ".1") return found;
  // Where there's nothing to compare, it's kappa.
  if (valueAt(reader, before) !== " ") return undefined;
  return followsComparison(reader, before) ? undefined : found;
}

/** Whether what ends right before the space at `offset` is a comparison sign. */
function followsComparison(reader: BrailleReader, offset: number): boolean {
  for (let length = 1; length <= 5; length++) {
    const start = offset - length;
    if (/^[; ^]$/.test(valueAt(reader, start) ?? " ")) return false;
    if (comparisonAt(reader, start)?.cells.length === length) return true;
  }
  return false;
}

/** Whether an ellipsis is `offset` ahead, and not three primes. */
export function isEllipsisAt(reader: BrailleReader, offset = 0): boolean {
  if (!areNext(reader, "'''", offset)) return false;
  let before = offset - 1;
  while (/^[;^"]$/.test(valueAt(reader, before) ?? "")) before--;
  return isStart(reader, before);
}

/** Whether a row of a system or cases, or what ends them, is `offset` ahead. */
export const isRowAt = (reader: BrailleReader, offset: number) =>
  areNext(reader, ".,(", offset) ||
  areNext(reader, ".,)", offset) ||
  valueAt(reader, offset) === "⣍";

/** Whether the next cell is inside brackets opened since the row started. */
export function isBracketed(reader: BrailleReader): boolean {
  let open = 0;
  for (let i = -1; valueAt(reader, i) !== undefined; i--) {
    const value = valueAt(reader, i);
    if (value === "⣍") break;
    if (value === ")") open--;
    if (value !== "(") continue;
    if (valueAt(reader, i - 1) === ",") break;
    open++;
  }
  return open > 0;
}

/** Whether the space that's next separates two parts of a grid's row. */
export function isSeparator(reader: BrailleReader): boolean {
  const place = placeOf(reader);
  if (place !== "entry" && place !== "row" && place !== "condition") {
    return false;
  }
  if (isRowSpace(reader)) return true;
  if (place === "condition" || isBracketed(reader)) return false;
  if (comparisonAt(reader, 1) || isEllipsisAt(reader, 1)) return false;
  const operation = operations.next(reader, 1);
  return !(operation && isGap(reader, 1 + operation.cells.length));
}

/** Whether the space that's next is before the next row, or the brace after. */
export const isRowSpace = (reader: BrailleReader): boolean => {
  const place = placeOf(reader);
  return (place === "row" || place === "condition") && isRowAt(reader, 1);
};

/**
 * Takes the space after a function's name, which keeps the level the name is
 * at, unless the space is there for what's after it.
 */
export function takeNameSpace(reader: BrailleReader): void {
  if (valueAt(reader) !== " " || comparisonAt(reader, 1)) return;
  if (isRowSpace(reader)) return;
  if (levelOf(reader) !== "" && valueAt(reader, 1) === undefined) return;
  reader.consume();
}

/** Whether a comma is next, and not one that's part of a fraction's indicator. */
export function isCommaAt(reader: BrailleReader): boolean {
  if (valueAt(reader) !== ",") return false;
  let next = 1;
  while (valueAt(reader, next) === ",") next++;
  return !/^[?/#]$/.test(valueAt(reader, next) ?? "");
}
