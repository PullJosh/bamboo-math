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

/**
 * A `sum`, `integral`, `limit` or `piecewise` bead is `unsupported` until
 * structs has kinds for them.
 */
export const unsupportedBeadParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const unsupported = ["sum", "integral", "limit", "piecewise"];
    if (reader.consume((b) => unsupported.includes(b.type)) === undefined) {
      return undefined;
    }
    return reader.decline("unsupported");
  },
});

/** A letter is a symbol named by it. */
export const letterParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const letter = reader.consume(isLetter);
    return letter && symbol(charOf(letter)!);
  },
});

// The characters each built-in infix operator is written with.
const plusChars = ["+"];
const minusChars = ["−", "-"];
const timesChars = ["×", "*"];
const dotChars = ["·", "⋅"];
const obelusChars = ["÷"];

/**
 * An operator with nothing on its left, as in `×3`, is a `missingOperand`.
 * Minus isn't one of them: `-3` is a negative number (#157).
 */
export const missingLeftOperandParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const operator = isChar(
      ...plusChars,
      ...timesChars,
      ...dotChars,
      ...obelusChars,
    );
    if (reader.consume(operator) === undefined) return undefined;
    return reader.decline("missingOperand");
  },
});

/**
 * An infix operator written as one of `chars`, building its result with
 * `build`. With nothing on its right, as in `2+`, it's a `missingOperand`.
 * An operation that's associative (in the structs `Context`) takes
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
      if (right === undefined) return reader.decline("missingOperand");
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
export const plusParselet = infixOperator(plusChars, sumBindingPower, (a, b) =>
  apply("add", [a, b]),
);
/** `−` and `-` are subtraction. */
export const minusParselet = infixOperator(
  minusChars,
  sumBindingPower,
  subtract,
);
/** `×` and `*` are multiplication with times style. */
export const timesParselet = infixOperator(
  timesChars,
  productBindingPower,
  multiply.times,
);
/** `·` and `⋅` are multiplication with dot style. */
export const dotParselet = infixOperator(
  dotChars,
  productBindingPower,
  multiply.dot,
);
/** `÷` is division with obelus style. */
export const obelusParselet = infixOperator(
  obelusChars,
  productBindingPower,
  divide.obelus,
);

/** The built-in parselets, in the order they're tried. */
export const defaultParselets: readonly StructsParselet[] = [
  integerParselet,
  letterParselet,
  unsupportedBeadParselet,
  missingLeftOperandParselet,
  plusParselet,
  minusParselet,
  timesParselet,
  dotParselet,
  obelusParselet,
];
