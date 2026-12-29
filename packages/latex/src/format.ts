import {
  defineFormat,
  type FormatNames,
  type WrittenBead,
} from "@bamboo-math/strands";
import { tokenizeLatex } from "./tokens.js";

/**
 * What a LaTeX writer returns: text, or a list of parts written one after
 * another, such as `["\\overline{", write("body"), "}"]`. A space is added
 * wherever a command would run into a letter after it.
 */
export type LatexPart = string | readonly LatexPart[];

/** Functions LaTeX has a command for, written `\sin`. */
const latexFunctions = new Set([
  "arccos",
  "arcsin",
  "arctan",
  "arg",
  "cos",
  "cosh",
  "cot",
  "coth",
  "csc",
  "deg",
  "det",
  "dim",
  "exp",
  "gcd",
  "hom",
  "inf",
  "ker",
  "lg",
  "lim",
  "ln",
  "log",
  "max",
  "min",
  "sec",
  "sin",
  "sinh",
  "sup",
  "tan",
  "tanh",
]);

/** LaTeX as a flat format, before it's given its pieces. */
export const latexFormat = defineFormat("latex", {
  tokenize: tokenizeLatex,
  join(beads, { names }): LatexPart {
    const parts: LatexPart[] = [];
    for (let i = 0; i < beads.length;) {
      const name = longestNameAt(beads, i, names);
      parts.push(name ? name.written : beads[i]!.written);
      i += name ? name.length : 1;
    }
    return parts;
  },
  // Braces keep the contents together and draw nothing of their own.
  contents: (slots) => [
    "{",
    slots.map((slot, i) => (i === 0 ? slot : [" ", slot])),
    "}",
  ],
  text: textOf,
});

/**
 * Defines a piece of LaTeX, with the parselets that read a construct into
 * beads and the writers that write its beads back, and returns the piece's
 * factory. Call the factory to make the piece, even when it takes no options.
 *
 * @example
 * ```ts
 * import { bead, defineBeadType, row, slot } from "@bamboo-math/strands";
 * import {
 *   defaultLatex,
 *   defineLatexPiece,
 *   isCommand,
 *   latex,
 *   parseArgument,
 * } from "@bamboo-math/latex";
 * import { defineLeafParselet } from "@bamboo-math/parse";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 *   serialize: {
 *     plainText: (_, write) => write({ slot: "body" }),
 *     latex: (_, write) => `\\overline{${write({ slot: "body" })}}`,
 *   },
 * });
 *
 * const overlineLatex = defineLatexPiece("overline", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         if (!reader.consume(isCommand("overline"))) return undefined;
 *         const body = parseArgument(reader);
 *         return body && [bead(overline, {}, { body })];
 *       },
 *     }),
 *   ],
 *   writers: {
 *     overline: (_, write) => ["\\overline{", write("body"), "}"],
 *   },
 * }));
 *
 * const format = latex([defaultLatex(), overlineLatex()]);
 * const { result } = format.read("\\overline{x+1}");
 * ```
 */
export const defineLatexPiece = latexFormat.definePiece;

/**
 * Defines a piece of LaTeX made of other pieces, in the order they're listed.
 * Its options have one key per piece: `false` leaves that piece out, and
 * anything else is passed to the piece's factory.
 */
export const defineLatexPreset = latexFormat.definePreset;

/**
 * Defines a LaTeX writer for the beads of one bead type, so that the bead's
 * properties and the slots it writes are checked against the type.
 */
export const defineLatexWriter = latexFormat.defineWriter;

/**
 * The longest of `names` that the letters from `start` spell, as LaTeX, with
 * how many beads it takes. Declared symbols come first, as in the grammar's
 * name parselet: of names the same length, a symbol wins. One letter is
 * written as itself.
 */
function longestNameAt(
  beads: readonly WrittenBead<LatexPart>[],
  start: number,
  names: FormatNames,
): { written: string; length: number } | undefined {
  let found: string | undefined;
  let length = 1;
  for (const name of [...names.symbols, ...names.functions]) {
    const letters = [...name];
    if (letters.length <= length) continue;
    const isSpelled = letters.every((letter, i) => {
      const bead = beads[start + i]?.bead;
      return bead?.type === "char" && bead.properties.value === letter;
    });
    if (isSpelled) {
      found = name;
      length = letters.length;
    }
  }
  if (found === undefined) return undefined;
  const written = names.symbols.includes(found)
    ? `\\mathrm{${found}}`
    : latexFunctions.has(found)
      ? `\\${found}`
      : `\\operatorname{${found}}`;
  return { written, length };
}

/**
 * The text of a part. A command's name ends at the first character that isn't
 * a letter, so a letter right after one is spaced from it.
 */
function textOf(part: LatexPart): string {
  let text = "";
  let endsInCommand = false;
  const add = (next: LatexPart): void => {
    if (typeof next !== "string") {
      next.forEach(add);
      return;
    }
    if (next === "") return;
    text += (endsInCommand && /^[A-Za-z]/.test(next) ? " " : "") + next;
    endsInCommand = /\\[A-Za-z]+$/.test(next);
  };
  add(part);
  return text;
}
