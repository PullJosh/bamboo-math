import { brailleSymbols } from "@bamboo-math/braille";

// Which cells each character is written with, in Braille ASCII, from the
// Guidelines for Technical Material (2014) for Unified English Braille.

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

/** Every character with cells of its own but the digits. */
export const symbols = brailleSymbols({
  ...Object.fromEntries(latin.map((l) => [l, l])),
  ...Object.fromEntries(latin.map((l) => [l.toUpperCase(), `,${l}`])),
  ...Object.fromEntries(
    Object.entries(greek).map(([letter, cells]) => [letter, `.${cells}`]),
  ),
  ...Object.fromEntries(
    Object.entries(greek).map(([letter, cells]) => [
      letter.toUpperCase(),
      `,.${cells}`,
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(variants).map(([variant, letter]) => [
      variant,
      `.${greek[letter]!}`,
    ]),
  ),
  // Comparison.
  "=": '"7',
  "≠": '"7@:',
  "<": "@<",
  ">": "@>",
  "≤": "_@<",
  "≥": "_@>",
  "≮": "@<@:",
  "≯": "@>@:",
  "≪": ".@<",
  "≫": ".@>",
  "≈": "^9",
  "≃": "_9",
  "≅": '"_9',
  "∼": "@9",
  "~": "@9",
  "≡": "_=",
  "≢": "_=@:",
  "∝": '_"7',
  "∈": "^e",
  "∉": "^e@:",
  "∋": "@^e",
  "⊂": "^<",
  "⊃": "^>",
  "⊆": "_^<",
  "⊇": "_^>",
  "⊄": "^<@:",
  "⊅": "^>@:",
  "⊢": "_3",
  "→": "\\o",
  "←": "\\[",
  "↑": "\\+",
  "↓": "\\%",
  "↔": "\\wro",
  "↦": "\\\\ro",
  "⇒": "\\77o",
  "⇐": "\\77[",
  // Operation.
  "+": '"6',
  "−": '"-',
  "-": '"-',
  "±": "_6",
  "∓": "_-",
  "×": '"8',
  "⋅": '"4',
  "·": '"4',
  "∙": '"4',
  "÷": '"/',
  "/": "_/",
  "∖": "_*",
  "\\": "_*",
  "∗": '"9',
  "*": '"9',
  "∘": '"0',
  "∩": ".8",
  "∪": ".6",
  "∧": "@8",
  "∨": "@6",
  "¬": "@?",
  // Everything else.
  "(": '"<',
  ")": '">',
  "[": ".<",
  "]": ".>",
  "{": "_<",
  "}": "_>",
  "|": "_\\",
  "∣": "_\\",
  "∥": "#l",
  "‖": "#l",
  "⊥": "#-",
  "∠": "_[",
  "△": "$#c:",
  "!": "6",
  "′": "7",
  "'": "7",
  "%": ".0",
  "°": "^j",
  "∞": "#=",
  "∂": "@d",
  "∇": "^d",
  "∅": "@j",
  "∀": "^a",
  "∃": "^5",
  "∴": ",*",
  "∵": "@/",
  ".": "4",
  "…": "444",
  ";": "2",
  ":": "3",
  "?": "8",
  "&": "@&",
  "@": "@a",
  "#": "_?",
  $: "@s",
  "€": "@e",
  "£": "@l",
  "¢": "@c",
  "¥": "@y",
});

/**
 * The cells of signs of comparison, which print has spaces around. We write
 * none, but a space beside one never ends an entry of a row.
 */
export const spacedSigns: readonly string[] = [
  ..."=≠<>≤≥≮≯≪≫≈≃≅∼≡≢∝∈∉∋⊂⊃⊆⊇⊄⊅→←↔↦⇒⇐",
].map((sign) => symbols.cellsOf(sign)!);

const digits = "jabcdefghi";

/** The cells of digits and decimal points, inside a number. */
export const numberCells = (number: string): string =>
  number.replace(/\d/g, (digit) => digits[Number(digit)]!).replace(/\./g, "4");

/** The character a cell is inside a number, if it's one there. */
export const digitOf = (cell: string | undefined): string | undefined => {
  const digit = cell?.length === 1 ? digits.indexOf(cell) : -1;
  return digit < 0 ? undefined : String(digit);
};
