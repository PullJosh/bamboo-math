import {
  cellsIn,
  tokenAt,
  type PlainTextReader,
  type Range,
} from "../reading.js";

/**
 * The parts of each line of the cases that are next, as in
 * `{(x+y=1),(x-y=3):}`, if each has `width` of them, and `undefined` if
 * there are none there. It reads nothing.
 */
export function casesNext(
  reader: PlainTextReader,
  width: number,
): Range[][] | undefined {
  const next = reader.peek();
  if (next?.value !== "{" || next.partner === undefined) return undefined;
  if (tokenAt(reader, next.partner)!.value !== ":}") return undefined;
  const ranges = cellsIn(reader, "(", ")");
  return ranges?.[0]!.length === width ? ranges : undefined;
}
