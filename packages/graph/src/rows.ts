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
  add,
  and,
  call,
  chain,
  constants,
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
  setBuilder,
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

/**
 * The kind of graph to show: `1` for a number line, `2` for a graph with x and
 * y, or `3` for one in space, with x, y and z. You pass it to
 * {@link rowMeaning}, which finds what to draw on that kind of graph.
 */
export type Dimension = 1 | 2 | 3;

/**
 * Tells the parser which letters are functions in a graph's math. In an
 * expression such as `f(x)`, it decides whether `f` is a function or a variable
 * multiplied by x.
 *
 * With this, `f`, `g` and `h` are functions when parentheses follow them, as
 * well as the usual ones such as `sin`. Pass it to `parseStructs` from
 * `@bamboo-math/strands` when you parse math for {@link rowMeaning}.
 * {@link graphImage} already uses it for the strings you give it.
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
 * Describes a curve to draw on a graph, such as the parabola of `y = x^2`.
 * {@link rowMeaning} gives you these.
 *
 * The curve is a formula, not a list of points. For `y = x^2`, `along` is `"x"`
 * and `node` is `x^2`, so you find y for each value of x. To get points along
 * it, pass `node` and `along` to `compileCurve` from `@bamboo-math/compute`,
 * with the scope from {@link rowScope}, which has the values of other letters.
 */
export interface Curve {
  /**
   * The variable to give values to. With `"x"`, `node` gives y for each x. With
   * `"y"`, it gives x for each y, as for the vertical line `x = 3`.
   */
  readonly along: "x" | "y";
  /**
   * The formula for the other coordinate, as a struct (an object that describes
   * math).
   */
  readonly node: Node;
  /**
   * The inequality this curve is the edge of. It's only here for unusual
   * inequalities, such as `y < (−1)^x`, whose solutions are scattered (see
   * {@link DenseRegion}). The edges of an ordinary region come from
   * `compileRegion` instead.
   *
   * Test the inequality along the curve to decide how to draw each part: solid
   * where it holds on the curve, dashed where it holds only beside it, and not
   * at all where it does neither.
   */
  readonly boundary?: Node;
  /**
   * Whether the curve is an edge that isn't part of the solutions, as with `<`
   * rather than `≤`. It's only here along with `boundary`.
   */
  readonly open?: boolean;
  /**
   * Whether the curve belongs only in the plane, such as the curve above the
   * shaded area of an integral. In 3D, any other curve stands for a surface:
   * `y = x^2` is true at every z, so its curve extends up and down along z.
   */
  readonly flat?: boolean;
}

/**
 * The name of a coordinate on a graph. These letters always stand for
 * positions, so unlike `a` or `b`, a row can't define a value for one.
 */
export type Axis = "x" | "y" | "z";
const axes: readonly Axis[] = ["x", "y", "z"];
const isAxis = (name: string) => axes.includes(name as Axis);

/**
 * Describes a surface to draw on a 3D graph, such as the plane of `z = x + y`.
 * {@link rowMeaning} gives you these when you ask for 3 dimensions.
 *
 * Like a {@link Curve}, it's a formula: `node` gives the coordinate named by
 * `axis` from the other two. To get a mesh to draw, use `compileSurface` from
 * `@bamboo-math/compute`. For most surfaces, you only need `axis`, `node`,
 * `shared` and `where`. The properties about "dense" parts are for unusual
 * equations, such as `z = (−1)^x`, whose points are scattered (see
 * {@link DenseRegion}).
 */
export interface Surface {
  /** The coordinate that `node` gives, such as `"z"` for `z = x + y`. */
  readonly axis: Axis;
  /** The formula for that coordinate, as a struct that uses the other two. */
  readonly node: Node;
  /**
   * Whether the row's other surfaces show this same shape, solved for a
   * different coordinate. For example, a sphere is solved for x, for y and for
   * z. A formula is hard to draw well where its surface is steep, so draw each
   * one only where it isn't steep, and the others cover the rest.
   */
  readonly shared: boolean;
  /**
   * Conditions that must all hold for a point to be part of the surface, for
   * one that has edges, such as a side of the volume under a double integral.
   * Without this, the surface goes on everywhere.
   */
  readonly where?: readonly Condition[];
  /**
   * Which part of the surface to draw, when some of it is dense: made of
   * scattered points instead of being solid. With `"only"`, draw just the dense
   * part, because something else already draws the rest. With `"never"`, leave
   * out any dense part, because a surface along another axis draws it. Without
   * this, draw both.
   */
  readonly dense?: "only" | "never";
  /**
   * The axes that have surfaces showing the same dense part, when there's more
   * than one. At each place, draw it from the surface that's least steep there.
   */
  readonly denseAxes?: readonly Axis[];
  /**
   * Whether the surface is part of the solid it's a side of: `"closed"` if it
   * is, as with `≤`, or `"open"` if it isn't, as with `<`. It's only here for
   * the sides of a solid's dense part.
   */
  readonly side?: "closed" | "open";
}

/**
 * Describes a solid to draw on a 3D graph: every point (x, y, z) where an
 * inequality such as `x^2 + y^2 + z^2 < 9` is true. {@link rowMeaning} gives
 * you these when you ask for 3 dimensions.
 *
 * To get its shape, pass `relation` to `compileSolid` from
 * `@bamboo-math/compute`.
 */
export interface Solid {
  /**
   * The inequality that's true inside the solid, as a struct. With `surface`,
   * it can be an equation.
   */
  readonly relation: Relation;
  /**
   * Whether to draw only a surface, with nothing filled in. This is for an
   * equation that couldn't be solved for x, y or z, or a chain that includes an
   * equation, such as `z = x < 3`. `compileSolid` still finds it, as the
   * solid's only side, along with any lines and points where equations meet.
   */
  readonly surface?: boolean;
  /**
   * The parts of the solid that are dense: made of scattered points instead of
   * being filled (see {@link DenseRegion}). In each one, `holds` is the
   * condition for where it is, and `share` says how many of the possible places
   * there have solutions, from 0 to 1 (counting only fractions), for choosing
   * how faint to draw it.
   */
  readonly dense?: readonly {
    readonly holds: Condition;
    readonly share: number;
  }[];
  /**
   * Whether the row's `surfaces` already include the sides of the dense part,
   * so you don't need to draw them from the solid.
   */
  readonly sided?: boolean;
}

/**
 * Describes an area to shade on a graph: every point (x, y) where an inequality
 * such as `y < x^2` is true. {@link rowMeaning} gives you these.
 *
 * To get the area and its edges, pass `relation` to `compileRegion` from
 * `@bamboo-math/compute`. An equation that can't be solved for x or y, such as
 * `x^3 + y^3 = 3xy`, is also given as a region, with `curve` set.
 */
export interface Region {
  /**
   * What's true inside the area, as a struct: an inequality, or several joined
   * together. With `curve`, it's an equation.
   */
  readonly relation: Node;
  /**
   * The part of the area where the solutions are scattered and not solid, as
   * for `y < (−1)^x`. Draw it faintly, or as dust, and don't fill it in. Most
   * regions don't have this.
   */
  readonly dense?: DenseRegion;
  /**
   * Whether the region belongs only in the plane, such as the shaded area of an
   * integral. In 3D, don't turn it into a solid. The row's `curves` are drawn
   * along its edges.
   */
  readonly flat?: boolean;
  /**
   * Whether to draw only a curve, with nothing shaded. This is for an equation
   * that couldn't be solved for x or y. `compileRegion` gives its curve as the
   * region's sides. In 3D, the curve extends up and down along z to make a
   * surface.
   */
  readonly curve?: boolean;
}

/**
 * Describes the scattered part of a region, for unusual inequalities such as
 * `y < (−1)^x`. Most graphs never have one, and you can leave them out of a
 * simple graphing app.
 *
 * A negative number to the power x only has a real value at some values of x:
 * fractions with an odd denominator. So `y < (−1)^x` has solutions at x = 1/3
 * but none at x = 1/2. The values that work are packed infinitely close
 * together, with gaps everywhere between them. That's what "dense" means here.
 * Shading the area would be wrong, and so would leaving it empty.
 *
 * Where there are solutions, `(−1)^x` is either 1 or −1, so they follow one of
 * two ordinary inequalities, `y < 1` or `y < −1`. Those are the `branches`.
 * Draw each one faintly. They come from `denseBranches` in
 * `@bamboo-math/compute`.
 */
export interface DenseRegion {
  /**
   * The variable that decides whether there are solutions, such as `"x"` for
   * `y < (−1)^x`. At a value of x that works, every point of the vertical line
   * there that satisfies a branch is a solution. The formulas in `boundaries`
   * use this variable.
   */
  readonly along: "x" | "y";
  /**
   * Formulas for all the places where a branch, or a condition in `where`, can
   * start or stop being true. At each value of `along`, they cut the line
   * across the graph into pieces, and each piece is either all inside a branch
   * or all outside it.
   */
  readonly boundaries: readonly Node[];
  /**
   * Conditions that must all hold for the solutions to be scattered. If it's
   * empty, they're scattered everywhere, and no part of the region is solid.
   */
  readonly where: readonly Condition[];
  /**
   * The ordinary inequalities that the solutions follow, such as `y < 1` and
   * `y < −1` for `y < (−1)^x`.
   */
  readonly branches: readonly Relation[];
  /**
   * The formulas for the edges of each branch, in the same order as `branches`.
   * They're all in `boundaries` too.
   */
  readonly branchBoundaries: readonly (readonly Node[])[];
}

/**
 * A point to draw on a graph, such as (1, 2). {@link rowMeaning} gives you
 * these for a row that lists points.
 */
export interface Point {
  /** The point's x-coordinate. */
  readonly x: number;
  /** The point's y-coordinate. */
  readonly y: number;
}

/**
 * A point to draw on a 3D graph, such as (1, 2, 3). {@link rowMeaning} gives
 * you these for a row that lists points with three coordinates, when you ask
 * for 3 dimensions.
 */
export interface SpacePoint extends Point {
  /** The point's z-coordinate. */
  readonly z: number;
}

/**
 * Something to tell the person who wrote a row of math, usually shown under the
 * row. It can be a result, such as "= 8" for `2 + 6`, or a reason the row can't
 * be drawn, such as "b isn't defined." {@link rowMeaning} gives you these.
 */
export interface Message {
  /** The message, in English, ready to show. */
  readonly text: string;
  /**
   * Whether something is wrong: the row, or part of it, can't be drawn or
   * worked out. Without this, the message is a result.
   */
  readonly warning?: boolean;
  /**
   * The kind of graph that could draw this row, when the current one can't. For
   * example, it's `3` for `z = x + y` on a 2D graph. You could offer a button
   * that switches to it.
   */
  readonly needs?: Dimension;
}

/**
 * Says what to draw for one row of math on a graph, and what to tell the person
 * who wrote it. {@link rowMeaning} returns it.
 *
 * Every property is optional, and a row only has the ones that apply. A
 * definition such as `a = 2` has nothing to draw, so it only has a `slider`. An
 * equation such as `y = x^2` only has `curves`.
 *
 * - On a number line, draw the `line`.
 * - On a 2D graph, draw the `curves`, `region` and `points`.
 * - On a 3D graph, draw the `surfaces`, `solid` and `spacePoints`. An equation
 *   without z, such as `y = x^2`, usually has only the `curves` or `region` it
 *   has in 2D. Extend those along z, unless they're marked `flat`.
 */
export interface RowMeaning {
  /**
   * Curves to draw. There can be several: `y^2 = x` has one for the top half
   * and one for the bottom.
   */
  readonly curves?: readonly Curve[];
  /**
   * An area to shade, such as for `y < x`, or an equation's curve that couldn't
   * be solved for.
   */
  readonly region?: Region;
  /** Points to draw, such as for `(1, 2), (3, 4)`. */
  readonly points?: readonly Point[];
  /**
   * The numbers to mark on a number line, as a struct for a set. For `x^2 = 4`,
   * it's the set of −2 and 2. To list the numbers and intervals in it, use
   * `compileSet` from `@bamboo-math/compute`.
   *
   * When the solutions can't be worked out exactly, as for `cos x = x`, the set
   * only says what must be true of x, and `compileSet` finds them
   * approximately.
   */
  readonly line?: Node;
  /** Surfaces to draw in 3D, such as for `z = x + y`. */
  readonly surfaces?: readonly Surface[];
  /**
   * A solid to fill in 3D, such as for `z < x`, or an equation's surface that
   * couldn't be solved for.
   */
  readonly solid?: Solid;
  /** Points to draw in 3D, such as for `(1, 2, 3)`. */
  readonly spacePoints?: readonly SpacePoint[];
  /**
   * Something to show under the row: a result, such as "= 8", or the reason it
   * can't be drawn.
   */
  readonly message?: Message;
  /**
   * The number in a definition that's just a whole number or a decimal, such as
   * `a = −2.5`. You could show a slider under the row that starts here and
   * changes the number.
   */
  readonly slider?: number;
  /**
   * The name of a letter the row uses that has no value, such as `b` in
   * `y = b x`. You could offer to add a row that defines it.
   */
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

/**
 * What a row says, with a list of values for a name as one: in
 * `P = (1, 2), (3, 4)`, both points are P's.
 */
function rowNode(node: Node): Node {
  if (node.kind !== "tuple" || node.style?.brackets !== "none") return node;
  const [first, ...rest] = node.elements;
  if (first?.kind !== "relation" || first.operators.join() !== "eq") {
    return node;
  }
  if (rest.some((element) => element.kind === "relation")) return node;
  const [name, value] = first.operands as [Node, Node];
  if (name.kind !== "symbol" || isAxis(symbolKey(name))) return node;
  return eq(name, { ...node, elements: [value, ...rest] });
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
 * Collects the definitions in a list of math rows, such as `a = 2` and
 * `f(x) = x^2`, so that other rows can use them. You only need this if your app
 * draws its own graphs. For a finished picture, use `graphImage`.
 *
 * This is the first step in finding out what to draw. Call it with every row,
 * then pass what it returns to {@link rowMeaning} for each one.
 *
 * A row counts as a definition if it's a name or a function, then an equals
 * sign. `x`, `y` and `z` can't be defined, since they're the graph's
 * coordinates, so `y = 3` is a line.
 *
 * @param results - Every row's struct, which is the `result` that
 * `parseStructs` from `@bamboo-math/strands` gives. Use `undefined` for a row
 * that's empty or couldn't be parsed.
 * @returns `scope` has the value of each name. If a name is defined more than
 * once, it has the last value, and the name is also in `repeated`.
 */
export function rowScope(results: readonly (Node | undefined)[]): {
  scope: Scope;
  repeated: Set<string>;
} {
  const scope: Record<string, Node> = {};
  const repeated = new Set<string>();
  for (const node of results) {
    const definition = node && definitionOf(rowNode(node));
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
  const elements = listed(node);
  const found = elements?.filter((element) => isPoint(element, count));
  return elements && found!.length === elements.length
    ? found!.map((point) => point.elements)
    : undefined;
}

/** What's listed in `1, 2, 3` or `{1, 2, 3}`, or nothing if it isn't a list. */
function listed(node: Node): readonly Node[] | undefined {
  if (node.kind === "finiteSet" && node.elements.length > 0) {
    return node.elements;
  }
  return node.kind === "tuple" && node.style?.brackets === "none"
    ? node.elements
    : undefined;
}

/**
 * The set of numbers a row is written as: a list of them, as in `1, 2, 3` or
 * `{1, 2, 3}`, or an interval, as in `[1, 3)`. Nothing if it's anything else.
 */
function numbersOf(node: Node): Node | undefined {
  if (node.kind === "interval") return node;
  const elements = listed(node);
  const isNumber = ({ kind }: Node) =>
    kind !== "tuple" && kind !== "relation" && kind !== "interval";
  return elements?.every(isNumber) ? finiteSet(...elements) : undefined;
}

/** Why a set of numbers can't be drawn, if it can't. */
function problemWithNumbers(set: Node, scope: Scope): RowMeaning | undefined {
  const infinite = (node: Node) =>
    Math.abs(evaluateFloat(node, scope)) === Infinity;
  const ends =
    set.kind === "interval"
      ? [set.lower, set.upper].filter((end) => !infinite(end))
      : set.kind === "finiteSet"
        ? set.elements
        : [];
  for (const end of ends) {
    const problem = problemWith(end, scope);
    if (problem) return problem;
    if (!Number.isFinite(evaluateFloat(end, scope))) {
      return warning("This isn't a real number.");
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
  const branches = denseBranches(node, scope, ["x", "y"]);
  if (!branches) return { region: { relation: node } };
  if ("problem" in branches) {
    return { region: { relation: node }, ...warning(tangled) };
  }
  const links = node.operators.map((_, i) =>
    eq(node.operands[i]!, node.operands[i + 1]!),
  );
  const solved = solveAll(links);
  if ("message" in solved) {
    // Its solid part's sides are found without being solved for, and its dense
    // part has none to draw, as (−1)^x > 0 hasn't.
    const isAlongY = freeSymbols(branches.exponent).some(
      (s) => symbolKey(s) === "y",
    );
    const dense = denseRegion(node, scope, isAlongY ? "y" : "x");
    return dense && "boundaries" in dense
      ? { region: { relation: node, dense } }
      : { region: { relation: node }, ...(dense ?? warning(tangled)) };
  }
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

/** Places with nothing special about them, to tell where a relation holds. */
const places = [1, 10, 100].flatMap((far) =>
  [0.7234, -0.7234].flatMap((x) =>
    [1.3177, -1.3177].flatMap((y) =>
      [0.5419, -0.5419].map((z) => ({ x: far * x, y: far * y, z: far * z })),
    ),
  ),
);

/** Whether a relation holds at each of those that it can be told at. */
const truths = (node: Relation, scope: Scope): boolean[] =>
  places.flatMap((place) => holds(node, { ...scope, ...place }) ?? []);

/** What a relation that nothing solves says. */
const never = warning("This is never true.");

/**
 * A relation in x, y or z without what doesn't depend on them: `x = 2 < 3` is
 * `x = 2`, and `x = x`, which holds wherever it has a value, is made `≤`, to be
 * filled. "never" if that's what keeps it from holding anywhere.
 */
function settledRelation(node: Relation, scope: Scope): Relation | "never" {
  const varies = node.operands.map((operand) =>
    axes.some((axis) => uses(operand, axis, scope)),
  );
  if (!varies.includes(true)) return node;
  const [first, last] = [varies.indexOf(true), varies.lastIndexOf(true)];
  // The number beside the first and the last is still a side of theirs.
  const start = Math.max(first - 1, 0);
  const end = Math.min(last + 1, varies.length - 1);
  const constant = node.operators.flatMap((operator, i): Relation[] =>
    varies[i] || varies[i + 1]
      ? []
      : [
          {
            ...eq(node.operands[i]!, node.operands[i + 1]!),
            operators: [operator],
          },
        ],
  );
  const known = constant.map((link) => holds(link, scope));
  if (known.includes(false)) return "never";
  // One that uses a name no row defines says so.
  if (known.includes(undefined)) return node;
  const kept: Relation = {
    ...node,
    operands: node.operands.slice(start, end + 1),
    operators: node.operators.slice(start, end),
  };
  if (kept.operators.length !== 1) return kept;
  const sides = eq(kept.operands[0]!, kept.operands[1]!);
  const cancels = axes
    .filter((axis) => kept.operands.some((side) => uses(side, axis, scope)))
    .every((axis) => solveFor(sides, axis).problem?.kind === "noVariable");
  if (!cancels) return kept;
  const found = truths(kept, scope);
  if (found.length === 0) return kept;
  if (found.every(Boolean) && kept.operators[0] === "eq") {
    // Both sides on each, so that rounding makes no holes, and it's still only
    // where both have values.
    const both = add(kept.operands[0]!, kept.operands[1]!);
    return { ...eq(both, both), operators: ["le"] };
  }
  return found.some(Boolean) ? kept : "never";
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
    const numbers = numbersOf(definition.value);
    if (numbers) return problemWithNumbers(numbers, scope) ?? forNumberLine;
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
  const numbers = numbersOf(node);
  if (numbers) return problemWithNumbers(numbers, scope) ?? forNumberLine;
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

/** What a set of numbers says where there's more than a number line. */
const forNumberLine: RowMeaning = {
  message: {
    text: "This is a set of numbers. Switch to 1D to graph it.",
    warning: true,
    needs: 1,
  },
};

/** Whether a relation leaves out where its sides are equal. */
const isStrict = (operator: Relation["operators"][number]) =>
  operator === "lt" || operator === "gt" || operator === "ne";

/**
 * A chain with an equation in it, as `z = x < 3` is, in space: the equation's
 * surfaces where the rest holds, or where two equations meet.
 */
function chainSurfaces(node: Relation, scope: Scope): RowMeaning {
  const links = node.operators.map((operator, i): Relation => ({
    ...eq(node.operands[i]!, node.operands[i + 1]!),
    operators: [operator],
  }));
  const [equation, ...more] = links.filter(
    ({ operators }) => operators[0] === "eq",
  );
  const rest = links.filter(({ operators }) => operators[0] !== "eq");
  const isSmooth = rest.every(({ operators }) => operators[0] !== "ne");
  if (more.length === 0 && isSmooth) {
    const solved = solvedSurfaces(equation!, scope);
    if (solved !== "unsolved" && solved.surfaces && !solved.message) {
      const surfaces = solved.surfaces.map((surface) => ({
        ...surface,
        where: rest,
      }));
      // What's dense of one is drawn everywhere, not only where the rest holds.
      if (!surfaces.some(({ dense, denseAxes }) => dense ?? denseAxes)) {
        return { surfaces };
      }
    }
  }
  return {
    solid: { relation: node, surface: true },
    ...(denseBranches(node, scope, axes) && warning(tangled)),
  };
}

/** An inequality in x, y and z, as the solid where it holds. */
function inequalitySolid(node: Relation, scope: Scope): RowMeaning {
  for (const operand of node.operands) {
    const problem = problemWith(operand, scope, axes);
    if (problem) return problem;
  }
  if (node.operators.includes("eq")) return chainSurfaces(node, scope);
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
  const defined = definitionOf(node);
  const triples = pointsOf(defined?.value ?? node, 3);
  if (triples && !(defined && repeated.has(defined.name))) {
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
 * Where on the number line `node`, a relation in x, holds: the set solving it
 * gives, if that can be listed, and otherwise one that says only that it holds,
 * to be sampled.
 */
function solutionSet(node: Relation, scope: Scope): Node {
  const { set } = solveSet(withNumbers(node, scope), "x");
  const isListed = (part: Node): boolean =>
    part.kind === "apply" && part.operator === "union"
      ? part.args.every(isListed)
      : part.kind === "interval" ||
        (part.kind === "constant" && part.name === "reals") ||
        elementsBetween(part, scope, 0, 0) !== undefined;
  const isEquation = node.operators.every((operator) => operator === "eq");
  // An inequality that's true only at some of the numbers everywhere, as
  // (−1)^x > 0 is, isn't told apart from one that's true at them all.
  const isDense = !isEquation && denseBranches(node, scope, "x");
  if (set && !isDense && isListed(set)) return set;
  return setBuilder("x", [["x", constants.reals]], [node]);
}

/**
 * What a row draws on the number line, and what it says there: the solutions
 * of an equation or inequality in x, a set of numbers, or the place of one.
 * `plane` is what it means in the plane.
 */
function lineMeaning(
  node: Node,
  scope: Scope,
  plane: RowMeaning,
): Pick<RowMeaning, "line" | "message"> {
  const definition = definitionOf(node);
  const value = definition?.value ?? node;
  if (pointsOf(value, 2)) {
    return plane.points ? needs("two dimensions", 2) : {};
  }
  const numbers = numbersOf(value);
  if (numbers) {
    return plane.message?.needs === 1
      ? { line: numbers, message: undefined }
      : {};
  }
  if (definition) return plane.curves ? needs("two dimensions", 2) : {};
  if (node.kind === "relation") {
    if (node.operands.some((operand) => uses(operand, "y", scope))) {
      return needs("y", 2);
    }
    if (!node.operands.some((operand) => uses(operand, "x", scope))) return {};
    for (const operand of node.operands) {
      const problem = problemWith(operand, scope, ["x"]);
      if (problem?.message) return { message: problem.message };
    }
    const dense = denseBranches(node, scope, "x");
    // The plane's message is cleared, since it may say it can't be solved.
    return {
      line: solutionSet(node, scope),
      message:
        dense && "problem" in dense ? warning(tangled).message : undefined,
    };
  }
  if (uses(node, "x", scope)) return needs("two dimensions", 2);
  if (problemWith(node, scope)) return {};
  return { line: finiteSet(node) };
}

/**
 * Works out what one row of math draws on a graph: a curve for `y = x^2`, a
 * shaded area for `y < x`, and so on. You only need this if your app draws its
 * own graphs. For a finished picture, use `graphImage`.
 *
 * It takes three steps:
 *
 * 1. Parse each row with `parseStructs` from `@bamboo-math/strands`, giving it
 * {@link rowContext}.
 * 2. Call {@link rowScope} with all of the results, to collect definitions such
 * as `a = 2`.
 * 3. Call this for each row, and draw what it returns.
 *
 * What it returns describes the shapes as formulas and conditions, not pixels.
 * The `compile` functions in `@bamboo-math/compute`, such as `compileCurve`,
 * turn those into points to draw.
 *
 * @param parsed - The row, as `parseStructs` returned it, or `undefined` for
 * one that hasn't been parsed yet, which draws nothing.
 * @param scope - The definitions from all the rows, from {@link rowScope}.
 * @param repeated - The names that are defined more than once, from
 * {@link rowScope}. The rows that define them draw nothing, and get a message
 * that says why.
 * @param dimension - The kind of graph you're showing: `1` for a number line,
 * `2` for x and y, or `3` for x, y and z.
 * @returns What to draw, and a message to show with the row, if there is one.
 * Anything the row draws in 2D is included whatever `dimension` is, so that an
 * app can animate between them. For a still number line, only draw `line`.
 */
export function rowMeaning(
  parsed: StructsParseResult | undefined,
  scope: Scope,
  repeated: ReadonlySet<string>,
  dimension: Dimension,
): RowMeaning {
  if (!parsed) return {};
  if (!parsed.result) {
    return parsed.issues.length > 0 && parsed.fragments.length > 0
      ? warning("This isn't finished yet.")
      : {};
  }
  const written = rowNode(parsed.result);
  // The name of a point, or of several, or of a set of numbers, draws them.
  const named = written.kind === "symbol" && scope[symbolKey(written)];
  const isDrawn =
    typeof named === "object" &&
    (named.kind === "tuple" || numbersOf(named) !== undefined);
  const settled =
    written.kind === "relation" && !definitionOf(written)
      ? settledRelation(written, scope)
      : written;
  if (settled === "never") return never;
  const node = isDrawn ? named : settled;
  const space = spaceMeaning(node, scope, repeated, dimension);
  if (space) return space;
  const plane = planeMeaning(node, scope, repeated);
  if (dimension === 1) return { ...plane, ...lineMeaning(node, scope, plane) };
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
  if (dimension === 3 && plane.region?.curve) {
    // One that holds all over some of the plane, as |x| = x does, fills space,
    // whose sides are drawn with it instead of the curve swept out.
    const relation = plane.region.relation as Relation;
    if (truths(relation, scope).includes(true)) {
      const { region: _, ...others } = plane;
      return { ...others, solid: { relation, surface: true } };
    }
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
