import { take } from "../../shared/symbols.js";
import {
  defineJuxtapositionParselet,
  defineLeafParselet,
} from "@bamboo-math/parse";
import { char, chars, type Strand } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import type { NemethText } from "../parts.js";
import {
  comparisonAt,
  indicatorAt,
  isBracketed,
  isCommaAt,
  isEllipsisAt,
  isGap,
  isNumeralAt,
  isRowSpace,
  isSeparator,
  levelOf,
  parseAttached,
  parseNumeral,
  placeOf,
  takeWhile,
  valueAt,
  type NemethParselet,
} from "../reading.js";
import { comparisons, letters, operations, signs } from "../table.js";

/** Things side by side write their beads side by side. */
const sequenceParselet: NemethParselet = defineJuxtapositionParselet({
  bindingPower: 0,
  combine: (left, right) => [...left, ...right],
});

/** A numeral, with its indicator or without. */
const numeralParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    if (valueAt(reader) !== "#") {
      return comparisonAt(reader) ? undefined : parseNumeral(reader);
    }
    if (!isNumeralAt(reader, 1)) return undefined;
    // In a denominator, it ends the fraction unless a numeral could start.
    if (
      placeOf(reader) === "denominator" &&
      !/^[ ?/(>+-]?$/.test(valueAt(reader, -1) ?? "")
    ) {
      return undefined;
    }
    reader.consume();
    const start = reader.gap;
    const numeral = parseNumeral(reader);
    if (!numeral) return undefined;
    reader.giveRange(numeral, { start, end: reader.gap });
    // A new strand, so the numeral's own range includes its indicator.
    return [...numeral];
  },
});

/** A letter, with its primes and any numeral after them, its subscript. */
const letterParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    if (comparisonAt(reader)) return undefined;
    let word: string;
    if (
      valueAt(reader) === "," &&
      valueAt(reader, 1) === "," &&
      /^[a-z]$/.test(valueAt(reader, 2) ?? "")
    ) {
      take(reader, ",,");
      word = takeWhile(reader, (value) => /^[a-z]$/.test(value)).toUpperCase();
    } else {
      const letter = letters.next(reader);
      if (!letter) return undefined;
      take(reader, letter.cells);
      word = letter.character;
    }
    const primes = takeWhile(reader, (value) => value === "'");
    return [
      ...chars(word + "′".repeat(primes.length)),
      ...parseAttached(reader),
    ];
  },
});

/** Reads a space that has nothing to say here. */
const spaceParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    if (valueAt(reader) !== " ") return undefined;
    if (levelOf(reader) !== "") {
      // It returns to the baseline, unless what's next says otherwise.
      const goesOn = isEllipsisAt(reader, 1) || indicatorAt(reader, 1);
      if (!goesOn || comparisonAt(reader, 1)) {
        return undefined;
      }
    } else if (isSeparator(reader)) return undefined;
    reader.consume();
    return [];
  },
});

/** An indicator that returns to the level being read, or says it again. */
const levelParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    const next = indicatorAt(reader);
    if (next?.level !== levelOf(reader) || comparisonAt(reader)) {
      return undefined;
    }
    for (let i = 0; i < next.length; i++) reader.consume();
    return [];
  },
});

/** Signs of comparison and operation, commas, and every other symbol. */
const signParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    /** The sign's character. The space after it is its own, or a row's end. */
    const skipSpace = (written: string): Strand => {
      if (!isRowSpace(reader)) take(reader, " ");
      return chars(written);
    };
    /** Whether a comma or semicolon here would end a case's value. */
    const endsValue = () => placeOf(reader) === "row" && !isBracketed(reader);
    if (isEllipsisAt(reader)) {
      take(reader, "'''");
      return skipSpace("…");
    }
    const comparison = comparisonAt(reader);
    if (comparison) {
      take(reader, comparison.cells);
      return skipSpace(comparison.character);
    }
    const spaced = isGap(reader, -1);
    const operation = operations.next(reader);
    const sign = signs.next(reader);
    const symbol =
      (sign?.cells.length ?? 0) > (operation?.cells.length ?? 0)
        ? sign
        : operation;
    if (symbol) {
      if (symbol.character === ";" && endsValue()) return undefined;
      take(reader, symbol.cells);
      return symbol === operation && spaced && valueAt(reader, -2) !== undefined
        ? skipSpace(symbol.character)
        : chars(symbol.character);
    }
    if (take(reader, "[")) return chars(",");
    if (isCommaAt(reader)) {
      // A comma returns to the baseline.
      if (levelOf(reader) !== "" || endsValue()) return undefined;
      reader.consume();
      return skipSpace(",");
    }
    if (valueAt(reader) === ".") {
      // Before a radical's indicators, it says how deep it is.
      let next = 1;
      while (valueAt(reader, next) === ".") next++;
      if (/^[\]<>,(]$/.test(valueAt(reader, next) ?? "")) return undefined;
      reader.consume();
      return chars(".");
    }
    // Anything that isn't braille is itself.
    const other = reader.consume(({ value }) => !/^[ -~⠀-⣿]$/.test(value));
    return other && [{ ...chars("x")[0]!, properties: { value: other.value } }];
  },
});

/** The cells of a character on its own. */
function written(value: string): NemethText {
  if (value === ".") return [{ kind: "point" }];
  if (value === ",") return [{ kind: "comma", inList: false }];
  if (value === "…") return [{ kind: "ellipsis" }];
  if (value === " ") return [];
  if (value === "°") {
    return [{ kind: "scripts", sub: undefined, sup: [".*"], short: false }];
  }
  if (/^\d$/.test(value)) {
    return [{ kind: "number", cells: value, apart: false }];
  }
  const comparison = comparisons.cellsOf(value);
  if (comparison) return [{ kind: "comparison", cells: comparison }];
  const cells =
    letters.cellsOf(value) ?? operations.cellsOf(value) ?? signs.cellsOf(value);
  return cells === undefined ? [{ kind: "raw", text: value }] : [cells];
}

/**
 * Converts single characters to and from Nemeth braille. Those are letters,
 * digits, and signs such as + and =. It also lets characters be written one
 * after another, so nothing can be read without it. It's part of
 * {@link defaultNemeth}, which {@link nemeth} uses by default. If you choose
 * the pieces yourself, always include this one, and list it first so that the
 * others can handle their own notation.
 *
 * When writing, it adds the cells and spaces Nemeth needs around a character:
 * the sign that starts a number, the spaces around a sign such as =, and the
 * cell that returns to the main line after a superscript. When reading, the
 * sign that starts a number can be missing, and so can those spaces, unless the
 * cells would then mean something else.
 *
 * A character that Nemeth has no cells for stays as it is.
 */
export const symbolsNemeth = defineNemethPiece("symbols", () => ({
  parselets: [
    levelParselet,
    numeralParselet,
    letterParselet,
    signParselet,
    spaceParselet,
    sequenceParselet,
  ],
  writers: {
    char: defineNemethWriter(char, ({ properties: { value } }) =>
      written(value),
    ),
  },
}));
