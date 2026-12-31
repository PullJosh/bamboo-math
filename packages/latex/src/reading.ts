import { defineScope, type Parselet, type Reader } from "@bamboo-math/parse";
import type { FormatReadContext, Strand } from "@bamboo-math/strands";
import type { LatexToken } from "./tokens.js";

// What LaTeX parselets are written with. All of it is public, so a piece of
// an author's own reads just as the built-in ones do (root ADR 0004).

/**
 * The type of a parsing rule for LaTeX, such as one that handles `\overline`.
 * You need it only when you add a command of your own with
 * {@link defineLatexPiece}, and often not even then, because TypeScript works
 * it out when you write the rule inside a piece.
 *
 * A parsing rule is called a parselet. Make one with `defineLeafParselet` from
 * `@bamboo-math/parse`. A LaTeX one goes through _tokens_, which are commands
 * and single characters, and returns a list of _beads_, which are the
 * characters and structures in typed math.
 */
export type LatexParselet = Parselet<LatexToken, Strand, FormatReadContext>;

/**
 * A `LatexReader` gives a LaTeX parsing rule access to the LaTeX being parsed.
 * It's passed to the rule's `parse` function when you add a command of your own
 * with {@link defineLatexPiece}. You need the type only to write a helper
 * function that takes one.
 *
 * Call `reader.consume(isCommand("overline"))` to take the next command if it's
 * the one you want, then a helper such as {@link parseArgument} to parse what
 * comes after it. All of its methods are described under `Reader` in
 * `@bamboo-math/parse`. The items it goes through are {@link LatexToken}s.
 */
export type LatexReader = Reader<LatexToken, Strand, FormatReadContext>;

/**
 * Creates a test for whether the next thing in some LaTeX is a certain command.
 * Use it with `reader.consume` when you write a parsing rule for a command of
 * your own. See {@link defineLatexPiece} for a full example.
 *
 * For example, `reader.consume(isCommand("frac", "dfrac"))` takes the next
 * token if it's `\frac` or `\dfrac`, and otherwise returns `undefined`.
 *
 * @param names The commands to accept, without their backslashes.
 * @returns A function that takes a token and returns whether it's one of the
 *   commands.
 */
export function isCommand(...names: string[]): (token: LatexToken) => boolean {
  return (token) => token.kind === "command" && names.includes(token.name);
}

/**
 * Creates a test for whether the next thing in some LaTeX is a certain
 * character, such as `^`. Use it with `reader.consume` when you write a parsing
 * rule for LaTeX, as in `reader.consume(isChar("^"))`.
 *
 * It doesn't match commands. `isChar("{")` accepts the `{` that opens a group,
 * but not `\{`, which is a command and needs {@link isCommand}.
 *
 * @param value The character to accept.
 * @returns A function that takes a token and returns whether it's that
 *   character.
 */
export function isChar(value: string): (token: LatexToken) => boolean {
  return (token) => token.kind === "char" && token.value === value;
}

/**
 * The closing token that an enclosing argument is waiting for: the `}` of a
 * `{…}` group, or the `]` of a `[…]`.
 */
const awaitedCloser = defineScope<"}" | "]" | undefined>(undefined);

/** Whether a cell of an environment is being read, outside any group in it. */
const insideCell = defineScope(false);

/**
 * Checks whether the next character closes the `{…}` or `[…]` being parsed. In
 * `\sqrt[3]{x}`, that's the `]` after the 3.
 *
 * You need it only in a parsing rule that accepts any character, such as a
 * replacement for {@link symbolsLatex}. When this returns `true`, the rule has
 * to return `undefined` and leave the character alone, or the argument would
 * never end. A rule for a certain command or character doesn't need to check.
 *
 * @param reader The reader passed to your rule's `parse` function.
 */
export function isAwaitedCloser(reader: LatexReader): boolean {
  const closer = reader.scope(awaitedCloser);
  const next = reader.peek();
  return closer !== undefined && next !== undefined && isChar(closer)(next);
}

/**
 * Parses the argument that follows a command, such as the `{x+1}` in
 * `\overline{x+1}`. Use it in a parsing rule for a command of your own, once
 * for each argument the command takes. See {@link defineLatexPiece} for a full
 * example.
 *
 * As in LaTeX, an argument is either a `{…}` group or the single character or
 * command that's next. So `\frac12` is ½, and `x^23` puts only the 2 in the
 * exponent.
 *
 * If there's no argument, it reports a `missingOperand` issue and returns
 * `undefined`. If `read` was called with `recover: true`, which asks for a
 * result in spite of mistakes, it returns an empty list instead.
 *
 * @param reader The reader passed to your rule's `parse` function.
 * @returns The argument's math, as a list of beads (characters and structures).
 *   It's empty for `{}`. If it's `undefined`, the argument couldn't be parsed,
 *   and your rule should return `undefined` too.
 */
export function parseArgument(reader: LatexReader): Strand | undefined {
  const next = reader.peek();
  const { recovering } = reader.context;
  if (next === undefined || isChar("}")(next)) {
    return recovering ? [] : reader.decline("missingOperand");
  }
  if (recovering && (isAwaitedCloser(reader) || endsReadCell(reader))) {
    return [];
  }
  if (isChar("{")(next)) return parseGroup(reader);
  return reader.parseRight({ bindingPower: Infinity });
}

/**
 * Parses an optional argument in square brackets, such as the `[3]` in
 * `\sqrt[3]{x}`. Use it in a parsing rule for a command of your own that takes
 * one, usually before {@link parseArgument}.
 *
 * If the `]` is missing, it reports an `unmatchedBracket` issue and returns
 * `undefined`. If `read` was called with `recover: true`, which asks for a
 * result in spite of mistakes, the argument goes to the end of the text
 * instead.
 *
 * @param reader The reader passed to your rule's `parse` function.
 * @returns The argument's math, as a list of beads (characters and structures).
 *   It's `null` if there's no `[` next, which is fine for an optional argument.
 *   If it's `undefined`, the argument is there but couldn't be parsed, and your
 *   rule should return `undefined` too.
 */
export function parseOptionalArgument(
  reader: LatexReader,
): Strand | null | undefined {
  const next = reader.peek();
  if (next === undefined || !isChar("[")(next)) return null;
  return parseBetween(reader, "[", "]");
}

/**
 * Parses a group in curly braces, such as `{x+1}`, and returns the math inside
 * it. Use it in a parsing rule of your own where the braces are required. For
 * an ordinary argument, use {@link parseArgument}, which also accepts a single
 * character without braces.
 *
 * If the `}` is missing, it reports an `unmatchedBracket` issue and returns
 * `undefined`. If `read` was called with `recover: true`, which asks for a
 * result in spite of mistakes, the group goes to the end of the text instead.
 *
 * @param reader The reader passed to your rule's `parse` function.
 * @returns The group's math, as a list of beads (characters and structures).
 *   It's empty for `{}`, and `undefined` if there's no `{` next or what's
 *   inside couldn't be parsed.
 */
export function parseGroup(reader: LatexReader): Strand | undefined {
  return parseBetween(reader, "{", "}");
}

function parseBetween(
  reader: LatexReader,
  open: "{" | "[",
  close: "}" | "]",
): Strand | undefined {
  if (reader.consume(isChar(open)) === undefined) return undefined;
  const inner = reader.withScope(insideCell, false, () =>
    reader.withScope(awaitedCloser, close, () =>
      isAwaitedCloser(reader)
        ? []
        : reader.parseRight({ bindingPower: -Infinity }),
    ),
  );
  if (reader.context.recovering && reader.peek() === undefined) {
    return inner ?? [];
  }
  if (inner === undefined) return declineUnclosed(reader);
  if (reader.consume(isChar(close)) === undefined) {
    return reader.decline("unmatchedBracket");
  }
  return inner;
}

/**
 * Declines for something whose inside didn't parse: if nothing follows, it
 * was never closed, and that's an `unmatchedBracket`. Otherwise what follows
 * didn't parse, and that's the issue.
 */
function declineUnclosed(reader: LatexReader): undefined {
  return reader.peek() === undefined
    ? reader.decline("unmatchedBracket")
    : undefined;
}

/** Whether a token ends a cell of an environment: `&`, `\\` or `\end`. */
export const endsCell = (token: LatexToken): boolean =>
  isChar("&")(token) || isCommand("\\", "end")(token);

/** Whether the next token ends the cell being read, outside any group in it. */
export const endsReadCell = (reader: LatexReader): boolean => {
  const next = reader.peek();
  return reader.scope(insideCell) && next !== undefined && endsCell(next);
};

/**
 * Parses one cell of a table-like environment, such as the `1` in
 * `\begin{matrix}1&2\end{matrix}`. It stops before the `&`, `\\` or `\end` that
 * comes after the cell.
 *
 * {@link parseEnvironment} calls this for every cell, so you rarely need to.
 * Call it yourself when a cell can start with something special, such as a
 * word. Take that first, and then use this for the rest of the cell.
 *
 * @param reader The reader passed to your rule's `parse` function.
 * @returns The cell's math, as a list of beads (characters and structures).
 *   It's empty for an empty cell, and `undefined` if the cell couldn't be
 *   parsed.
 */
export function parseCell(reader: LatexReader): Strand | undefined {
  const next = reader.peek();
  if (next !== undefined && endsCell(next)) return [];
  if (next === undefined && reader.context.recovering) return [];
  // An argument the environment is in doesn't end inside a cell.
  return reader.withScope(insideCell, true, () =>
    reader.withScope(awaitedCloser, undefined, () =>
      reader.parseRight({ bindingPower: -Infinity }),
    ),
  );
}

/**
 * Parses a LaTeX environment, such as `\begin{align} … \end{align}`, into rows
 * of cells. Use it in a parsing rule when you add an environment of your own
 * with {@link defineLatexPiece}.
 *
 * Cells are separated by `&` and rows by `\\`, as in a LaTeX table. A `\\` right
 * before `\end` doesn't add an empty row. The rows can have different lengths,
 * so check them if yours have to match.
 *
 * If the `\end` is missing, it reports an `unmatchedBracket` issue and returns
 * `undefined`. If `read` was called with `recover: true`, which asks for a
 * result in spite of mistakes, the environment goes to the end of the text
 * instead.
 *
 * @param reader The reader passed to your rule's `parse` function.
 * @param names The environments to accept, such as `["align", "aligned"]`.
 * @returns The rows, each a list of cells. Each cell is a list of beads
 *   (characters and structures), unless you pass `readCell`. It's `undefined` if
 *   one of these environments isn't next or couldn't be parsed, and then your
 *   rule should return `undefined` too.
 *
 * @example
 * ```ts
 * import {
 *   defaultLatex,
 *   defineLatexPiece,
 *   latex,
 *   parseEnvironment,
 * } from "@bamboo-math/latex";
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { bead, system } from "@bamboo-math/strands";
 *
 * // Parses each row of an `align` environment as one equation of a system.
 * const alignLatex = defineLatexPiece("align", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         const rows = parseEnvironment(reader, ["align"]);
 *         if (rows === undefined) return undefined;
 *         const equations = rows.map((cells) => ({ equation: cells.flat() }));
 *         return [bead(system, {}, { equations })];
 *       },
 *     }),
 *   ],
 * }));
 *
 * const format = latex([defaultLatex(), alignLatex()]);
 * format.read("\\begin{align}x+y&=2\\\\x-y&=0\\end{align}").issues; // → []
 * ```
 */
export function parseEnvironment(
  reader: LatexReader,
  names: readonly string[],
): Strand[][] | undefined;
/**
 * Parses an environment whose cells need special handling, such as cells that
 * can start with a word.
 *
 * @param reader The reader passed to your rule's `parse` function.
 * @param names The environments to accept, such as `["align", "aligned"]`.
 * @param readCell Parses one cell, stopping before the `&`, `\\` or `\end` after
 *   it, and returns whatever you want to keep about it. Take anything special
 *   at the start of the cell first, and then call {@link parseCell} for the
 *   rest. If it returns `undefined`, the whole environment does.
 * @returns The rows, each a list of what `readCell` returned. It's `undefined`
 *   if one of these environments isn't next or couldn't be parsed.
 * @typeParam Cell What `readCell` returns for each cell.
 */
export function parseEnvironment<Cell>(
  reader: LatexReader,
  names: readonly string[],
  readCell: (reader: LatexReader) => Cell | undefined,
): Cell[][] | undefined;
export function parseEnvironment(
  reader: LatexReader,
  names: readonly string[],
  readCell: (reader: LatexReader) => unknown = parseCell,
): unknown[][] | undefined {
  if (reader.consume(isCommand("begin")) === undefined) return undefined;
  const name = consumeEnvironmentName(reader);
  if (name === undefined || !names.includes(name)) return undefined;
  const rows: unknown[][] = [];
  let row: unknown[] = [];
  for (;;) {
    const cell = readCell(reader);
    if (cell === undefined) return undefined;
    const after = reader.consume(endsCell);
    if (after === undefined) {
      if (!reader.context.recovering) return declineUnclosed(reader);
      return [...rows, [...row, cell]];
    }
    row.push(cell);
    if (isChar("&")(after)) continue;
    rows.push(row);
    row = [];
    if (isCommand("end")(after)) break;
    if (reader.consume(isCommand("end")) !== undefined) break;
    if (reader.context.recovering && reader.peek() === undefined) return rows;
  }
  if (reader.context.recovering) {
    recoverEnvironmentName(reader, name);
    return rows;
  }
  if (consumeEnvironmentName(reader) !== name) {
    return reader.decline("unmatchedBracket");
  }
  return rows;
}

/**
 * Takes the `{name}` of an environment that's next, and returns the name, or
 * nothing if it isn't one.
 */
export function consumeEnvironmentName(
  reader: LatexReader,
): string | undefined {
  if (reader.consume(isChar("{")) === undefined) return undefined;
  let name = "";
  for (;;) {
    const letter = reader.consume(
      (token) => token.kind === "char" && /^[a-zA-Z*]$/.test(token.value),
    );
    if (letter?.kind !== "char") break;
    name += letter.value;
  }
  if (reader.consume(isChar("}")) === undefined) return undefined;
  return name;
}

/**
 * Takes the `{name}` after an environment's `\end`, or as much of it as has
 * been written at the end of the text. Anything else is left to be read as
 * what it is.
 */
function recoverEnvironmentName(reader: LatexReader, name: string): void {
  const expected = ["{", ...name, "}"];
  const written = expected.findIndex((value, offset) => {
    const token = reader.peek(offset);
    return token === undefined || !isChar(value)(token);
  });
  const length = written === -1 ? expected.length : written;
  if (length < expected.length && reader.peek(length) !== undefined) return;
  for (let i = 0; i < length; i++) reader.consume();
}

/** Rows of cells all made as long as the longest, with `empty` cells. */
export function evenRows<Cell>(
  rows: readonly (readonly Cell[])[],
  empty: Cell,
): Cell[][] {
  const length = Math.max(...rows.map((row) => row.length));
  return rows.map((row) =>
    Array.from({ length }, (_, i) => (i < row.length ? row[i]! : empty)),
  );
}

/** Whether rows of cells aren't all the same length. */
export const isRagged = (rows: readonly (readonly unknown[])[]): boolean =>
  rows.some((row) => row.length !== rows[0]!.length);
