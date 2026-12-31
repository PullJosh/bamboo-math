import { areNext, take, type BrailleReader } from "../../shared/symbols.js";
import type { Strand } from "@bamboo-math/strands";
import {
  isCommaAt,
  isRowAt,
  parseIn,
  placeOf,
  takeWhile,
  valueAt,
} from "../reading.js";

/** One line after a large brace. */
export interface Row {
  value: Strand;
  /** What's between the value and the condition, if there's one. */
  separator?: "," | ";" | "space" | "if";
  condition?: Strand;
  isOtherwise?: boolean;
}

/** Reads the rest of a row, after its value. */
function parseCondition(reader: BrailleReader): Partial<Row> {
  const space = areNext(reader, " ") ? 1 : 0;
  if (areNext(reader, ",'", space)) {
    if (space) take(reader, " ");
    take(reader, ",'");
    const word = takeWhile(reader, (value) => /^[a-z]$/.test(value));
    if (word === "otherwise" || word === "else") return { isOtherwise: true };
    take(reader, " ");
    return { separator: "if", condition: parseIn(reader, "condition", "") };
  }
  let separator: Row["separator"];
  if (isCommaAt(reader) && take(reader, ",")) separator = ",";
  else if (take(reader, "_2")) separator = ";";
  else if (space && reader.peek(1) && !isRowAt(reader, 1)) separator = "space";
  if (!separator) return {};
  take(reader, " ");
  if (areNext(reader, ",'")) return parseCondition(reader);
  return { separator, condition: parseIn(reader, "condition", "") };
}

/**
 * Reads the rows of a system or cases that are next, each starting with a
 * large brace, with or without a closing one. It's `undefined` if there are
 * none.
 */
export function parseRows(reader: BrailleReader): Row[] | undefined {
  if (!take(reader, ".,(")) return undefined;
  const rows: Row[] = [];
  // Inside another row, a closing brace always ends them: what's next is the
  // outer one's next row.
  let everyClosed = !["row", "condition"].includes(placeOf(reader));
  for (;;) {
    take(reader, " ");
    const value = parseIn(reader, "row", "");
    rows.push({ value, ...parseCondition(reader) });
    const isNext = (cells: string, space: number) =>
      areNext(reader, cells, space);
    const space = valueAt(reader) === " " ? 1 : 0;
    if (isNext("⣍", space)) {
      take(reader, space ? " ⣍" : "⣍");
      continue;
    }
    const closed = take(reader, space && isNext(".,)", 1) ? " .,)" : ".,)");
    // Only the last row has a closing brace, unless they all do.
    if (closed && !everyClosed) return rows;
    everyClosed &&= closed;
    if (!take(reader, " .,(") && !take(reader, ".,(")) return rows;
  }
}
