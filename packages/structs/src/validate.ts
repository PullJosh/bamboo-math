import { operatorDefinition, type Context } from "./context.js";
import { functionArity, isKnownFunction } from "./known-constants.js";
import type { Node, NodeKind, NodeOf, Rational } from "./node.js";
import { isNegative, placesNeeded, rationalParts } from "./rational.js";
import { children, type PathStep } from "./traverse.js";

/**
 * Something wrong with a node that its builder built anyway (structs ADR
 * 0003): `kind` says what, `path` says where from the root, and `message`
 * says it in words.
 */
export interface Problem {
  readonly kind: ProblemKind;
  readonly path: readonly PathStep[];
  readonly message: string;
}

export type ProblemKind =
  /**
   * An operator, or a known function, applied to too few or too many
   * arguments.
   */
  | "arity"
  /** An operator id neither the built-ins nor the context define. */
  | "unknownOperator"
  /** A style that's only valid in some places, somewhere else. */
  | "misplacedStyle"
  /** Fewer places than the value needs. */
  | "tooFewPlaces"
  /** A decimal, percent or scientific notation for a value that never ends. */
  | "nonTerminating"
  /**
   * A negation of a rational that isn't negative, which is that number's
   * negative instead (structs ADR 0001).
   */
  | "negatedLiteral"
  /**
   * A sum among a sum's terms that isn't grouped, which is spread into its
   * terms instead (structs ADR 0001).
   */
  | "nestedSum"
  /**
   * A rational that isn't integers in lowest terms over a positive
   * denominator, the one way each value is stored.
   */
  | "unreducedRational"
  /** A matrix whose rows have different lengths. */
  | "raggedMatrix"
  /** An interval whose lower end is above its upper end. */
  | "crossedInterval"
  /** A relation without one more operand than operators, or no operator. */
  | "relationChain"
  /** A derivative with no variable. */
  | "derivativeVariables"
  /** A function's derivative whose order isn't a positive integer. */
  | "derivativeOrder";

/** Where a rule is looking: the node's path, its parent, and the context. */
export interface RuleSite {
  readonly path: readonly PathStep[];
  /** The node holding this one, or nothing at the root. */
  readonly parent: Node | undefined;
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
 * Every problem in `root`, parents before children, without throwing. A tree
 * built by parsing has none. Tests and development builds call it.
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
      if (operand?.kind === "rational" && !isNegative(operand)) {
        yield {
          kind: "negatedLiteral",
          message: `The negation of ${operand.numerator}/${operand.denominator} is a negative number, not a negation`,
        };
      }
    },
    function* flattenedSum(node, { parent }) {
      if (node.operator !== "add" || node.style?.grouped) return;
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
    function* lowestTerms(node) {
      const { numerator, denominator } = node;
      if (!isRationalWellFormed(node)) {
        yield {
          kind: "unreducedRational",
          message: `${numerator}/${denominator} must be integers in lowest terms over a positive denominator`,
        };
      }
    },
    rationalPlaces,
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
  if (!isRationalWellFormed(node)) return;
  const style = node.style;
  if (
    style?.notation !== "decimal" &&
    style?.notation !== "percent" &&
    style?.notation !== "scientific"
  ) {
    return;
  }
  const { numerator: n, denominator: d } = rationalParts(node);
  let needed: number | undefined;
  if (style.notation === "decimal") needed = placesNeeded(n, d);
  else if (style.notation === "percent") needed = placesNeeded(n * 100n, d);
  else {
    const power = 10n ** BigInt(Math.abs(style.exponent));
    needed =
      style.exponent < 0
        ? placesNeeded(n * power, d)
        : placesNeeded(n, d * power);
  }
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
  if (d <= 0n) return false;
  let [a, b] = [n < 0n ? -n : n, d];
  while (b !== 0n) [a, b] = [b, a % b];
  return a === 1n;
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
