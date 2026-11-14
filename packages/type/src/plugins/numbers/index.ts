import {
  charOf,
  decimalParselet,
  integerParselet,
  mixedNumberParselet,
  type Bead,
} from "@math-libraries/strands";
import { definePlugin } from "../../plugin.js";
import { readRunBead, type RunReader } from "../../reading.js";

// The `numbers` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its run readers each read a run of char beads as one; a
// run reader given only part of a run (a strand sliced at a selection or a
// chunk key's stop) sees only that part (#108).

function isDigit(bead: Bead | undefined): boolean {
  const value = charOf(bead);
  return value !== undefined && /^[0-9]$/.test(value);
}

/** The end of the run of digits starting at `start`. */
function digitsEnd(strand: readonly Bead[], start: number): number {
  let end = start;
  while (isDigit(strand[end])) end++;
  return end;
}

/**
 * Reads a number as one numeral, for the screen reader's own speech engine
 * to say ("312" → "three hundred twelve"): a run of digits, with at most one
 * decimal point between digits ("3.14") or before them (".5"). A trailing
 * point ("3.") is left out, and commas and spaces never join a number.
 */
export const numberReader: RunReader = {
  read(strand, start) {
    let end = digitsEnd(strand, start);
    if (charOf(strand[end]) === "." && isDigit(strand[end + 1])) {
      end = digitsEnd(strand, end + 1);
    }
    if (end === start) return undefined;
    const numeral = strand.slice(start, end).map(charOf).join("");
    return { length: end - start, speech: [numeral] };
  },
};

/** The whole number a strand of digits spells, without leading zeros. */
function wholeNumber(strand: unknown): number | undefined {
  if (!Array.isArray(strand) || strand.length === 0) return undefined;
  const beads = strand as readonly Bead[];
  if (!beads.every(isDigit) || charOf(beads[0]) === "0") return undefined;
  return Number(beads.map(charOf).join(""));
}

/**
 * Whether a bead is a numeric fraction, as a mixed number's fraction is: a
 * numerator of 1 to 9 over a denominator of 1 to 99, both typed as digits.
 */
function isNumericFraction(bead: Bead | undefined): boolean {
  if (bead?.type !== "fraction") return false;
  const numerator = wholeNumber(bead.slots.numerator);
  const denominator = wholeNumber(bead.slots.denominator);
  return (
    numerator !== undefined &&
    numerator <= 9 &&
    denominator !== undefined &&
    denominator <= 99
  );
}

/**
 * Reads a run of digits directly followed by a numeric fraction (numerator
 * 1–9, denominator 1–99) as a mixed number: "3 and five eighths". The
 * fraction is said by its own bead reader.
 */
export const mixedNumberReader: RunReader = {
  read(strand, start) {
    const end = digitsEnd(strand, start);
    if (end === start || !isNumericFraction(strand[end])) return undefined;
    const numeral = strand.slice(start, end).map(charOf).join("");
    return {
      length: end - start + 1,
      speech: [numeral, "and", readRunBead(end - start)],
    };
  },
};

const minusSigns = new Set(["-", "−"]);

/**
 * The chars after which a minus sign is a negative sign: operators,
 * relations, open brackets and the comma.
 */
const beforeNegative = new Set([
  ..."+-−±∓×⋅·*÷/",
  ..."=≠<>≤≥≈→",
  ..."([{",
  ",",
]);

/**
 * Reads a minus sign as "negative" when it starts the strand or follows an
 * operator, relation, open bracket or comma ("3 − −2" → "3 minus negative
 * 2"). It looks at the bead before the sign but takes only the sign itself,
 * so "−3" is two chunks.
 */
export const negativeReader: RunReader = {
  read(strand, start) {
    if (!minusSigns.has(charOf(strand[start]) ?? "")) return undefined;
    if (start > 0 && !beforeNegative.has(charOf(strand[start - 1]) ?? "")) {
      return undefined;
    }
    return { length: 1, speech: ["negative"] };
  },
};

/**
 * Numbers: decimals and integers, negative numbers, and mixed numbers, which
 * need `fractions` to ever match.
 */
export const numbers = definePlugin("numbers", () => ({
  parselets: [decimalParselet, integerParselet, mixedNumberParselet],
  runReaders: [mixedNumberReader, numberReader, negativeReader],
}));
