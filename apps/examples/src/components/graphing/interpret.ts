// What each row of the calculator means: a definition, curves to plot, or a
// value to show. The math (solving, evaluating, and finding what keeps an
// expression from evaluating) is compute's; this only sorts rows by their
// shape.
import {
  denseBranches,
  evaluateExact,
  evaluateFloat,
  evaluationProblems,
  holds,
  integrate,
  relationsOf,
  solveFor,
  type EvaluationProblem,
  type Scope,
  type SolveProblem,
} from "@math-libraries/compute";
import {
  and,
  call,
  chain,
  defaultFunctions,
  eq,
  freeSymbols,
  integer,
  lambda,
  or,
  spellRational,
  substitute,
  symbol,
  symbolKey,
  toDebugString,
  type Condition,
  type Context,
  type Integral,
  type Node,
  type Relation,
  type SymbolNode,
} from "@math-libraries/structs";
import type { StructsParseResult } from "@math-libraries/strands";

/**
 * What symbols mean in every row: `f`, `g` and `h` name functions, called
 * with parentheses, beside the known functions such as `sin`.
 */
export const context: Context = {
  functions: [
    ...defaultFunctions,
    { name: "f", parenthesesRequired: true },
    { name: "g", parenthesesRequired: true },
    { name: "h", parenthesesRequired: true },
  ],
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
  /**
   * Where the relation's solutions are only dense, as for `y < (−1)^x`,
   * which holds on rays above some rational x and nowhere else: drawn as
   * glittering dust in proportion to compute's share of solutions there,
   * never filled.
   */
  readonly dense?: DenseRegion;
}

/** The dense part of a region, from compute's `denseBranches`. */
export interface DenseRegion {
  /**
   * Where each of its branches' links, and where it's dense, cross each
   * line across the graph, as a region's boundaries do.
   */
  readonly boundaries: readonly Node[];
  /** Where the region is dense; empty for everywhere, with nothing solid. */
  readonly where: readonly Condition[];
  /**
   * Its branches, each an ordinary relation, as `y < 1` and `y < −1` for
   * `y < (−1)^x`. Whether a point solves the region depends only on the
   * variable it runs along (through the exponent), so each solution is a
   * whole ray across the graph: every point of a line across where its
   * branch holds.
   */
  readonly branches: readonly Relation[];
  /** Each branch's own boundaries, among `boundaries`. */
  readonly branchBoundaries: readonly (readonly Node[])[];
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
  /** The name it's looked up by in a scope, its `symbolKey`. */
  readonly name: string;
  /** The symbol it defines, to show. */
  readonly symbol: SymbolNode;
  readonly value: Node;
}

/** The definition a parsed row makes, if it's `a = …` or `f(x) = …`. */
function definitionOf(node: Node): Definition | undefined {
  if (node.kind !== "relation" || node.operators.join() !== "eq") return;
  const [left, right] = node.operands as [Node, Node];
  if (left.kind === "symbol" && !["x", "y"].includes(symbolKey(left))) {
    return { name: symbolKey(left), symbol: left, value: right };
  }
  if (
    left.kind === "call" &&
    left.function.kind === "symbol" &&
    left.args.every((arg) => arg.kind === "symbol")
  ) {
    return {
      name: symbolKey(left.function),
      symbol: left.function,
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
      return `${toDebugString(problem.symbol)} isn't defined.`;
    case "circular":
      return `${toDebugString(problem.symbol)} is defined in terms of itself.`;
    case "arity":
      return `${toDebugString(problem.symbol)} takes ${problem.expected} input${problem.expected === 1 ? "" : "s"}, not ${problem.given}.`;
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
  const { notation } = spellRational(node);
  if (notation !== "integer" && notation !== "decimal") return undefined;
  return evaluateFloat(node);
}

/** A value to show under a row: exact when it can be, else approximate. */
function valueOf(node: Node, scope: Scope): string {
  const value = evaluateExact(node, scope);
  if (!value) return "This has no real value.";
  const sign = value.kind === "approximate" ? "≈" : "=";
  return `${sign} ${toDebugString(value)}`;
}

/** Whether `node` needs a value for `name` to be evaluated. */
function uses(node: Node, name: string, scope: Scope): boolean {
  return evaluationProblems(node, scope).some(
    (p) => p.kind === "unknown" && symbolKey(p.symbol) === name,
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
    (node.style?.brackets ?? "round") === "round" &&
    node.elements.length === 2
  );
}

/**
 * The coordinate pairs `node` is written as: one pair, or a list of them,
 * `(1, 2), (3, 4)`. `undefined` if it's anything else.
 */
function pairsOf(node: Node): (readonly Node[])[] | undefined {
  if (isPair(node)) return [node.elements];
  if (node.kind === "tuple" && node.style?.brackets === "none") {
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
  const dense = denseRegion(node, scope, along);
  return {
    curves: boundaries,
    region: {
      along,
      boundaries: boundaries.map((b) => b.node),
      relation: node,
      ...(dense && "boundaries" in dense && { dense }),
    },
    ...(dense && "message" in dense && { message: dense.message }),
  };
}

/**
 * The dense part of an inequality's region, or why it can't be drawn: each
 * branch is an ordinary inequality, solved for its boundaries like any
 * other, along with where the branches apply.
 */
function denseRegion(
  node: Relation,
  scope: Scope,
  along: "x" | "y",
): DenseRegion | { message: string } | undefined {
  const found = denseBranches(node, scope, ["x", "y"]);
  if (!found) return undefined;
  if ("problem" in found) {
    return {
      message:
        "Its solutions are dense in places this can't work out, so only part of it is drawn.",
    };
  }
  const across = along === "x" ? "y" : "x";
  // The solutions are whole rays across the graph only when which branch
  // applies is decided along it; otherwise they lie on curves this doesn't
  // draw.
  if (freeSymbols(found.exponent).some((s) => symbolKey(s) === across)) {
    return {
      message: `Its solutions depend on ${across} through a power, which can't be drawn yet.`,
    };
  }
  const boundaries: Node[] = [];
  const branches: Relation[] = [];
  const branchBoundaries: Node[][] = [];
  for (const { node: branch } of found.branches) {
    if (branch.kind !== "relation") return undefined;
    branches.push(branch);
    const own: Node[] = [];
    branchBoundaries.push(own);
    for (let i = 0; i + 1 < branch.operands.length; i++) {
      const solving = solveFor(
        eq(branch.operands[i]!, branch.operands[i + 1]!),
        across,
      );
      // A branch with nothing to solve, as y < 1 has for x, crosses
      // nowhere; one that can't be solved can't be drawn.
      if (solving.problem?.kind === "noVariable") continue;
      if (solving.problem) return undefined;
      boundaries.push(...solving.solutions);
      own.push(...solving.solutions);
    }
  }
  // Where the branches apply can cut a line across the graph too, as
  // y < 0 does each column.
  for (const relation of found.where.flatMap(relationsOf)) {
    const [left, right] = relation.operands as [Node, Node];
    const solving = solveFor(eq(left, right), across);
    if (!solving.problem) boundaries.push(...solving.solutions);
  }
  return { boundaries, where: found.where, branches, branchBoundaries };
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

/**
 * An integral with no x outside it. An indefinite one is a family of curves,
 * so it shows its antiderivative. A definite one shows its value, and is
 * drawn as its integrand along x with the area between it and the x axis
 * shaded across its bounds.
 */
function integralMeaning(node: Integral, scope: Scope): RowMeaning {
  if (!node.bounds) {
    const found = integrate(node, { scope });
    if (found.problem) {
      return { message: "No antiderivative of this could be found." };
    }
    return {
      message: `= ${toDebugString(found.value)}. This is a family of curves, one for each ${toDebugString(found.constant!)}; give it bounds, as ∫₀ˣ, to draw one.`,
    };
  }
  const problem = problemWith(node, scope);
  if (problem) return problem;
  const message = valueOf(node, scope);
  // Drawn along x, with the integrand's variable written as x. One that
  // needs y, or x for something else, is only a value.
  const name = symbolKey(node.variable);
  const x = symbol("x");
  const body = name === "x" ? node.body : substitute(node.body, name, x);
  if (name !== "x" && uses(node.body, "x", scope)) return { message };
  if (problemWith(body, scope, ["x"])) return { message };
  const { lower, upper } = node.bounds;
  const y = symbol("y");
  const zero = integer(0);
  const area = and(
    or(chain(lower, "le", x, "le", upper), chain(upper, "le", x, "le", lower)),
    or(chain(zero, "le", y, "le", body), chain(body, "le", y, "le", zero)),
  );
  return {
    message,
    curves: [{ along: "x", node: body }],
    region: { along: "x", boundaries: [body, zero], relation: area },
  };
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
      return {
        message: `${toDebugString(definition.symbol)} is defined more than once.`,
      };
    }
    if (definition.value.kind === "lambda") {
      const [param, ...rest] = definition.value.params;
      // A function of one variable is drawn as y = f(x).
      if (param && rest.length === 0) {
        const variables = [symbolKey(param)];
        const problem = problemWith(definition.value.body, scope, variables);
        if (problem) return problem;
        const fx = call(definition.symbol, symbol("x"));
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
  if (node.kind === "integral" && !uses(node, "x", scope)) {
    return integralMeaning(node, scope);
  }
  if (uses(node, "x", scope)) return curves([node], "x", scope);
  const problem = problemWith(node, scope);
  if (problem) return problem;
  return { message: valueOf(node, scope) };
}
