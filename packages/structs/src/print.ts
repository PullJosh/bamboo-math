import { operatorDefinition, type Context } from "./context.js";
import type {
  Apply,
  ConstantName,
  Node,
  Rational,
  RelationOperator,
} from "./node.js";

const constantSymbols: Record<ConstantName, string> = {
  pi: "π",
  e: "e",
  i: "i",
  infinity: "∞",
  reals: "ℝ",
  complexes: "ℂ",
  rationals: "ℚ",
  integers: "ℤ",
  naturals: "ℕ",
  sin: "sin",
  cos: "cos",
  tan: "tan",
  sec: "sec",
  csc: "csc",
  cot: "cot",
  arcsin: "arcsin",
  arccos: "arccos",
  arctan: "arctan",
  ln: "ln",
  log: "log",
  exp: "exp",
};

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
  cross: " × ",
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

function print(node: Node, context: Context): string {
  const all = (nodes: readonly Node[]) =>
    nodes.map((n) => print(n, context)).join(", ");
  switch (node.kind) {
    case "rational":
      return printRational(node);
    case "approximate":
      return node.value;
    case "symbol": {
      if (!node.subscript) return node.name;
      const sub = print(node.subscript, context);
      return `${node.name}_${sub.length === 1 ? sub : `{${sub}}`}`;
    }
    case "constant":
      return constantSymbols[node.name];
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
      return node.elements.length === 0 &&
        node.style?.notation === "emptySymbol"
        ? "∅"
        : `{${all(node.elements)}}`;
    case "interval": {
      const reversed = node.style?.openEnd === "reversedBracket";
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
      return `{${print(node.element, context)} | ${parts.join(", ")}}`;
    }
    case "call":
      return `${wrap(node.function, atomic, context)}(${all(node.args)})`;
    case "lambda": {
      const params =
        node.params.length === 1 ? all(node.params) : `(${all(node.params)})`;
      return `${params} ↦ ${print(node.body, context)}`;
    }
    case "vector": {
      const separator = node.style?.orientation === "column" ? "; " : ", ";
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
    case "tuple":
      return `(${all(node.elements)})`;
  }
}

function printRational(node: Rational): string {
  const style = node.style;
  switch (style?.notation) {
    case "integer":
      return node.numerator;
    case "decimal":
      return style.digits;
    case "fraction":
      return `${style.numerator}/${style.denominator}`;
    case "mixed":
      return `${style.whole} ${style.numerator}/${style.denominator}`;
    case "percent":
      return `${style.digits}%`;
    case "scientific":
      return `${style.mantissa} × 10^${style.exponent}`;
    case undefined:
      return node.denominator === "1"
        ? node.numerator
        : `${node.numerator}/${node.denominator}`;
  }
}

function precedence(node: Node, context: Context): number {
  if (node.kind === "apply") {
    return node.style?.grouped
      ? atomic
      : (operatorDefinition(node.operator, context)?.precedence ?? atomic);
  }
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

function printApply(node: Apply, context: Context): string {
  const definition = operatorDefinition(node.operator, context);
  const text = (() => {
    if (!definition || definition.notation === "function") {
      const name = definition?.symbol ?? node.operator;
      return `${name}(${node.args.map((a) => print(a, context)).join(", ")})`;
    }
    const own = definition.precedence;
    switch (definition.notation) {
      case "prefix":
        return `${definition.symbol}${wrap(node.args[0]!, own + 1, context)}`;
      case "postfix":
        return `${wrap(node.args[0]!, own + 1, context)}${definition.symbol}`;
      case "infix": {
        const separator =
          node.operator === "multiply" && node.style?.multiplication
            ? multiplicationSymbols[node.style.multiplication]
            : node.operator === "power"
              ? "^"
              : ` ${definition.symbol} `;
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
    }
  })();
  return node.style?.grouped ? `(${text})` : text;
}
