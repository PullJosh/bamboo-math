import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, chars, subsup, type Strand } from "@bamboo-math/strands";
import {
  definePlainTextPiece,
  definePlainTextWriter,
  grouped,
  type PlainTextPart,
} from "../format.js";
import {
  isScript,
  parseSignedAtom,
  scriptSign,
  ungrouped,
  type PlainTextParselet,
  type PlainTextReader,
} from "../reading.js";
import { scriptIn } from "../tokens.js";

/**
 * Parses the run of `^`, `_` and raised or lowered characters that's next, at
 * most one of each kind, in either order. A second of the same kind raises the
 * first: `x^2^3` is x^(2^3).
 */
export function parseScripts(
  reader: PlainTextReader,
): { sup: Strand | null; sub: Strand | null } | undefined {
  let sup: Strand | null = null;
  let sub: Strand | null = null;
  for (;;) {
    const script = reader.consume(isScript);
    if (script === undefined) return { sup, sub };
    const sign = scriptSign(script);
    let argument: Strand;
    if (script.kind === "script") argument = chars(scriptIn(script).text);
    else {
      const atom = parseSignedAtom(reader);
      if (atom === undefined) return undefined;
      argument = ungrouped(ungrouped(atom), "{}");
    }
    const next = reader.peek();
    if (next && isScript(next) && scriptSign(next) === sign) {
      const nested = parseScripts(reader);
      if (nested === undefined) return undefined;
      argument = [...argument, bead(subsup, {}, nested)];
    }
    if (sign === "^") sup = [...(sup ?? []), ...argument];
    else sub = [...(sub ?? []), ...argument];
  }
}

/** Scripts as plain text, each left out if it's `null`: `_1^(2x)`. */
export const writtenScripts = (
  sub: PlainTextPart | null,
  sup: PlainTextPart | null,
): string =>
  (sub === null ? "" : `_${grouped(sub)}`) +
  (sup === null ? "" : `^${grouped(sup)}`);

/** Scripts write a subsup bead on what comes before them. */
const scriptParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const next = reader.peek();
    if (next === undefined || !isScript(next)) return undefined;
    const scripts = parseScripts(reader);
    return scripts && [bead(subsup, {}, scripts)];
  },
});

/**
 * Converts superscripts and subscripts, such as `x^2` and `x_1`, to and from
 * plain text. It's one of the pieces that make up {@link defaultPlainText},
 * which {@link plainText} uses by default, so you only need it if you're
 * choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), scriptsPlainText()])`.
 *
 * Anything longer than one number, letter or name goes in parentheses, as in
 * `x^(n+1)`. A minus sign is the exception when reading: `x^-1` works too. With
 * both a subscript and a superscript, `x_1^2` and `x^2_1` mean the same, and
 * the first is what gets written.
 *
 * Small raised and lowered characters are read as scripts too, so `x²` is the
 * same as `x^2`.
 */
export const scriptsPlainText = definePlainTextPiece("scripts", () => ({
  parselets: [scriptParselet],
  writers: {
    // Closed, so it's never put in parentheses: it's written onto what comes
    // before it.
    subsup: definePlainTextWriter(subsup, (b, write) => ({
      text: writtenScripts(
        b.slots.sub && write("sub"),
        b.slots.sup && write("sup"),
      ),
      closed: true,
    })),
  },
}));
