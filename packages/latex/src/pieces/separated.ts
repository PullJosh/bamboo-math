import type { LatexPart } from "../format.js";

/** Parts with `separator` between them. */
export const separated = (
  separator: string,
  parts: readonly LatexPart[],
): LatexPart => parts.map((part, i) => (i === 0 ? part : [separator, part]));
