// What each row of the calculator means: a definition, a curve to plot, or a
// value to show. The math (evaluating, and finding what keeps an expression
// from evaluating) is compute's; this only sorts rows by their shape.
import {
  evaluateExact,
  evaluationProblems,
  scopeName,
  type EvaluationProblem,
  type Scope,
} from "@math-libraries/compute";
import {
  call,
  lambda,
  symbol,
  toDebugString,
  type Context,
  type Node,
  type SymbolNode,
} from "@math-libraries/structs";
import type { StructsParseResult } from "@math-libraries/type";

/** What symbols mean in every row: `f`, `g` and `h` name functions. */
export const context: Context = {
  functions: [symbol("f"), symbol("g"), symbol("h")],
};

/**
 * A curve to draw: `y` as a function of `x` (`along: "x"`), or `x` as a
 * function of `y`. Evaluate `node` with the scope, plus a value for the
 * variable it runs along.
 */
export interface Curve {
  readonly along: "x" | "y";
  readonly node: Node;
}

export interface RowMeaning {
  /** A curve to draw in the row's color. */
  readonly curve?: Curve;
  /** What to show under the row. */
  readonly message?: string;
}

/** A definition a row makes, by name. */
interface Definition {
  readonly name: string;
  readonly value: Node;
}

/** The definition a parsed row makes, if it's `a = …` or `f(x) = …`. */
function definitionOf(node: Node): Definition | undefined {
  if (node.kind !== "relation" || node.operators.join() !== "eq") return;
  const [left, right] = node.operands as [Node, Node];
  if (left.kind === "symbol" && !["x", "y"].includes(scopeName(left))) {
    return { name: scopeName(left), value: right };
  }
  if (
    left.kind === "call" &&
    left.function.kind === "symbol" &&
    left.args.every((arg) => arg.kind === "symbol")
  ) {
    return {
      name: scopeName(left.function),
      value: lambda(left.args as SymbolNode[], right),
    };
  }
}

/** The definitions every row can use, and the names defined twice. */
export function scopeOf(results: readonly (Node | undefined)[]): {
  scope: Scope;
  repeated: Set<string>;
} {
  const scope: Record<string, Node> = {};
  const repeated = new Set<string>();
  for (const node of results) {
    const definition = node && definitionOf(node);
    if (!definition) continue;
    if (definition.name in scope) repeated.add(definition.name);
    scope[definition.name] = definition.value;
  }
  return { scope, repeated };
}

/** A problem from `evaluationProblems`, in words. */
function describe(problem: EvaluationProblem): string {
  switch (problem.kind) {
    case "unknown":
      return `${scopeName(problem.symbol)} isn't defined.`;
    case "circular":
      return `${scopeName(problem.symbol)} is defined in terms of itself.`;
    case "arity":
      return `${scopeName(problem.symbol)} takes ${problem.expected} input${problem.expected === 1 ? "" : "s"}, not ${problem.given}.`;
    case "notANumber":
    case "noValue":
      return "This isn't a real number.";
    case "inexact":
      return "This has no exact value.";
    case "tooLarge":
      return "This is too large to work out.";
  }
}

/**
 * The first problem with evaluating `node`, in words, if there is one,
 * with `variables` given values when it's drawn.
 */
function problemWith(
  node: Node,
  scope: Scope,
  variables: readonly string[] = [],
): string | undefined {
  const [problem] = evaluationProblems(node, scope, { variables });
  return problem && describe(problem);
}

/** A value to show under a row: exact when it can be, else approximate. */
function valueOf(node: Node, scope: Scope): string {
  const value = evaluateExact(node, scope);
  if (!value) return "This has no real value.";
  const sign = value.kind === "rational" ? "=" : "≈";
  return `${sign} ${toDebugString(value)}`;
}

/** Whether `node` needs a value for `name` to be evaluated. */
function uses(node: Node, name: string, scope: Scope): boolean {
  return evaluationProblems(node, scope).some(
    (p) => p.kind === "unknown" && scopeName(p.symbol) === name,
  );
}

/** A curve along `along`, or why it can't be drawn. */
function curve(node: Node, along: "x" | "y", scope: Scope): RowMeaning {
  const problem = problemWith(node, scope, [along]);
  return problem ? { message: problem } : { curve: { along, node } };
}

/** What a row means, given every row's definitions. */
export function meaningOf(
  parsed: StructsParseResult | undefined,
  scope: Scope,
  repeated: ReadonlySet<string>,
): RowMeaning {
  if (!parsed) return {};
  const node = parsed.result;
  if (!node) {
    return parsed.issues.length > 0 && parsed.fragments.length > 0
      ? { message: "This isn't finished yet." }
      : {};
  }
  if (node.kind === "relation") {
    if (node.operators.join() !== "eq") {
      return { message: "Inequalities can't be graphed yet." };
    }
    const [left, right] = node.operands as [Node, Node];
    if (left.kind === "symbol" && scopeName(left) === "y") {
      return curve(right, "x", scope);
    }
    if (left.kind === "symbol" && scopeName(left) === "x") {
      return curve(right, "y", scope);
    }
    const definition = definitionOf(node);
    if (!definition) {
      return {
        message: "Only y = …, x = …, and definitions can be graphed.",
      };
    }
    if (repeated.has(definition.name)) {
      return { message: `${definition.name} is defined more than once.` };
    }
    if (definition.value.kind === "lambda") {
      const [param, ...rest] = definition.value.params;
      // A function of one variable is drawn as y = f(x).
      if (param && rest.length === 0) {
        const variables = [scopeName(param)];
        const problem = problemWith(definition.value.body, scope, variables);
        if (problem) return { message: problem };
        const fx = call(symbol(definition.name), symbol("x"));
        return { curve: { along: "x", node: fx } };
      }
      return {};
    }
    const problem = problemWith(definition.value, scope);
    if (problem) return { message: problem };
    return { message: valueOf(definition.value, scope) };
  }
  // A bare expression in x is drawn as y = …; one with no variables shows
  // its value.
  if (uses(node, "x", scope)) return curve(node, "x", scope);
  const problem = problemWith(node, scope);
  if (problem) return { message: problem };
  return { message: valueOf(node, scope) };
}
