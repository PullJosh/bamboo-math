import { defineLeafParselet } from "@math-libraries/parse";
import { knownFunctions } from "@math-libraries/structs";
import {
  awaitedCloser,
  charBeads,
  isChar,
  type LatexParselet,
} from "./parselets.js";
import type { LatexToken } from "./tokens.js";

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
export const defaultSymbols: Readonly<Record<string, string>> = {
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

/** A token as it's written in `symbols`: `\times`, or `x`. */
function written(token: LatexToken): string {
  return token.kind === "command" ? `\\${token.name}` : token.value;
}

/**
 * Makes a parselet for tokens that write char beads: each command in
 * `symbols` writes the characters it's given, and any other character that
 * isn't LaTeX syntax writes itself, unless `symbols` gives it others. A
 * `]` that an enclosing root's index is waiting for is left to it.
 */
export function defineSymbolParselet(
  symbols: Readonly<Record<string, string>>,
): LatexParselet {
  return defineLeafParselet({
    parse(reader) {
      const token = reader.peek();
      if (token === undefined) return undefined;
      const awaited = reader.scope(awaitedCloser);
      if (awaited !== undefined && isChar(awaited)(token)) return undefined;
      const text = Object.hasOwn(symbols, written(token))
        ? symbols[written(token)]!
        : token.kind === "char" && !syntaxChars.has(token.value)
          ? token.value
          : undefined;
      if (text === undefined) return undefined;
      reader.consume();
      return charBeads(text);
    },
  });
}

/** Symbols with the default symbols. */
export const defaultSymbolParselet = defineSymbolParselet(defaultSymbols);
