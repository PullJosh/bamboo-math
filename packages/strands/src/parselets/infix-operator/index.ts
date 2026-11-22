import { defineInfixParselet, type InfixParselet } from "@math-libraries/parse";
import {
  apply,
  divide,
  multiply,
  operatorDefinition,
  plusMinus,
  subtract,
  tuple,
  type ApplyStyle,
  type Context,
  type Node,
  type Relation,
  type RelationOperator,
} from "@math-libraries/structs";
import type { Bead } from "../../strand.js";
import {
  charOf,
  commaBindingPower,
  isBareTuple,
  isChar,
  minusChars,
  productBindingPower,
  relationBindingPower,
  sumBindingPower,
} from "../shared.js";

/** The relation each relation character is written for. */
const relationOperators: Record<string, RelationOperator> = {
  "=": "eq",
  "≠": "ne",
  "<": "lt",
  "≤": "le",
  ">": "gt",
  "≥": "ge",
};

/** An infix parselet made with `defineInfixOperatorParselet`. */
export interface InfixOperatorParselet extends InfixParselet<
  Bead,
  Node,
  Context
> {
  /** The characters the operator is written with. */
  readonly chars: readonly string[];
}

export interface InfixOperatorOptions {
  /** The characters the operator is written with, any one of them. */
  chars: readonly string[];
  /** How tightly it holds its operands: higher binds tighter. */
  bindingPower: number;
  /**
   * Builds the result from the operands and the character the operator was
   * written with, or returns nothing to decline.
   */
  build(left: Node, right: Node, written: string): Node | undefined;
}

/**
 * Makes an infix parselet for an operator written as one char bead, such as
 * `+`, that groups to the left. An operation that's associative (in the
 * structs `Context`) takes more operands written the same way, as
 * `joinOperation` says: `1+2+3` is one sum of three terms. With nothing on
 * its right, as in `2+`, it's a `missingOperand`.
 */
export function defineInfixOperatorParselet(
  options: InfixOperatorOptions,
): InfixOperatorParselet {
  const { chars, build } = options;
  const parselet = defineInfixParselet<Bead, Node, Context>({
    bindingPower: options.bindingPower,
    associativity: "left",
    parse(reader, left) {
      const written = reader.consume(isChar(...chars));
      if (written === undefined) return undefined;
      const right = reader.parseRight();
      if (right === undefined) return reader.decline("missingOperand");
      return joinOperation(
        left,
        right,
        (first, second) => build(first, second, charOf(written)!),
        reader.context,
      );
    },
  });
  return { ...parselet, chars };
}

/**
 * The operation `build` makes of `left` and `right`, or nothing if it makes
 * none. If it's an operation that's associative (in the structs `Context`),
 * with the same operator and style as `left`, `left` takes `right` as one
 * more operand instead: `1+2+3` is one sum of three terms, and `2xy` one
 * product of three factors.
 */
export function joinOperation(
  left: Node,
  right: Node,
  build: (left: Node, right: Node) => Node | undefined,
  context: Context,
): Node | undefined {
  const built = build(left, right);
  if (
    built?.kind === "apply" &&
    left.kind === "apply" &&
    left.operator === built.operator &&
    sameStyle(left.style, built.style) &&
    operatorDefinition(built.operator, context)?.associative
  ) {
    return apply(built.operator, [...left.args, right], built.style);
  }
  return built;
}

function sameStyle(a: ApplyStyle | undefined, b: ApplyStyle | undefined) {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

/** `+` is addition. */
export const plusParselet = defineInfixOperatorParselet({
  chars: ["+"],
  bindingPower: sumBindingPower,
  build: (left, right) => apply("add", [left, right]),
});

/** `±` is plus or minus, at the level of sums: `a±2b` is a ± 2b. */
export const plusMinusParselet = defineInfixOperatorParselet({
  chars: ["±"],
  bindingPower: sumBindingPower,
  build: (left, right) => plusMinus(left, right),
});

/** `−` and `-` are subtraction. */
export const minusParselet = defineInfixOperatorParselet({
  chars: minusChars,
  bindingPower: sumBindingPower,
  build: (left, right) => subtract(left, right),
});

/** `×` and `*` are multiplication with times style. */
export const timesParselet = defineInfixOperatorParselet({
  chars: ["×", "*"],
  bindingPower: productBindingPower,
  build: (left, right) => multiply.times(left, right),
});

/** `·` and `⋅` are multiplication with dot style. */
export const dotParselet = defineInfixOperatorParselet({
  chars: ["·", "⋅"],
  bindingPower: productBindingPower,
  build: (left, right) => multiply.dot(left, right),
});

/** `÷` is division with obelus style. */
export const obelusParselet = defineInfixOperatorParselet({
  chars: ["÷"],
  bindingPower: productBindingPower,
  build: (left, right) => divide.obelus(left, right),
});

/**
 * A comma list is a bare tuple, one with `brackets: "none"`: `1, 2, 3` is one
 * tuple of three elements. With nothing after a comma, as in `1,`, it's a
 * `missingOperand`.
 */
export const commaParselet = defineInfixOperatorParselet({
  chars: [","],
  bindingPower: commaBindingPower,
  build: (left, right) =>
    isBareTuple(left)
      ? tuple.bare(...left.elements, right)
      : tuple.bare(left, right),
});

/**
 * Any run of `=`, `≠`, `<`, `≤`, `>` and `≥` is one relation chain, even one
 * that changes direction: `1 < x ≤ 3` and `1 < x > 0` are both one chain.
 * With nothing after a relation, as in `x =`, it's a `missingOperand`.
 */
export const relationParselet = defineInfixOperatorParselet({
  chars: Object.keys(relationOperators),
  bindingPower: relationBindingPower,
  build(left, right, written) {
    const operator = relationOperators[written]!;
    const chained = left.kind === "relation" && left.style === undefined;
    const relation: Relation = {
      kind: "relation",
      operators: chained ? [...left.operators, operator] : [operator],
      operands: chained ? [...left.operands, right] : [left, right],
    };
    return relation;
  },
});

/** The built-in infix operators, in the order they're tried. */
export const infixOperatorParselets = [
  plusParselet,
  minusParselet,
  plusMinusParselet,
  timesParselet,
  dotParselet,
  obelusParselet,
  relationParselet,
  commaParselet,
];
