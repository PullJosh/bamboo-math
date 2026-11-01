import {
  defineInfixParselet,
  defineLeafParselet,
  type Parselet,
} from "@math-libraries/parse";
import {
  apply,
  divide,
  integer,
  multiply,
  operatorDefinition,
  subtract,
  symbol,
  type Apply,
  type ApplyStyle,
  type Context,
  type Node,
} from "@math-libraries/structs";
import type { Bead } from "./strand.js";

/**
 * A parselet that reads beads and builds structs, given the structs `Context`
 * that says what symbols mean.
 */
export type StructsParselet = Parselet<Bead, Node, Context>;

// Binding powers of the built-in levels, from loosest to tightest. Leave room
// between them so a parselet author can place a level in between.

/** Sums: `+` and `−`. */
export const sumBindingPower = 30;
/** Products: `×`, `·` and `÷`. */
export const productBindingPower = 40;

/** The character a char bead holds, or nothing for any other bead. */
export function charOf(bead: Bead): string | undefined {
  return bead.type === "char" ? (bead.properties.value as string) : undefined;
}

/** A test for `consume` that passes char beads holding one of `values`. */
export function isChar(...values: string[]): (bead: Bead) => boolean {
  return (bead) => values.includes(charOf(bead) as string);
}

const isDigit = (bead: Bead) => /^[0-9]$/.test(charOf(bead) ?? "");
const isLetter = (bead: Bead) => /^\p{L}$/u.test(charOf(bead) ?? "");

/** A run of digits is an integer. */
export const integerParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    let digits = "";
    let digit;
    while ((digit = reader.consume(isDigit)) !== undefined) {
      digits += charOf(digit);
    }
    return digits === "" ? undefined : integer(digits);
  },
});

/** A letter is a symbol named by it. */
export const letterParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const letter = reader.consume(isLetter);
    return letter && symbol(charOf(letter)!);
  },
});

/**
 * An infix operator written as one of `chars`, building its result with
 * `build`. An operation that's associative (in the structs `Context`) takes
 * more operands written the same way: `1+2+3` is one sum of three terms.
 */
function infixOperator(
  chars: string[],
  bindingPower: number,
  build: (left: Node, right: Node) => Apply,
): StructsParselet {
  return defineInfixParselet({
    bindingPower,
    associativity: "left",
    parse(reader, left) {
      if (reader.consume(isChar(...chars)) === undefined) return undefined;
      const right = reader.parseRight();
      if (right === undefined) return undefined;
      const built = build(left, right);
      if (
        left.kind === "apply" &&
        left.operator === built.operator &&
        sameStyle(left.style, built.style) &&
        operatorDefinition(built.operator, reader.context)?.associative
      ) {
        return apply(built.operator, [...left.args, right], built.style);
      }
      return built;
    },
  });
}

function sameStyle(a: ApplyStyle | undefined, b: ApplyStyle | undefined) {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

/** `+` is addition. */
export const plusParselet = infixOperator(["+"], sumBindingPower, (a, b) =>
  apply("add", [a, b]),
);
/** `−` and `-` are subtraction. */
export const minusParselet = infixOperator(
  ["−", "-"],
  sumBindingPower,
  subtract,
);
/** `×` and `*` are multiplication with times style. */
export const timesParselet = infixOperator(
  ["×", "*"],
  productBindingPower,
  multiply.times,
);
/** `·` and `⋅` are multiplication with dot style. */
export const dotParselet = infixOperator(
  ["·", "⋅"],
  productBindingPower,
  multiply.dot,
);
/** `÷` is division with obelus style. */
export const obelusParselet = infixOperator(
  ["÷"],
  productBindingPower,
  divide.obelus,
);

/** The built-in parselets, in the order they're tried. */
export const defaultParselets: readonly StructsParselet[] = [
  integerParselet,
  letterParselet,
  plusParselet,
  minusParselet,
  timesParselet,
  dotParselet,
  obelusParselet,
];
