import { char } from "@bamboo-math/strands";
import { defineBead, type BeadRole } from "../../define-bead.js";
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
 * How a character is spaced, as TeX classes its symbols (input ADR 0036): a
 * binary operator, a relation, punctuation, or an opening bracket. Any other
 * character is set snug. A character's class never depends on what's around
 * it, so its spacing doesn't move while the user types.
 */
const spacingClasses: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    [..."+-−±∓×⋅·*∗÷∘∙∪∩∖⊕⊖⊗⊙∧∨"].map((c) => [c, "binary"]),
  ),
  ...Object.fromEntries(
    [..."=≠<>≤≥≈≡∼≃≅∝∈∉∋⊂⊃⊆⊇⊄⊊⊋≪≫≺≻→←↔⇒⇐⇔↦:≔∥⊥"].map((c) => [c, "relation"]),
  ),
  ",": "punctuation",
  ";": "punctuation",
  "(": "opening",
  "[": "opening",
  "{": "opening",
  "⟨": "opening",
  "⌈": "opening",
  "⌊": "opening",
};

const closingBrackets = new Set([")", "]", "}", "⟩", "⌉", "⌋"]);

/**
 * A character's role, from its spacing class: one spaced as an operator, a
 * relation or punctuation is an operator.
 */
function roleOf(value: string): BeadRole {
  if (closingBrackets.has(value)) return "closing";
  const spacing = spacingClasses[value];
  if (spacing === undefined) return "operand";
  return spacing === "opening" ? "opening" : "operator";
}

/**
 * Draws a character as text, marking a letter drawn italic by default with
 * `data-letter`, and an operator, relation, punctuation or opening bracket
 * with its spacing class in `data-spacing`.
 *
 * Reads a character by its symbol name, with "cap" for capitals.
 */
export const charBead = defineBead({
  ...char,
  role: (bead) => roleOf(bead.properties.value),
  render: (bead) =>
    h(
      "span",
      {
        class: "bamboo-char",
        "data-letter": isSlantedLetter(bead.properties.value),
        "data-spacing": spacingClasses[bead.properties.value],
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
 * The keys that {@link typing} types as a different
 * character by default: `*` types the multiplication dot `⋅`, and `-` types
 * the minus sign `−`.
 */
export const defaultKeyMap: Readonly<Record<string, string>> = {
  "*": "⋅",
  "-": "−",
};

/**
 * Changes which characters the keys type. These are the options of the
 * {@link typing} plugin. Pass them to it directly, or through the defaults, as
 * in `defaults({ typing: { … } })`.
 */
export interface TypingOptions {
  /**
   * Makes keys type a different character. Each entry maps a key to the
   * character it should type. For example, `{ "*": "×" }` makes `*` type × in
   * place of ⋅.
   *
   * Your entries are added to the built-in ones, where `*` types ⋅ and `-`
   * types −. Set a key to `null` to remove its built-in entry, so that it types
   * itself again.
   *
   * If another plugin already responds to a key, that plugin wins. To make `/`
   * type ÷, for example, also stop it from making fractions with
   * `defaults({ fractions: { slashKey: false } })`.
   */
  keyMap?: Readonly<Record<string, string | null>>;
}

/**
 * Lets people type characters into a math input: letters, digits, operators and
 * any other symbol on their keyboard. Nearly every input needs this plugin, and
 * `defaults()` already includes it.
 *
 * Each key types its own character, with two exceptions. `*` types the
 * multiplication dot ⋅, and `-` types a proper minus sign −, which is wider
 * than a hyphen. You can change these, or add more, with the `keyMap` option.
 * The space bar types nothing.
 *
 * Other plugins get to respond to a key first. That's why `/` makes a fraction
 * and `^` starts an exponent, when the plugins for those are in the input.
 *
 * Screen readers hear each symbol by name, such as "minus" for − and "cap
 * Delta" for Δ.
 *
 * @example
 * ```ts
 * import { defaults } from "@bamboo-math/input";
 *
 * // Type × for `*`, and let `-` type a hyphen.
 * const plugins = [
 *   defaults({ typing: { keyMap: { "*": "×", "-": null } } }),
 * ];
 * ```
 */
export const typing = definePlugin(
  "typing",
  ({ keyMap }: TypingOptions = {}) => ({
    beads: [charBead],
    keyHandlers: [
      ...(keyMap
        ? keyMapHandlers({ ...defaultKeyMap, ...keyMap })
        : defaultKeyMapHandlers),
      { ...typeCharacter, fallback: true },
    ],
  }),
);

/**
 * A key handler for each key in `keyMap` that isn't
 * `null`, typing its character.
 */
function keyMapHandlers(keyMap: Readonly<Record<string, string | null>>) {
  return Object.entries(keyMap).flatMap(([key, value]) =>
    value === null ? [] : [typeKey(key, value)],
  );
}

/** The `defaultKeyMap`'s handlers, made once, so every `typing()` shares them. */
const defaultKeyMapHandlers = keyMapHandlers(defaultKeyMap);
