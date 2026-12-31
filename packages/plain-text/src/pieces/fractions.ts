import { defineInfixParselet, defineLeafParselet } from "@bamboo-math/parse";
import {
  bead,
  chars,
  fraction,
  subsup,
  type Strand,
} from "@bamboo-math/strands";
import {
  definePlainTextPiece,
  definePlainTextWriter,
  grouped,
} from "../format.js";
import {
  charOf,
  isPostfix,
  isScript,
  isSlash,
  parseSignedAtom,
  slashPower,
  ungrouped,
  written,
  type PlainTextParselet,
  type PlainTextReader,
} from "../reading.js";
import { parseScripts } from "./scripts.js";

/**
 * Parses what a slash takes on its right: an atom with its scripts, primes
 * and factorials.
 */
function parseDenominator(
  reader: PlainTextReader,
  left: Strand,
): Strand | undefined {
  // `dy/dx` is one fraction, not `dy/d` times x.
  const [d, variable] = [reader.peek(), reader.peek(1)];
  const isDifferential =
    d !== undefined &&
    written(d) === "d" &&
    variable?.kind === "symbol" &&
    /^\p{L}$/u.test(variable.value) &&
    !variable.spaced &&
    left.some((one) => charOf(one) === "d");
  if (isDifferential) reader.consume();
  let result = parseSignedAtom(reader);
  if (result === undefined) return undefined;
  if (isDifferential) result = [...chars("d"), ...result];
  for (;;) {
    const next = reader.peek();
    if (next === undefined) return result;
    if (isScript(next)) {
      const scripts = parseScripts(reader);
      if (scripts === undefined) return undefined;
      result = [...result, bead(subsup, {}, scripts)];
    } else if (isPostfix(next)) {
      result = [...result, ...chars(written(reader.consume()!))];
    } else {
      return result;
    }
  }
}

/** `a/b` writes a fraction, dropping parentheses around either part. */
const slashParselet: PlainTextParselet = defineInfixParselet({
  bindingPower: slashPower,
  associativity: "left",
  operator: isSlash,
  parse(reader, left) {
    const right = parseDenominator(reader, left);
    if (right === undefined) return undefined;
    return [
      bead(
        fraction,
        {},
        { numerator: ungrouped(left), denominator: ungrouped(right) },
      ),
    ];
  },
});

/** A slash with nothing before it, which is a problem to recover from. */
const leadingSlashParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    if (!reader.context.recovering || reader.juxtaposed) return undefined;
    if (reader.consume(isSlash) === undefined) return undefined;
    const denominator = parseDenominator(reader, []);
    return (
      denominator && [
        bead(fraction, {}, { denominator: ungrouped(denominator) }),
      ]
    );
  },
});

/**
 * After a space and another operand, a number starts its own fraction, so
 * `2 1/3` is a mixed number and `x 1/2` is x times ½.
 */
const spacedFractionParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const [above, slash, below] = [
      reader.peek(),
      reader.peek(1),
      reader.peek(2),
    ];
    if (
      !reader.juxtaposed ||
      above?.kind !== "number" ||
      !above.spaced ||
      slash === undefined ||
      !isSlash(slash) ||
      below?.kind !== "number"
    ) {
      return undefined;
    }
    for (let i = 0; i < 3; i++) reader.consume();
    return [
      bead(
        fraction,
        {},
        { numerator: chars(above.value), denominator: chars(below.value) },
      ),
    ];
  },
});

/**
 * A character that is a whole fraction, such as `½`. A script after it goes on
 * all of it, which takes parentheses, as `(1/2)^2` does.
 */
const fractionCharParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const token = reader.consume(({ value }) => /^[¼-¾⅐-⅞↉]$/.test(value));
    if (token === undefined) return undefined;
    const [above, below] = token.value.normalize("NFKD").split("⁄");
    const half = bead(
      fraction,
      {},
      { numerator: chars(above!), denominator: chars(below!) },
    );
    const next = reader.peek();
    return next && (isScript(next) || isPostfix(next))
      ? [...chars("("), half, ...chars(")")]
      : [half];
  },
});

/**
 * Converts fractions, such as `(x+1)/2`, to and from plain text. It's one of
 * the pieces that make up {@link defaultPlainText}, which {@link plainText}
 * uses by default, so you only need it if you're choosing the pieces yourself,
 * as in
 * `plainText([symbolsPlainText(), groupsPlainText(), fractionsPlainText()])`.
 *
 * A slash takes everything multiplied together before it, but only one number,
 * name or group after it. So `2x/3` is all one fraction, and `1/2x` is ½ times
 * x. Parentheses around the top or bottom are dropped when reading, and added
 * when writing if they're needed.
 *
 * A space can separate a fraction from what's before it, so `2 1/3` is 2⅓.
 * Characters such as `½` are read as fractions too.
 */
export const fractionsPlainText = definePlainTextPiece("fractions", () => ({
  parselets: [
    slashParselet,
    leadingSlashParselet,
    spacedFractionParselet,
    fractionCharParselet,
  ],
  writers: {
    fraction: definePlainTextWriter(fraction, (_, write) => ({
      text: `${grouped(write("numerator"))}/${grouped(write("denominator"))}`,
      closed: false,
    })),
  },
}));
