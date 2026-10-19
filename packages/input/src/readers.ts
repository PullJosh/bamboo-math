import { char, fraction } from "./bead-types.js";
import {
  defineReader,
  nestingDepth,
  readSlot,
  type BeadReaders,
  type Verbosity,
} from "./reading.js";

// The built-in bead readers, defined with the same public `defineReader`,
// `readSlot` and `nestingDepth` bead type authors use.

/**
 * The spoken names of symbols, by character: symbol names, not glyph names
 * ("minus", not "dash"). A char not listed here, such as a lowercase letter
 * or a digit, is said as it is.
 */
export const symbolNames: Readonly<Record<string, string>> = {
  "+": "plus",
  "-": "minus",
  "−": "minus",
  "±": "plus or minus",
  "∓": "minus or plus",
  "×": "times",
  "⋅": "times",
  "·": "times",
  "*": "times",
  "÷": "divided by",
  "/": "slash",
  "=": "equals",
  "≠": "not equals",
  "<": "less than",
  ">": "greater than",
  "≤": "less than or equals",
  "≥": "greater than or equals",
  "≈": "almost equals",
  "→": "right arrow",
  "∞": "infinity",
  "(": "left parenthesis",
  ")": "right parenthesis",
  "[": "left bracket",
  "]": "right bracket",
  "{": "left brace",
  "}": "right brace",
  "|": "vertical bar",
  ",": "comma",
  ";": "semicolon",
  ":": "colon",
  ".": "period",
  "!": "factorial",
  "%": "percent",
  "'": "prime",
  "′": "prime",
  "°": "degree",
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ζ: "zeta",
  η: "eta",
  θ: "theta",
  ι: "iota",
  κ: "kappa",
  λ: "lambda",
  μ: "mu",
  ν: "nu",
  ξ: "xi",
  ο: "omicron",
  π: "pi",
  ρ: "rho",
  σ: "sigma",
  τ: "tau",
  υ: "upsilon",
  φ: "phi",
  χ: "chi",
  ψ: "psi",
  ω: "omega",
};

/**
 * How a character is said: its symbol name, "cap" before a capital letter
 * ("cap X", "cap Delta"), or else the character itself.
 */
export function speakCharacter(value: string): string {
  const named = symbolNames[value];
  if (named) return named;
  const lower = value.toLowerCase();
  if (lower !== value) {
    const lowerName = symbolNames[lower];
    if (lowerName) {
      return `cap ${lowerName[0]!.toUpperCase()}${lowerName.slice(1)}`;
    }
    return `cap ${value}`;
  }
  return value;
}

/** Reads a character by its symbol name, with "cap" for capitals. */
export const charReader = defineReader(char, {
  name: "character",
  slots: {},
  speech: (bead) => [speakCharacter(bead.properties.value)],
});

/** "Nest", "NestTwice", "Nest3" … for superbrief, by depth past the first. */
function nestPrefix(depth: number): string {
  if (depth <= 1) return "";
  if (depth === 2) return "Nest";
  if (depth === 3) return "NestTwice";
  return `Nest${depth - 1}`;
}

function fractionWords(
  depth: number,
  verbosity: Verbosity,
): [start: string, over: string, end: string] {
  if (verbosity === "superbrief") {
    const nest = nestPrefix(depth);
    return [`${nest}Frac`, `${nest}Over`, `${nest}EndFrac`];
  }
  const word = verbosity === "verbose" ? "Fraction" : "Frac";
  return [
    `${"Start".repeat(depth)}${word}`,
    "Over".repeat(depth),
    `${"End".repeat(depth)}${word}`,
  ];
}

/**
 * Reads a fraction as MathSpeak does: "StartFraction 1 Over x EndFraction",
 * brief "StartFrac … EndFrac", superbrief "Frac … EndFrac". A fraction with
 * fractions directly inside it repeats its markers once per level of the
 * deepest nesting: "StartStartFraction … OverOver … EndEndFraction", in
 * superbrief "NestFrac … NestOver … NestEndFrac".
 */
export const fractionReader = defineReader(fraction, {
  name: "fraction",
  slots: {
    numerator: { name: "numerator", short: "num" },
    denominator: { name: "denominator", short: "den" },
  },
  speech: (bead, { verbosity }) => {
    const [start, over, end] = fractionWords(
      nestingDepth(bead, "fraction"),
      verbosity,
    );
    return [start, readSlot("numerator"), over, readSlot("denominator"), end];
  },
});

/**
 * The built-in bead readers, keyed by bead type name. Spread them into the
 * readers an input is given, beside readers for its own bead types.
 */
export const defaultReaders = {
  char: charReader,
  fraction: fractionReader,
} satisfies BeadReaders;
