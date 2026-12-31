import { areNext, take, type BrailleReader } from "../../shared/symbols.js";
import type { Strand } from "@bamboo-math/strands";
import {
  isRowAt,
  isWordAt,
  parseIn,
  placeOf,
  takeGrade1,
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
  takeGrade1(reader);
  let separator: Row["separator"];
  if (take(reader, "1")) separator = ",";
  else if (take(reader, "2")) separator = ";";
  const space = valueAt(reader) === " " ? 1 : 0;
  if (isWordAt(reader, space)) {
    take(reader, " ");
    if (take(reader, "otherwise") || take(reader, "else")) {
      return { isOtherwise: true };
    }
    take(reader, "if");
    if (!isRowAt(reader, 1)) take(reader, " ");
    return { separator: "if", condition: parseIn(reader, "condition") };
  }
  if (!separator && space && reader.peek(1) && !isRowAt(reader, 1)) {
    separator = "space";
  }
  if (!separator) return {};
  if (!isRowAt(reader, 1)) take(reader, " ");
  return { separator, condition: parseIn(reader, "condition") };
}

/**
 * Reads the rows of a system or cases that are next, each starting with a
 * large brace, with or without a closing one. It's `undefined` if there are
 * none.
 */
export function parseRows(reader: BrailleReader): Row[] | undefined {
  if (!take(reader, ",_<")) return undefined;
  const rows: Row[] = [];
  // Inside another row, a closing brace always ends them: what's next is the
  // outer one's next row.
  let everyClosed = !["row", "condition"].includes(placeOf(reader));
  for (;;) {
    take(reader, " ");
    const value = parseIn(reader, "row");
    rows.push({ value, ...parseCondition(reader) });
    const space = valueAt(reader) === " " ? 1 : 0;
    if (areNext(reader, "⣍", space)) {
      take(reader, space ? " ⣍" : "⣍");
      continue;
    }
    const closed = take(reader, areNext(reader, " ,_>") ? " ,_>" : ",_>");
    // Only the last row has a closing brace, unless they all do.
    if (closed && !everyClosed) return rows;
    everyClosed &&= closed;
    if (!take(reader, " ,_<") && !take(reader, ",_<")) return rows;
  }
}
