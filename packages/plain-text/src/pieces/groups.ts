import {
  defineJuxtapositionParselet,
  defineLeafParselet,
} from "@bamboo-math/parse";
import { chars, type Strand } from "@bamboo-math/strands";
import { definePlainTextPiece } from "../format.js";
import {
  charOf,
  endsOperand,
  isPostfix,
  isScript,
  parseRange,
  sequencePower,
  type PlainTextParselet,
} from "../reading.js";

/** Things side by side write their beads side by side. */
const sequenceParselet: PlainTextParselet = defineJuxtapositionParselet({
  bindingPower: sequencePower,
  combine: (left, right) => [...left, ...right],
});

const isDigits = (strand: Strand) =>
  strand.length > 0 && strand.every((one) => /^\d$/.test(charOf(one) ?? ""));

/** A lone fraction, or a mixed number: what plain text must bracket to place. */
const isFraction = (strand: Strand) =>
  strand.at(-1)?.type === "fraction" &&
  (strand.length === 1 || isDigits(strand.slice(0, -1)));

/**
 * Brackets and absolute value bars, with what's between them. Parentheses
 * that only keep a fraction apart from what's beside it, as in `(1/2)x`, are
 * dropped, since a fraction bead needs none. They're kept after a name or a
 * number, where `f(1/2)` is a call, and before a script.
 */
const groupParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const { juxtaposed, gap } = reader;
    const open = reader.consume(
      ({ partner }) => partner !== undefined && partner > gap,
    );
    if (open === undefined) return undefined;
    const inner = parseRange(reader, [gap + 1, open.partner!]);
    if (inner === undefined) return undefined;
    const close = reader.consume()!;
    const next = reader.peek();
    const besideFactor =
      reader.peek(gap - 1 - reader.gap)?.value === "*" ||
      next?.value === "*" ||
      !endsOperand(reader);
    if (
      `${open.value}${close.value}` === "()" &&
      isFraction(inner) &&
      !juxtaposed &&
      besideFactor &&
      !(next && (isScript(next) || isPostfix(next)))
    ) {
      return inner;
    }
    // `:}` closes cases. Around anything else it's a colon and a brace.
    return [...chars(open.value), ...inner, ...chars(close.value)];
  },
});

/**
 * What holds plain text together: things written side by side, and brackets
 * and bars around what's between them. It has no writers. The format itself
 * adds the parentheses that keep a bead apart from its neighbors. Without this
 * piece, plain text with more than one part doesn't read.
 */
export const groupsPlainText = definePlainTextPiece("groups", () => ({
  parselets: [groupParselet, sequenceParselet],
}));
