import { brailleSymbols } from "../shared/symbols.js";

// Which cells each character is written with, in Braille ASCII, from The Nemeth
// Braille Code for Mathematics and Science Notation (2022).

/** Greek letters, without the indicators before them. */
const greek: Readonly<Record<string, string>> = {
  α: "a",
  β: "b",
  γ: "g",
  δ: "d",
  ε: "e",
  ζ: "z",
  η: ":",
  θ: "?",
  ι: "i",
  κ: "k",
  λ: "l",
  μ: "m",
  ν: "n",
  ξ: "x",
  ο: "o",
  π: "p",
  ρ: "r",
  σ: "s",
  τ: "t",
  υ: "u",
  φ: "f",
  χ: "&",
  ψ: "y",
  ω: "w",
};

/** Variants with no cells of their own. They're written as the usual letter. */
const variants: Readonly<Record<string, string>> = {
  ϵ: "ε",
  ϑ: "θ",
  ς: "σ",
  ϕ: "φ",
};

const latin = [..."abcdefghijklmnopqrstuvwxyz"];

/** Letters, small and capital, Latin and Greek. */
export const letters = brailleSymbols({
  ...Object.fromEntries(latin.map((l) => [l, l])),
  ...Object.fromEntries(latin.map((l) => [l.toUpperCase(), `,${l}`])),
  ...Object.fromEntries(
    Object.entries(greek).map(([letter, cells]) => [letter, `.${cells}`]),
  ),
  ...Object.fromEntries(
    Object.entries(greek).map(([letter, cells]) => [
      letter.toUpperCase(),
      `.,${cells}`,
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(variants).map(([variant, letter]) => [
      variant,
      `.${greek[letter]!}`,
    ]),
  ),
});

/** Signs of comparison, which have a space on both sides. */
export const comparisons = brailleSymbols({
  "=": ".k",
  "≠": "/.k",
  "<": '"k',
  ">": ".1",
  "≤": '"k:',
  "≥": ".1:",
  "≮": '/"k',
  "≯": "/.1",
  "≈": "@:@:",
  "∼": "@:",
  "~": "@:",
  "≃": "@::",
  "≅": "@:.k",
  "≡": "_l",
  "≢": "/_l",
  "∈": "@e",
  "∉": "/@e",
  "∋": "@5",
  "⊂": '_"k',
  "⊃": "_.1",
  "⊆": '_"k:',
  "⊇": "_.1:",
  "⊄": '/_"k',
  "⊅": "/_.1",
  "∝": "_=",
  "→": "$o",
  "←": "$[33",
  "↔": "$[33o",
  "⇒": "$77o",
  "⇐": "$[77",
  "⇔": "$[77o",
});

/** Signs of operation, which have no space around them. */
export const operations = brailleSymbols({
  "+": "+",
  "−": "-",
  "-": "-",
  "±": "+-",
  "∓": "-+",
  "×": "@*",
  "⋅": "*",
  "·": "*",
  "∙": "*",
  "∗": "@#",
  "*": "@#",
  "÷": "./",
  "/": "_/",
  "∖": "_*",
  "\\": "_*",
  "∘": ".*",
  "∩": ".%",
  "∪": ".+",
  "∧": "@%",
  "∨": "@+",
});

/** Every other character with cells of its own. */
export const signs = brailleSymbols({
  "(": "(",
  ")": ")",
  "[": "@(",
  "]": "@)",
  "{": ".(",
  "}": ".)",
  "⟨": "..(",
  "⟩": "..)",
  "⌈": "@^(",
  "⌉": "@^)",
  "⌊": "@;(",
  "⌋": "@;)",
  "|": "\\",
  "∣": "\\",
  "‖": "\\\\",
  "∥": "$l",
  "⊥": "$p",
  "∠": "$[",
  "△": "$t",
  "!": "&",
  "′": "'",
  "'": "'",
  "%": "@0",
  "∞": ",=",
  "∂": "@d",
  "∇": ".$",
  "∅": "_0",
  "∀": "@&",
  "∃": "@=",
  "∴": ",*",
  "&": "_&",
  "@": "@a",
  $: "@s",
  "€": "@e",
  "£": "@l",
  "¢": "@c",
  "¥": "@y",
  ℏ: "@h",
  ";": "_2",
  ":": "_3",
  "?": "_8",
});

/** The symbols written with nothing but their cells, for finding clashes. */
export const plainSymbols = [operations, signs, letters];
