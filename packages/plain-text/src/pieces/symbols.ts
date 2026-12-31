import { defineInfixParselet, defineLeafParselet } from "@bamboo-math/parse";
import { char, chars, type Strand } from "@bamboo-math/strands";
import { definePlainTextPiece, definePlainTextWriter } from "../format.js";
import {
  isOperator,
  isSlash,
  isSymbol,
  operatorPower,
  written,
  type PlainTextParselet,
  type PlainTextReader,
} from "../reading.js";
import type { PlainTextToken } from "../tokens.js";

/** Words that write one character, in AsciiMath's spellings. */
const wordChars: Readonly<Record<string, string>> = {
  oo: "∞",
  inf: "∞",
  infinity: "∞",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Upsilon: "Υ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
};

/**
 * The plain text of characters that aren't written as themselves: ASCII, in
 * AsciiMath's spellings.
 */
const writtenChars: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    Object.entries(wordChars)
      .filter(([word]) => word !== "inf" && word !== "infinity")
      .map(([word, value]) => [value, word]),
  ),
  // Variants, which are written as the letters they're variants of.
  ϵ: "epsilon",
  ϑ: "theta",
  ς: "sigma",
  ϕ: "phi",
  "−": "-",
  "×": "*",
  "⋅": "*",
  "·": "*",
  "∗": "*",
  "÷": "/",
  "±": "+-",
  "∓": "-+",
  "≠": "!=",
  "≤": "<=",
  "≥": ">=",
  "≈": "~~",
  "→": "->",
  "′": "'",
  "…": "...",
};

/** The beads of `first` and any operators after it, then what they join. */
function parseAfterOperator(
  reader: PlainTextReader,
  first: PlainTextToken,
): Strand | undefined {
  const operators = [first];
  let next;
  while ((next = reader.consume(isOperator))) operators.push(next);
  const beads = operators.flatMap((token) => chars(written(token)));
  // Nothing after it is fine: text can be half written, as `x+` is.
  next = reader.peek();
  if (
    next === undefined ||
    (next.partner !== undefined && next.partner < reader.gap)
  ) {
    return beads;
  }
  const right = reader.parseRight({ bindingPower: operatorPower });
  return right && [...beads, ...right];
}

/** Operators, relations, commas and lone bars, between things or after them. */
const operatorParselet: PlainTextParselet = defineInfixParselet({
  bindingPower: operatorPower,
  associativity: "left",
  operator: isOperator,
  parse(reader, left, operator) {
    const right = parseAfterOperator(reader, operator);
    return right && [...left, ...right];
  },
});

/** An operator with nothing before it, such as a sign. */
const leadingOperatorParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    const operator = reader.consume(isOperator);
    return operator && parseAfterOperator(reader, operator);
  },
});

const numberParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const number = reader.consume(({ kind }) => kind === "number");
    return number && chars(number.value);
  },
});

/** Any other word or symbol writes its characters. */
const characterParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const token = reader.consume(
      (next) =>
        !isSlash(next) &&
        !isSymbol("^", "_")(next) &&
        !isOperator(next) &&
        next.partner === undefined,
    );
    if (token === undefined) return undefined;
    if (token.kind === "word") {
      return chars(
        Object.hasOwn(wordChars, token.value)
          ? wordChars[token.value]!
          : token.value,
      );
    }
    // A whole grapheme is one char, even where it's several code points.
    const value = written(token);
    return value !== token.value || chars(value).length === 1 || value === ":}"
      ? chars(value)
      : [{ ...chars("x")[0]!, properties: { value } }];
  },
});

/**
 * Converts single characters to and from plain text. Those are letters, digits
 * and operators, along with words that stand for one character, such as `pi`
 * for π. It's part of {@link defaultPlainText}, which {@link plainText} uses by
 * default. If you choose the pieces yourself, always include this one, since
 * nothing can be read without it, and list it first so that the others can
 * handle their own notation.
 *
 * Characters that aren't on a keyboard have the spellings of AsciiMath, a
 * common way of typing math: `<=` is ≤, `!=` is ≠, `->` is →, `+-` is ± and
 * `oo` is ∞. Greek letters are their names. A name has to stand apart from
 * other letters, so `pi` is π and `pix` is three letters.
 */
export const symbolsPlainText = definePlainTextPiece("symbols", () => ({
  parselets: [
    numberParselet,
    leadingOperatorParselet,
    operatorParselet,
    characterParselet,
  ],
  words: Object.fromEntries(
    Object.keys(wordChars).map((word) => [word, "alone" as const]),
  ),
  writers: {
    char: definePlainTextWriter(char, ({ properties: { value } }) => ({
      text: writtenChars[value] ?? value,
      closed: true,
    })),
  },
}));
