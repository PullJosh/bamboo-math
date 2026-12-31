import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, piecewise, type Strand } from "@bamboo-math/strands";
import { defineLatexPiece, defineLatexWriter } from "../format.js";
import {
  endsCell,
  evenRows,
  isChar,
  isCommand,
  isRagged,
  parseCell,
  parseEnvironment,
  type LatexParselet,
  type LatexReader,
} from "../reading.js";
import { casesColumns } from "./cases.js";
import { separated } from "./separated.js";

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
 * Reads a cell, which may start with `\text{if}` or be `\text{otherwise}`.
 * Whether it may is up to where it is.
 */
function parseWordedCell(reader: LatexReader): Cell | undefined {
  const isOtherwise = consumeOtherwise(reader);
  const startsWithIf = !isOtherwise && consumeTextIf(reader);
  const beads = parseCell(reader);
  return beads && { beads, startsWithIf, isOtherwise };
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
function consumeOtherwise(reader: LatexReader): boolean {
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

const piecewiseParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const columns = casesColumns(reader);
    if (columns === undefined || columns < 2) return undefined;
    let rows = parseEnvironment(reader, ["cases"], parseWordedCell);
    if (rows === undefined) return undefined;
    if (reader.context.recovering) {
      rows = evenRows(rows, {
        beads: [],
        startsWithIf: false,
        isOtherwise: false,
      });
    }
    if (isRagged(rows)) return reader.decline("raggedRows");
    if (rows[0]!.length > 2) return reader.decline("unsupported");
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

/** What goes between a value and its condition, for each separator. */
const writtenSeparators = {
  ",": ", & ",
  ";": "; & ",
  space: " & ",
  if: " & \\text{if }",
};

/**
 * Lets {@link latex} convert piecewise functions, which have a different value
 * for each condition. In LaTeX, they're a `cases` environment with two columns:
 *
 * ```latex
 * \begin{cases}
 *   x & \text{if } x > 0 \\
 *   0 & \text{otherwise}
 * \end{cases}
 * ```
 *
 * It's part of {@link defaultLatex}, so you need it only when you're choosing
 * pieces yourself. A `cases` environment with one column is a system of
 * equations, which {@link systemsLatex} handles.
 *
 * What's written between a value and its condition is kept, as the
 * `separator` property of the piecewise bead (the structure that holds the
 * cases):
 *
 * - `"if"` when every condition starts with `\text{if}`, not counting a final
 *   `\text{otherwise}`.
 * - `","` when every value ends with a comma.
 * - `"space"` otherwise.
 *
 * A comma at the end of a value isn't kept as part of the value.
 *
 * The last condition can be `\text{otherwise}`, `\text{else}` or
 * `\text{elsewhere}`. All three are written back as `\text{otherwise}`. Using
 * one of those words anywhere else is reported as an `unsupported` issue, and so
 * is a third column. Rows of different lengths are reported as `raggedRows`.
 */
export const piecewiseLatex = defineLatexPiece("piecewise", () => ({
  parselets: [piecewiseParselet],
  writers: {
    piecewise: defineLatexWriter(piecewise, (b, write) => {
      const { separator } = b.properties;
      const between = writtenSeparators[separator];
      const rows = b.slots.cases.map((_, item) => [
        write({ array: "cases", item, slot: "value" }),
        between,
        write({ array: "cases", item, slot: "condition" }),
      ]);
      if (b.slots.otherwise) {
        rows.push([
          write("otherwise"),
          separator === "if" ? " & " : between,
          "\\text{otherwise}",
        ]);
      }
      return ["\\begin{cases}", separated("\\\\", rows), "\\end{cases}"];
    }),
  },
}));
