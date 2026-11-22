import {
  charOf,
  longestNameAt,
  type Bead,
  type KnownFunction,
} from "@math-libraries/strands";
import { defaultFunctions } from "@math-libraries/structs";
import { readRunBead, type RunReader } from "../../reading.js";

// The screen reader's run readers. Each reads a run of char beads as one; a
// run reader given only part of a run (a strand sliced at a selection or a
// chunk key's stop) sees only that part (#108). They read what can be
// written, never decide what it means: names come from the input's grammar
// (ADR 0031) and its structs context's functions (root ADR 0002).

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
 * How each of the `knownFunctions` is said. Spread them into the
 * `screenReader` plugin's `spokenFunctions` to add or replace one.
 */
export const defaultSpokenFunctions: Readonly<Record<KnownFunction, string>> = {
  sin: "sine",
  cos: "cosine",
  tan: "tangent",
  sec: "secant",
  csc: "cosecant",
  cot: "cotangent",
  arcsin: "arc sine",
  arccos: "arc cosine",
  arctan: "arc tangent",
  sinh: "hyperbolic sine",
  cosh: "hyperbolic cosine",
  tanh: "hyperbolic tangent",
  sech: "hyperbolic secant",
  csch: "hyperbolic cosecant",
  coth: "hyperbolic cotangent",
  log: "log",
  ln: "natural log",
  exp: "exp",
};

/**
 * Makes a run reader for the names the input's grammar finds in runs of
 * letters: its declared symbols (its `names`) and the structs context's
 * functions, by default the known functions. They're found as the name
 * parselet finds them (`longestNameAt`, a declared symbol winning over a
 * function of the same length), so each is read aloud as what it's parsed
 * as: a function as `spokenFunctions` says it, or as it's typed if they
 * don't, and a declared symbol as it's typed. "sinx" is "sine x", and "cost"
 * is "cosine t" unless the grammar declares `cost`. With no grammar, it
 * reads no names.
 */
export function defineNameReader(
  spokenFunctions: Readonly<Record<string, string>> = defaultSpokenFunctions,
): RunReader {
  return {
    read(strand, start, context) {
      const names = context.grammar?.names;
      if (!names) return undefined;
      const { symbols } = names;
      const functions = (
        context.structsContext?.functions ?? defaultFunctions
      ).map(({ name }) => name);
      const name = longestNameAt(strand, start, [...symbols, ...functions]);
      if (name === undefined) return undefined;
      const speech = symbols.includes(name)
        ? name
        : (spokenFunctions[name] ?? name);
      return { length: [...name].length, speech: [speech] };
    },
  };
}

/** Reads names with the `defaultSpokenFunctions`. */
export const defaultNameReader = defineNameReader();
