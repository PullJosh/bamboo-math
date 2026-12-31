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
 * Lets plain text have brackets, absolute value bars, and things written side
 * by side, such as the 2 and x of `2x`. It's part of {@link defaultPlainText},
 * which {@link plainText} uses by default. If you choose the pieces yourself,
 * include this one: without it, even `2x` or `x^2` can't be read.
 *
 * It only reads. When writing, the format itself adds any parentheses that are
 * needed to keep things apart.
 */
export const groupsPlainText = definePlainTextPiece("groups", () => ({
  parselets: [groupParselet, sequenceParselet],
}));
