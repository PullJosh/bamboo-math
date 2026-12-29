import { areNext, take } from "@bamboo-math/braille";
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
 * Char beads: letters, numbers, and signs. The numeric indicator and the grade
 * 1 indicator that keeps a letter apart from a number before it are added
 * where they're needed. A character UEB has no cells for is written as itself.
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
