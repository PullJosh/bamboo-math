import { char } from "@math-libraries/strands";
import { defineBead } from "../../define-bead.js";
import { typeCharacter, typeKey } from "./key-handlers.js";
import { definePlugin } from "../../plugin.js";
import { h } from "../../renderer.js";

// The `typing` plugin (ADR 0029), made with the same public exports plugin
// authors use.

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

/**
 * Whether a character is a letter drawn italic by default (ADR 0035): a
 * Latin letter, or a lowercase Greek one. Uppercase Greek letters stay
 * upright, as do letterlike symbols such as `ℝ`.
 */
function isSlantedLetter(value: string): boolean {
  return /^(?:\p{Script=Latin}|(?=\p{Ll})\p{Script=Greek})$/u.test(value);
}

/**
 * Draws a character as text, marking a letter drawn italic by default with
 * `data-letter`.
 *
 * Reads a character by its symbol name, with "cap" for capitals.
 */
export const charBead = defineBead({
  ...char,
  render: (bead) =>
    h(
      "span",
      {
        class: "math-char",
        "data-letter": isSlantedLetter(bead.properties.value),
      },
      bead.properties.value,
    ),
  read: {
    name: "character",
    slots: {},
    speech: (bead) => [speakCharacter(bead.properties.value)],
  },
});

/**
 * AI-GENERATED DESCRIPTION: The keys that {@link typing} types as a different
 * character unless it's given its own `keyMap`: `*` types the multiplication
 * dot `⋅`, and `-` types the minus sign `−`.
 */
export const defaultKeyMap: Readonly<Record<string, string>> = {
  "*": "⋅",
  "-": "−",
};

/** AI-GENERATED DESCRIPTION: Options for the {@link typing} plugin. */
export interface TypingOptions {
  /**
   * AI-GENERATED DESCRIPTION: Keys that type a different character, each
   * mapped to the character it types, such as `{ "*": "×" }`.
   *
   * A map given here replaces the default one instead of adding to it, so
   * `{}` types every key as itself. To add a key, spread
   * {@link defaultKeyMap} into your map.
   *
   * @defaultValue {@link defaultKeyMap}
   */
  keyMap?: Readonly<Record<string, string>>;
}

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the character bead type and
 * lets the user type characters.
 *
 * Its catch-all key handler, {@link typeCharacter}, is tried after every
 * other plugin's key handlers, so any key another plugin handles, such as `/`
 * or `^`, does that instead of typing itself. The keys in `keyMap` type their
 * mapped characters. Characters are read aloud by name, such as "minus" or
 * "cap Delta". Several plugins need this one, so it's rarely left out.
 *
 * @example
 * ```ts
 * import { defaultKeyMap, defaults } from "@math-libraries/input";
 *
 * // Type × for `*`, and keep `-` typing a minus sign.
 * const plugins = [
 *   defaults({ typing: { keyMap: { ...defaultKeyMap, "*": "×" } } }),
 * ];
 * ```
 */
export const typing = definePlugin(
  "typing",
  ({ keyMap = defaultKeyMap }: TypingOptions = {}) => ({
    beads: [charBead],
    keyHandlers: [
      ...(keyMap === defaultKeyMap
        ? defaultKeyMapHandlers
        : keyMapHandlers(keyMap)),
      { ...typeCharacter, fallback: true },
    ],
  }),
);

/** A key handler for each key in `keyMap`, typing its character. */
function keyMapHandlers(keyMap: Readonly<Record<string, string>>) {
  return Object.entries(keyMap).map(([key, value]) => typeKey(key, value));
}

/** The `defaultKeyMap`'s handlers, made once, so every `typing()` shares them. */
const defaultKeyMapHandlers = keyMapHandlers(defaultKeyMap);
