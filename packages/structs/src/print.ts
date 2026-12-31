import { logBase } from "./build.js";
import { knownConstants } from "./known-constants.js";
import { operatorDefinition, type Context } from "./context.js";
import { builtinOperators, type OperatorDefinition } from "./operators.js";
import {
  abs,
  isNegative,
  parseDecimal,
  shiftPoint,
  spellRational,
} from "./rational.js";
import { spellSumTerm } from "./sum-term.js";
import type {
  Apply,
  Approximate,
  Call,
  Derivative,
  Bracket,
  Node,
  Rational,
  RelationOperator,
} from "./node.js";

const relationSymbols: Record<RelationOperator, string> = {
  eq: "=",
  ne: "≠",
  lt: "<",
  le: "≤",
  gt: ">",
  ge: "≥",
};

const multiplicationSymbols = {
  times: " × ",
  dot: " · ",
};

const groupingSymbols: Record<Bracket, [string, string]> = {
  round: ["(", ")"],
  square: ["[", "]"],
  curly: ["{", "}"],
};

/** Precedence of nodes that aren't operator applications: never parenthesized. */
const atomic = Infinity;

/** The precedences of a product and a negation, which other nodes read like. */
const product = builtinOperators.multiply!.debugPrecedence!;
const negation = builtinOperators.negate!.debugPrecedence!;

/**
 * Tighter than a product: an argument written after a name with no
 * parentheses, as in `sin x`, so `sin (2x)` keeps its parentheses.
 */
const afterName = product + 1;

/** Whether an operator is written as a function of its arguments, `f(a, b)`. */
const writtenAsFunction = (definition: OperatorDefinition | undefined) =>
  !definition?.debugNotation || definition.debugNotation === "function";

/**
 * Turns some math into short, readable text, such as `x + 1`, so that you can
 * see what it is in a log, an error or a test.
 *
 * Don't show the text to users or turn it back into math. Its format may change
 * at any time, and it leaves out some of how the math was written. To write
 * math as LaTeX, use `writeStrand` from `@bamboo-math/strands` with `latex`
 * from `@bamboo-math/latex`.
 *
 * @param node - The math to print.
 * @param context - Where to find operations you've defined yourself, so that
 * they print the way their definitions say. Without it, they print like
 * `mod(17, 5)`.
 *
 * @example
 * ```ts
 * import { add, power, toDebugString } from "@bamboo-math/structs";
 *
 * toDebugString(add(power("x", 2), 1)); // → "x^2 + 1"
 * ```
 */
export function toDebugString(node: Node, context: Context = {}): string {
  return print(node, context);
}

/** `node` printed in its grouping brackets, if it has any. */
function print(node: Node, context: Context): string {
  const text = printUngrouped(node, context);
  const brackets = node.style?.grouped;
  return brackets ? groupText(text, brackets) : text;
}

/** Precedence of a bare list: below everything, so it gets parentheses. */
const list = 0;

/**
 * Precedence of an operator written around its arguments with no
 * `debugPrecedence`: looser than any other operator, so it's parenthesized
 * wherever it's an argument.
 */
const unknownPrecedence = list + 1;

/**
 * Precedence of a relation or system: tighter than `and` and `or`, looser
 * than `not`, so `¬(x = 2)` keeps its parentheses.
 */
const relational = 25;

/** `and`, `or` and `not` written as words, with `notation: "words"`. */
const logicWords: Partial<Record<string, string>> = {
  and: "and",
  or: "or",
  not: "not ",
};

/** Comma-separated nodes, with any bare list among them parenthesized. */
function printList(nodes: readonly Node[], context: Context): string {
  return nodes.map((n) => wrap(n, list + 1, context)).join(", ");
}

function printUngrouped(node: Node, context: Context): string {
  const all = (nodes: readonly Node[]) => printList(nodes, context);
  switch (node.kind) {
    case "rational":
      return printRational(node);
    case "approximate":
      return printApproximate(node);
    case "symbol": {
      if (!node.subscript) return node.name;
      return `${node.name}${subscript(node.subscript, context)}`;
    }
    case "constant":
      return node.style &&
        "notation" in node.style &&
        node.style.notation === "inverse"
        ? `${node.name.slice("arc".length)}^-1`
        : knownConstants[node.name].text;
    case "apply":
      return printApply(node, context);
    case "relation":
      return node.operands
        .map((operand, i) =>
          i === 0
            ? print(operand, context)
            : `${relationSymbols[node.operators[i - 1]!]} ${print(operand, context)}`,
        )
        .join(" ");
    case "system":
      return `{ ${node.relations.map((r) => print(r, context)).join("; ")} }`;
    case "finiteSet":
      return node.elements.length === 0 && node.style?.emptySymbol
        ? "∅"
        : `{${all(node.elements)}}`;
    case "interval": {
      const reversed = node.style?.openEnd === "outwardSquare";
      const open = node.lowerClosed ? "[" : reversed ? "]" : "(";
      const close = node.upperClosed ? "]" : reversed ? "[" : ")";
      return `${open}${print(node.lower, context)}, ${print(node.upper, context)}${close}`;
    }
    case "setBuilder": {
      const parts = [
        ...node.bindings.map((b) =>
          b.domain
            ? `${print(b.variable, context)} ∈ ${print(b.domain, context)}`
            : print(b.variable, context),
        ),
        ...node.conditions.map((c) => print(c, context)),
      ];
      const separator = node.style?.separator === "colon" ? ":" : "|";
      return `{${print(node.element, context)} ${separator} ${parts.join(", ")}}`;
    }
    case "call":
      return printCall(node, context);
    case "lambda": {
      const params =
        node.params.length === 1 ? all(node.params) : `(${all(node.params)})`;
      return `${params} ↦ ${print(node.body, context)}`;
    }
    case "derivative":
      return printDerivative(node, context);
    case "functionDerivative": {
      const name = wrap(node.function, atomic, context);
      switch (node.style?.notation) {
        case "parenthesizedOrder":
          return `${name}^(${node.order})`;
        case "dot":
          return dots(name, node.order);
        default:
          return name + "′".repeat(node.order);
      }
    }
    case "limit": {
      const side =
        node.side === "left" ? "^-" : node.side === "right" ? "^+" : "";
      const point = wrap(node.point, atomic, context);
      const approach = `${print(node.variable, context)} → ${point}${side}`;
      return `lim_{${approach}} ${wrap(node.body, afterName, context)}`;
    }
    case "integral": {
      const bounds = node.bounds
        ? `_${wrap(node.bounds.lower, atomic, context)}^${wrap(node.bounds.upper, atomic, context)}`
        : "";
      const body = wrap(node.body, afterName, context);
      return `∫${bounds} ${body} d${print(node.variable, context)}`;
    }
    case "summation":
    case "product": {
      const sign = node.kind === "summation" ? "∑" : "∏";
      const { lower, upper } = node.bounds;
      const start = `${print(node.variable, context)} = ${wrap(lower, atomic, context)}`;
      const body = wrap(node.body, afterName, context);
      return `${sign}_{${start}}^${wrap(upper, atomic, context)} ${body}`;
    }
    case "piecewise": {
      const cases = node.cases.map(
        ({ value, condition }) =>
          `${print(value, context)} if ${print(condition, context)}`,
      );
      if (node.otherwise) {
        cases.push(`${print(node.otherwise, context)} otherwise`);
      }
      return `{ ${cases.join("; ")} }`;
    }
    case "vector": {
      const separator = node.orientation === "column" ? "; " : ", ";
      const entries = node.entries
        .map((n) => print(n, context))
        .join(separator);
      switch (node.style?.brackets) {
        case "round":
          return `(${entries})`;
        case "angle":
          return `⟨${entries}⟩`;
        default:
          return `[${entries}]`;
      }
    }
    case "matrix": {
      const [open, close] =
        node.style?.brackets === "round" ? ["(", ")"] : ["[", "]"];
      return `${open}${node.rows.map((row) => `${open}${all(row)}${close}`).join(", ")}${close}`;
    }
    case "tuple": {
      const brackets = node.style?.brackets ?? "round";
      const elements = all(node.elements);
      return brackets === "none" ? elements : groupText(elements, [brackets]);
    }
  }
}

function printRational(node: Rational): string {
  const spelling = spellRational(node);
  const sign = spelling.negative ? "-" : "";
  switch (spelling.notation) {
    case "integer":
    case "decimal":
      return sign + spelling.digits;
    case "fraction":
      return spelling.signOnNumerator
        ? `(-${spelling.numerator})/${spelling.denominator}`
        : `${sign}${spelling.numerator}/${spelling.denominator}`;
    case "mixed":
      return `${sign}${spelling.whole} ${spelling.numerator}/${spelling.denominator}`;
    case "percent":
      return `${sign}${spelling.digits}%`;
    case "scientific":
      return `${sign}${spelling.mantissa} × 10^${spelling.exponent}`;
  }
}

/**
 * An approximate number rounded to its significant digits. Zeros that only
 * rounding produced after the point are dropped, so 0.49999999999999994 to
 * 15 digits is 0.5, but zeros it was written with stay, as in 3.140.
 */
function printApproximate(node: Approximate): string {
  const { numerator, places } = parseDecimal(node.value);
  const sign = numerator < 0n ? "-" : "";
  let digits = String(abs(numerator));
  if (digits === "0") return node.value;
  /** The power of ten of the leading digit. */
  let exponent = digits.length - 1 - places;
  const significant = Math.max(1, node.significantDigits);
  const rounds = digits.length > significant;
  if (rounds) {
    let kept = BigInt(digits.slice(0, significant));
    if ((digits[significant] ?? "0") >= "5") kept += 1n;
    let text = String(kept);
    if (text.length > significant) {
      exponent += 1;
      text = text.slice(0, significant);
    }
    digits = text.replace(/0+$/, "") || "0";
  }
  if (node.style?.notation === "scientific") {
    const rest = digits.slice(1);
    return `${sign}${digits[0]}${rest && `.${rest}`} × 10^${exponent}`;
  }
  if (!rounds) return node.value;
  // The leading digit's power of ten is `exponent`, so its point goes there.
  return sign + shiftPoint(digits, exponent + 1 - digits.length);
}

function precedence(node: Node, context: Context): number {
  if (node.style?.grouped) return atomic;
  if (node.kind === "apply") {
    const definition = operatorDefinition(node.operator, context);
    if (writtenAsFunction(definition)) return atomic;
    return definition!.debugPrecedence ?? unknownPrecedence;
  }
  if (node.kind === "tuple" && node.style?.brackets === "none") return list;
  if (node.kind === "relation" || node.kind === "system") return relational;
  // A negative number or a fraction reads like a negation or a division.
  if (node.kind === "rational") {
    if (isNegative(node)) return negation;
    const { notation } = spellRational(node);
    if (notation === "fraction" || notation === "mixed") return product;
  }
  return atomic;
}

/** `node` printed, in parentheses if it binds looser than `minimum`. */
function wrap(node: Node, minimum: number, context: Context): string {
  const text = print(node, context);
  return precedence(node, context) < minimum ? `(${text})` : text;
}

/** `_2` or `_{10}`: a subscript, braced unless it's one character. */
function subscript(node: Node, context: Context): string {
  const text = print(node, context);
  return `_${text.length === 1 ? text : `{${text}}`}`;
}

/** `text` with `order` dots over it, as Newton wrote derivatives in time. */
function dots(text: string, order: number): string {
  return order === 1
    ? `${text}\u0307`
    : order === 2
      ? `${text}\u0308`
      : `${text}^(${order})`;
}

function printDerivative(node: Derivative, context: Context): string {
  const order = node.variables.length;
  const body = wrap(node.body, atomic, context);
  switch (node.style?.notation) {
    case "prime":
      return body + "′".repeat(order);
    case "dot":
      return dots(body, order);
  }
  const d = node.style?.partial ? "∂" : "d";
  const top = order === 1 ? d : `${d}^${order}`;
  // Each run of one variable once, with its count: dx^2 dy.
  const runs: [string, number][] = [];
  for (const variable of node.variables) {
    const name = print(variable, context);
    const last = runs.at(-1);
    if (last?.[0] === name) last[1]++;
    else runs.push([name, 1]);
  }
  const bottom = runs
    .map(([name, n]) => `${d}${name}${n === 1 ? "" : `^${n}`}`)
    .join(" ");
  if (node.style?.notation === "fraction") return `${top}${body}/${bottom}`;
  return `${top}/${bottom} ${wrap(node.body, afterName, context)}`;
}

/**
 * `f(x)`, or `sin x` without parentheses. A logarithm's base, its second
 * argument, is written as a subscript on its name, as in `log_2 x`. An
 * exponent written on the function, as in `sin^2 x`, goes after the name.
 */
function printCall(node: Call, context: Context, exponent?: Node): string {
  const base = logBase(node);
  const args = base ? node.args.slice(0, 1) : node.args;
  const name =
    wrap(node.function, atomic, context) +
    (base ? subscript(base, context) : "") +
    (exponent ? `^${wrap(exponent, atomic, context)}` : "");
  if (node.style?.parentheses === false && args.length === 1) {
    return `${name} ${wrap(args[0]!, afterName, context)}`;
  }
  return `${name}(${printList(args, context)})`;
}

function printApply(node: Apply, context: Context): string {
  const definition = operatorDefinition(node.operator, context);
  const base = node.args[0];
  if (
    node.operator === "power" &&
    node.style?.onFunction &&
    base?.kind === "call"
  ) {
    return printCall(base, context, node.args[1]);
  }
  const notation = definition?.debugNotation;
  const words =
    node.style && "notation" in node.style && node.style.notation === "words";
  const symbol =
    (words ? logicWords[node.operator] : undefined) ??
    definition?.debugSymbol ??
    node.operator;
  if (writtenAsFunction(definition)) {
    return `${symbol}(${printList(node.args, context)})`;
  }
  // Without a precedence, every argument that isn't atomic is parenthesized.
  const own = definition!.debugPrecedence ?? atomic;
  // An infix operator given one argument, which `validate` reports, goes
  // before it.
  if (
    notation === "prefix" ||
    (notation === "infix" && node.args.length === 1)
  ) {
    return `${symbol}${wrap(node.args[0]!, own + 1, context)}`;
  }
  if (notation === "postfix") {
    return `${wrap(node.args[0]!, own + 1, context)}${symbol}`;
  }
  if (node.operator === "add") return printSum(node.args, own, context);
  if (node.operator === "multiply") {
    const sign = node.style?.sign;
    if (sign === "times" || sign === "dot") {
      return node.args
        .map((arg, i) => wrap(arg, i === 0 ? own : own + 1, context))
        .join(multiplicationSymbols[sign]);
    }
    return printTextbookProduct(node.args, own, context);
  }
  const separator =
    node.operator === "divide" && node.style?.notation === "obelus"
      ? " ÷ "
      : node.operator === "power"
        ? "^"
        : ` ${symbol} `;
  // Power is right-associative, so only its base binds tighter. Everything
  // else groups to the left, so every argument after the first binds tighter,
  // unless the operator is associative.
  const tighter = (i: number) =>
    node.operator === "power" ? i === 0 : i > 0 && !definition!.associative;
  return node.args
    .map((arg, i) => wrap(arg, tighter(i) ? own + 1 : own, context))
    .join(separator);
}

/**
 * A sum, with each term after the first written as `spellSumTerm` says:
 * `a - b`, `a - 2`, `a + -b` and `a ± b` (structs ADR 0001).
 */
function printSum(terms: readonly Node[], own: number, context: Context) {
  return terms
    .map((term, i) => {
      if (i === 0) return wrap(term, own, context);
      const spelling = spellSumTerm(term);
      switch (spelling.joiner) {
        case "minus":
          return ` - ${wrap(spelling.term, own + 1, context)}`;
        case "plusMinus":
          return ` ± ${wrap(spelling.term, own + 1, context)}`;
        case "plus":
          return ` + ${wrap(spelling.term, own, context)}`;
      }
    })
    .join("");
}

/**
 * A product with no sign, or an implicit one, in textbook form (structs ADR
 * 0002): side by side where that reads unambiguously, as in `2x`, `xy`, `2πr`
 * and `2(x + 1)`, and with `·` otherwise, as in `2 · 3`, `x^2 · y` and
 * `sin x · y`.
 */
function printTextbookProduct(
  factors: readonly Node[],
  own: number,
  context: Context,
): string {
  // A factor after another is written tighter than a negation, so `2(-x)`
  // doesn't print as `2-x`.
  const minimum = (i: number) => (i === 0 ? own : negation + 1);
  const printed = factors.map((factor) => print(factor, context));
  const parenthesized = factors.map(
    (factor, i) => precedence(factor, context) < minimum(i),
  );
  return factors
    .map((factor, i) => {
      const text = parenthesized[i] ? `(${printed[i]})` : printed[i]!;
      if (i === 0) return text;
      const before = factors[i - 1]!;
      const sideBySide =
        // Parentheses around the factor before close it too.
        (parenthesized[i - 1] || endsClosed(before, context)) &&
        /^[\p{L}(√|[{⟨]/u.test(text) &&
        // A name side by side with anything but a number would run into
        // it: `x · sin(y)`, but `2sin(y)`.
        (!/^\p{L}{2}/u.test(text) || /\d$/.test(printed[i - 1]!));
      return sideBySide ? text : ` · ${text}`;
    })
    .join("");
}

/**
 * Whether `node`, printed as a factor, ends where its text does, so a factor
 * side by side with it can't be read as part of it: not `x^2`, `1/2` or
 * `sin x`.
 */
function endsClosed(node: Node, context: Context): boolean {
  if (node.style?.grouped) return true;
  switch (node.kind) {
    case "symbol":
    case "constant":
      return true;
    case "rational": {
      const { notation } = spellRational(node);
      return notation === "integer" || notation === "decimal";
    }
    case "approximate":
      return node.style?.notation !== "scientific";
    case "call":
      return !(node.style?.parentheses === false && node.args.length === 1);
    case "apply":
      return node.operator === "negate"
        ? endsClosed(node.args[0]!, context)
        : precedence(node, context) === atomic;
    default:
      return false;
  }
}

/** `text` in each of `brackets`, the first outermost. */
function groupText(text: string, brackets: readonly Bracket[]): string {
  return brackets.reduceRight((inside, bracket) => {
    const [open, close] = groupingSymbols[bracket];
    return `${open}${inside}${close}`;
  }, text);
}
