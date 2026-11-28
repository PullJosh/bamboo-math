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

/**
 * AI-GENERATED DESCRIPTION: An infix parselet for an operator written as
 * one char, as {@link defineInfixOperatorParselet} makes. It lists its chars
 * so that {@link defineMissingLeftOperandParselet} can look for them.
 */
export interface InfixOperatorParselet extends InfixParselet<
  Bead,
  Node,
  Context
> {
  /** AI-GENERATED DESCRIPTION: The chars the operator can be written with. */
  readonly chars: readonly string[];
}

/** AI-GENERATED DESCRIPTION: Options for {@link defineInfixOperatorParselet}. */
export interface InfixOperatorOptions {
  /**
   * AI-GENERATED DESCRIPTION: The chars the operator can be written with,
   * such as `["×", "*"]`. Each must be a single character.
   */
  chars: readonly string[];
  /**
   * AI-GENERATED DESCRIPTION: How tightly the operator holds its operands;
   * higher binds tighter. Use one of the built-in levels, such as
   * {@link sumBindingPower}, or a number between two of them.
   */
  bindingPower: number;
  /**
   * AI-GENERATED DESCRIPTION: Builds the node for `left` and `right` joined
   * by the operator. `written` is the char it was written with. Return
   * `undefined` to leave the char for another parselet.
   */
  build(left: Node, right: Node, written: string): Node | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a parselet for an infix operator written
 * as one char, such as `×`, that groups to the left. When the operation is
 * associative in the structs `Context`, a chain of them is one operation, so
 * `2×3×4` is one product of three factors (see {@link joinOperation}). An
 * operator with nothing on its right, as in `2×`, is reported as a
 * `missingOperand`.
 *
 * @example
 * ```ts
 * import { apply } from "@math-libraries/structs";
 * import {
 *   defineInfixOperatorParselet,
 *   productBindingPower,
 * } from "@math-libraries/strands";
 *
 * const crossProductParselet = defineInfixOperatorParselet({
 *   chars: ["⨯"],
 *   bindingPower: productBindingPower,
 *   build: (left, right) => apply("cross", [left, right]),
 * });
 * ```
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
 * AI-GENERATED DESCRIPTION: Calls `build(left, right)` and flattens the
 * result into `left` when they're the same operation. When the result
 * applies the same operator with the same style as `left`, and the operator
 * is associative in `context`, `right` is added to `left`'s arguments
 * instead. That's how `1+2+3` becomes one sum of three terms and `2xy` one
 * product of three factors. Returns whatever `build` returns otherwise.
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
 * AI-GENERATED DESCRIPTION: Reads `+` between two operands as addition.
 * `a+b+c` is one sum of three terms. A negation right after the plus, as in
 * `a + −b`, is marked with the `afterPlus` style so that it's written back
 * the same way.
 */
export const plusParselet = defineSumParselet(["+"], false, (right) =>
  right.kind === "apply" &&
  right.operator === "negate" &&
  right.style?.grouped === undefined
    ? withStyle(right, { ...right.style, afterPlus: true })
    : right,
);

// The same shape as subtraction: structs ADR 0001.
/**
 * AI-GENERATED DESCRIPTION: Reads `±` between two operands as plus or
 * minus, at the level of sums. `a±2b` is the sum of `a` and `±2b`. The `±2b`
 * term's range starts at the sign.
 */
export const plusMinusParselet = defineSumParselet(["±"], true, (right) =>
  plusMinus(right),
);

/**
 * AI-GENERATED DESCRIPTION: Reads `−` or `-` between two operands as
 * subtraction, which is a sum with a negated term: `a − b` is `a + (−b)`.
 * A minus before a number that isn't negative becomes part of the number,
 * so `a − 2` adds the rational −2, while `3 − −2` keeps both signs. The
 * negated term's range starts at the sign.
 */
export const minusParselet = defineSumParselet(minusChars, true, (right) =>
  negate(right),
);

/** AI-GENERATED DESCRIPTION: Reads `×` or `*` as multiplication, written with a times sign. */
export const timesParselet = defineInfixOperatorParselet({
  chars: ["×", "*"],
  bindingPower: productBindingPower,
  build: (left, right) => multiply.times(left, right),
});

/** AI-GENERATED DESCRIPTION: Reads `·` or `⋅` as multiplication, written with a dot. */
export const dotParselet = defineInfixOperatorParselet({
  chars: ["·", "⋅"],
  bindingPower: productBindingPower,
  build: (left, right) => multiply.dot(left, right),
});

/** AI-GENERATED DESCRIPTION: Reads `÷` as division, written with an obelus. */
export const obelusParselet = defineInfixOperatorParselet({
  chars: ["÷"],
  bindingPower: productBindingPower,
  build: (left, right) => divide.obelus(left, right),
});

/**
 * AI-GENERATED DESCRIPTION: Reads a comma list as a tuple without brackets,
 * so `1, 2, 3` is one tuple of three elements. Brackets around the list are
 * read by the bracket parselet, which turns it into a point, an interval or
 * a set. A comma with nothing after it, as in `1,`, is reported as a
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
 * AI-GENERATED DESCRIPTION: Reads `=`, `≠`, `<`, `≤`, `>` and `≥` as
 * relations. A run of them is one chained relation, even one that changes
 * direction, so `1 < x ≤ 3` and `1 < x > 0` are each one relation. A
 * relation with nothing after it, as in `x =`, is reported as a
 * `missingOperand`.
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
