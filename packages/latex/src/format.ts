import {
  defineFormat,
  type FormatNames,
  type WrittenBead,
} from "@bamboo-math/strands";
import { tokenizeLatex } from "./tokens.js";

/**
 * A `LatexPart` is a bit of LaTeX being written. It's either text, or a list of
 * parts to put one after another, such as
 * `["\\overline{", write("body"), "}"]`.
 *
 * It's what a writer returns when you add LaTeX notation of your own with
 * {@link defineLatexPiece}. You don't need to add spaces after commands. When a
 * letter comes right after a command, a space is added for you, so `\pi`
 * followed by `r` becomes `\pi r`.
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
  unread: (text) => text,
  text: textOf,
});

/**
 * Adds support for a LaTeX command or environment that Bamboo doesn't handle,
 * such as `\overline`. You usually need it when you've made a structure of your
 * own with `defineBeadType` and want to convert it to and from LaTeX.
 *
 * It takes a name for the piece and a function that returns what the piece
 * does. Both parts are optional:
 *
 * - `parselets` are the parsing rules that turn the LaTeX into _beads_, which
 *   are the characters and structures in typed math. {@link isCommand} and
 *   {@link parseArgument} help you write them.
 * - `writers` turn beads back into LaTeX. There's one for each kind of bead,
 *   under the bead type's name. A writer gets the bead and a `write` function.
 *   Call `write` with the name of a slot (a place in the bead that holds more
 *   math) to get the LaTeX for what's in it.
 *
 * What you get back is a function that makes the piece. Call it, even if it has
 * no options, and put the result after `defaultLatex()` in the list you give to
 * {@link latex}. The piece's own function receives any options you call it
 * with.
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
 * if (result) format.write(result).result; // → "\\overline{x+1}"
 * ```
 */
export const defineLatexPiece = latexFormat.definePiece;

/**
 * Bundles several pieces of LaTeX support into one, so they can be added
 * together. {@link defaultLatex} is a bundle like this. It's useful when you
 * publish a set of your own pieces. If you're only using them in your app, you
 * can list them in {@link latex} directly.
 *
 * It takes a name for the bundle and a list of pieces made with
 * {@link defineLatexPiece}. List the pieces without calling them. When two
 * pieces handle the same thing, the later one is used. A third argument can
 * give default options.
 *
 * What you get back is a function that makes the bundle. It takes an object
 * with a key for each piece, named after it. `false` leaves that piece out, and
 * an object is passed to the piece as its options.
 *
 * @example
 * ```ts
 * import {
 *   defineLatexPreset,
 *   fractionsLatex,
 *   groupsLatex,
 *   latex,
 *   scriptsLatex,
 *   symbolsLatex,
 * } from "@bamboo-math/latex";
 *
 * // Supports only symbols, fractions and exponents.
 * const basicLatex = defineLatexPreset("basicLatex", [
 *   groupsLatex,
 *   symbolsLatex,
 *   fractionsLatex,
 *   scriptsLatex,
 * ]);
 *
 * latex([basicLatex()]).read("\\frac{x^2}{3}").issues; // → []
 * latex([basicLatex({ fractions: false })]).read("\\frac{x^2}{3}").issues;
 * // → [{ kind: "unsupported", … }]
 * ```
 */
export const defineLatexPreset = latexFormat.definePreset;

/**
 * Gives you type checking while you write the code that turns one kind of bead
 * into LaTeX. A _bead_ is one item of typed math, such as a character or a whole
 * fraction, and that code is called a writer. You use writers in
 * {@link defineLatexPiece}.
 *
 * It takes the bead type and your writer, and returns the writer. A plain
 * function works as a writer too. With this, TypeScript knows which properties
 * and slots the bead has, so a misspelled slot name is an error.
 *
 * The writer gets the bead and a `write` function. Call `write` with the name
 * of a slot (a place in the bead that holds more math) to get the LaTeX for
 * what's in it.
 *
 * @example
 * ```ts
 * import { defineBeadType, row, slot } from "@bamboo-math/strands";
 * import { defineLatexPiece, defineLatexWriter } from "@bamboo-math/latex";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 * });
 *
 * const overlineLatex = defineLatexPiece("overline", () => ({
 *   writers: {
 *     overline: defineLatexWriter(overline, (bead, write) => [
 *       "\\overline{",
 *       write("body"), // `write("boddy")` would be a type error
 *       "}",
 *     ]),
 *   },
 * }));
 * ```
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
