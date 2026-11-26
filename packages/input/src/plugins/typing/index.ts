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
 * The keys the `typing` plugin types as some other character by default:
 * `*` types a multiplication dot, `⋅`, and `-` a minus sign, `−`.
 */
export const defaultKeyMap: Readonly<Record<string, string>> = {
  "*": "⋅",
  "-": "−",
};

/** What the `typing` plugin takes. */
export interface TypingOptions {
  /**
   * Keys that type some other character, each key with the character it
   * types, such as `{ "*": "⋅" }`. It replaces the default rather than adding
   * to it, so `{}` types every key as itself. By default, `defaultKeyMap`.
   */
  keyMap?: Readonly<Record<string, string>>;
}

/**
 * Typing: the char bead, typing a character (a catch-all, tried after every
 * other key handler), and the keys in `keyMap` typing their characters.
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
