import {
  defineInfixParselet,
  defineLeafParselet,
  definePostfixParselet,
  type Parselet,
  type Reader,
} from "@math-libraries/parse";
import {
  apply,
  decimal,
  divide,
  fraction,
  integer,
  multiply,
  operatorDefinition,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  type Apply,
  type ApplyStyle,
  type Context,
  type Node,
} from "@math-libraries/structs";
import type { BeadOf, BeadType } from "./bead-type.js";
import { fraction as fractionBead, radical, subsup } from "./bead-types.js";
import type { SlotAddressOf } from "./layout.js";
import { slotStrand, type PathStep } from "./position.js";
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
/** Scripts: a superscript or subscript on what comes before it. */
export const scriptBindingPower = 60;

/** The character a char bead holds, or nothing for any other bead. */
export function charOf(bead: Bead): string | undefined {
  return bead.type === "char" ? (bead.properties.value as string) : undefined;
}

/** A test for `consume` that passes char beads holding one of `values`. */
export function isChar(...values: string[]): (bead: Bead) => boolean {
  return (bead) => values.includes(charOf(bead) as string);
}

/** A bead taken by `consumeBead`, with a way to parse its slots. */
export interface ConsumedBead<T extends BeadType> {
  bead: BeadOf<T>;
  /**
   * Parses the strand in one of the bead's slots as a whole, and returns the
   * result, or nothing if the slot is absent or doesn't parse. Source ranges
   * in it point into the slot's strand.
   */
  parseSlot(address: SlotAddressOf<T["layout"]>): Node | undefined;
}

/**
 * Takes the next bead if it's of `type`, and returns it with a way to parse
 * its slots. Returns nothing, and takes nothing, otherwise.
 */
export function consumeBead<T extends BeadType>(
  reader: Reader<Bead, Node, Context>,
  type: T,
): ConsumedBead<T> | undefined {
  const index = reader.gap;
  const taken = reader.consume((bead) => bead.type === type.name);
  if (taken === undefined) return undefined;
  return {
    bead: taken as BeadOf<T>,
    parseSlot(address) {
      const strand = slotStrand(taken, address);
      if (!strand) return undefined;
      const step: PathStep = { bead: index, ...address };
      return reader.parseChild(strand, step);
    },
  };
}

const isDigit = (bead: Bead) => /^[0-9]$/.test(charOf(bead) ?? "");
const isLetter = (bead: Bead) => /^\p{L}$/u.test(charOf(bead) ?? "");
const isDigitOrPoint = (bead: Bead) => isDigit(bead) || charOf(bead) === ".";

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
 * Digits with one decimal point before, between or after them, such as `.5`,
 * `3.14` or `30.`, are a decimal, with its digits kept as written. Digits with
 * no point are left to `integerParselet`.
 */
export const decimalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    let digits = "";
    let bead;
    while ((bead = reader.consume(isDigitOrPoint)) !== undefined) {
      digits += charOf(bead);
    }
    const points = digits.split(".").length - 1;
    // TODO(#155): decline with an `unexpected` issue at a second point.
    if (points !== 1 || digits === ".") return undefined;
    return decimal(digits);
  },
});

/**
 * A fraction bead of two integers is a rational with fraction style, such as
 * ½. Any other fraction bead, such as x over 2, is a division with fraction
 * style.
 */
export const fractionParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, fractionBead);
    if (consumed === undefined) return undefined;
    const numerator = consumed.parseSlot({ slot: "numerator" });
    const denominator = consumed.parseSlot({ slot: "denominator" });
    if (numerator === undefined || denominator === undefined) return undefined;
    if (
      isPlainInteger(numerator) &&
      isPlainInteger(denominator) &&
      denominator.numerator !== "0"
    ) {
      return fraction(numerator.numerator, denominator.numerator);
    }
    return divide.fraction(numerator, denominator);
  },
});

/**
 * A radical bead with no index is a square root, and with an index a root of
 * that index.
 */
export const radicalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, radical);
    if (consumed === undefined) return undefined;
    const radicand = consumed.parseSlot({ slot: "radicand" });
    if (radicand === undefined) return undefined;
    if (consumed.bead.slots.index === null) return sqrt(radicand);
    const index = consumed.parseSlot({ slot: "index" });
    return index && root(radicand, index);
  },
});

/**
 * A script bead after a symbol: a subscript becomes the symbol's subscript and
 * a superscript a power, and both together a power of the subscripted symbol.
 * A superscript after anything else is a power too.
 */
export const scriptParselet: StructsParselet = definePostfixParselet({
  bindingPower: scriptBindingPower,
  parse(reader, left) {
    const consumed = consumeBead(reader, subsup);
    if (consumed === undefined) return undefined;
    const { sub, sup } = consumed.bead.slots;
    let base = left;
    if (sub !== null) {
      // TODO(#155): decline with an `unsupported` issue after anything but a
      // symbol with no subscript.
      if (
        left.kind !== "symbol" ||
        left.subscript !== undefined ||
        left.style?.grouped !== undefined
      ) {
        return undefined;
      }
      const subscript = consumed.parseSlot({ slot: "sub" });
      if (subscript === undefined) return undefined;
      base = symbol(left.name, subscript);
    }
    if (sup === null) return sub === null ? undefined : base;
    const exponent = consumed.parseSlot({ slot: "sup" });
    return exponent && power(base, exponent);
  },
});

/** Whether a node is an integer written as one, with no brackets. */
function isPlainInteger(node: Node): node is Node & { kind: "rational" } {
  return (
    node.kind === "rational" &&
    node.style?.notation === "integer" &&
    node.style.grouped === undefined
  );
}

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
  decimalParselet,
  integerParselet,
  fractionParselet,
  radicalParselet,
  letterParselet,
  plusParselet,
  minusParselet,
  timesParselet,
  dotParselet,
  obelusParselet,
  scriptParselet,
];
