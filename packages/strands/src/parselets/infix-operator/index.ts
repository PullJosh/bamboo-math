import { defineInfixParselet, type InfixParselet } from "@math-libraries/parse";
import {
  add,
  apply,
  chain,
  divide,
  multiply,
  operatorDefinition,
  negate,
  plusMinus,
  tuple,
  withStyle,
  type ApplyStyle,
  type Context,
  type Node,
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

/**
 * Makes an infix parselet for a sign written between terms, `+` or `−`. The
 * term after it is `term(right)`, and a sum on its left that isn't grouped
 * takes it as one more term, so `a + b − c` is one sum of three terms
 * (structs ADR 0001). A term built from `right` gets its own range, through
 * `right` from the sign if `signInTerm`, as `−c` in `a − c` does, so
 * `nodeAround` can answer with it, or else from after the sign.
 */
function defineSumParselet(
  chars: readonly string[],
  signInTerm: boolean,
  term: (right: Node) => Node,
): InfixOperatorParselet {
  const parselet = defineInfixParselet<Bead, Node, Context>({
    bindingPower: sumBindingPower,
    associativity: "left",
    parse(reader, left) {
      const sign = reader.gap;
      if (reader.consume(isChar(...chars)) === undefined) return undefined;
      const start = signInTerm ? sign : reader.gap;
      const right = reader.parseRight();
      if (right === undefined) return reader.decline("missingOperand");
      const built = term(right);
      if (built !== right) reader.giveRange(built, { start });
      return add(left, built);
    },
  });
  return { ...parselet, chars };
}

/**
 * `+` is addition. A negation right after it, as in `a + −b`, is written
 * after a plus, which its `afterPlus` style records.
 */
export const plusParselet = defineSumParselet(["+"], false, (right) =>
  right.kind === "apply" &&
  right.operator === "negate" &&
  right.style?.grouped === undefined
    ? withStyle(right, { ...right.style, afterPlus: true })
    : right,
);

/**
 * `±` is plus or minus, at the level of sums: `a±2b` is a ± 2b, the sum
 * `a + (±2b)`, the same shape as subtraction (structs ADR 0001). The `±2b`
 * term has its own range, from the sign.
 */
export const plusMinusParselet = defineSumParselet(["±"], true, (right) =>
  plusMinus(right),
);

/**
 * `−` and `-` are subtraction: the sum with a negated term, so `a − b` is
 * `a + (−b)`. A minus on a number that isn't negative folds into it, so
 * `a − 2` adds the rational −2, but `3 − −2` keeps both signs.
 */
export const minusParselet = defineSumParselet(minusChars, true, (right) =>
  negate(right),
);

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
    if (left.kind !== "relation" || left.style !== undefined) {
      return chain(left, operator, right);
    }
    const [first, ...rest] = left.operands;
    const links = left.operators.flatMap((op, i) => [op, rest[i]!]);
    return chain(first!, ...links, operator, right);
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
