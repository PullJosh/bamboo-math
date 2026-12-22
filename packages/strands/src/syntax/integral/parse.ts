import { defineLeafParselet, type Reader } from "@bamboo-math/parse";
import {
  divide,
  fraction,
  functionsOf,
  integer,
  integral as integralOf,
  multiply,
  symbol,
  type Context,
  type Node,
} from "@bamboo-math/structs";
import {
  fraction as fractionBead,
  integral as integralBead,
} from "../../bead-types.js";
import { longestNameAt } from "../../function-names.js";
import type { Bead, Strand } from "../../strand.js";
import { withBound } from "../bound-names.js";
import {
  bindingPowers,
  brackets,
  charOf,
  closingBrackets,
  isBead,
  isLetter,
  isPlainInteger,
  minusChars,
  parseSlot,
  type StructsParselet,
} from "../shared.js";

// An integral sign holds only its bounds: its integrand and its differential
// are the beads after it. Where the integrand ends is found by looking ahead
// for the differential, by the rules in strands' glossary ("Differential"),
// and the integrand is then parsed up to it, so that `∫ x² + 1 dx + 3` is
// `(∫ (x² + 1) dx) + 3`.

/** Characters that end a term, and so the product a differential is in. */
const termChars = ["+", "±", "∓", ...minusChars];

/**
 * Characters that end everything an integral can reach: relations and the
 * separators of lists.
 */
const stopChars = ["=", "≠", "<", "≤", ">", "≥", "≈", ",", ";"];

/** A `d` and its variable: the differential of one integral. */
interface Differential {
  /** The index of the `d`, or of the fraction bead whose numerator holds it. */
  readonly at: number;
  /** The index just past the differential, or past its fraction. */
  readonly after: number;
  /** The variable's letter. */
  readonly variable: string;
  /** For a differential in a fraction's numerator, where its `d` is there. */
  readonly inNumerator?: number;
}

/** Where an integral's integrand and differential are, from the next bead. */
type Reading =
  /** The integrand is before the differential: `∫ x² + 1 dx`. */
  | { readonly kind: "end"; readonly differential: Differential }
  /**
   * The differential comes first and the integrand after it, up to `stop`:
   * `∫ dx e^(−x²)`.
   */
  | {
      readonly kind: "leading";
      readonly differential: Differential;
      readonly stop: number;
    }
  /** There's no differential: `∫ x²`, while it's being typed. */
  | { readonly kind: "missing" }
  /** A way of writing an integral that isn't read yet, as `∫∫ dx dy f`. */
  | { readonly kind: "unsupported" };

/** Whether the `d` of a differential can start at `i` of `beads`. */
function differentialAt(
  beads: readonly Bead[],
  i: number,
  functions: readonly string[],
): string | undefined {
  if (charOf(beads[i]) !== "d" || startsName(beads, i, functions)) return;
  const next = beads[i + 1];
  if (next === undefined || !isLetter(next)) return;
  if (startsName(beads, i + 1, functions)) return;
  // A script on the letter makes it something else: `dx²` is d·x².
  if (beads[i + 2]?.type === "subsup") return;
  return charOf(next);
}

/** Whether a function name of more than one letter starts at `i`. */
function startsName(
  beads: readonly Bead[],
  i: number,
  functions: readonly string[],
): boolean {
  const name = longestNameAt(beads, i, functions);
  return name !== undefined && [...name].length > 1;
}

/**
 * The letter of a differential that ends a fraction's numerator, as the
 * `dx` of `[x dx/(x²+1)]`, and where its `d` is. Nothing when the fraction
 * is a derivative, `dy/dx`, whose denominator is a differential too.
 */
function differentialInNumerator(
  bead: Bead,
  functions: readonly string[],
): { variable: string; at: number } | undefined {
  const numerator = bead.slots.numerator as Strand | null | undefined;
  const denominator = bead.slots.denominator as Strand | null | undefined;
  if (!numerator || numerator.length < 2) return undefined;
  const at = numerator.length - 2;
  const variable = differentialAt(numerator, at, functions);
  if (variable === undefined) return undefined;
  if (
    denominator?.length === 2 &&
    differentialAt(denominator, 0, functions) !== undefined
  ) {
    return undefined;
  }
  return { variable, at };
}

/**
 * How the integral whose integrand starts at `start` of `beads` is written.
 *
 * Its differential is a `d` and a letter, or a fraction whose numerator ends
 * in one, in the product the integral reaches: from `start` to the first
 * `+` or `−` after a differential, a relation, a comma, a closing bracket
 * around it, or an `∫` after a differential, all outside brackets. Of the
 * differentials in that product, the rightmost wins, so `∫ d dt` is the
 * integral of `d`. An `∫` before any differential is nested inside: each
 * integral still open around it keeps one differential for itself, so in
 * `∫∫ xy dx dy` the inner one takes `dx` and the outer `dy`. `open` is how
 * many integrals are open, counting this one.
 */
function readIntegral(
  beads: readonly Bead[],
  start: number,
  open: number,
  functions: readonly string[],
): Reading & { end?: number } {
  const found: Differential[] = [];
  let depth = 0;
  let i = start;
  scan: while (i < beads.length) {
    const bead = beads[i]!;
    const value = charOf(bead);
    if (value !== undefined && value in brackets) {
      depth++;
    } else if (value !== undefined && closingBrackets.includes(value)) {
      if (depth === 0) break;
      depth--;
    } else if (depth === 0) {
      if (value !== undefined && stopChars.includes(value)) break;
      if (value !== undefined && termChars.includes(value)) {
        if (found.length > 0) break;
      } else if (isBead(integralBead)(bead)) {
        if (found.length > 0) break;
        const inner = readIntegral(beads, i + 1, open + 1, functions);
        if (inner.end === undefined) return inner;
        i = inner.end;
        continue scan;
      } else if (isBead(fractionBead)(bead)) {
        const inside = differentialInNumerator(bead, functions);
        if (inside) {
          found.push({
            at: i,
            after: i + 1,
            variable: inside.variable,
            inNumerator: inside.at,
          });
        }
      } else {
        const variable = differentialAt(beads, i, functions);
        if (variable !== undefined) {
          found.push({ at: i, after: i + 2, variable });
        }
      }
    }
    i++;
  }
  const stop = i;
  if (found.length === 0) return { kind: "missing" };
  // Each integral open around this one keeps a differential for itself.
  const index = Math.max(0, found.length - open);
  const differential = found[index]!;
  if (differential.at === start && differential.inNumerator === undefined) {
    // Written first, its integrand comes after it. Another differential
    // after it would be an outer integral's, whose integrand this one's
    // can't reach past: `∫∫ dx dy f`.
    if (index < found.length - 1) return { kind: "unsupported" };
    return { kind: "leading", differential, stop, end: stop };
  }
  return { kind: "end", differential, end: differential.after };
}

/** The beads from the next one to the end of what the reader can see. */
function beadsAhead(reader: Reader<Bead, Node, Context>): Bead[] {
  const beads: Bead[] = [];
  for (let next; (next = reader.peek(beads.length)) !== undefined;) {
    beads.push(next);
  }
  return beads;
}

/**
 * The integrand before the differential, from the next bead up to `offset`
 * beads on, or 1 when there's nothing there, as in `∫ dx`.
 */
function integrandBefore(
  reader: Reader<Bead, Node, Context>,
  offset: number,
): Node | undefined {
  if (offset === 0) return integer(1);
  const end = reader.gap + offset;
  const integrand = reader.parseRight({ end });
  return integrand !== undefined && reader.gap === end ? integrand : undefined;
}

/**
 * Takes the fraction bead whose numerator ends in the differential and gives
 * the fraction without it: `[x dx/(x²+1)]` is x/(x²+1), and `[dx/x]` is 1/x.
 */
function fractionWithout(
  reader: Reader<Bead, Node, Context>,
  dAt: number,
): Node | undefined {
  const taken = reader.consume(isBead(fractionBead));
  if (taken === undefined) return undefined;
  const numerator = taken.slots.numerator as Strand;
  const top =
    dAt === 0
      ? integer(1)
      : reader.parseChild(numerator.slice(0, dAt), {
          bead: reader.gap - 1,
          slot: "numerator",
        });
  const bottom = parseSlot(reader, taken, { slot: "denominator" });
  if (top === undefined || bottom === undefined) return undefined;
  if (isPlainInteger(top) && isPlainInteger(bottom)) {
    return fraction(top.numerator, bottom.numerator);
  }
  return divide(top, bottom);
}

/**
 * Reads an integral bead, with the integrand and differential after it, as
 * an integral, as `integralsGrammar` describes.
 */
export const integralParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(integralBead));
    if (taken === undefined) return undefined;
    const { upper, lower } = taken.slots;
    if ((upper === null) !== (lower === null)) {
      return reader.decline("unsupported");
    }
    let bounds: [Node, Node] | undefined;
    if (lower !== null) {
      const from = parseSlot(reader, taken, { slot: "lower" });
      const to = parseSlot(reader, taken, { slot: "upper" });
      if (from === undefined || to === undefined) return undefined;
      bounds = [from, to];
    }
    const functions = functionsOf(reader.context).map(({ name }) => name);
    const reading = readIntegral(beadsAhead(reader), 0, 1, functions);
    if (reading.kind === "missing") {
      return reader.decline("missingDifferential");
    }
    if (reading.kind === "unsupported") return reader.decline("unsupported");

    const { differential } = reading;
    const variable = symbol(differential.variable);
    let body: Node | undefined;
    if (reading.kind === "leading") {
      reader.consume();
      reader.consume();
      reader.giveRange(variable, { start: reader.gap - 1 });
      const length = reading.stop - differential.after;
      if (length === 0) body = integer(1);
      else {
        const end = reader.gap + length;
        body = withBound(reader, variable, () =>
          reader.parseRight({ bindingPower: bindingPowers.sum, end }),
        );
        if (reader.gap !== end) return undefined;
      }
    } else if (differential.inNumerator !== undefined) {
      const before = differential.at;
      const factor =
        before === 0
          ? undefined
          : withBound(reader, variable, () => integrandBefore(reader, before));
      if (before > 0 && factor === undefined) return undefined;
      const { inNumerator } = differential;
      const rest = withBound(reader, variable, () =>
        fractionWithout(reader, inNumerator),
      );
      if (rest === undefined) return undefined;
      body = factor === undefined ? rest : multiply.implicit(factor, rest);
    } else {
      body = withBound(reader, variable, () =>
        integrandBefore(reader, differential.at),
      );
      if (body === undefined) return undefined;
      reader.consume();
      reader.consume();
      reader.giveRange(variable, { start: reader.gap - 1 });
    }
    if (body === undefined) return undefined;
    return bounds
      ? integralOf(body, variable, ...bounds)
      : integralOf(body, variable);
  },
});
