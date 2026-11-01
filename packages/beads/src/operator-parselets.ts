import {
  defineInfixParselet,
  defineJuxtapositionParselet,
  defineLeafParselet,
  definePostfixParselet,
  definePrefixParselet,
  type InfixParselet,
} from "@math-libraries/parse";
import {
  apply,
  decimal,
  divide,
  factorial,
  integer,
  mixed,
  multiply,
  negate,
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
import type { Bead } from "./strand.js";
import {
  charOf,
  commaBindingPower,
  implicitProductBindingPower,
  isBareTuple,
  isChar,
  isDigit,
  productBindingPower,
  relationBindingPower,
  scriptBindingPower,
  sumBindingPower,
  unaryMinusBindingPower,
  type StructsParselet,
} from "./parselets.js";

/**
 * `!` after an operand is its factorial. It binds as tightly as a script, so
 * `2n!` is 2·(n!) and `-3!` is −(3!).
 */
export const factorialParselet: StructsParselet = definePostfixParselet({
  bindingPower: scriptBindingPower,
  parse(reader, left) {
    if (reader.consume(isChar("!")) === undefined) return undefined;
    return factorial(left);
  },
});

/** The relation each relation character is written for. */
const relationOperators: Record<string, RelationOperator> = {
  "=": "eq",
  "≠": "ne",
  "<": "lt",
  "≤": "le",
  ">": "gt",
  "≥": "ge",
};

/** The characters `-` and `−`, which subtract or negate. */
const minusChars = ["−", "-"];

/**
 * `−` or `-` where an operand starts is unary minus, which takes scripts but
 * not products: `-x` negates x, `-2²` negates 2², and `-2x` is the product of
 * −2 and x. A minus directly on a number written in digits gives a negative
 * number, as in `-2` and `3 − −2`; on anything else, such as `--2` or a
 * fraction bead, it's a negation. Right after an operand a minus is
 * subtraction, never the start of a factor, so this declines there.
 */
export const unaryMinusParselet: StructsParselet = definePrefixParselet({
  bindingPower: unaryMinusBindingPower,
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    if (reader.consume(isChar(...minusChars)) === undefined) return undefined;
    const next = reader.peek();
    const onDigits = next !== undefined && (isDigit(next) || isChar(".")(next));
    const operand = reader.parseRight();
    if (operand === undefined) return reader.decline("missingOperand");
    return (onDigits && negative(operand)) || negate(operand);
  },
});

/**
 * `±` where an operand starts is plus or minus that operand: `x=±3`, `±√2`.
 * Like unary minus, it takes scripts but not products, so `±2²` is ±(2²) and
 * `±2x` is the product of ±2 and x. Unlike minus, it never makes a number.
 * Right after an operand a `±` is the infix one, as in `2±3`, so this
 * declines there.
 */
export const unaryPlusMinusParselet: StructsParselet = definePrefixParselet({
  bindingPower: unaryMinusBindingPower,
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    if (reader.consume(isChar("±")) === undefined) return undefined;
    const operand = reader.parseRight();
    if (operand === undefined) return reader.decline("missingOperand");
    return plusMinus(operand);
  },
});

/**
 * The negative of a number written in digits with no brackets, or nothing
 * for anything else.
 */
function negative(node: Node): Node | undefined {
  if (node.kind !== "rational" || node.style?.grouped !== undefined) {
    return undefined;
  }
  switch (node.style?.notation) {
    case "integer":
      return integer(`-${node.numerator}`);
    case "decimal":
      return decimal(`-${node.style.digits}`);
    case "mixed": {
      const { whole, numerator, denominator } = node.style;
      return mixed(`-${whole}`, numerator, denominator);
    }
    default:
      return undefined;
  }
}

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
 * A comma list is a tuple with no brackets: `1, 2, 3` is one tuple of three
 * elements. With nothing after a comma, as in `1,`, it's a `missingOperand`.
 */
export const commaParselet = defineInfixOperatorParselet({
  chars: [","],
  bindingPower: commaBindingPower,
  build: (left, right) =>
    isBareTuple(left) ? tuple(...left.elements, right) : tuple(left, right),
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

/**
 * Makes a parselet for the `operators` written with nothing on their left,
 * as in `×3`: a `missingOperand`. Right after an operand an operator isn't
 * missing anything on its left, so it declines there. An operator that's
 * also a prefix, as minus and `±` are, is missing nothing when its prefix
 * parselet takes it: `-3` is a negative number and `±3` is plus or minus 3.
 */
export function defineMissingLeftOperandParselet(
  operators: readonly InfixOperatorParselet[],
): StructsParselet {
  const chars = operators.flatMap((operator) => operator.chars);
  return defineLeafParselet({
    parse(reader) {
      if (reader.juxtaposed) return undefined;
      if (reader.consume(isChar(...chars)) === undefined) return undefined;
      return reader.decline("missingOperand");
    },
  });
}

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

/** The built-in infix operators, written with nothing on their left. */
export const missingLeftOperandParselet = defineMissingLeftOperandParselet(
  infixOperatorParselets,
);

/**
 * Operands side by side are a product with implicit style: `2x`, `xy`, and
 * `x2` too. Like other products, `2xy` is one product of three factors. It
 * binds tighter than a written product, so `6÷2x` is 6÷(2x) and `2×3x` is
 * 2×(3x).
 */
export const implicitProductParselet: StructsParselet =
  defineJuxtapositionParselet({
    bindingPower: implicitProductBindingPower,
    combine: (left, right, context) =>
      joinOperation(left, right, multiply.implicit, context),
  });
