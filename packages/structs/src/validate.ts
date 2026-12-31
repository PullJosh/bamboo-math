import { operatorDefinition, type Context } from "./context.js";
import { functionArity, isKnownFunction } from "./known-constants.js";
import type { Node, NodeKind, NodeOf, Rational } from "./node.js";
import { foldsMinus, isUngroupedSum } from "./canonical.js";
import {
  gcd,
  placesNeeded,
  rationalParts,
  writtenDecimal,
} from "./rational.js";
import { children, type PathStep } from "./traverse.js";

// Builders never throw on math (structs ADR 0003), so they can build nodes
// with problems, which `validate` reports.

/**
 * A `Problem` describes one mistake in some math, such as a matrix whose rows
 * have different lengths. You get a list of them from {@link validate}.
 */
export interface Problem {
  /**
   * What sort of mistake it is, such as `"raggedMatrix"`. {@link ProblemKind}
   * explains each one.
   */
  readonly kind: ProblemKind;
  /**
   * Where the mistake is: the steps from the math you checked to the part with
   * the mistake, such as `["args", 1]`. Pass it to {@link nodeAt} to get that
   * part.
   */
  readonly path: readonly PathStep[];
  /**
   * A description for developers, in English. Its wording may change, so check
   * `kind` in code instead.
   */
  readonly message: string;
}

/**
 * A `ProblemKind` names a sort of mistake that {@link validate} can find in
 * some math. It's the `kind` of a {@link Problem}.
 *
 * Some are about math that doesn't make sense:
 *
 * - `"arity"`: an operation or built-in function has too few or too many
 *   arguments.
 * - `"unknownOperator"`: an operation isn't built in, and the context you
 *   passed doesn't define it.
 * - `"raggedMatrix"`: the rows of a matrix have different lengths.
 * - `"crossedInterval"`: the lower end of an interval is above its upper end.
 * - `"relationChain"`: an equation or inequality has no sign, or is missing
 *   something on one side of a sign.
 * - `"derivativeVariables"`: a derivative has no variable.
 * - `"derivativeOrder"`: a function is differentiated a number of times that
 *   isn't a positive integer.
 * - `"piecewiseCases"`: a piecewise value has no cases.
 *
 * Others are about math that isn't stored the way Bamboo expects. You only see
 * these for math you've put together or changed by hand, or made with
 * {@link apply}:
 *
 * - `"negatedLiteral"`: a minus sign is in front of a number that should just
 *   be negative. {@link canonicalShape} fixes it.
 * - `"nestedSum"`: a sum is directly inside another, without brackets. Fix the
 *   outer one with {@link canonicalShape}.
 * - `"unreducedRational"`: an exact number isn't in lowest terms, has a
 *   denominator that isn't positive, or has parts that aren't integers.
 *
 * The rest are about `style`, which records how math was written:
 *
 * - `"misplacedStyle"`: a style is somewhere it means nothing, such as
 *   `emptySymbol` on a set that isn't empty.
 * - `"tooFewPlaces"`: a number is written with fewer decimal places than it
 *   needs, such as 0.25 with 1.
 * - `"nonTerminating"`: a number is written as a decimal, a percentage or in
 *   scientific notation, but its digits would never end, as for ⅓.
 */
export type ProblemKind =
  /**
   * An operator or known function with too few or
   * too many arguments.
   */
  | "arity"
  /**
   * An operator id that neither the built-ins nor
   * the context define.
   */
  | "unknownOperator"
  /**
   * A style field where it isn't valid, such as
   * `afterPlus` on a negation that isn't a later term of a sum.
   */
  | "misplacedStyle"
  /**
   * A `places` smaller than the value needs, such
   * as 1 place for 0.25.
   */
  | "tooFewPlaces"
  /**
   * A decimal, percent or scientific notation for
   * a value whose decimal never ends, such as ⅓.
   */
  | "nonTerminating"
  /**
   * A negation of a rational that isn't negative,
   * which should be the negative rational itself.
   */
  | "negatedLiteral"
  /**
   * An ungrouped sum as a term of a sum, which
   * should have been spread into it.
   */
  | "nestedSum"
  /**
   * A rational whose parts aren't integers in
   * lowest terms over a positive denominator.
   */
  | "unreducedRational"
  /** A matrix whose rows have different lengths. */
  | "raggedMatrix"
  /**
   * An interval whose lower end is above its
   * upper end.
   */
  | "crossedInterval"
  /**
   * A relation with no operator, or without
   * exactly one more operand than operators.
   */
  | "relationChain"
  /** A derivative with no variables. */
  | "derivativeVariables"
  /**
   * A function derivative whose order isn't a
   * positive integer.
   */
  | "derivativeOrder"
  /** A piecewise value with no cases. */
  | "piecewiseCases";

/**
 * Where in a tree a validation rule is looking.
 * Only `validate`'s own rules receive one.
 */
export interface RuleSite {
  /** The path from the root to the node. */
  readonly path: readonly PathStep[];
  /**
   * The node holding this one, or `undefined` at
   * the root.
   */
  readonly parent: Node | undefined;
  /** The context passed to `validate`. */
  readonly context: Context;
}

/**
 * One check on nodes of one kind. It returns the kind and message of each
 * problem it finds at the node; `validate` adds the path.
 */
type Rule<K extends NodeKind> = (
  node: NodeOf<K>,
  site: RuleSite,
) => Iterable<Omit<Problem, "path">>;

type Rules = { readonly [K in NodeKind]?: readonly Rule<K>[] };

/**
 * Checks some math for mistakes, such as a matrix with uneven rows or a `sin`
 * with two arguments. It gives you a list of what's wrong, which is empty if
 * nothing is.
 *
 * The functions that build math don't complain about these mistakes. They make
 * what you ask for, and this is how you find out. Call it in tests or during
 * development to check math that your own code builds. You can also use it on
 * math that a person typed, since Bamboo's parser accepts `sin(x, y)` and the
 * backwards interval `[5, 1]`.
 *
 * It only looks at how the math is put together. It doesn't tell you whether an
 * equation is true, or notice a division by zero.
 *
 * @param root - The math to check, including everything inside it.
 * @param context - Where to find operations you've defined yourself. Without
 * it, they're reported as unknown.
 *
 * @returns The mistakes, with the ones in outer math before those inside it. It
 * never throws.
 *
 * @example
 * ```ts
 * import { matrix, validate } from "@bamboo-math/structs";
 *
 * validate(matrix([[1, 2], [3]]));
 * // → [{ kind: "raggedMatrix", path: [], message: "…" }]
 * ```
 */
export function validate(root: Node, context: Context = {}): Problem[] {
  const found: Problem[] = [];
  const walk = (node: Node, path: PathStep[], parent: Node | undefined) => {
    const site = { path, parent, context };
    const forKind = (rules[node.kind] ?? []) as readonly Rule<NodeKind>[];
    for (const rule of forKind) {
      for (const problem of rule(node as never, site)) {
        found.push({ ...problem, path });
      }
    }
    for (const [child, steps] of children(node)) {
      walk(child, [...path, ...steps], node);
    }
  };
  walk(root, [], undefined);
  return found;
}

// Rules, by the kind of node they check. To add one, add it to the list for
// its kind, and its problem kind to `ProblemKind`.

const rules: Rules = {
  apply: [
    function* operatorArity(node, { context }) {
      const definition = operatorDefinition(node.operator, context);
      if (definition === undefined) {
        yield {
          kind: "unknownOperator",
          message: `No operator "${node.operator}" is defined`,
        };
        return;
      }
      const { min, max } = definition.arity;
      const count = node.args.length;
      if (count < min || (max !== undefined && count > max)) {
        const expected =
          max === min
            ? `${min}`
            : max === undefined
              ? `${min}+`
              : `${min}–${max}`;
        yield {
          kind: "arity",
          message: `${node.operator} takes ${expected} arguments, not ${count}`,
        };
      }
    },
    function* negatesNoLiteral(node) {
      if (node.operator !== "negate") return;
      const operand = node.args[0];
      if (operand && foldsMinus(operand)) {
        yield {
          kind: "negatedLiteral",
          message: `The negation of ${operand.numerator}/${operand.denominator} is a negative number, not a negation`,
        };
      }
    },
    function* flattenedSum(node, { parent }) {
      if (!isUngroupedSum(node)) return;
      if (parent?.kind === "apply" && parent.operator === "add") {
        yield {
          kind: "nestedSum",
          message:
            "A sum that isn't grouped is spread into the sum it's a term of",
        };
      }
    },
    function* afterPlusOnALaterTerm(node, { path, parent }) {
      if (node.operator !== "negate" || !node.style?.afterPlus) return;
      const isSum = parent?.kind === "apply" && parent.operator === "add";
      const index = path.at(-1);
      if (!isSum || index === 0) {
        yield {
          kind: "misplacedStyle",
          message: "afterPlus is only valid on a term of a sum after the first",
        };
      }
    },
    function* onFunctionOnACall(node) {
      if (node.operator !== "power" || !node.style) return;
      if (!("onFunction" in node.style) || !node.style.onFunction) return;
      if (node.args[0]?.kind !== "call") {
        yield {
          kind: "misplacedStyle",
          message: "onFunction is only valid on a power whose base is a call",
        };
      }
    },
  ],
  call: [
    function* knownFunctionArity(node) {
      const fn = node.function;
      if (fn.kind !== "constant" || !isKnownFunction(fn.name)) return;
      const { min, max } = functionArity(fn.name);
      const count = node.args.length;
      if (count < min || count > max) {
        const expected = min === max ? `${min}` : `${min}–${max}`;
        yield {
          kind: "arity",
          message: `${fn.name} takes ${expected} arguments, not ${count}`,
        };
      }
    },
  ],
  rational: [
    function* lowestTermsAndPlaces(node) {
      const { numerator, denominator } = node;
      if (!isRationalWellFormed(node)) {
        yield {
          kind: "unreducedRational",
          message: `${numerator}/${denominator} must be integers in lowest terms over a positive denominator`,
        };
        return;
      }
      yield* rationalPlaces(node);
    },
  ],
  finiteSet: [
    function* emptySymbolOnEmpty(node) {
      if (node.style?.emptySymbol && node.elements.length > 0) {
        yield {
          kind: "misplacedStyle",
          message: "emptySymbol is only valid on an empty set",
        };
      }
    },
  ],
  matrix: [
    function* rectangular(node) {
      const width = node.rows[0]?.length;
      if (node.rows.some((row) => row.length !== width)) {
        yield {
          kind: "raggedMatrix",
          message: "Every row of a matrix must have the same length",
        };
      }
    },
  ],
  interval: [
    function* endsInOrder(node) {
      const lower = endValue(node.lower);
      const upper = endValue(node.upper);
      if (
        lower !== undefined &&
        upper !== undefined &&
        compare(lower, upper) > 0
      ) {
        yield {
          kind: "crossedInterval",
          message: "An interval's lower end must not be above its upper end",
        };
      }
    },
  ],
  relation: [
    function* chainLengths(node) {
      const { operators, operands } = node;
      if (operators.length === 0 || operands.length !== operators.length + 1) {
        yield {
          kind: "relationChain",
          message: `A relation has one more operand than operators, and at least one operator, not ${operands.length} and ${operators.length}`,
        };
      }
    },
  ],
  derivative: [
    function* hasVariable(node) {
      if (node.variables.length === 0) {
        yield {
          kind: "derivativeVariables",
          message: "A derivative needs a variable",
        };
      }
    },
  ],
  piecewise: [
    function* hasCase(node) {
      if (node.cases.length === 0) {
        yield {
          kind: "piecewiseCases",
          message: "A piecewise value needs a case",
        };
      }
    },
  ],
  functionDerivative: [
    function* positiveOrder(node) {
      if (!Number.isInteger(node.order) || node.order < 1) {
        yield {
          kind: "derivativeOrder",
          message: `A function's derivative has a positive whole order, not ${node.order}`,
        };
      }
    },
  ],
};

/**
 * A decimal, percent or scientific notation must be able to write the value
 * exactly, with at least the places it records.
 */
function* rationalPlaces(node: Rational): Iterable<Omit<Problem, "path">> {
  const style = node.style;
  if (
    style?.notation !== "decimal" &&
    style?.notation !== "percent" &&
    style?.notation !== "scientific"
  ) {
    return;
  }
  const { numerator: n, denominator: d } = rationalParts(node);
  const needed = placesNeeded(...writtenDecimal(n, d, style));
  if (needed === undefined) {
    yield {
      kind: "nonTerminating",
      message: `${n}/${d} has no ${style.notation} notation: its decimal never ends`,
    };
  } else if (style.places !== undefined && style.places < needed) {
    yield {
      kind: "tooFewPlaces",
      message: `${n}/${d} needs ${needed} places, not ${style.places}`,
    };
  }
}

const integerPattern = /^-?\d+$/;

/**
 * Whether a rational is stored the one way its value is: integers in lowest
 * terms, over a positive denominator.
 */
function isRationalWellFormed(node: Rational): boolean {
  const { numerator, denominator } = node;
  if (!integerPattern.test(numerator) || !integerPattern.test(denominator)) {
    return false;
  }
  const { numerator: n, denominator: d } = rationalParts(node);
  return d > 0n && gcd(n, d) === 1n;
}

/** An interval end whose value is known: an exact rational, or ±∞. */
type EndValue =
  | { readonly infinite: 1 | -1 }
  | { readonly numerator: bigint; readonly denominator: bigint };

function endValue(node: Node): EndValue | undefined {
  if (node.kind === "rational") {
    return isRationalWellFormed(node) ? rationalParts(node) : undefined;
  }
  if (node.kind === "constant" && node.name === "infinity") {
    return { infinite: 1 };
  }
  if (node.kind === "apply" && node.operator === "negate") {
    const inner = node.args[0] && endValue(node.args[0]);
    if (inner === undefined) return undefined;
    return "infinite" in inner
      ? { infinite: inner.infinite === 1 ? -1 : 1 }
      : { numerator: -inner.numerator, denominator: inner.denominator };
  }
  return undefined;
}

function compare(a: EndValue, b: EndValue): number {
  const rank = (v: EndValue) => ("infinite" in v ? v.infinite : 0);
  if (rank(a) !== rank(b) || "infinite" in a || "infinite" in b) {
    return rank(a) - rank(b);
  }
  const difference = a.numerator * b.denominator - b.numerator * a.denominator;
  return difference > 0n ? 1 : difference < 0n ? -1 : 0;
}
