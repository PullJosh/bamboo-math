import { readRunBead, type ReadingContext, type RunReader } from "./reading.js";
import {
  functionNames,
  longestNameAt,
  type Bead,
  type FunctionName,
  type LetterParseletOptions,
} from "@math-libraries/beads";
import type { EditDirection } from "./structure-edits.js";

// The built-in run readers (ADR 0016, #108), built from the same public
// `RunReader` interface input authors use. Each reads a run of char beads as
// one; a run reader given only part of a run (a strand sliced at a selection
// or a chunk key's stop) sees only that part.

/** The value of a char bead, or `undefined` for any other bead. */
function charValue(bead: Bead | undefined): string | undefined {
  if (bead?.type !== "char") return undefined;
  const value = bead.properties.value;
  return typeof value === "string" ? value : undefined;
}

function isDigit(bead: Bead | undefined): boolean {
  const value = charValue(bead);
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
    if (charValue(strand[end]) === "." && isDigit(strand[end + 1])) {
      end = digitsEnd(strand, end + 1);
    }
    if (end === start) return undefined;
    const numeral = strand.slice(start, end).map(charValue).join("");
    return { length: end - start, speech: [numeral] };
  },
};

/** The whole number a strand of digits spells, without leading zeros. */
function wholeNumber(strand: unknown): number | undefined {
  if (!Array.isArray(strand) || strand.length === 0) return undefined;
  const beads = strand as readonly Bead[];
  if (!beads.every(isDigit) || charValue(beads[0]) === "0") return undefined;
  return Number(beads.map(charValue).join(""));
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
    const numeral = strand.slice(start, end).map(charValue).join("");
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
    if (!minusSigns.has(charValue(strand[start]) ?? "")) return undefined;
    if (start > 0 && !beforeNegative.has(charValue(strand[start - 1]) ?? "")) {
      return undefined;
    }
    return { length: 1, speech: ["negative"] };
  },
};

/** How each of the shared `functionNames` is said. */
const spokenFunctionNames: Readonly<Record<FunctionName, string>> = {
  sin: "sine",
  cos: "cosine",
  tan: "tangent",
  sec: "secant",
  csc: "cosecant",
  cot: "cotangent",
  arcsin: "arc sine",
  arccos: "arc cosine",
  arctan: "arc tangent",
  log: "log",
  ln: "natural log",
  exp: "exp",
};

/**
 * The function names read by default, each typed name with how it's said:
 * the `functionNames` parsing finds, so what's read as "sine" is what's
 * parsed as sine. Spread them into `defineFunctionNames` to add or replace
 * names.
 */
export const defaultFunctionNames: Readonly<Record<string, string>> =
  Object.fromEntries(
    functionNames.map((name) => [name, spokenFunctionNames[name]]),
  );

/**
 * Defines a run reader for function names typed as letters, such as "sin"
 * read as "sine". Names match anywhere in a run of chars, case-sensitively,
 * the longest name first, as parsing finds them (`longestNameAt`): "sinx" is
 * "sine x", and "cost" is "cosine t".
 *
 * Only the shared `functionNames` are parsed as functions. Any other name
 * given here, such as `sinh`, is only read aloud: parsing reads its letters
 * as symbols.
 *
 * `letters` takes the multi-letter `symbolNames` given to the letter
 * parselet (its options object will do), so a declared name is read as the
 * one symbol it's parsed as: with `cost` declared, "cost" is "cost", not
 * "cosine t". As in parsing, a declared name wins over a function name of
 * the same length.
 */
export function defineFunctionNames(
  names: Readonly<Record<string, string>>,
  letters: Pick<LetterParseletOptions, "symbolNames"> = {},
): RunReader {
  const symbolNames = letters.symbolNames ?? [];
  const typed = [...symbolNames, ...Object.keys(names)];
  return {
    read(strand, start) {
      const name = longestNameAt(strand, start, typed);
      if (name === undefined) return undefined;
      const speech = symbolNames.includes(name) ? name : names[name]!;
      return { length: [...name].length, speech: [speech] };
    },
  };
}

/** Reads the `defaultFunctionNames`. */
export const defaultFunctionNameReader =
  defineFunctionNames(defaultFunctionNames);

/**
 * The run readers shipped by default, in priority order. Spread them into the
 * run readers an input is given, beside any of its own.
 */
export const defaultRunReaders: readonly RunReader[] = [
  mixedNumberReader,
  numberReader,
  negativeReader,
  defaultFunctionNameReader,
];

/**
 * The next chunk boundary from a caret offset in a strand, for the chunk
 * keys (ADR 0017). A chunk is a run that a run reader reads as one, or else
 * one bead; runs are found as reading finds them, scanning from the strand's
 * start with the first matching run reader taking each run. From inside a
 * run, the boundary is the run's edge. Returns `undefined` at the strand's
 * edge in that direction.
 */
export function chunkBoundary(
  strand: readonly Bead[],
  offset: number,
  direction: EditDirection,
  runReaders: readonly RunReader[],
  context: ReadingContext = { verbosity: "verbose", ancestors: [] },
): number | undefined {
  // The bead the caret moves across first.
  const crossed = direction === "forward" ? offset : offset - 1;
  if (crossed < 0 || crossed >= strand.length) return undefined;
  let start = 0;
  for (;;) {
    let length = 1;
    for (const runReader of runReaders) {
      const run = runReader.read(strand, start, context);
      if (run && run.length > 0) {
        length = run.length;
        break;
      }
    }
    const end = Math.min(start + length, strand.length);
    if (crossed < end) return direction === "forward" ? end : start;
    start = end;
  }
}
