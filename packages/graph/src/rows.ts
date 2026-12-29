// What each row of a graph means: a definition, curves to plot, or a value to
// show. The math (solving, evaluating, and finding what keeps an
// expression from evaluating) is compute's; this only sorts rows by their
// shape.
import {
  compileDenseSolid,
  denseBranches,
  elementsBetween,
  evaluateExact,
  evaluateFloat,
  evaluationProblems,
  factor,
  holds,
  integrate,
  relationsOf,
  restrictions,
  solveFor,
  solveSet,
  type EvaluationProblem,
  type Scope,
  type SolveProblem,
  type Solving,
} from "@bamboo-math/compute";
import {
  and,
  call,
  chain,
  defaultFunctions,
  divide,
  eq,
  equals,
  finiteSet,
  freeSymbols,
  integer,
  lambda,
  multiply,
  or,
  spellRational,
  subtract,
  substitute,
  substituteAll,
  symbol,
  symbolKey,
  toDebugString,
  type Condition,
  type Context,
  type Integral,
  type Node,
  type Relation,
  type SymbolNode,
} from "@bamboo-math/structs";
import type { StructsParseResult } from "@bamboo-math/strands";

/** How many dimensions a graph shows: a number line, the plane, or space. */
export type Dimension = 1 | 2 | 3;

/**
 * What symbols mean in every row: `f`, `g` and `h` name functions, called
 * with parentheses, beside the known functions such as `sin`.
 */
export const rowContext: Context = {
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
  /** The variable the curve is a function of. */
  readonly along: "x" | "y";
  /** The other coordinate, as an expression in that variable. */
  readonly node: Node;
  /**
   * The relation this curve is a boundary of, when some of its solutions are
   * dense (compute gives any other region's sides): drawn solid where the
   * relation holds on the curve, dashed where it holds only beside it (as
   * for `y < x`), and not at all where it holds on neither side.
   */
  readonly boundary?: Node;
  /** Whether it's a boundary its relation leaves out, as `<` does. */
  readonly open?: boolean;
  /**
   * Whether it's only a drawing in the plane, as an integrand is, and not an
   * equation, which in 3D is the surface the curve sweeps out along z.
   */
  readonly flat?: boolean;
}

/** A coordinate, which every row can graph and none can define. */
export type Axis = "x" | "y" | "z";
const axes: readonly Axis[] = ["x", "y", "z"];
const isAxis = (name: string) => axes.includes(name as Axis);

/**
 * A surface to draw in 3D: `node` gives the coordinate `axis` from the
 * other two.
 */
export interface Surface {
  /** The coordinate `node` gives. */
  readonly axis: Axis;
  /** That coordinate, as an expression in the other two. */
  readonly node: Node;
  /**
   * Whether the same surface is also given along every other axis it
   * depends on, as a sphere is. Each is then drawn only where it isn't
   * steep, which another covers.
   */
  readonly shared: boolean;
  /** Where it's drawn, when that's only part of it, as a volume's sides are. */
  readonly where?: readonly Condition[];
  /**
   * Whether to draw `only` the part that's dense with points, for one whose
   * curve in the plane sweeps out the rest or another axis's surface has it, or
   * `never` that part, for one that another axis's gives it for.
   */
  readonly dense?: "only" | "never";
  /**
   * The axes whose surfaces each give all of the dense part, if there are more
   * than one, for each place to be drawn by the one it's least steep for.
   */
  readonly denseAxes?: readonly Axis[];
  /**
   * For the dense side of a solid, whether it's part of the solid, as for `≤`,
   * or not, as for `<`.
   */
  readonly side?: "closed" | "open";
}

/** A solid to fill in 3D: where `relation`, in x, y and z, holds. */
export interface Solid {
  /** The inequality whose solutions fill it. */
  readonly relation: Relation;
  /**
   * Whether `relation` is an equation, one that can't be solved for x, y or z.
   * It has nothing to fill: its surface is the solid's one side, as
   * `compileSolid` gives it.
   */
  readonly surface?: boolean;
  /**
   * Where each branch of the part that's only dense, if there is one, holds,
   * and the share of the places there that are solutions.
   */
  readonly dense?: readonly {
    readonly holds: Condition;
    readonly share: number;
  }[];
  /** Whether the row's surfaces show the sides of its dense part. */
  readonly sided?: boolean;
}

/** A region to shade: where `relation`, in x and y, holds. */
export interface Region {
  /** The inequality, or several together, whose solutions are shaded. */
  readonly relation: Node;
  /**
   * Where the relation's solutions are only dense, as for `y < (−1)^x`,
   * which holds on rays above some rational x and nowhere else: drawn as
   * glittering dust in proportion to compute's share of solutions there,
   * never filled.
   */
  readonly dense?: DenseRegion;
  /**
   * Whether it's only a drawing in the plane, and not a solid in 3D. Its row's
   * curves are drawn along its sides.
   */
  readonly flat?: boolean;
  /**
   * Whether `relation` is an equation, one that can't be solved for x or y.
   * It has nothing to shade: its curve is the region's sides, as
   * `compileRegion` gives them, and in 3D is the surface they sweep out.
   */
  readonly curve?: boolean;
}

/** The dense part of a region, from compute's `denseBranches`. */
export interface DenseRegion {
  /** The variable its boundaries are functions of. */
  readonly along: "x" | "y";
  /**
   * Where each of its branches' links, and where it's dense, cross each
   * line across the graph. They run along `along`, as curves do, and cut each
   * line into stretches where a branch holds throughout or fails throughout.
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
  /** How far along x it is. */
  readonly x: number;
  /** How far along y it is. */
  readonly y: number;
}

/** A point in space, in graph coordinates. */
export interface SpacePoint extends Point {
  /** How far along z it is. */
  readonly z: number;
}

/** What a row says under its input. */
export interface Message {
  /** The message, ready to show. */
  readonly text: string;
  /**
   * Whether it's why the row, or part of it, can't be graphed or worked out,
   * rather than a result such as `= 8`.
   */
  readonly warning?: boolean;
  /**
   * The dimensions the row needs to be graphed, when that's more than are
   * shown.
   */
  readonly needs?: 2 | 3;
}

/**
 * What a row draws, and what it says, from {@link rowMeaning}. Only what the
 * row has is there: a row that only defines something has nothing to draw.
 */
export interface RowMeaning {
  /** Curves to draw in the row's color: two for `y = ±…`. */
  readonly curves?: readonly Curve[];
  /** A region to shade in the row's color. */
  readonly region?: Region;
  /** Points to draw in the row's color. */
  readonly points?: readonly Point[];
  /** A set of numbers to draw on the number line, in 1D. */
  readonly line?: Node;
  /** Surfaces to draw in the row's color, in 3D. */
  readonly surfaces?: readonly Surface[];
  /** A solid to fill in the row's color, in 3D. */
  readonly solid?: Solid;
  /** Points in space to draw in the row's color, in 3D. */
  readonly spacePoints?: readonly SpacePoint[];
  /** What to show under the row. */
  readonly message?: Message;
  /**
   * The value of a definition written as just a number, as in `a = −2.5`,
   * which a slider under the row can change.
   */
  readonly slider?: number;
  /** A name the row needs that no row defines, which can be given a slider. */
  readonly missing?: string;
}

/** Why a row, or part of it, can't be graphed or worked out. */
const warning = (text: string): { readonly message: Message } => ({
  message: { text, warning: true },
});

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
  if (left.kind === "symbol" && !isAxis(symbolKey(left))) {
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

/**
 * The definitions every row can use, and the names defined twice. A row
 * defines something when it's `a = …` or `f(x) = …`, for any name but x, y
 * and z. Pass both on to {@link rowMeaning}.
 *
 * @param results - Every row's struct, or `undefined` for one with none yet.
 * @returns `scope` has each name's value, the last one where there are
 * several, and `repeated` has the names with several.
 */
export function rowScope(results: readonly (Node | undefined)[]): {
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
    case "diverges":
      return "This sum doesn't approach a number.";
    case "inexact":
      return "This has no exact value.";
    case "tooLarge":
      return "This is too large to work out.";
  }
}

/**
 * The first problem with evaluating `node`, in words, if there is one,
 * with `variables` given values when it's drawn. A missing name that a row
 * could define as a number, one with no subscript that isn't x, y, z or a
 * function's name, is given as `missing`.
 */
function problemWith(
  node: Node,
  scope: Scope,
  variables: readonly string[] = [],
): RowMeaning | undefined {
  const [problem] = evaluationProblems(node, scope, { variables });
  if (!problem) return undefined;
  const described = warning(describe(problem));
  if (problem.kind !== "unknown") return described;
  const { name, subscript } = problem.symbol;
  const isFunction = rowContext.functions?.some((f) => f.name === name);
  return subscript || isFunction || isAxis(name)
    ? described
    : { ...described, missing: name };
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
function valueOf(node: Node, scope: Scope): Message {
  const value = evaluateExact(node, scope);
  if (!value) return warning("This has no real value.").message;
  const sign = value.kind === "approximate" ? "≈" : "=";
  return { text: `${sign} ${toDebugString(value)}` };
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

/** Whether `node` is `count` coordinates in parentheses, as `(1, 2)` is 2. */
function isPoint(node: Node, count: number): node is Node & { kind: "tuple" } {
  return (
    node.kind === "tuple" &&
    (node.style?.brackets ?? "round") === "round" &&
    node.elements.length === count
  );
}

/**
 * The points of `count` coordinates `node` is written as: one, or a list of
 * them, `(1, 2), (3, 4)`. `undefined` if it's anything else.
 */
function pointsOf(node: Node, count: number): (readonly Node[])[] | undefined {
  if (isPoint(node, count)) return [node.elements];
  if (node.kind === "tuple" && node.style?.brackets === "none") {
    const found = node.elements.filter((element) => isPoint(element, count));
    if (found.length === node.elements.length) {
      return found.map((point) => point.elements);
    }
  }
  return undefined;
}

/** The values of each point's coordinates, or why one has none. */
function coordinates(
  points: readonly (readonly Node[])[],
  scope: Scope,
): number[][] | RowMeaning {
  for (const coordinate of points.flat()) {
    const problem = problemWith(coordinate, scope);
    if (problem) return problem;
  }
  const found = points.map((point) =>
    point.map((coordinate) => evaluateFloat(coordinate, scope)),
  );
  return found.flat().every(Number.isFinite)
    ? found
    : warning("A coordinate isn't a real number.");
}

/** Points in the plane, or why one can't be drawn. */
function points(pairs: readonly (readonly Node[])[], scope: Scope): RowMeaning {
  const found = coordinates(pairs, scope);
  if (!Array.isArray(found)) return found;
  return { points: found.map(([x, y]) => ({ x: x!, y: y! })) };
}

/** A problem from `solveFor`, in words. */
function describeSolving(problem: SolveProblem, variable: string): string {
  switch (problem.kind) {
    case "notEquation":
    case "noVariable":
      return "This has no x or y to graph.";
    case "degree":
      return `This has ${variable} to the power ${problem.degree} and to lower powers, which can't be solved for ${variable} yet.`;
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
):
  | { along: "x" | "y"; solutions: Node[][]; solvings: readonly Solving[] }
  | { message: Message } {
  const forY = equations.map((equation) => solveFor(equation, "y"));
  const problemY = forY.find((solving) => solving.problem)?.problem;
  if (!problemY) {
    const solutions = forY.map((s) => [...s.solutions]);
    return { along: "x", solutions, solvings: forY };
  }
  const forX = equations.map((equation) => solveFor(equation, "x"));
  const problemX = forX.find((solving) => solving.problem)?.problem;
  if (!problemX) {
    const solutions = forX.map((s) => [...s.solutions]);
    return { along: "y", solutions, solvings: forX };
  }
  return problemY.kind === "noVariable"
    ? warning(describeSolving(problemX, "x"))
    : warning(describeSolving(problemY, "y"));
}

/**
 * Whether solving `node` divided by something that's 0 where the equation has
 * solutions, which are then lost: `xy = x` gives `y = 1`, but x = 0 solves it
 * too.
 */
function losesSolutions(
  node: Node,
  { where }: Solving,
  along: "x" | "y",
  scope: Scope,
): boolean {
  const across = along === "x" ? "y" : "x";
  const written = withNumbers(node, scope);
  return where.flatMap(relationsOf).some((relation) => {
    if (relation.operators.join() !== "ne") return false;
    const [left, right] = relation.operands as [Node, Node];
    const { set } = solveSet(withNumbers(eq(left, right), scope), along);
    // Any that go on forever repeat, so some of them will do.
    const zeros =
      set &&
      (elementsBetween(set, {}, -Infinity, Infinity) ??
        elementsBetween(set, {}, -10, 10));
    return zeros?.some(({ exact }) => {
      const there = substitute(written, along, exact);
      const { solutions, problem } = solveFor(there, across);
      if (!problem) {
        return solutions.some((s) => Number.isFinite(evaluateFloat(s, scope)));
      }
      // With nothing left to solve for, it holds all along the line or nowhere.
      return problem.kind !== "noVariable"
        ? true
        : [0.7234, 1.3177].every(
            (value) => holds(there, { ...scope, [across]: value }) === true,
          );
    });
  });
}

/**
 * The factors with any of `variables` in them that an equation's sides differ
 * by, each of which is 0 on part of its graph, or nothing if there's only the
 * one.
 */
function factorsOf(
  node: Relation,
  scope: Scope,
  variables: readonly string[],
): Node[] | undefined {
  const written = withNumbers(node, scope) as Relation;
  const [left, right] = written.operands as [Node, Node];
  const isZero = (side: Node) => equals(side, integer(0));
  const difference = isZero(right) ? left : subtract(left, right);
  // Factors can have values where the equation has none.
  if (variables.some((v) => restrictions(difference, scope, v).length > 0)) {
    return undefined;
  }
  const product = factor(difference);
  if (product.kind !== "apply" || product.operator !== "multiply") return;
  return product.args.filter((part) =>
    variables.some((name) => uses(part, name, scope)),
  );
}

/**
 * The curves of an equation whose sides differ by a product, each factor's
 * solved on its own: `xy = x` is `x(y − 1) = 0`, the lines x = 0 and y = 1.
 */
function factoredCurves(node: Relation, scope: Scope): RowMeaning | undefined {
  const found: Curve[] = [];
  for (const part of factorsOf(node, scope, ["x", "y"]) ?? []) {
    const equation = eq(part, 0);
    const solved = solveAll([equation]);
    if ("message" in solved) return undefined;
    const { along, solvings, solutions } = solved;
    if (losesSolutions(equation, solvings[0]!, along, scope)) return undefined;
    const drawn = curves(solutions.flat(), along, scope);
    if (!drawn.curves) return undefined;
    found.push(...drawn.curves);
  }
  return found.length > 0 ? { curves: found } : undefined;
}

/**
 * An equation in x and y, drawn as the curves of its solutions, or where its
 * sides are equal if those can't be found, or not all of them.
 */
function equationCurves(node: Relation, scope: Scope): RowMeaning {
  const solved = solveAll([node]);
  if (
    "solutions" in solved &&
    !losesSolutions(node, solved.solvings[0]!, solved.along, scope)
  ) {
    return curves(solved.solutions.flat(), solved.along, scope);
  }
  for (const operand of node.operands) {
    const problem = problemWith(operand, scope, ["x", "y"]);
    if (problem) return problem;
  }
  const factored = factoredCurves(node, scope);
  if (factored) return factored;
  const names = freeSymbols(node).map(symbolKey);
  const cancels = ["x", "y"].every(
    (name) =>
      !names.includes(name) ||
      solveFor(node, name).problem?.kind === "noVariable",
  );
  if ("message" in solved && cancels) return solved;
  return {
    region: { relation: node, curve: true },
    // Only its solid lines are drawn, as x^y = y^x has for x > 0.
    ...(denseBranches(node, scope, ["x", "y"]) && warning(tangled)),
  };
}

/** What a graph says that `denseBranches` can't find all of. */
const tangled =
  "Its solutions are dense in places this can't work out, so only part of it is drawn.";

/**
 * An inequality in x and y, as a shaded region. Where its solutions are dense,
 * each link of a chain, made an equation, is a boundary to draw it from.
 */
function inequalityRegion(node: Relation, scope: Scope): RowMeaning {
  for (const operand of node.operands) {
    const problem = problemWith(operand, scope, ["x", "y"]);
    if (problem) return problem;
  }
  const isDense = denseBranches(node, scope, ["x", "y"]) !== undefined;
  // An equation in a chain, or the line `≠` leaves out, is only found solved.
  const onLine = node.operators.some((o) => o === "eq" || o === "ne");
  if (!isDense && !onLine) return { region: { relation: node } };
  const links = node.operators.map((_, i) =>
    eq(node.operands[i]!, node.operands[i + 1]!),
  );
  const solved = solveAll(links);
  if ("message" in solved) return solved;
  if (!isDense) return { region: { relation: node } };
  const { along } = solved;
  const dense = denseRegion(node, scope, along);
  const boundaries = solved.solutions.flatMap((solutions, i) =>
    solutions.map((solution) => ({
      along,
      node: solution,
      boundary: node,
      open: isStrict(node.operators[i]!),
      flat: true,
    })),
  );
  for (const boundary of boundaries) {
    const problem = problemWith(boundary.node, scope, [along]);
    if (problem) return problem;
  }
  return {
    curves: boundaries,
    region: {
      relation: node,
      flat: true,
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
): DenseRegion | { message: Message } | undefined {
  const found = denseBranches(node, scope, ["x", "y"]);
  if (!found) return undefined;
  if ("problem" in found) {
    return warning(tangled);
  }
  const across = along === "x" ? "y" : "x";
  // The solutions are whole rays across the graph only when which branch
  // applies is decided along it; otherwise they lie on curves this doesn't
  // draw.
  if (freeSymbols(found.exponent).some((s) => symbolKey(s) === across)) {
    return warning(
      `Its solutions depend on ${across} through a power, which can't be drawn yet.`,
    );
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
  const { where } = found;
  return { along, boundaries, where, branches, branchBoundaries };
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
  if (truth === undefined) return warning("This has no real value.");
  return { message: { text: truth ? "This is true." : "This is false." } };
}

/** Where `node` is between two others, whichever is larger. */
const between = (one: Node, node: Node, other: Node): Condition =>
  or(chain(one, "le", node, "le", other), chain(other, "le", node, "le", one));

/**
 * An integral with no x outside it. An indefinite one is a family of curves,
 * so it shows its antiderivative. A definite one shows its value, and is
 * drawn as its integrand along its variable's axis, with the area between
 * the two shaded across its bounds: along y for y, and along x for any other.
 */
function integralMeaning(node: Integral, scope: Scope): RowMeaning {
  if (!node.bounds) {
    const found = integrate(node, { scope });
    if (found.problem) {
      return warning("No antiderivative of this could be found.");
    }
    return {
      message: {
        text: `= ${toDebugString(found.value)}. This is a family of curves, one for each ${toDebugString(found.constant!)}; give it bounds, as ∫₀ˣ, to draw one.`,
      },
    };
  }
  const problem = problemWith(node, scope);
  if (problem) return problem;
  const message = valueOf(node, scope);
  const name = symbolKey(node.variable);
  const along = name === "y" ? "y" : "x";
  // One that needs an axis for something else is only a value.
  const across = along === "x" ? "y" : "x";
  if (name !== along && uses(node.body, along, scope)) return { message };
  const [t, v] = [symbol(along), symbol(across)];
  const body = name === along ? node.body : substitute(node.body, name, t);
  if (problemWith(body, scope, [along])) return { message };
  const { lower, upper } = node.bounds;
  const zero = integer(0);
  const area = and(between(lower, t, upper), between(zero, v, body));
  return {
    message,
    curves: [{ along, node: body, flat: true }],
    region: { relation: area, flat: true },
  };
}

/**
 * The axes a double integral's volume is over, for its outer and inner
 * variables, and the one its height is along. A variable that names an axis
 * is along it, and any other takes the first one free.
 */
function volumeAxes(outer: string, inner: string): [Axis, Axis, Axis] {
  const free = axes.filter((axis) => axis !== outer && axis !== inner);
  const axisOf = (name: string) =>
    axes.find((axis) => axis === name) ?? free.shift()!;
  return [axisOf(outer), axisOf(inner), free[0]!];
}

/**
 * A definite integral of a definite integral, in 3D: the volume between its
 * integrand and the plane its variables are in, over the region its bounds
 * give. It's drawn as the surfaces around it. Nothing for any other integral.
 */
function volumeMeaning(node: Integral, scope: Scope): RowMeaning | undefined {
  const inside = node.body;
  if (!node.bounds || inside.kind !== "integral" || !inside.bounds) return;
  const [outerName, innerName] = [node.variable, inside.variable].map(
    symbolKey,
  ) as [string, string];
  if (outerName === innerName || problemWith(node, scope)) return;

  const [outer, inner, height] = volumeAxes(outerName, innerName);
  const [u, v, h] = [symbol(outer), symbol(inner), symbol(height)];
  const zero = integer(0);
  const { lower: start, upper: end } = node.bounds;
  // The inner bounds can use the outer variable, and the integrand both.
  const [from, to] = [inside.bounds.lower, inside.bounds.upper].map((bound) =>
    substitute(bound, outerName, u),
  ) as [Node, Node];
  const top = substituteAll(inside.body, [
    [node.variable, u],
    [inside.variable, v],
  ]);

  const base = [between(start, u, end), between(from, v, to)];
  const surfaces: Surface[] = [
    { axis: height, node: top, shared: false, where: base },
    { axis: height, node: zero, shared: false, where: base },
    // A side along each inner bound, then along each outer one.
    ...[from, to].map((bound) => ({
      axis: inner,
      node: bound,
      shared: false,
      where: [
        between(start, u, end),
        between(zero, h, substitute(top, inner, bound)),
      ],
    })),
    ...[start, end].map((bound) => ({
      axis: outer,
      node: bound,
      shared: false,
      where: [
        between(
          substitute(from, outer, bound),
          v,
          substitute(to, outer, bound),
        ),
        between(zero, h, substitute(top, outer, bound)),
      ],
    })),
  ];
  return { message: valueOf(node, scope), surfaces };
}

/** What a row means in the plane, given every row's definitions. */
function planeMeaning(
  node: Node,
  scope: Scope,
  repeated: ReadonlySet<string>,
): RowMeaning {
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
      return warning(
        `${toDebugString(definition.symbol)} is defined more than once.`,
      );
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
    const pairs = pointsOf(definition.value, 2);
    if (pairs) return points(pairs, scope);
    const slider = writtenNumber(definition.value);
    if (slider !== undefined) return { slider };
    const problem = problemWith(definition.value, scope);
    if (problem) return problem;
    return { message: valueOf(definition.value, scope) };
  }
  // Coordinate pairs are drawn as points. A bare expression in x is drawn
  // as y = …; one with no variables shows its value.
  const pairs = pointsOf(node, 2);
  if (pairs) return points(pairs, scope);
  if (node.kind === "integral" && !uses(node, "x", scope)) {
    return integralMeaning(node, scope);
  }
  if (uses(node, "x", scope)) return curves([node], "x", scope);
  const problem = problemWith(node, scope);
  if (problem) return problem;
  return { message: valueOf(node, scope) };
}

/** What a row that needs more dimensions than are shown says. */
const needs = (what: string, dimension: 2 | 3) => ({
  message: {
    text: `This needs ${what}. Switch to ${dimension}D to graph it.`,
    warning: true,
    needs: dimension,
  },
});

/** Whether a relation leaves out where its sides are equal. */
const isStrict = (operator: Relation["operators"][number]) =>
  operator === "lt" || operator === "gt" || operator === "ne";

/** An inequality in x, y and z, as the solid where it holds. */
function inequalitySolid(node: Relation, scope: Scope): RowMeaning {
  for (const operand of node.operands) {
    const problem = problemWith(operand, scope, axes);
    if (problem) return problem;
  }
  if (node.operators.includes("eq")) {
    return warning("An equation in a chain can't be drawn in 3D yet.");
  }
  const found = denseBranches(node, scope, axes);
  if (!found) return { solid: { relation: node } };
  if ("problem" in found || !compileDenseSolid(node, scope, ["x", "y", "z"])) {
    return warning(
      "Its solutions are dense in a way this can't work out, so it isn't drawn.",
    );
  }
  const dense = found.branches.map((branch) => ({
    holds: and(branch.node as Condition, ...found.where),
    share: branch.share,
  }));
  const solid = { relation: node, dense };
  // The curves on its dense sides, as the plane shows for a region.
  const [left, right] = node.operands;
  if (node.operands.length !== 2) return { solid };
  const { surfaces = [] } = equationSurfaces(eq(left!, right!), scope);
  const side = isStrict(node.operators[0]!) ? "open" : "closed";
  return {
    solid: { ...solid, sided: surfaces.length > 0 },
    surfaces: surfaces
      .filter((surface) => surface.dense !== "never")
      .map((surface) => ({ ...surface, dense: "only", side })),
  };
}

/** Values with nothing special about them, to try an equation at. */
const samples = [
  [integer(7234), integer(-13177)],
  [integer(-5419), integer(8923)],
].map((pair) => pair.map((n) => divide(n, 10_000)));

/**
 * Whether solving `node` for `axis` divided by something that's 0 all over a
 * surface where the equation holds, which is then lost: `xyz = x` gives
 * `z = 1/y`, but x = 0 solves it too.
 */
function losesSurface(
  node: Node,
  { where }: Solving,
  axis: Axis,
  scope: Scope,
): boolean {
  const written = withNumbers(node, scope);
  const others = axes.filter((other) => other !== axis);
  return where.flatMap(relationsOf).some((relation) => {
    if (relation.operators.join() !== "ne") return false;
    const divisor = withNumbers(relation, scope) as Relation;
    const equation = { ...divisor, operators: ["eq"] } as Relation;
    const parts = factorsOf(equation, scope, others) ?? [
      subtract(divisor.operands[0]!, divisor.operands[1]!),
    ];
    return parts.some((part) =>
      // Points of the surface where this is 0, at a place along one axis.
      others.some((across) => {
        const along = others.find((other) => other !== across)!;
        return samples.every(([t, height]) => {
          const at = (n: Node) =>
            substituteAll(n, [
              [symbol(along), t!],
              [symbol(axis), height!],
            ]);
          return solveFor(eq(at(part), 0), across).solutions.some(
            (solution) =>
              holds(substitute(at(written), across, solution), scope) === true,
          );
        });
      }),
    );
  });
}

/**
 * An equation in x, y and z, as the surfaces of its solutions. If they can't be
 * solved for, or not all of them, each factor of it gives its own, and what
 * can't be solved at all is drawn where its sides are equal.
 */
function equationSurfaces(node: Relation, scope: Scope): RowMeaning {
  const solved = solvedSurfaces(node, scope);
  if (solved !== "unsolved") return solved;
  const traced = (relation: Relation): RowMeaning => ({
    solid: { relation, surface: true },
    ...(denseBranches(relation, scope, axes) && warning(tangled)),
  });
  const factors = factorsOf(node, scope, axes) ?? [];
  if (factors.length < 2) return traced(node);
  const surfaces: Surface[] = [];
  const unsolved: Node[] = [];
  for (const part of factors) {
    const found = solvedSurfaces(eq(part, 0), scope);
    if (found === "unsolved") unsolved.push(part);
    else if (found.surfaces && !found.message) surfaces.push(...found.surfaces);
    else return traced(node);
  }
  return {
    ...(surfaces.length > 0 && { surfaces }),
    ...(unsolved.length > 0 && traced(eq(multiply(...unsolved), 0))),
  };
}

/**
 * The surfaces of an equation's solutions, unless they can't all be found:
 * solved for one coordinate if that has a single value everywhere, and otherwise for each it
 * can be, so that where one is steep another isn't.
 */
function solvedSurfaces(node: Relation, scope: Scope): RowMeaning | "unsolved" {
  for (const operand of node.operands) {
    const problem = problemWith(operand, scope, axes);
    if (problem) return problem;
  }
  const solved = (["z", "y", "x"] as const).map((axis) => ({
    axis,
    solving: solveFor(node, axis),
  }));
  const found = solved.filter(({ solving }) => !solving.problem);
  const single = found.find(({ solving }) => solving.solutions.length === 1);
  const shown = single ? [single] : found;
  const isLeft = ({ solving }: (typeof solved)[number]) =>
    solving.problem?.kind !== "noVariable";
  // Everything cancels, as in z − z = 1.
  if (!solved.some(isLeft)) {
    return warning(describeSolving(solved[0]!.solving.problem!, "z"));
  }
  if (
    shown.length === 0 ||
    shown.some(({ axis, solving }) => losesSurface(node, solving, axis, scope))
  ) {
    return "unsolved";
  }
  const shared =
    !single &&
    solved.every(
      ({ solving }) =>
        !solving.problem || solving.problem.kind === "noVariable",
    );
  // Which places have points can differ between axes, as x^3 has them all and
  // its inverse needn't. They're the same if the exponent is.
  const exponentOf = ({ axis, solving }: (typeof found)[number]) => {
    const exponents = solving.solutions.map((solution) => {
      const others = axes.filter((other) => other !== axis);
      const dense = denseBranches(solution, scope, others);
      return dense && "branches" in dense ? toDebugString(dense.exponent) : "";
    });
    return new Set(exponents).size === 1 ? exponents[0]! : "";
  };
  const [first] = shown as [(typeof shown)[number]];
  const exponent = exponentOf(first);
  const alike = exponent
    ? found.filter((other) => exponentOf(other) === exponent)
    : [first];
  const denseAxes =
    alike.length > 1 ? alike.map(({ axis }) => axis) : undefined;
  const surfaces = [
    ...shown,
    ...alike.filter((other) => !shown.includes(other)),
  ].flatMap((each) =>
    each.solving.solutions.map((solution): Surface => ({
      axis: each.axis,
      node: solution,
      shared: shared && shown.includes(each),
      ...(!alike.includes(each) && { dense: "never" }),
      ...(!shown.includes(each) && { dense: "only" }),
      ...(denseAxes && alike.includes(each) && { denseAxes }),
    })),
  );
  for (const { axis, node: solution } of surfaces) {
    const others = axes.filter((other) => other !== axis);
    const problem = problemWith(solution, scope, others);
    if (problem) return problem;
    const dense = denseBranches(solution, scope, others);
    if (dense && "problem" in dense) return { surfaces, ...warning(tangled) };
  }
  return { surfaces };
}

/**
 * What a row that only 3D can show means, or nothing for a row the plane
 * can: an equation or inequality with z in it, an expression with y in it, drawn as
 * z = …, a function of two variables, a double integral, drawn as a volume,
 * or points with three coordinates. The plane can show a double integral too,
 * so it's a volume only in 3D.
 */
function spaceMeaning(
  node: Node,
  scope: Scope,
  repeated: ReadonlySet<string>,
  dimension: Dimension,
): RowMeaning | undefined {
  const triples = pointsOf(node, 3);
  if (triples) {
    if (dimension !== 3) return needs("three dimensions", 3);
    const found = coordinates(triples, scope);
    if (!Array.isArray(found)) return found;
    return {
      spacePoints: found.map(([x, y, z]) => ({ x: x!, y: y!, z: z! })),
    };
  }
  const z = symbol("z");
  if (node.kind === "relation") {
    const definition = definitionOf(node);
    if (definition) {
      const { value } = definition;
      if (value.kind !== "lambda" || value.params.length !== 2) return;
      if (repeated.has(definition.name)) return;
      const problem = problemWith(
        value.body,
        scope,
        value.params.map(symbolKey),
      );
      if (problem) return problem;
      if (dimension !== 3) return needs("three dimensions", 3);
      const height = call(definition.symbol, symbol("x"), symbol("y"));
      return equationSurfaces(eq(z, height), scope);
    }
    if (!node.operands.some((operand) => uses(operand, "z", scope))) return;
    if (dimension !== 3) return needs("z", 3);
    return node.operators.join() === "eq"
      ? equationSurfaces(node, scope)
      : inequalitySolid(node, scope);
  }
  if (pointsOf(node, 2)) return undefined;
  if (uses(node, "z", scope)) {
    return warning("This isn't an equation, so it has no graph with z.");
  }
  if (!uses(node, "y", scope)) {
    return dimension === 3 && node.kind === "integral"
      ? volumeMeaning(node, scope)
      : undefined;
  }
  return dimension === 3
    ? equationSurfaces(eq(z, node), scope)
    : needs("three dimensions", 3);
}

/** Whether `node` is an inequality, or a chain of them, in x or y. */
const isInequality = (node: Node, scope: Scope): node is Relation =>
  node.kind === "relation" &&
  node.operators.join() !== "eq" &&
  node.operands.some(
    (operand) => uses(operand, "x", scope) || uses(operand, "y", scope),
  );

/** `node` with the numbers rows define written in place of their names. */
function withNumbers(node: Node, scope: Scope): Node {
  let result = node;
  // Each pass writes in what the last one's definitions use.
  for (let pass = 0; pass <= Object.keys(scope).length; pass++) {
    const names = freeSymbols(result)
      .map(symbolKey)
      .filter((name) => {
        const value = scope[name];
        return typeof value === "object" && value.kind !== "lambda";
      });
    if (names.length === 0) break;
    for (const name of names) {
      result = substitute(result, name, scope[name] as Node);
    }
  }
  return result;
}

/**
 * What a row draws on the number line, and what it says there: the solutions
 * of an equation or inequality in x, or the place of a number.
 */
function lineMeaning(
  node: Node,
  scope: Scope,
): Pick<RowMeaning, "line" | "message"> {
  if (pointsOf(node, 2)) return needs("two dimensions", 2);
  if (node.kind === "relation") {
    const definition = definitionOf(node);
    if (definition) {
      if (definition.value.kind === "lambda") {
        return needs("two dimensions", 2);
      }
      return pointsOf(definition.value, 2) ? needs("two dimensions", 2) : {};
    }
    if (node.operands.some((operand) => uses(operand, "y", scope))) {
      return needs("y", 2);
    }
    if (!node.operands.some((operand) => uses(operand, "x", scope))) return {};
    for (const operand of node.operands) {
      const problem = problemWith(operand, scope, ["x"]);
      if (problem?.message) return { message: problem.message };
    }
    const { set } = solveSet(withNumbers(node, scope), "x");
    // The message is cleared, since the plane's may say it can't be solved.
    return set
      ? { line: set, message: undefined }
      : warning("This can't be solved for x yet, to draw in 1D.");
  }
  if (uses(node, "x", scope)) return needs("two dimensions", 2);
  if (problemWith(node, scope)) return {};
  return { line: finiteSet(node) };
}

/**
 * What a row means where `dimension` dimensions are shown, given every row's
 * definitions. What it draws in the plane is always there, since the camera
 * can pass over it; what's only on the number line, or only in space, is
 * worked out only there.
 *
 * This is for an app that draws its own graphs. To make a finished image, use
 * {@link graphImage}.
 *
 * @param parsed - The row, as `parseStructs` from `@bamboo-math/strands`
 * reads it with {@link rowContext}, or `undefined` for one not read yet.
 * @param scope - What every row defines, from {@link rowScope}.
 * @param repeated - The names defined twice, from {@link rowScope}. The rows
 * that define them say so, and draw nothing.
 * @param dimension - How many dimensions are shown.
 */
export function rowMeaning(
  parsed: StructsParseResult | undefined,
  scope: Scope,
  repeated: ReadonlySet<string>,
  dimension: Dimension,
): RowMeaning {
  if (!parsed) return {};
  const node = parsed.result;
  if (!node) {
    return parsed.issues.length > 0 && parsed.fragments.length > 0
      ? warning("This isn't finished yet.")
      : {};
  }
  const space = spaceMeaning(node, scope, repeated, dimension);
  if (space) return space;
  const plane = planeMeaning(node, scope, repeated);
  if (dimension === 1) return { ...plane, ...lineMeaning(node, scope) };
  if (dimension === 3 && isInequality(node, scope)) {
    // Its region stays, for the camera to leave behind on the way to 3D. A
    // solid needs nothing solved, so why a region can't be drawn is no matter.
    const inPlane = { curves: plane.curves, region: plane.region };
    const solid = inequalitySolid(node, scope);
    if (!solid.solid && plane.region?.flat) {
      return { ...plane, ...warning("This is only shaded where z = 0.") };
    }
    return { ...inPlane, ...solid };
  }
  if (dimension === 3 && plane.curves) {
    // What a curve is dense on sweeps out surfaces that are only dense too.
    const surfaces = plane.curves
      .filter((c) => !c.flat && denseBranches(c.node, scope, c.along))
      .map((c): Surface => ({
        axis: c.along === "x" ? "y" : "x",
        node: c.node,
        shared: false,
        dense: "only",
      }));
    if (surfaces.length > 0) return { ...plane, surfaces };
  }
  return plane;
}
