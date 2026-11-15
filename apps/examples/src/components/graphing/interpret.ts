// What each row of the calculator means: a definition, curves to plot, or a
// value to show. The math (solving, evaluating, and finding what keeps an
// expression from evaluating) is compute's; this only sorts rows by their
// shape.
import {
  evaluateExact,
  evaluateFloat,
  evaluationProblems,
  holds,
  scopeName,
  solveFor,
  type EvaluationProblem,
  type Scope,
  type SolveProblem,
} from "@math-libraries/compute";
import {
  call,
  eq,
  lambda,
  symbol,
  toDebugString,
  type Context,
  type Node,
  type Relation,
  type SymbolNode,
} from "@math-libraries/structs";
import type { StructsParseResult } from "@math-libraries/input";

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
  /**
   * The relation this curve is a boundary of: drawn solid where the
   * relation holds on the curve, dashed where it holds only beside it (as
   * for `y < x`), and not at all where it holds on neither side.
   */
  readonly boundary?: Node;
}

/**
 * A region to shade: where `relation`, in x and y, holds. Its boundaries,
 * which run along `along` as curves do, cut each line across the graph
 * into stretches where the relation holds throughout or fails throughout.
 */
export interface Region {
  readonly along: "x" | "y";
  readonly boundaries: readonly Node[];
  readonly relation: Node;
}

/** A point to draw, in graph coordinates. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface RowMeaning {
  /** Curves to draw in the row's color: two for `y = ±…`. */
  readonly curves?: readonly Curve[];
  /** A region to shade in the row's color. */
  readonly region?: Region;
  /** Points to draw in the row's color. */
  readonly points?: readonly Point[];
  /** What to show under the row. */
  readonly message?: string;
  /**
   * The value of a definition written as just a number, as in `a = −2.5`,
   * which a slider under the row can change.
   */
  readonly slider?: number;
  /** A name the row needs that no row defines, which can be given a slider. */
  readonly missing?: string;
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
 * with `variables` given values when it's drawn. A missing name that a row
 * could define as a number, one with no subscript that isn't x, y or a
 * function's name, is given as `missing`.
 */
function problemWith(
  node: Node,
  scope: Scope,
  variables: readonly string[] = [],
): RowMeaning | undefined {
  const [problem] = evaluationProblems(node, scope, { variables });
  if (!problem) return undefined;
  const message = describe(problem);
  if (problem.kind !== "unknown") return { message };
  const { name, subscript } = problem.symbol;
  const isFunction = context.functions?.some((f) => f.name === name);
  return subscript || isFunction || ["x", "y"].includes(name)
    ? { message }
    : { message, missing: name };
}

/**
 * The number `node` is written as, if it's only a number, as in `−2.5`: an
 * integer or a decimal, maybe negated.
 */
function writtenNumber(node: Node): number | undefined {
  if (node.kind === "apply" && node.operator === "negate") {
    const [arg] = node.args;
    const inner = arg && writtenNumber(arg);
    return inner === undefined ? undefined : -inner;
  }
  if (node.kind !== "rational") return undefined;
  const notation = node.style?.notation;
  if (notation !== "integer" && notation !== "decimal") return undefined;
  return evaluateFloat(node);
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

/** Curves along `along`, or why one can't be drawn. */
function curves(
  nodes: readonly Node[],
  along: "x" | "y",
  scope: Scope,
): RowMeaning {
  for (const node of nodes) {
    const problem = problemWith(node, scope, [along]);
    if (problem) return problem;
  }
  return { curves: nodes.map((node) => ({ along, node })) };
}

/** Whether `node` is a coordinate pair written in parentheses, `(1, 2)`. */
function isPair(node: Node): node is Node & { kind: "tuple" } {
  return (
    node.kind === "tuple" &&
    node.style?.grouped === "round" &&
    node.elements.length === 2
  );
}

/**
 * The coordinate pairs `node` is written as: one pair, or a list of them,
 * `(1, 2), (3, 4)`. `undefined` if it's anything else.
 */
function pairsOf(node: Node): (readonly Node[])[] | undefined {
  if (isPair(node)) return [node.elements];
  if (node.kind === "tuple" && !node.style?.grouped) {
    const pairs = node.elements.filter(isPair);
    if (pairs.length === node.elements.length) {
      return pairs.map((pair) => pair.elements);
    }
  }
  return undefined;
}

/** Points at the values of each pair's coordinates, or why one can't be. */
function points(pairs: readonly (readonly Node[])[], scope: Scope): RowMeaning {
  for (const coordinate of pairs.flat()) {
    const problem = problemWith(coordinate, scope);
    if (problem) return problem;
  }
  const found = pairs.map(([x, y]) => ({
    x: evaluateFloat(x!, scope),
    y: evaluateFloat(y!, scope),
  }));
  if (found.some((point) => !Number.isFinite(point.x + point.y))) {
    return { message: "A coordinate isn't a real number." };
  }
  return { points: found };
}

/** A problem from `solveFor`, in words. */
function describeSolving(problem: SolveProblem, variable: string): string {
  switch (problem.kind) {
    case "notEquation":
    case "noVariable":
      return "This has no x or y to graph.";
    case "degree":
      return `${variable} is raised to the power ${problem.degree}. Only equations up to ${variable}² can be graphed yet.`;
    case "inside":
      return `${variable} is inside ${toDebugString(problem.node)}, so it can't be solved for.`;
  }
}

/**
 * Each equation solved for y, to draw along x, or else each solved for x,
 * to draw along y: the values for each equation, or why it can't be.
 */
function solveAll(
  equations: readonly Node[],
): { along: "x" | "y"; solutions: Node[][] } | { message: string } {
  const forY = equations.map((equation) => solveFor(equation, "y"));
  const problemY = forY.find((solving) => solving.problem)?.problem;
  if (!problemY) {
    return { along: "x", solutions: forY.map((s) => [...s.solutions]) };
  }
  const forX = equations.map((equation) => solveFor(equation, "x"));
  const problemX = forX.find((solving) => solving.problem)?.problem;
  if (!problemX) {
    return { along: "y", solutions: forX.map((s) => [...s.solutions]) };
  }
  return problemY.kind === "noVariable"
    ? { message: describeSolving(problemX, "x") }
    : { message: describeSolving(problemY, "y") };
}

/** An equation in x and y, drawn as the curves of its solutions. */
function equationCurves(node: Node, scope: Scope): RowMeaning {
  const solved = solveAll([node]);
  if ("message" in solved) return solved;
  return curves(solved.solutions.flat(), solved.along, scope);
}

/**
 * An inequality in x and y, as a shaded region. Each link of a chain, made
 * an equation, is solved for its boundary.
 */
function inequalityRegion(node: Relation, scope: Scope): RowMeaning {
  for (const operand of node.operands) {
    const problem = problemWith(operand, scope, ["x", "y"]);
    if (problem) return problem;
  }
  const links = node.operators.map((_, i) =>
    eq(node.operands[i]!, node.operands[i + 1]!),
  );
  const solved = solveAll(links);
  if ("message" in solved) return solved;
  const { along } = solved;
  const boundaries = solved.solutions
    .flat()
    .map((solution) => ({ along, node: solution, boundary: node }));
  for (const boundary of boundaries) {
    const problem = problemWith(boundary.node, scope, [along]);
    if (problem) return problem;
  }
  return {
    curves: boundaries,
    region: {
      along,
      boundaries: boundaries.map((b) => b.node),
      relation: node,
    },
  };
}

/**
 * Whether a relation with no x or y in it is true, as in `2 + 2 = 4`, or
 * why it can't be told.
 */
function truthOf(node: Relation, scope: Scope): RowMeaning {
  for (const operand of node.operands) {
    const problem = problemWith(operand, scope);
    if (problem) return problem;
  }
  const truth = holds(node, scope);
  if (truth === undefined) return { message: "This has no real value." };
  return { message: truth ? "This is true." : "This is false." };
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
    const definition = definitionOf(node);
    if (!definition) {
      const graphed = node.operands.some(
        (operand) => uses(operand, "x", scope) || uses(operand, "y", scope),
      );
      if (!graphed) return truthOf(node, scope);
      return node.operators.join() === "eq"
        ? equationCurves(node, scope)
        : inequalityRegion(node, scope);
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
        if (problem) return problem;
        const fx = call(symbol(definition.name), symbol("x"));
        return { curves: [{ along: "x", node: fx }] };
      }
      return {};
    }
    const pairs = pairsOf(definition.value);
    if (pairs) return points(pairs, scope);
    const slider = writtenNumber(definition.value);
    if (slider !== undefined) return { slider };
    const problem = problemWith(definition.value, scope);
    if (problem) return problem;
    return { message: valueOf(definition.value, scope) };
  }
  // Coordinate pairs are drawn as points. A bare expression in x is drawn
  // as y = …; one with no variables shows its value.
  const pairs = pairsOf(node);
  if (pairs) return points(pairs, scope);
  if (uses(node, "x", scope)) return curves([node], "x", scope);
  const problem = problemWith(node, scope);
  if (problem) return problem;
  return { message: valueOf(node, scope) };
}
