import { isChar, isCommand, type LatexReader } from "../reading.js";

/**
 * How many columns the `cases` environment that's next has, going by its
 * first row, or `undefined` if one isn't next. A system and a piecewise
 * function are both written with `cases`, and this tells them apart without
 * reading either twice, which nested ones would do over and over.
 */
export function casesColumns(reader: LatexReader): number | undefined {
  const start = ["{", ..."cases", "}"];
  const isNext =
    isAt(reader, 0, isCommand("begin")) &&
    start.every((value, i) => isAt(reader, i + 1, isChar(value)));
  if (!isNext) return undefined;
  let columns = 1;
  /** How many groups and environments are open. */
  let depth = 0;
  for (let offset = start.length + 1; ; offset++) {
    const token = reader.peek(offset);
    if (token === undefined) return columns;
    if (depth === 0 && isCommand("\\", "end")(token)) return columns;
    if (depth === 0 && isChar("&")(token)) columns++;
    if (isChar("{")(token) || isCommand("begin")(token)) depth++;
    if (isChar("}")(token) || isCommand("end")(token)) {
      depth = Math.max(0, depth - 1);
    }
  }
}

function isAt(
  reader: LatexReader,
  offset: number,
  test: Parameters<LatexReader["consume"]>[0] & object,
): boolean {
  const token = reader.peek(offset);
  return token !== undefined && test(token);
}
