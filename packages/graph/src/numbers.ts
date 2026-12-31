// Numbers given to an image: its window's ends and its tick steps, as plain
// numbers or written as math, such as "pi/2".
import { evaluateFloat } from "@bamboo-math/compute";
import { plainText } from "@bamboo-math/plain-text";
import {
  defaultGrammar,
  parseStructs,
  resolveGrammar,
  type StructsParseResult,
} from "@bamboo-math/strands";
import type { Strand } from "@bamboo-math/strands";
import { rowContext } from "./rows.js";

/**
 * A number for an axis of a graph, given as an ordinary number or as math in a
 * string. Use a string for numbers that code can't write exactly, such as
 * `"3/4"` or `"-2pi"`. {@link graphImage} takes these for the ends of an axis
 * and the space between its grid lines.
 */
export type GraphNumber = number | string;

const textFormat = plainText();
const { parselets } = resolveGrammar([defaultGrammar()]);

/** Math written in plain text, as beads and what they mean. */
export function readText(text: string): {
  strand: Strand;
  parsed: StructsParseResult;
  /** Whether some of the text couldn't be read. */
  unread: boolean;
} {
  const { result: strand = [], issues } = textFormat.read(text);
  const parsed = parseStructs(strand, parselets, rowContext);
  const unread = issues.length > 0 || parsed.issues.length > 0;
  return { strand, parsed, unread };
}

/** A given number's value. `what` names it in the error if it has none. */
export function valueOf(given: GraphNumber, what: string): number {
  let value = NaN;
  if (typeof given === "number") value = given;
  // As code writes a very large or small number, which as math is 1 · e · 6.
  else if (/^\s*[-−+]?[\d.]+e[-+]?\d+\s*$/i.test(given)) {
    value = Number(given.replace("−", "-"));
  } else {
    const { parsed, unread } = readText(given);
    if (parsed.result && !unread) value = evaluateFloat(parsed.result);
  }
  if (typeof given === "string" && given.trim() === "") {
    throw new RangeError(`${what} needs a number.`);
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`${what} isn't a number: ${given}`);
  }
  return value;
}

/** What a tick step is a fraction of, to write its multiples exactly. */
export interface ExactStep {
  /** The step is `over / under` of a unit, in lowest terms. */
  readonly over: number;
  readonly under: number;
  readonly unit: "1" | "π";
}

/**
 * How to write a step's multiples exactly, for one written as a fraction or
 * with π in it. Any other's are written as decimals.
 */
export function exactStep(
  given: GraphNumber,
  value: number,
): ExactStep | undefined {
  if (typeof given !== "string") return undefined;
  const isPi = /pi|π/i.test(given);
  if (!isPi && !given.includes("/")) return undefined;
  const units = isPi ? value / Math.PI : value;
  for (let under = 1; under <= 64; under++) {
    const over = Math.round(units * under);
    if (over > 0 && Math.abs(units * under - over) < 1e-9 * over) {
      return { over, under, unit: isPi ? "π" : "1" };
    }
  }
  return undefined;
}
