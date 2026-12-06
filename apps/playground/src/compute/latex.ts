import type {
  Apply,
  Bracket,
  Call,
  ConstantName,
  KnownFunction,
  Node,
  Rational,
  RelationOperator,
} from "@math-libraries/structs";
import { logBase, spellRational, spellSumTerm } from "@math-libraries/structs";

// A LaTeX printer for showing compute's results. It follows each node's
// style and adds only the parentheses the math needs. Private to the
// playground: structs has no LaTeX printer of its own.

// Known functions are written as their LaTeX command (`\sin`), except the
// ones LaTeX has no command for.
const constants: Record<Exclude<ConstantName, KnownFunction>, string> &
  Partial<Record<KnownFunction, string>> = {
  pi: String.raw`\pi`,
  e: "e",
  i: "i",
  infinity: String.raw`\infty`,
  reals: String.raw`\mathbb{R}`,
  complexes: String.raw`\mathbb{C}`,
  rationals: String.raw`\mathbb{Q}`,
  integers: String.raw`\mathbb{Z}`,
  naturals: String.raw`\mathbb{N}`,
  sech: String.raw`\operatorname{sech}`,
  csch: String.raw`\operatorname{csch}`,
};

const constantLatex = (name: ConstantName): string =>
  constants[name] ?? `\\${name}`;

const relations: Record<RelationOperator, string> = {
  eq: "=",
  ne: String.raw`\ne`,
  lt: "<",
  le: String.raw`\le`,
  gt: ">",
  ge: String.raw`\ge`,
};

const brackets: Record<Bracket, [string, string]> = {
  round: [String.raw`\left(`, String.raw`\right)`],
  square: [String.raw`\left[`, String.raw`\right]`],
  curly: [String.raw`\left\{`, String.raw`\right\}`],
};

/** Infix operators: their symbol and precedence (higher binds tighter). */
const infix: Record<string, [string, number]> = {
  or: [String.raw` \lor `, 10],
  and: [String.raw` \land `, 20],
  union: [String.raw` \cup `, 40],
  setDifference: [String.raw` \setminus `, 40],
  intersection: [String.raw` \cap `, 45],
  add: [" + ", 50],
  multiply: [String.raw` \cdot `, 60],
  divide: [" / ", 60],
  power: ["^", 80],
};

const ATOMIC = 1000;
const NEGATIVE = 70;

const isFractionStyled = (node: Node) =>
  node.kind === "apply" &&
  node.operator === "divide" &&
  !node.style?.grouped &&
  node.style?.notation === undefined;

const isNegation = (node: Node) =>
  node.kind === "apply" && node.operator === "negate" && !node.style?.grouped;

/** How tightly a node holds together when printed. */
function precedence(node: Node): number {
  if (node.style?.grouped) return ATOMIC;
  switch (node.kind) {
    case "rational":
      if (spellRational(node).negative) {
        // \frac{-1}{2} holds together; -\frac{1}{2} reads as a negation.
        return node.style?.notation === "fraction" &&
          node.style.sign === "numerator"
          ? ATOMIC
          : NEGATIVE;
      }
      return node.style?.notation === "scientific" ? 60 : ATOMIC;
    case "approximate":
      return node.value.startsWith("-") ? NEGATIVE : ATOMIC;
    case "call":
      // `sin x` needs parentheses as a base, `(sin x)²`, but not in `2 sin x`.
      return node.style?.parentheses === false ? 65 : ATOMIC;
    case "limit":
    case "integral":
      // Like `sin x`: `\lim_{x \to 0} x` takes what follows it.
      return 65;
    case "derivative": {
      const notation = node.style?.notation ?? "operator";
      return notation === "operator" ? 65 : ATOMIC;
    }
    case "apply": {
      if (isFractionStyled(node)) return ATOMIC;
      if (node.operator === "negate") return NEGATIVE;
      if (node.operator === "factorial") return 90;
      if (node.operator === "plusMinus") return NEGATIVE;
      return infix[node.operator]?.[1] ?? ATOMIC;
    }
    default:
      return ATOMIC;
  }
}

/** `text` with `order` dots over it, or its order in parentheses past two. */
const dotted = (text: string, order: number) =>
  order === 1
    ? `\\dot{${text}}`
    : order === 2
      ? `\\ddot{${text}}`
      : `${text}^{(${order})}`;

/** Whether a node printed as a power's base needs parentheses: `(-3)^2`, `(\frac{1}{2})^2`. */
function needsParensAsBase(node: Node): boolean {
  if (node.style?.grouped) return false;
  if (precedence(node) <= 80) return true;
  if (isFractionStyled(node)) return true;
  if (node.kind === "rational") {
    const notation = node.style?.notation;
    if (notation === "fraction" || notation === "mixed") return true;
    if (notation === undefined && node.denominator !== "1") return true;
  }
  return false;
}

function rationalLatex(node: Rational): string {
  const spelling = spellRational(node);
  const sign = spelling.negative ? "-" : "";
  switch (spelling.notation) {
    case "integer":
    case "decimal":
      return sign + spelling.digits;
    case "fraction":
      return spelling.signOnNumerator
        ? `\\frac{-${spelling.numerator}}{${spelling.denominator}}`
        : `${sign}\\frac{${spelling.numerator}}{${spelling.denominator}}`;
    case "mixed":
      return `${sign}${spelling.whole}\\tfrac{${spelling.numerator}}{${spelling.denominator}}`;
    case "percent":
      return `${sign}${spelling.digits}\\%`;
    case "scientific":
      return `${sign}${spelling.mantissa} \\times 10^{${spelling.exponent}}`;
  }
}

const symbolName = (name: string) =>
  [...name].length === 1 ? name : `\\mathrm{${name}}`;

/** Prints a tree as LaTeX. */
export function toLatex(node: Node): string {
  const print = (n: Node): string => {
    const text = printNode(n);
    // Each pair of brackets, the first outermost.
    return (n.style?.grouped ?? []).reduceRight((inside, bracket) => {
      const [open, close] = brackets[bracket];
      return `${open}${inside}${close}`;
    }, text);
  };

  /** `child` printed, in parentheses if it binds looser than `minimum`. */
  const wrap = (child: Node, minimum: number): string => {
    const text = print(child);
    return precedence(child) < minimum ? `\\left(${text}\\right)` : text;
  };

  /** A term after an operator: `x + (-3)`, not `x + -3`. */
  const operand = (child: Node, minimum: number): string =>
    precedence(child) === NEGATIVE
      ? `\\left(${print(child)}\\right)`
      : wrap(child, minimum);

  /**
   * A term after the first, with the sign before it, as `spellSumTerm`
   * says (structs ADR 0001): `x - 3`, `x - y`, `x + -y` and `x \pm y`.
   */
  const term = (x: Node): string => {
    const spelling = spellSumTerm(x);
    switch (spelling.joiner) {
      case "minus":
        return ` - ${operand(spelling.term, 51)}`;
      case "plusMinus":
        return ` \\pm ${operand(spelling.term, 51)}`;
      case "plus":
        // A negation written after a plus keeps its own minus: `x + -y`.
        return isNegation(spelling.term)
          ? ` + ${print(spelling.term)}`
          : ` + ${operand(spelling.term, 50)}`;
    }
  };

  const list = (nodes: readonly Node[]) => nodes.map(print).join(", ");

  const printCall = (n: Call, exponent?: Node) => {
    // A logarithm's base is its second argument, written as a subscript.
    const base = logBase(n);
    const args = base ? n.args.slice(0, 1) : n.args;
    const name =
      wrap(n.function, ATOMIC) +
      (base ? `_{${print(base)}}` : "") +
      (exponent ? `^{${print(exponent)}}` : "");
    if (n.style?.parentheses === false && args.length === 1) {
      return `${name} ${wrap(args[0]!, 66)}`;
    }
    return `${name}\\left(${list(args)}\\right)`;
  };

  const printApply = (n: Apply): string => {
    const [a, b] = n.args;
    switch (n.operator) {
      case "add":
        return n.args.map((x, i) => (i === 0 ? wrap(x, 50) : term(x))).join("");
      case "plusMinus":
        return `\\pm ${wrap(a!, 60)}`;
      case "negate":
        return `-${operand(a!, 60)}`;
      case "multiply": {
        const style = n.style?.sign;
        const separator =
          style === "times" ? String.raw` \times ` : String.raw` \cdot `;
        return n.args
          .map((x, i) => {
            if (i === 0) return wrap(x, 60);
            const text = operand(x, 61);
            if (style === "times" || style === "dot") return separator + text;
            // With no sign, or an implicit one, textbook form (structs ADR
            // 0002): side by side, except where numbers would run together
            // (`2 \cdot 3`) or a call without parentheses would take the
            // next factor (`\sin x \cdot y`).
            const runsOn =
              /^[\d.]/.test(text) || precedence(n.args[i - 1]!) === 65;
            return runsOn ? separator + text : text;
          })
          .join("");
      }
      case "divide": {
        const notation = n.style?.notation;
        if (notation === undefined) {
          return `\\frac{${print(a!)}}{${print(b!)}}`;
        }
        const symbol = notation === "obelus" ? String.raw` \div ` : " / ";
        return `${wrap(a!, 60)}${symbol}${operand(b!, 61)}`;
      }
      case "power":
        if (n.style?.onFunction && a!.kind === "call") {
          return printCall(a, b!);
        }
        return `${needsParensAsBase(a!) ? `\\left(${print(a!)}\\right)` : print(a!)}^{${print(b!)}}`;
      case "root":
        return !n.style?.showIndex &&
          b!.kind === "rational" &&
          b.numerator === "2" &&
          b.denominator === "1"
          ? `\\sqrt{${print(a!)}}`
          : `\\sqrt[${print(b!)}]{${print(a!)}}`;
      case "abs":
        return n.style?.notation === "function"
          ? `\\operatorname{abs}\\left(${print(a!)}\\right)`
          : `\\left|${print(a!)}\\right|`;
      case "sign":
        return `\\operatorname{sgn}\\left(${print(a!)}\\right)`;
      case "factorial":
        return `${wrap(a!, 91)}!`;
      case "not": {
        const words = n.style?.notation === "words";
        return `${words ? String.raw`\text{not } ` : String.raw`\lnot `}${wrap(a!, 31)}`;
      }
      default: {
        const known = infix[n.operator];
        if (!known) {
          return `\\operatorname{${n.operator}}\\left(${list(n.args)}\\right)`;
        }
        const words =
          n.style && "notation" in n.style && n.style.notation === "words";
        const symbol = words ? ` \\text{ ${n.operator} } ` : known[0];
        const own = known[1];
        return n.args
          .map((x, i) => wrap(x, i === 0 ? own : own + 1))
          .join(symbol);
      }
    }
  };

  const printNode = (n: Node): string => {
    switch (n.kind) {
      case "rational":
        return rationalLatex(n);
      case "approximate":
        return n.value;
      case "symbol":
        return n.subscript
          ? `${symbolName(n.name)}_{${print(n.subscript)}}`
          : symbolName(n.name);
      case "constant":
        return n.style &&
          "notation" in n.style &&
          n.style.notation === "inverse"
          ? `${constantLatex(n.name).replace("arc", "")}^{-1}`
          : constantLatex(n.name);
      case "apply":
        return printApply(n);
      case "relation":
        return n.operands
          .map((side, i) =>
            i === 0
              ? print(side)
              : `${relations[n.operators[i - 1]!]} ${print(side)}`,
          )
          .join(" ");
      case "system":
        return `\\begin{cases} ${n.relations
          .map(print)
          .join(String.raw` \\ `)} \\end{cases}`;
      case "finiteSet":
        if (n.elements.length === 0) {
          return n.style?.emptySymbol
            ? String.raw`\varnothing`
            : String.raw`\{\}`;
        }
        return `\\left\\{${list(n.elements)}\\right\\}`;
      case "interval": {
        const reversed = n.style?.openEnd === "outwardSquare";
        const open = n.lowerClosed ? "[" : reversed ? "]" : "(";
        const close = n.upperClosed ? "]" : reversed ? "[" : ")";
        return `\\left${open}${print(n.lower)}, ${print(n.upper)}\\right${close}`;
      }
      case "setBuilder": {
        const parts = [
          ...n.bindings.map((binding) => {
            const variable = print(binding.variable);
            return binding.domain
              ? `${variable} \\in ${print(binding.domain)}`
              : variable;
          }),
          ...n.conditions.map(print),
        ];
        const separator = n.style?.separator === "colon" ? ":" : "\\mid";
        return `\\left\\{${print(n.element)} ${separator} ${parts.join(", ")}\\right\\}`;
      }
      case "call":
        return printCall(n);
      case "lambda": {
        const params = list(n.params);
        return `${n.params.length === 1 ? params : `\\left(${params}\\right)`} \\mapsto ${print(n.body)}`;
      }
      case "derivative": {
        const order = n.variables.length;
        const notation = n.style?.notation ?? "operator";
        if (notation === "prime")
          return wrap(n.body, ATOMIC) + "'".repeat(order);
        if (notation === "dot") return dotted(print(n.body), order);
        const d = n.style?.partial ? String.raw`\partial ` : "d";
        const top = order === 1 ? d : `${d}^{${order}}`;
        const runs: [string, number][] = [];
        for (const variable of n.variables) {
          const name = print(variable);
          const last = runs.at(-1);
          if (last?.[0] === name) last[1]++;
          else runs.push([name, 1]);
        }
        const bottom = runs
          .map(
            ([name, count]) => `${d}${name}${count === 1 ? "" : `^{${count}}`}`,
          )
          .join(" ");
        if (notation === "fraction") {
          return `\\frac{${top}${print(n.body)}}{${bottom}}`;
        }
        return `\\frac{${top}}{${bottom}} ${wrap(n.body, 61)}`;
      }
      case "functionDerivative": {
        const name = wrap(n.function, ATOMIC);
        switch (n.style?.notation) {
          case "parenthesizedOrder":
            return `${name}^{(${n.order})}`;
          case "dot":
            return dotted(name, n.order);
          default:
            return name + "'".repeat(n.order);
        }
      }
      case "limit": {
        const side =
          n.side === "left" ? "^{-}" : n.side === "right" ? "^{+}" : "";
        return `\\lim_{${print(n.variable)} \\to ${wrap(n.point, ATOMIC)}${side}} ${wrap(n.body, 61)}`;
      }
      case "integral": {
        const bounds = n.bounds
          ? `_{${print(n.bounds.lower)}}^{${print(n.bounds.upper)}}`
          : "";
        return `\\int${bounds} ${wrap(n.body, 61)} \\,d${print(n.variable)}`;
      }
      case "vector": {
        if (n.style?.brackets === "angle") {
          return `\\left\\langle ${list(n.entries)}\\right\\rangle`;
        }
        const environment =
          n.style?.brackets === "round" ? "pmatrix" : "bmatrix";
        const separator = n.orientation === "column" ? String.raw` \\ ` : " & ";
        const entries = n.entries.map(print).join(separator);
        return `\\begin{${environment}} ${entries} \\end{${environment}}`;
      }
      case "matrix": {
        const environment =
          n.style?.brackets === "round" ? "pmatrix" : "bmatrix";
        const rows = n.rows
          .map((row) => row.map(print).join(" & "))
          .join(String.raw` \\ `);
        return `\\begin{${environment}} ${rows} \\end{${environment}}`;
      }
      case "tuple": {
        const own = n.style?.brackets ?? "round";
        if (own === "none") return list(n.elements);
        const [open, close] = brackets[own];
        return `${open}${list(n.elements)}${close}`;
      }
    }
  };

  return print(node);
}
