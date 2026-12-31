import type { Format, FormatPiece } from "@bamboo-math/strands";
import { defineLatexPreset, latexFormat, type LatexPart } from "./format.js";
import {
  integralsLatex,
  limitsLatex,
  productsLatex,
  sumsLatex,
} from "./pieces/big-operators.js";
import { fractionsLatex } from "./pieces/fractions.js";
import { groupsLatex } from "./pieces/groups.js";
import { matricesLatex } from "./pieces/matrices.js";
import { namesLatex } from "./pieces/names.js";
import { piecewiseLatex } from "./pieces/piecewise.js";
import { radicalsLatex } from "./pieces/radicals.js";
import { scriptsLatex } from "./pieces/scripts.js";
import { symbolsLatex } from "./pieces/symbols.js";
import { systemsLatex } from "./pieces/systems.js";
import type { LatexToken } from "./tokens.js";

/**
 * Includes all the LaTeX notation that Bamboo understands, such as fractions,
 * roots, sums and matrices. {@link latex} already uses it, so you need it only
 * to change what's included or to add notation of your own.
 *
 * Pass it to `latex` in a list. To add a command, put your own piece after it,
 * as in `latex([defaultLatex(), myPiece()])`. A _piece_ is the code that
 * converts one kind of notation, and you can make one with
 * {@link defineLatexPiece}.
 *
 * To change what's included, pass an object with a key for each piece you want
 * to change. `false` leaves a piece out, and an object gives it options:
 *
 * | Key          | LaTeX                               | Piece                    |
 * | ------------ | ----------------------------------- | ------------------------ |
 * | `groups`     | `{…}`, and things side by side      | {@link groupsLatex}      |
 * | `symbols`    | `x`, `+`, `\pi`, `\times`, `\sin`   | {@link symbolsLatex}     |
 * | `names`      | `\operatorname{lcm}`, `\mathrm{d}`  | {@link namesLatex}       |
 * | `fractions`  | `\frac{1}{2}`                       | {@link fractionsLatex}   |
 * | `scripts`    | `x^2`, `x_1`                        | {@link scriptsLatex}     |
 * | `radicals`   | `\sqrt{x}`                          | {@link radicalsLatex}    |
 * | `sums`       | `\sum_{i=1}^{n}`                    | {@link sumsLatex}        |
 * | `products`   | `\prod_{i=1}^{n}`                   | {@link productsLatex}    |
 * | `integrals`  | `\int_{0}^{1}`                      | {@link integralsLatex}   |
 * | `limits`     | `\lim_{x\to0}`                      | {@link limitsLatex}      |
 * | `matrices`   | `\begin{bmatrix}…\end{bmatrix}`     | {@link matricesLatex}    |
 * | `piecewise`  | `\begin{cases}…\end{cases}`         | {@link piecewiseLatex}   |
 * | `systems`    | `\begin{cases}…\end{cases}`         | {@link systemsLatex}     |
 *
 * Only `symbols` has options of its own. If you leave a piece out, its commands
 * are reported as `unsupported` when LaTeX is parsed. When math is written as
 * LaTeX, only the contents of that structure are written, and it's reported as
 * an issue.
 *
 * @example
 * ```ts
 * import { defaultLatex, latex } from "@bamboo-math/latex";
 *
 * // Understand `\degree`, and leave out matrices.
 * const format = latex([
 *   defaultLatex({ symbols: { "\\degree": "°" }, matrices: false }),
 * ]);
 *
 * format.read("90\\degree").issues; // → []
 * ```
 */
export const defaultLatex = defineLatexPreset("defaultLatex", [
  groupsLatex,
  // First of those that read commands, so it's tried last: a symbol given for
  // a command another piece reads doesn't replace it.
  symbolsLatex,
  namesLatex,
  fractionsLatex,
  scriptsLatex,
  radicalsLatex,
  sumsLatex,
  productsLatex,
  integralsLatex,
  limitsLatex,
  matricesLatex,
  piecewiseLatex,
  systemsLatex,
]);

/**
 * Creates a converter between LaTeX and Bamboo's math. Use it to load LaTeX
 * into a math input, to get LaTeX for what someone typed, or to calculate with
 * math that's written in LaTeX. Its `read` function parses LaTeX, and its
 * `write` function turns math back into LaTeX.
 *
 * **From LaTeX:** `read` returns a _strand_: math as if someone had typed it,
 * stored as a list of characters and structures such as fractions. What you do
 * next depends on what you need:
 *
 * - To let someone edit the math, use the strand as the value of a Bamboo math
 *   input.
 * - To calculate with the math or find out what it means, pass the strand to
 *   `parseStructs` from `@bamboo-math/strands`. The first example shows how.
 *
 * Pass only the math, without `$` or `\[` around it. Spaces, comments, spacing
 * commands such as `\,` and sizing commands such as `\left` are accepted, but
 * they aren't kept.
 *
 * If something in the LaTeX can't be parsed, `read` doesn't throw. Its `result`
 * is `undefined`, and `issues` says what's wrong and where. To get as much of
 * the math as possible anyway, such as while someone is still typing the LaTeX,
 * call `read(text, { recover: true })`.
 *
 * **To LaTeX:** `write` takes a strand, such as the value of a math input. It
 * returns the LaTeX as its `result`. If you have a struct instead (an object
 * that describes what math means, which Bamboo's math functions work with),
 * turn it into a strand first with `writeStrand`, as in the second example.
 *
 * A strand holds `sin` as three separate letters. For `write` to produce
 * `\sin x` and not `sinx`, tell it which names to look for with the `names`
 * option:
 *
 * - Names in `functions` are written as `\sin` when LaTeX has a command for
 *   them, and as `\operatorname{lcm}` when it doesn't.
 * - Names in `symbols`, for variables with more than one letter, are written as
 *   `\mathrm{cost}`.
 *
 * @param pieces The notation to support. Leave it out to get everything Bamboo
 *   understands, which is the same as passing `[defaultLatex()]`. Pass a list
 *   to turn parts off or to add your own commands (see {@link defaultLatex}).
 *   When two pieces handle the same thing, the later one is used.
 * @returns The converter. It's a `Format`, the type that all of Bamboo's text
 *   formats share.
 * @throws {Error} If two pieces have the same name, including the pieces inside
 *   `defaultLatex()`.
 *
 * @example
 * Find out what some LaTeX means:
 *
 * ```ts
 * import { latex } from "@bamboo-math/latex";
 * import {
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * const { result, issues } = latex().read("\\frac{x+1}{2}");
 *
 * if (result) {
 *   const { parselets } = resolveGrammar([defaultGrammar()]);
 *   const struct = parseStructs(result, parselets, {}).result;
 *   // → the struct for (x + 1) ÷ 2
 * } else {
 *   console.log(issues); // what's wrong with the LaTeX, and where
 * }
 * ```
 *
 * @example
 * Write a struct as LaTeX:
 *
 * ```ts
 * import { latex } from "@bamboo-math/latex";
 * import {
 *   defaultGrammar,
 *   resolveGrammar,
 *   writeStrand,
 * } from "@bamboo-math/strands";
 * import { call, constants, divide, functionsOf } from "@bamboo-math/structs";
 *
 * const struct = divide(call.bare(constants.sin, "x"), 2);
 *
 * const { writers } = resolveGrammar([defaultGrammar()]);
 * const strand = writeStrand(struct, writers, {}).result;
 *
 * // The names of the functions Bamboo knows, such as "sin" and "log".
 * const functions = functionsOf({}).map(({ name }) => name);
 * latex().write(strand, { names: { functions } }).result;
 * // → "\\frac{\\sin x}{2}"
 * ```
 */
export function latex(
  pieces: readonly FormatPiece<"latex", string, LatexToken, LatexPart>[] = [
    defaultLatex(),
  ],
): Format {
  return latexFormat(pieces);
}
