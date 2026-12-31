import { areNext, take } from "../../shared/symbols.js";
import {
  defineJuxtapositionParselet,
  defineLeafParselet,
} from "@bamboo-math/parse";
import { char, chars } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import type { UebText } from "../parts.js";
import {
  isBracketed,
  isRowAt,
  isSeparator,
  parseNumber,
  placeOf,
  takeGrade1,
  takeWhile,
  valueAt,
  type UebParselet,
} from "../reading.js";
import { symbols } from "../table.js";

/** Things side by side write their beads side by side. */
const sequenceParselet: UebParselet = defineJuxtapositionParselet({
  bindingPower: 0,
  combine: (left, right) => [...left, ...right],
});

const numberParselet: UebParselet = defineLeafParselet({ parse: parseNumber });

/** Letters after a word's capital indicator, `,,`, up to its end. */
const capitalsParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    if (!areNext(reader, ",,")) return undefined;
    if (!/^[a-z]$/.test(valueAt(reader, 2) ?? "")) return undefined;
    take(reader, ",,");
    const word = takeWhile(reader, (value) => /^[a-z]$/.test(value));
    take(reader, ",'");
    return chars(word.toUpperCase());
  },
});

/** Grade 1 indicators, and spaces that have nothing to say here. */
const nothingParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    if (takeGrade1(reader)) return [];
    if (valueAt(reader) !== " " || isSeparator(reader)) return undefined;
    reader.consume();
    return [];
  },
});

const symbolParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    const inRow = placeOf(reader) === "row" && !isBracketed(reader);
    if (valueAt(reader) === "1") {
      // It would end a case's value.
      if (inRow) return undefined;
      reader.consume();
      const place = placeOf(reader);
      const endsRow = place === "condition" && isRowAt(reader, 1);
      if (place !== "item" && !endsRow) take(reader, " ");
      return chars(",");
    }
    const symbol = symbols.next(reader);
    if (symbol) {
      if (inRow && symbol.character === ";") return undefined;
      take(reader, symbol.cells);
      return chars(symbol.character);
    }
    // Anything that isn't braille is itself.
    const other = reader.consume(({ value }) => !/^[ -~⠀-⣿]$/.test(value));
    return other && [{ ...chars("x")[0]!, properties: { value: other.value } }];
  },
});

/** The cells of a character on its own. */
function written(value: string): UebText {
  if (value === ",") return [{ kind: "comma" }];
  if (value === " ") return [];
  if (/^\d$/.test(value)) return [{ kind: "number", digits: value }];
  const cells = symbols.cellsOf(value);
  return [
    cells === undefined
      ? { kind: "raw", text: value }
      : { kind: "symbol", cells },
  ];
}

/**
 * Converts single characters to and from Unified English Braille (UEB). Those
 * are letters, digits, and signs such as + and =. It also lets characters be
 * written one after another, so nothing can be read without it. It's part of
 * {@link defaultUeb}, which {@link ueb} uses by default. If you choose the
 * pieces yourself, always include this one, and list it first so that the
 * others can handle their own notation.
 *
 * In UEB, the digits are the letters a to j after a sign that starts a number,
 * so 12 is `⠼⠁⠃`, or `#ab` in Braille ASCII, which spells each braille cell as
 * a keyboard character. When writing, it adds that sign, and the `;` that keeps
 * a letter from being read as another digit, so 2a is `#b;a`.
 *
 * A character that UEB has no cells for stays as it is.
 */
export const symbolsUeb = defineUebPiece("symbols", () => ({
  parselets: [
    symbolParselet,
    nothingParselet,
    capitalsParselet,
    numberParselet,
    sequenceParselet,
  ],
  writers: {
    char: defineUebWriter(char, ({ properties: { value } }) => written(value)),
  },
}));
