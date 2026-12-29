import {
  defineJuxtapositionParselet,
  defineLeafParselet,
} from "@bamboo-math/parse";
import {
  bead,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  product,
  sum,
  system,
  type Strand,
} from "@bamboo-math/strands";
import {
  awaitedCloser,
  declineUnclosed,
  isChar,
  isCommand,
  parseArgument,
  parseGroup,
  parseUntil,
  type LatexParselet,
  type LatexReader,
} from "./parselets.js";
import type { LatexToken } from "./tokens.js";

/**
 * Tokens side by side write their beads side by side: this joins the strands
 * of everything else, in order. It's the only parselet that combines, so
 * LaTeX's structure, not binding power, decides what goes where, and what
 * the beads mean is left to parsing them.
 */
export const sequenceParselet: LatexParselet = defineJuxtapositionParselet({
  bindingPower: 0,
  combine: (left, right) => [...left, ...right],
});

/**
 * A `{…}` group writes the beads inside it and none of its own: `{x+1}` is
 * the same beads as `x+1`, and `{}` writes none.
 */
export const groupParselet: LatexParselet = defineLeafParselet({
  parse: parseGroup,
});

/**
 * `\operatorname{…}` and `\mathrm{…}` write the beads of what's in them, so
 * `\operatorname{sin}` is the letters `sin`, read as sine, and `\mathrm{d}x`
 * is `dx`.
 */
export const uprightParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isCommand("operatorname", "mathrm")) === undefined) {
      return undefined;
    }
    const inner = parseGroup(reader);
    return inner ?? reader.decline("missingOperand");
  },
});

/**
 * `\frac`, `\dfrac`, `\tfrac` and `\cfrac` write a fraction bead, with their
 * two arguments as its numerator and denominator: `\frac{x}{2}`, or `\frac12`.
 */
export const fractionParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const command = isCommand("frac", "dfrac", "tfrac", "cfrac");
    if (reader.consume(command) === undefined) return undefined;
    const numerator = parseArgument(reader);
    if (numerator === undefined) return undefined;
    const denominator = parseArgument(reader);
    if (denominator === undefined) return undefined;
    return [bead(fraction, {}, { numerator, denominator })];
  },
});

/**
 * `\sqrt{x}` writes a radical bead with no index, and `\sqrt[n]{x}` one with
 * the index n. A `[` without its `]` is an `unmatchedBracket`.
 */
export const radicalParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isCommand("sqrt")) === undefined) return undefined;
    let index: Strand | null = null;
    if (reader.consume(isChar("[")) !== undefined) {
      const inner = parseUntil(reader, "]");
      if (inner === undefined) return declineUnclosed(reader);
      if (reader.consume(isChar("]")) === undefined) {
        return reader.decline("unmatchedBracket");
      }
      index = inner;
    }
    const radicand = parseArgument(reader);
    if (radicand === undefined) return undefined;
    return [bead(radical, {}, { index, radicand })];
  },
});

/**
 * Reads the run of `^` and `_` scripts that's next, at most one of each, in
 * either order, and returns their arguments, or nothing if there's none. A
 * second script of the same kind, as in `x^2^3`, is a `doubleScript`, as it
 * is for LaTeX.
 */
function parseScripts(
  reader: LatexReader,
): { sup: Strand | null; sub: Strand | null } | undefined {
  let sup: Strand | null = null;
  let sub: Strand | null = null;
  for (;;) {
    const script = reader.consume(
      (token) => isChar("^")(token) || isChar("_")(token),
    );
    if (script === undefined) break;
    const isSub = isChar("_")(script);
    if ((isSub ? sub : sup) !== null) return reader.decline("doubleScript");
    const argument = parseArgument(reader);
    if (argument === undefined) return undefined;
    if (isSub) sub = argument;
    else sup = argument;
  }
  return { sup, sub };
}

/**
 * `^` and `_` write a subsup bead, applied to what comes before it: `x_1^2`
 * and `x^2_1` both write `x` and one subsup bead with 1 below and 2 above.
 */
export const scriptParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const next = reader.peek();
    if (next === undefined || !(isChar("^")(next) || isChar("_")(next))) {
      return undefined;
    }
    const scripts = parseScripts(reader);
    if (scripts === undefined) return undefined;
    return [bead(subsup, {}, scripts)];
  },
});

/** The bead each big operator command writes. */
const bigOperators = { sum, prod: product, int: integral, lim: limit } as const;

/**
 * `\sum`, `\prod`, `\int` and `\lim` write a sum, product, integral or limit bead, with any
 * scripts after them as its limits: `\sum_{i=1}^{n}` has `i=1` below and `n`
 * above, and `\lim_{x\to0}` has `x→0` below. What they apply to follows as
 * ordinary beads.
 */
export const bigOperatorParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const command = reader.consume(isCommand(...Object.keys(bigOperators)));
    if (command?.kind !== "command") return undefined;
    const type = bigOperators[command.name as keyof typeof bigOperators];
    const scripts = parseScripts(reader);
    if (scripts === undefined) return undefined;
    return [bead(type, {}, { upper: scripts.sup, lower: scripts.sub })];
  },
});

/**
 * Takes the `{name}` of an environment that's next, and returns the name, or
 * nothing if it isn't one.
 */
function consumeEnvironmentName(reader: LatexReader): string | undefined {
  if (reader.consume(isChar("{")) === undefined) return undefined;
  let name = "";
  let letter;
  while (
    (letter = reader.consume(
      (token) => token.kind === "char" && /^[a-zA-Z*]$/.test(token.value),
    )) !== undefined
  ) {
    if (letter.kind === "char") name += letter.value;
  }
  if (reader.consume(isChar("}")) === undefined) return undefined;
  return name;
}

/**
 * One cell of an environment: its beads, whether `\text{if}` began it, and
 * whether it was `\text{otherwise}`, which leaves it no beads.
 */
interface Cell {
  beads: Strand;
  startsWithIf: boolean;
  isOtherwise: boolean;
}

/**
 * Reads the cells of an environment up to its `\end{name}`, consuming them:
 * cells are split by `&` and rows by `\\`, and a `\\` right before `\end` is
 * ignored. A cell may be empty, and for `cases` it may start with `\text{if}`
 * or be `\text{otherwise}`.
 */
function parseRows(reader: LatexReader, name: string): Cell[][] | undefined {
  const endsCell = (token: LatexToken) =>
    isChar("&")(token) || isCommand("\\", "end")(token);
  const rows: Cell[][] = [];
  let row: Cell[] = [];
  for (;;) {
    const isOtherwise = consumeOtherwise(reader, endsCell);
    const startsWithIf = !isOtherwise && consumeTextIf(reader);
    const next = reader.peek();
    const beads =
      next !== undefined && endsCell(next) ? [] : parseUntil(reader, undefined);
    if (beads === undefined) return undefined;
    const after = reader.consume(endsCell);
    if (after === undefined) return declineUnclosed(reader);
    row.push({ beads, startsWithIf, isOtherwise });
    if (isChar("&")(after)) continue;
    rows.push(row);
    row = [];
    if (isCommand("end")(after)) break;
    if (reader.consume(isCommand("end")) !== undefined) break;
  }
  if (consumeEnvironmentName(reader) !== name) {
    return reader.decline("unmatchedBracket");
  }
  return rows;
}

/** Whether `\text{words}` is next. The spaces in it are already dropped. */
const isTextNext = (reader: LatexReader, words: string): boolean =>
  ["text", "{", ...words, "}"].every((part, offset) => {
    const token = reader.peek(offset);
    return (
      token !== undefined &&
      (offset === 0 ? isCommand(part)(token) : isChar(part)(token))
    );
  });

/** Takes `\text{if}` if it's next, and says whether it was. */
function consumeTextIf(reader: LatexReader): boolean {
  const matches = isTextNext(reader, "if");
  if (matches) consumeCount(reader, "if".length + 3);
  return matches;
}

/** The ways of writing "otherwise" as the condition of the last case. */
const otherwiseWords = ["otherwise", "else", "elsewhere"];

/**
 * Takes `\text{otherwise}`, or another word for it, if it's all of the cell
 * that's next, and says whether it was. A period may end it, inside the
 * braces or after them.
 */
function consumeOtherwise(
  reader: LatexReader,
  endsCell: (token: LatexToken) => boolean,
): boolean {
  const word = otherwiseWords
    .flatMap((one) => [one, `${one}.`])
    .find((one) => isTextNext(reader, one));
  if (word === undefined) return false;
  let length = word.length + 3;
  const next = reader.peek(length);
  if (next !== undefined && isChar(".")(next)) length++;
  const after = reader.peek(length);
  if (after !== undefined && !endsCell(after)) return false;
  consumeCount(reader, length);
  return true;
}

function consumeCount(reader: LatexReader, count: number): void {
  for (let i = 0; i < count; i++) reader.consume();
}

/** The matrix environments. The beads don't keep which brackets it had. */
const matrixEnvironments = ["matrix", "pmatrix", "bmatrix"];

/**
 * `\begin{…} … \end{…}` writes a bead for the environments beads have one
 * for:
 *
 * - `matrix`, `pmatrix` and `bmatrix` write a matrix bead.
 * - `cases` with two cells in every row writes a piecewise bead, each row a
 *   value and a condition, as in `\begin{cases}x, & x>0\\0, & x\le0\end{cases}`.
 *   Its separator is `if` when every condition starts with `\text{if}`, `,`
 *   when every value ends with a comma, and a space otherwise. A comma that
 *   ends a value is never part of it. When the last condition is
 *   `\text{otherwise}`, `\text{else}` or `\text{elsewhere}`, its value is the
 *   bead's `otherwise`.
 * - `cases` with one cell in every row writes a system bead, one equation a
 *   row.
 *
 * Rows of different lengths are a `raggedRows`. Any other environment, and
 * `\text{if}` anywhere but the start of a condition, is `unsupported`, and so
 * is `\text{otherwise}` anywhere but after another case, as the last one.
 */
export const environmentParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isCommand("begin")) === undefined) return undefined;
    const name = consumeEnvironmentName(reader);
    if (name === undefined) return reader.decline("unexpected");
    if (!matrixEnvironments.includes(name) && name !== "cases") {
      return reader.decline("unsupported");
    }
    const rows = parseRows(reader, name);
    if (rows === undefined) return undefined;
    const width = rows[0]!.length;
    if (rows.some((row) => row.length !== width)) {
      return reader.decline("raggedRows");
    }
    const cells = rows.flat();
    if (name !== "cases" || width > 2) {
      if (name === "cases" || cells.some(hasWords)) {
        return reader.decline("unsupported");
      }
      const grid = rows.map((row) =>
        row.map(({ beads }) => ({ entry: beads })),
      );
      return [bead(matrix, {}, { cells: grid })];
    }
    if (width === 1) {
      if (cells.some(hasWords)) {
        return reader.decline("unsupported");
      }
      const equations = cells.map(({ beads }) => ({ equation: beads }));
      return [bead(system, {}, { equations })];
    }
    const values = rows.map(([value]) => value!);
    const conditions = rows.map(([, condition]) => condition!);
    const otherwiseAt = conditions.findIndex((cell) => cell.isOtherwise);
    const isMisplaced =
      otherwiseAt === 0 ||
      (otherwiseAt > 0 && otherwiseAt < conditions.length - 1);
    if (values.some(hasWords) || isMisplaced) {
      return reader.decline("unsupported");
    }
    return [piecewiseBead(values, conditions)];
  },
});

/** Whether a cell has words only a condition may have. */
const hasWords = (cell: Cell) => cell.startsWithIf || cell.isOtherwise;

/**
 * A piecewise bead of values and their conditions, with the separator
 * they're written with taken out of them: `if` when every condition starts
 * with `\text{if}`, `,` when every value ends with a comma, and a space
 * otherwise. A last condition of `\text{otherwise}` has no "if" to look for.
 */
function piecewiseBead(values: readonly Cell[], conditions: readonly Cell[]) {
  const endsWithComma = ({ beads }: Cell) =>
    beads.at(-1)?.type === "char" && beads.at(-1)?.properties.value === ",";
  const separator = conditions.every(hasWords)
    ? "if"
    : values.every(endsWithComma)
      ? ","
      : "space";
  const written = values.map((value) =>
    endsWithComma(value) ? value.beads.slice(0, -1) : value.beads,
  );
  const otherwise = conditions.at(-1)!.isOtherwise ? written.pop() : undefined;
  const cases = written.map((value, i) => ({
    value,
    condition: conditions[i]!.beads,
  }));
  return bead(piecewise, { separator }, { cases, otherwise });
}

/**
 * A command no other parselet takes, such as `\text` or `\mathbb`, is
 * `unsupported`. `\end` and `\\` are left alone, for the environment they
 * belong to.
 */
export const unsupportedCommandParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const command = reader.consume(
      (token) =>
        token.kind === "command" && token.name !== "end" && token.name !== "\\",
    );
    if (command === undefined) return undefined;
    return reader.decline("unsupported");
  },
});

/**
 * A `}` with no `{` before it to pair with, as in `x}`, is an
 * `unmatchedBracket`. The `}` an enclosing group is waiting for is left to it.
 */
export const unmatchedBraceParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (reader.scope(awaitedCloser) === "}") return undefined;
    if (reader.consume(isChar("}")) === undefined) return undefined;
    return reader.decline("unmatchedBracket");
  },
});
