import { defineLeafParselet } from "@bamboo-math/parse";
import { char, chars } from "@bamboo-math/strands";
import { knownFunctions } from "@bamboo-math/structs";
import { defineLatexPiece, defineLatexWriter } from "../format.js";
import { isAwaitedCloser, type LatexParselet } from "../reading.js";
import type { LatexToken } from "../tokens.js";

/**
 * Characters that are LaTeX syntax, not math: grouping, scripts and cells.
 * They write no char beads; the parselets that read them write their beads.
 */
const syntaxChars = new Set(["{", "}", "^", "_", "&", "~", "#", "$"]);

/**
 * What tokens write as char beads where it isn't the token itself, each token
 * as written: `\times` writes `×`. A minus and `\cdot` write the characters
 * the input types for them, `−` and `⋅`, and a function such as `\sin` writes
 * the letters of its name, which beads read as that function.
 */
const defaultSymbols: Readonly<Record<string, string>> = {
  // Characters the input types as others
  "-": "−",
  "'": "′",
  // Operators and relations
  "\\times": "×",
  "\\cdot": "⋅",
  "\\div": "÷",
  "\\pm": "±",
  "\\mp": "∓",
  "\\ast": "*",
  "\\ne": "≠",
  "\\neq": "≠",
  "\\lt": "<",
  "\\le": "≤",
  "\\leq": "≤",
  "\\leqslant": "≤",
  "\\gt": ">",
  "\\ge": "≥",
  "\\geq": "≥",
  "\\geqslant": "≥",
  "\\approx": "≈",
  "\\to": "→",
  "\\rightarrow": "→",
  "\\in": "∈",
  "\\cup": "∪",
  "\\cap": "∩",
  "\\setminus": "∖",
  "\\mapsto": "↦",
  "\\partial": "∂",
  "\\prime": "′",
  "\\sim": "~",
  // LaTeX syntax, escaped
  "\\%": "%",
  "\\#": "#",
  "\\$": "$",
  "\\&": "&",
  "\\_": "_",
  "\\backslash": "\\",
  // Brackets and bars
  "\\{": "{",
  "\\}": "}",
  "\\lbrace": "{",
  "\\rbrace": "}",
  "\\lbrack": "[",
  "\\rbrack": "]",
  "\\vert": "|",
  "\\lvert": "|",
  "\\rvert": "|",
  "\\mid": "|",
  // Constants and dots
  "\\infty": "∞",
  "\\emptyset": "∅",
  "\\varnothing": "∅",
  "\\ldots": "…",
  "\\cdots": "…",
  "\\dots": "…",
  // Greek letters
  "\\alpha": "α",
  "\\beta": "β",
  "\\gamma": "γ",
  "\\delta": "δ",
  "\\epsilon": "ϵ",
  "\\varepsilon": "ε",
  "\\zeta": "ζ",
  "\\eta": "η",
  "\\theta": "θ",
  "\\vartheta": "ϑ",
  "\\iota": "ι",
  "\\kappa": "κ",
  "\\lambda": "λ",
  "\\mu": "μ",
  "\\nu": "ν",
  "\\xi": "ξ",
  "\\pi": "π",
  "\\varpi": "ϖ",
  "\\rho": "ρ",
  "\\varrho": "ϱ",
  "\\sigma": "σ",
  "\\varsigma": "ς",
  "\\tau": "τ",
  "\\upsilon": "υ",
  "\\phi": "ϕ",
  "\\varphi": "φ",
  "\\chi": "χ",
  "\\psi": "ψ",
  "\\omega": "ω",
  "\\Gamma": "Γ",
  "\\Delta": "Δ",
  "\\Theta": "Θ",
  "\\Lambda": "Λ",
  "\\Xi": "Ξ",
  "\\Pi": "Π",
  "\\Sigma": "Σ",
  "\\Upsilon": "Υ",
  "\\Phi": "Φ",
  "\\Psi": "Ψ",
  "\\Omega": "Ω",
  // Functions, by the letters of their names
  ...Object.fromEntries(knownFunctions.map((name) => [`\\${name}`, name])),
};

/**
 * The LaTeX of each character that isn't written as itself. `defaultSymbols`
 * reads every command here back as its character.
 */
const writtenSymbols: Readonly<Record<string, string>> = {
  "−": "-",
  "×": "\\times",
  "⋅": "\\cdot",
  "·": "\\cdot",
  "÷": "\\div",
  "±": "\\pm",
  "∓": "\\mp",
  "≠": "\\ne",
  "≤": "\\le",
  "≥": "\\ge",
  "≈": "\\approx",
  "→": "\\to",
  "∈": "\\in",
  "∪": "\\cup",
  "∩": "\\cap",
  "∖": "\\setminus",
  "↦": "\\mapsto",
  "∂": "\\partial",
  "∞": "\\infty",
  "∅": "\\emptyset",
  "…": "\\ldots",
  "′": "'",
  "{": "\\{",
  "}": "\\}",
  "%": "\\%",
  "#": "\\#",
  $: "\\$",
  "&": "\\&",
  _: "\\_",
  "~": "\\sim",
  "\\": "\\backslash",
  α: "\\alpha",
  β: "\\beta",
  γ: "\\gamma",
  δ: "\\delta",
  ϵ: "\\epsilon",
  ε: "\\varepsilon",
  ζ: "\\zeta",
  η: "\\eta",
  θ: "\\theta",
  ϑ: "\\vartheta",
  ι: "\\iota",
  κ: "\\kappa",
  λ: "\\lambda",
  μ: "\\mu",
  ν: "\\nu",
  ξ: "\\xi",
  π: "\\pi",
  ρ: "\\rho",
  σ: "\\sigma",
  ς: "\\varsigma",
  τ: "\\tau",
  υ: "\\upsilon",
  ϕ: "\\phi",
  φ: "\\varphi",
  χ: "\\chi",
  ψ: "\\psi",
  ω: "\\omega",
  Γ: "\\Gamma",
  Δ: "\\Delta",
  Θ: "\\Theta",
  Λ: "\\Lambda",
  Ξ: "\\Xi",
  Π: "\\Pi",
  Σ: "\\Sigma",
  Υ: "\\Upsilon",
  Φ: "\\Phi",
  Ψ: "\\Psi",
  Ω: "\\Omega",
};

/** A token as it's written in `symbols`: `\times`, or `x`. */
function written(token: LatexToken): string {
  return token.kind === "command" ? `\\${token.name}` : token.value;
}

/**
 * Makes a parselet for tokens that write char beads: each token in `symbols`
 * writes the characters it's given, and any other character that isn't LaTeX
 * syntax writes itself.
 */
const symbolParselet = (
  symbols: Readonly<Record<string, string>>,
): LatexParselet =>
  defineLeafParselet({
    parse(reader) {
      const token = reader.peek();
      if (token === undefined || isAwaitedCloser(reader)) return undefined;
      const text = Object.hasOwn(symbols, written(token))
        ? symbols[written(token)]!
        : token.kind === "char" && !syntaxChars.has(token.value)
          ? token.value
          : undefined;
      if (text === undefined) return undefined;
      reader.consume();
      return chars(text);
    },
  });

/**
 * Lets {@link latex} convert everything that's a plain character in Bamboo:
 * letters, digits, operators such as `\times` (×), and symbols such as `\pi`
 * (π). It's part of {@link defaultLatex}. You'd use it to make `latex`
 * understand more symbols, which you can do with the `symbols` option of
 * `defaultLatex`, as in the example.
 *
 * The option is an object. Each key is a command or character as it's written
 * in LaTeX, such as `"\\degree"` or `"*"`. Its value is what that becomes, such
 * as `"°"` or `"⋅"`. If a key already has a meaning here, yours replaces it, but
 * it can't replace a command that another piece handles, such as `\sqrt`.
 *
 * The option affects only parsing. A character that Bamboo has no command for is
 * written to LaTeX as itself, so `90°` stays `90°`.
 *
 * Characters that are special in LaTeX are escaped when they're written, as in
 * `50\%`. A function such as `\sin` becomes the letters of its name, `sin`,
 * which is how someone would type it.
 *
 * @example
 * ```ts
 * import { defaultLatex, latex } from "@bamboo-math/latex";
 *
 * const format = latex([defaultLatex({ symbols: { "\\degree": "°" } })]);
 * const { result } = format.read("90\\degree"); // the characters 90°
 * ```
 */
export const symbolsLatex = defineLatexPiece(
  "symbols",
  (symbols?: Readonly<Record<string, string>>) => ({
    parselets: [symbolParselet({ ...defaultSymbols, ...symbols })],
    writers: {
      char: defineLatexWriter(
        char,
        ({ properties: { value } }) => writtenSymbols[value] ?? value,
      ),
    },
  }),
);
