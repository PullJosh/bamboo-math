import type {
  Apply,
  Call,
  ConstantName,
  GroupingBrackets,
  Node,
  PathStep,
  Rational,
  RelationOperator,
} from "@math-libraries/structs";

// A LaTeX printer for showing compute's traces. It follows each node's style
// and adds only the parentheses the math needs. Private to the playground:
// structs has no LaTeX printer of its own.

export type Path = readonly PathStep[];

export interface LatexHighlight {
  readonly path: Path;
  /** Wrapped as `\htmlClass{className}{…}`, so KaTeX needs `trust` for it. */
  readonly className: string;
  /** Inline CSS, wrapped as `\htmlStyle{style}{…}` inside the class. */
  readonly style?: string;
}

export interface LatexOptions {
  readonly highlights?: readonly LatexHighlight[];
}

const constants: Record<ConstantName, string> = {
  pi: String.raw`\pi`,
  e: "e",
  i: "i",
  infinity: String.raw`\infty`,
  reals: String.raw`\mathbb{R}`,
  complexes: String.raw`\mathbb{C}`,
  rationals: String.raw`\mathbb{Q}`,
  integers: String.raw`\mathbb{Z}`,
  naturals: String.raw`\mathbb{N}`,
  sin: String.raw`\sin`,
  cos: String.raw`\cos`,
  tan: String.raw`\tan`,
  sec: String.raw`\sec`,
  csc: String.raw`\csc`,
  cot: String.raw`\cot`,
  arcsin: String.raw`\arcsin`,
  arccos: String.raw`\arccos`,
  arctan: String.raw`\arctan`,
  ln: String.raw`\ln`,
  log: String.raw`\log`,
  exp: String.raw`\exp`,
};

const relations: Record<RelationOperator, string> = {
  eq: "=",
  ne: String.raw`\ne`,
  lt: "<",
  le: String.raw`\le`,
  gt: ">",
  ge: String.raw`\ge`,
};

const brackets: Record<GroupingBrackets, [string, string]> = {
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
  subtract: [" - ", 50],
  plusMinus: [String.raw` \pm `, 50],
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
  (node.style?.division ?? "fraction") === "fraction";

/** How tightly a node holds together when printed. */
function precedence(node: Node): number {
  if (node.style?.grouped) return ATOMIC;
  switch (node.kind) {
    case "rational":
      if (node.numerator.startsWith("-")) return NEGATIVE;
      return node.style?.notation === "scientific" ? 60 : ATOMIC;
    case "approximate":
      return node.value.startsWith("-") ? NEGATIVE : ATOMIC;
    case "call":
      // `sin x` needs parentheses as a base, `(sin x)²`, but not in `2 sin x`.
      return node.style?.parentheses === false ? 65 : ATOMIC;
    case "apply": {
      if (isFractionStyled(node)) return ATOMIC;
      if (node.operator === "negate") return NEGATIVE;
      if (node.operator === "factorial") return 90;
      if (node.operator === "plusMinus" && node.args.length === 1) {
        return NEGATIVE;
      }
      return infix[node.operator]?.[1] ?? ATOMIC;
    }
    default:
      return ATOMIC;
  }
}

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
  const style = node.style;
  const fraction = (n: string, d: string) => {
    const negative = n.startsWith("-");
    return `${negative ? "-" : ""}\\frac{${negative ? n.slice(1) : n}}{${d}}`;
  };
  switch (style?.notation) {
    case "integer":
      return node.numerator;
    case "decimal":
      return style.digits;
    case "fraction":
      return fraction(style.numerator, style.denominator);
    case "mixed":
      return `${style.whole}\\tfrac{${style.numerator}}{${style.denominator}}`;
    case "percent":
      return `${style.digits}\\%`;
    case "scientific":
      return `${style.mantissa} \\times 10^{${style.exponent}}`;
    case undefined:
      return node.denominator === "1"
        ? node.numerator
        : fraction(node.numerator, node.denominator);
  }
}

const symbolName = (name: string) =>
  [...name].length === 1 ? name : `\\mathrm{${name}}`;

/** Prints a tree as LaTeX, wrapping the parts at highlighted paths. */
export function toLatex(node: Node, options: LatexOptions = {}): string {
  const byPath = new Map<string, LatexHighlight[]>();
  for (const h of options.highlights ?? []) {
    const key = JSON.stringify(h.path);
    byPath.set(key, [...(byPath.get(key) ?? []), h]);
  }

  const print = (n: Node, path: Path): string => {
    let text = printNode(n, path);
    if (n.style?.grouped) {
      const [open, close] = brackets[n.style.grouped];
      text = `${open}${text}${close}`;
    }
    for (const h of byPath.get(JSON.stringify(path)) ?? []) {
      if (h.style) text = `\\htmlStyle{${h.style}}{${text}}`;
      text = `\\htmlClass{${h.className}}{${text}}`;
    }
    return text;
  };

  const at = (path: Path, ...steps: PathStep[]): Path => [...path, ...steps];

  /** `child` printed, in parentheses if it binds looser than `minimum`. */
  const wrap = (child: Node, path: Path, minimum: number): string => {
    const text = print(child, path);
    return precedence(child) < minimum ? `\\left(${text}\\right)` : text;
  };

  /** A term after an operator: `x + (-3)`, not `x + -3`. */
  const operand = (child: Node, path: Path, minimum: number): string =>
    precedence(child) === NEGATIVE
      ? `\\left(${print(child, path)}\\right)`
      : wrap(child, path, minimum);

  const list = (nodes: readonly Node[], path: Path, key: string) =>
    nodes.map((child, i) => print(child, at(path, key, i))).join(", ");

  const printCall = (n: Call, path: Path, exponent?: [Node, Path]) => {
    // A logarithm's base is its second argument, written as a subscript.
    const base =
      n.function.kind === "constant" &&
      n.function.name === "log" &&
      n.args.length === 2
        ? n.args[1]!
        : undefined;
    const args = base ? n.args.slice(0, 1) : n.args;
    const name =
      wrap(n.function, at(path, "function"), ATOMIC) +
      (base ? `_{${print(base, at(path, "args", 1))}}` : "") +
      (exponent ? `^{${print(...exponent)}}` : "");
    if (n.style?.parentheses === false && args.length === 1) {
      return `${name} ${wrap(args[0]!, at(path, "args", 0), 66)}`;
    }
    return `${name}\\left(${list(args, path, "args")}\\right)`;
  };

  const printApply = (n: Apply, path: Path): string => {
    const arg = (i: number) => at(path, "args", i);
    const [a, b] = n.args;
    switch (n.operator) {
      case "add":
        return n.args
          .map((x, i) =>
            i === 0 ? wrap(x, arg(i), 50) : operand(x, arg(i), 50),
          )
          .join(" + ");
      case "subtract":
        return `${wrap(a!, arg(0), 50)} - ${operand(b!, arg(1), 51)}`;
      case "plusMinus":
        return n.args.length === 1
          ? `\\pm ${wrap(a!, arg(0), 60)}`
          : `${wrap(a!, arg(0), 50)} \\pm ${operand(b!, arg(1), 51)}`;
      case "negate":
        return `-${operand(a!, arg(0), 60)}`;
      case "multiply": {
        const style = n.style?.multiplication;
        const separator =
          style === "times" ? String.raw` \times ` : String.raw` \cdot `;
        return n.args
          .map((x, i) => {
            if (i === 0) return wrap(x, arg(0), 60);
            const text = operand(x, arg(i), 61);
            if (style !== "implicit") return separator + text;
            // Numbers can't sit side by side: `2 \cdot 3`, not `23`.
            return /^[\d.]/.test(text) ? separator + text : text;
          })
          .join("");
      }
      case "divide": {
        const division = n.style?.division ?? "fraction";
        if (division === "fraction") {
          return `\\frac{${print(a!, arg(0))}}{${print(b!, arg(1))}}`;
        }
        const symbol = division === "obelus" ? String.raw` \div ` : " / ";
        return `${wrap(a!, arg(0), 60)}${symbol}${operand(b!, arg(1), 61)}`;
      }
      case "power":
        if (n.style?.power === "onFunction" && a!.kind === "call") {
          return printCall(a, arg(0), [b!, arg(1)]);
        }
        return `${needsParensAsBase(a!) ? `\\left(${print(a!, arg(0))}\\right)` : print(a!, arg(0))}^{${print(b!, arg(1))}}`;
      case "root":
        return b!.kind === "rational" &&
          b.numerator === "2" &&
          b.denominator === "1"
          ? `\\sqrt{${print(a!, arg(0))}}`
          : `\\sqrt[${print(b!, arg(1))}]{${print(a!, arg(0))}}`;
      case "abs":
        return `\\left|${print(a!, arg(0))}\\right|`;
      case "factorial":
        return `${wrap(a!, arg(0), 91)}!`;
      case "not":
        return `\\lnot ${wrap(a!, arg(0), 31)}`;
      default: {
        const known = infix[n.operator];
        if (!known) {
          return `\\operatorname{${n.operator}}\\left(${list(n.args, path, "args")}\\right)`;
        }
        const [symbol, own] = known;
        return n.args
          .map((x, i) => wrap(x, arg(i), i === 0 ? own : own + 1))
          .join(symbol);
      }
    }
  };

  const printNode = (n: Node, path: Path): string => {
    switch (n.kind) {
      case "rational":
        return rationalLatex(n);
      case "approximate":
        return n.value;
      case "symbol":
        return n.subscript
          ? `${symbolName(n.name)}_{${print(n.subscript, at(path, "subscript"))}}`
          : symbolName(n.name);
      case "constant":
        return n.style &&
          "notation" in n.style &&
          n.style.notation === "inverse"
          ? `${constants[n.name].replace("arc", "")}^{-1}`
          : constants[n.name];
      case "apply":
        return printApply(n, path);
      case "relation":
        return n.operands
          .map((operand, i) =>
            i === 0
              ? print(operand, at(path, "operands", 0))
              : `${relations[n.operators[i - 1]!]} ${print(operand, at(path, "operands", i))}`,
          )
          .join(" ");
      case "system":
        return `\\begin{cases} ${n.relations
          .map((r, i) => print(r, at(path, "relations", i)))
          .join(String.raw` \\ `)} \\end{cases}`;
      case "finiteSet":
        if (n.elements.length === 0) {
          return n.style?.notation === "emptySymbol"
            ? String.raw`\varnothing`
            : String.raw`\{\}`;
        }
        return `\\left\\{${list(n.elements, path, "elements")}\\right\\}`;
      case "interval": {
        const reversed = n.style?.openEnd === "reversedBracket";
        const open = n.lowerClosed ? "[" : reversed ? "]" : "(";
        const close = n.upperClosed ? "]" : reversed ? "[" : ")";
        return `\\left${open}${print(n.lower, at(path, "lower"))}, ${print(n.upper, at(path, "upper"))}\\right${close}`;
      }
      case "setBuilder": {
        const parts = [
          ...n.bindings.map((binding, i) => {
            const variable = print(
              binding.variable,
              at(path, "bindings", i, "variable"),
            );
            return binding.domain
              ? `${variable} \\in ${print(binding.domain, at(path, "bindings", i, "domain"))}`
              : variable;
          }),
          ...n.conditions.map((c, i) => print(c, at(path, "conditions", i))),
        ];
        return `\\left\\{${print(n.element, at(path, "element"))} \\mid ${parts.join(", ")}\\right\\}`;
      }
      case "call":
        return printCall(n, path);
      case "lambda": {
        const params = list(n.params, path, "params");
        return `${n.params.length === 1 ? params : `\\left(${params}\\right)`} \\mapsto ${print(n.body, at(path, "body"))}`;
      }
      case "vector": {
        if (n.style?.brackets === "angle") {
          return `\\left\\langle ${list(n.entries, path, "entries")}\\right\\rangle`;
        }
        const environment =
          n.style?.brackets === "round" ? "pmatrix" : "bmatrix";
        const separator =
          n.style?.orientation === "column" ? String.raw` \\ ` : " & ";
        const entries = n.entries
          .map((e, i) => print(e, at(path, "entries", i)))
          .join(separator);
        return `\\begin{${environment}} ${entries} \\end{${environment}}`;
      }
      case "matrix": {
        const environment =
          n.style?.brackets === "round" ? "pmatrix" : "bmatrix";
        const rows = n.rows
          .map((row, i) =>
            row.map((e, j) => print(e, at(path, "rows", i, j))).join(" & "),
          )
          .join(String.raw` \\ `);
        return `\\begin{${environment}} ${rows} \\end{${environment}}`;
      }
      case "tuple":
        // A point's parentheses are its grouping; a bare list has none.
        return list(n.elements, path, "elements");
    }
  };

  return print(node, []);
}
