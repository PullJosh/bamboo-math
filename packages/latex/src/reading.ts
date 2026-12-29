import { defineScope, type Parselet, type Reader } from "@bamboo-math/parse";
import type { FormatReadContext, Strand } from "@bamboo-math/strands";
import type { LatexToken } from "./tokens.js";

// What LaTeX parselets are written with. All of it is public, so a piece of
// an author's own reads just as the built-in ones do (root ADR 0004).

/** A parselet that reads LaTeX tokens and builds the beads they write. */
export type LatexParselet = Parselet<LatexToken, Strand, FormatReadContext>;

/** What a LaTeX parselet reads its tokens through. */
export type LatexReader = Reader<LatexToken, Strand, FormatReadContext>;

/**
 * Makes a test for a command with any of the given names, without their
 * backslashes: `isCommand("frac", "dfrac")` passes `\frac` and `\dfrac`. Pass
 * it to a reader's `consume`.
 */
export function isCommand(...names: string[]): (token: LatexToken) => boolean {
  return (token) => token.kind === "command" && names.includes(token.name);
}

/**
 * Makes a test for one plain character, such as `^`. `isChar("{")` passes the
 * `{` that opens a group, and not `\{`, which is a command.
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
 * Whether the next token closes the `{…}` or `[…]` being read, as the `]` of
 * `\sqrt[3]{x}` does after the 3. A parselet that takes any character must
 * leave this one, or the argument never ends. A parselet that takes only
 * tokens of its own doesn't need to check.
 */
export function isAwaitedCloser(reader: LatexReader): boolean {
  const closer = reader.scope(awaitedCloser);
  const next = reader.peek();
  return closer !== undefined && next !== undefined && isChar(closer)(next);
}

/**
 * Reads the argument that's next, as LaTeX reads one: a `{…}` group, or else
 * the one token after it, so `\frac12` is ½ and `x^23` puts only the 2 in the
 * superscript. With no argument there, it declines with `missingOperand`, or
 * returns no beads if the format is recovering.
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
 * Reads the `[…]` argument that's next, such as the 3 of `\sqrt[3]{x}`.
 * Returns `null` if there isn't one, and `undefined` if it doesn't read. A `[`
 * without its `]` declines with `unmatchedBracket`, or is closed by the end of
 * the text if the format is recovering.
 */
export function parseOptionalArgument(
  reader: LatexReader,
): Strand | null | undefined {
  const next = reader.peek();
  if (next === undefined || !isChar("[")(next)) return null;
  return parseBetween(reader, "[", "]");
}

/**
 * Reads the `{…}` group that's next and returns the beads inside it, which
 * may be none. Returns `undefined` if the next token isn't `{` or the inside
 * doesn't read. A `{` without its `}` declines with `unmatchedBracket`, or is
 * closed by the end of the text if the format is recovering.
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
 * Reads the rest of the cell of an environment, up to the `&`, `\\` or `\end`
 * after it, and returns its beads, which may be none.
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
 * Reads the environment that's next, `\begin{name} … \end{name}`, if its name
 * is one of `names`, and returns its rows of cells. Cells are split by `&` and
 * rows by `\\`, and a `\\` right before `\end` is ignored. The rows can have
 * different lengths. Without its `\end`, it declines with `unmatchedBracket`, or
 * is ended by the end of the text if the format is recovering.
 *
 * @param readCell Reads one cell, up to the token that ends it. By default,
 *   {@link parseCell}. To allow something at the start of a cell, take it
 *   first and then call `parseCell`.
 */
export function parseEnvironment(
  reader: LatexReader,
  names: readonly string[],
): Strand[][] | undefined;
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
