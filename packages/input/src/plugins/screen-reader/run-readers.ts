import { parseStructs, type Bead } from "@bamboo-math/strands";
import { charOf, longestNameAt } from "../../strand-helpers.js";
import { type KnownFunction } from "@bamboo-math/structs";
import { functionsOf } from "@bamboo-math/structs";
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
 * The run reader that reads a run of digits as one
 * numeral, so the screen reader says "312" as "three hundred twelve".
 *
 * The run can have one decimal point between digits, as in "3.14", or before
 * them, as in ".5". A point at the end, as in "3.", isn't part of the number,
 * and neither commas nor spaces join digits into one number.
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
 * The run reader that reads digits followed directly
 * by a fraction of digits as a mixed number, such as "3 and five eighths".
 *
 * The fraction's numerator must be 1 to 9 and its denominator 1 to 99, each
 * written in digits with no leading zero. The fraction itself is read by its
 * own bead reader.
 *
 * When the input's grammar reads the digits and fraction as something other
 * than one number, as `numbersGrammar({ mixedNumbers: false })` reads a
 * product, they aren't read as a mixed number.
 */
export const mixedNumberReader: RunReader = {
  read(strand, start, { grammar, structsContext }) {
    const end = digitsEnd(strand, start);
    if (end === start || !isNumericFraction(strand[end])) return undefined;
    if (grammar) {
      const { result } = parseStructs(
        strand.slice(start, end + 1),
        grammar.parselets,
        structsContext ?? {},
      );
      if (result && result.kind !== "rational") return undefined;
    }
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
 * The run reader that reads a minus sign as
 * "negative" at the start of a strand or after an operator, relation, opening
 * bracket or comma, so "3 − −2" is read "3 minus negative 2".
 *
 * The run it reads is the sign alone, so "−3" is two chunks for the chunk
 * keys.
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
 * How each known function's name is read aloud,
 * such as "sine" for `sin` and "natural log" for `ln`. The `spokenFunctions`
 * option of {@link screenReader} adds to these.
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
 * Makes a run reader that reads the names in a run
 * of letters the way the grammar parses them, with function names spoken as
 * `spokenFunctions` says.
 *
 * Names are the symbols the grammar declares and the functions in the structs
 * context, found as the name parselet finds them: the longest name wins, and
 * a declared symbol beats a function of the same length. So "sinx" is read
 * "sine x", and "cost" is "cosine t" unless the grammar declares `cost`. A
 * declared symbol, or a function missing from `spokenFunctions`, is read as
 * it's typed. In an input with no grammar it reads nothing.
 *
 * @param spokenFunctions - Defaults to {@link defaultSpokenFunctions}.
 */
export function defineNameReader(
  spokenFunctions: Readonly<Record<string, string>> = defaultSpokenFunctions,
): RunReader {
  return {
    read(strand, start, context) {
      const names = context.grammar?.names;
      if (!names) return undefined;
      const { symbols } = names;
      const functions = functionsOf(context.structsContext).map(
        ({ name }) => name,
      );
      const name = longestNameAt(strand, start, [...symbols, ...functions]);
      if (name === undefined) return undefined;
      const speech = symbols.includes(name)
        ? name
        : (spokenFunctions[name] ?? name);
      return { length: [...name].length, speech: [speech] };
    },
  };
}

/**
 * The name reader {@link screenReader} uses by
 * default, made by {@link defineNameReader} with
 * {@link defaultSpokenFunctions}.
 */
export const defaultNameReader = defineNameReader();
