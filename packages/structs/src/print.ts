import { logBase } from "./build.js";
import { knownConstants } from "./known-constants.js";
import { operatorDefinition, type Context } from "./context.js";
import { parseDecimal, spellRational } from "./rational.js";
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
  implicit: "",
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

/**
 * A plain-text rendering of a tree for debugging and test output, following
 * each node's style. Not meant for users; formatting may change at any time.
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
      // Tighter than multiplication, as a call without parentheses is.
      return `lim_{${approach}} ${wrap(node.body, 61, context)}`;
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
  let digits = String(numerator < 0n ? -numerator : numerator);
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
  const point = exponent + 1;
  if (point <= 0) return `${sign}0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) {
    return sign + digits + "0".repeat(point - digits.length);
  }
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

function precedence(node: Node, context: Context): number {
  if (node.style?.grouped) return atomic;
  if (node.kind === "apply") {
    const definition = operatorDefinition(node.operator, context);
    if (!definition?.debugNotation || definition.debugNotation === "function") {
      return atomic;
    }
    return definition.debugPrecedence ?? unknownPrecedence;
  }
  if (node.kind === "tuple" && node.style?.brackets === "none") return list;
  if (node.kind === "relation" || node.kind === "system") return relational;
  // A negative number or a fraction reads like a negation or a division.
  if (node.kind === "rational") {
    if (node.numerator.startsWith("-")) return 70;
    if (printRational(node).includes("/")) return 60;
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

/**
 * `f(x)`, or `sin x` without parentheses. A logarithm's base, its second
 * argument, is written as a subscript on its name, as in `log_2 x`. An
 * exponent written on the function, as in `sin^2 x`, goes after the name.
 */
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
  return `${top}/${bottom} ${wrap(node.body, 61, context)}`;
}

function printCall(node: Call, context: Context, exponent?: Node): string {
  const base = logBase(node);
  const args = base ? node.args.slice(0, 1) : node.args;
  const name =
    wrap(node.function, atomic, context) +
    (base ? subscript(base, context) : "") +
    (exponent ? `^${wrap(exponent, atomic, context)}` : "");
  if (node.style?.parentheses === false && args.length === 1) {
    // Tighter than multiplication, so `sin (2x)` keeps its parentheses.
    return `${name} ${wrap(args[0]!, 61, context)}`;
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
  if (!notation || notation === "function") {
    return `${symbol}(${printList(node.args, context)})`;
  }
  // Without a precedence, every argument that isn't atomic is parenthesized.
  const own = definition.debugPrecedence ?? atomic;
  // An infix operator given one argument, such as ±3, goes before it.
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
  const separator =
    node.operator === "multiply" && node.style?.sign
      ? multiplicationSymbols[node.style.sign]
      : node.operator === "divide" && node.style?.notation === "obelus"
        ? " ÷ "
        : node.operator === "power"
          ? "^"
          : ` ${symbol} `;
  // Power is right-associative; everything else groups to the left.
  const rightAssociative = node.operator === "power";
  return node.args
    .map((arg, i) => {
      const first = i === 0;
      const tighter = rightAssociative ? first : !first;
      const sameLevelOk = definition.associative && !rightAssociative;
      // `2(-x)` must not print as `2-x`.
      if (separator === "" && !first) return wrap(arg, 71, context);
      return wrap(arg, tighter && !sameLevelOk ? own + 1 : own, context);
    })
    .join(separator);
}

/**
 * A sum, with each negative term after the first written as subtraction
 * (structs ADR 0001): `a - b` for a negation without `afterPlus`, and `a - 2`
 * for a negative number written with its minus in front, and each `±b` term
 * after the first as `a ± b`.
 */
function printSum(terms: readonly Node[], own: number, context: Context) {
  return terms
    .map((term, i) => {
      if (i === 0) return wrap(term, own, context);
      if (!term.style?.grouped) {
        if (
          term.kind === "apply" &&
          term.operator === "negate" &&
          !term.style?.afterPlus
        ) {
          return ` - ${wrap(term.args[0]!, own + 1, context)}`;
        }
        if (term.kind === "apply" && term.operator === "plusMinus") {
          return ` ± ${wrap(term.args[0]!, own + 1, context)}`;
        }
        if (term.kind === "rational") {
          const text = printRational(term);
          if (text.startsWith("-")) return ` - ${text.slice(1)}`;
        }
      }
      return ` + ${wrap(term, own, context)}`;
    })
    .join("");
}

/** `text` in each of `brackets`, the first outermost. */
function groupText(text: string, brackets: readonly Bracket[]): string {
  return brackets.reduceRight((inside, bracket) => {
    const [open, close] = groupingSymbols[bracket];
    return `${open}${inside}${close}`;
  }, text);
}
