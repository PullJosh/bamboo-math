import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, subsup, type Strand } from "@bamboo-math/strands";
import {
  defineLatexPiece,
  defineLatexWriter,
  type LatexPart,
} from "../format.js";
import {
  isChar,
  parseArgument,
  type LatexParselet,
  type LatexReader,
} from "../reading.js";

/**
 * Reads the run of `^` and `_` scripts that's next, at most one of each, in
 * either order, and returns their arguments. A second script of the same kind,
 * as in `x^2^3`, is a `doubleScript`, as it is for LaTeX. A format that's
 * recovering leaves it for a bead of its own.
 */
export function parseScripts(
  reader: LatexReader,
): { sup: Strand | null; sub: Strand | null } | undefined {
  let sup: Strand | null = null;
  let sub: Strand | null = null;
  for (;;) {
    const taken = { "^": sup, _: sub };
    const script = reader.consume((token) => {
      const isScript = isChar("^")(token) || isChar("_")(token);
      if (!isScript || !reader.context.recovering) return isScript;
      return taken[(token as { value: "^" | "_" }).value] === null;
    });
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

/** Scripts as LaTeX, each left out if it's `null`: `_{1}^{2}`. */
export const writtenScripts = (
  sub: LatexPart | null,
  sup: LatexPart | null,
): LatexPart => [
  sub === null ? "" : ["_{", sub, "}"],
  sup === null ? "" : ["^{", sup, "}"],
];

const scriptParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const next = reader.peek();
    if (next === undefined || !(isChar("^")(next) || isChar("_")(next))) {
      return undefined;
    }
    const scripts = parseScripts(reader);
    return scripts && [bead(subsup, {}, scripts)];
  },
});

/**
 * Lets {@link latex} convert exponents and subscripts, such as `x^{2}` and
 * `x_{1}`. It's part of {@link defaultLatex}, so you need it only when you're
 * choosing pieces yourself.
 *
 * `x_1^2` and `x^2_1` are the same. Without braces, only one character is
 * raised or lowered, as in LaTeX, so `x^23` is x² followed by a 3. Two exponents
 * in a row, as in `x^2^3`, are reported as a `doubleScript` issue, and so are
 * two subscripts.
 */
export const scriptsLatex = defineLatexPiece("scripts", () => ({
  parselets: [scriptParselet],
  writers: {
    subsup: defineLatexWriter(subsup, (b, write) =>
      writtenScripts(b.slots.sub && write("sub"), b.slots.sup && write("sup")),
    ),
  },
}));
