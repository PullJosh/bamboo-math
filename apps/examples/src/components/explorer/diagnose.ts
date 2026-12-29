// Everything the explorer can say about one parsed entry, as a list of
// sections. Each section is a separate step, so a worker can send each one
// as soon as it's ready and one that throws doesn't take the rest with it.
// The math (solving, factoring, differentiating, limits, sampling a curve)
// is compute's; this only picks which questions to ask of which shape of
// entry, and puts the answers in words.
import {
  cancelWhere,
  collect,
  combineLikeTerms,
  compileCurve,
  compileHolds,
  denseBranches,
  differentiate,
  elementsBetween,
  evaluateExact,
  evaluateFloat,
  evaluationProblems,
  expand,
  factor,
  findLimit,
  holds,
  integrate,
  restrictions,
  simplifyArithmetic,
  solveFor,
  solveSet,
  specialPoints,
  type Conditional,
  type CurveSample,
  type EvaluationProblem,
  type IntegralProblem,
  type LimitProblem,
  type Scope,
  type SetSolving,
  type SolveProblem,
  type SpecialPoint,
} from "@bamboo-math/compute";
import {
  and,
  bindingAt,
  chain,
  constants,
  defaultFunctions,
  eq,
  equals,
  freeSymbols,
  negate,
  or,
  substitute,
  subtract,
  symbol,
  symbolKey,
  toDebugString,
  type Context,
  type Condition,
  type Integral,
  type Node,
  type Relation,
  type SymbolNode,
} from "@bamboo-math/structs";

/**
 * What symbols mean in the input: `f`, `g` and `h` name functions, called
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
 * Part of a row's value: words, or a node to show as math. A node is sent
 * as it is, and written as beads where it's shown.
 */
export type Part = string | { readonly math: Node };

/** A node, to show as math. */
const math = (node: Node): Part => ({ math: node });

/** Words alone, or words and math. */
export type Phrase = string | readonly Part[];

/** One line of a section: a label and what's found. */
export interface Row {
  readonly label: Phrase;
  /** What's found. */
  readonly value: Phrase;
  /** A smaller note beside the value, such as a decimal for an exact value. */
  readonly detail?: Phrase;
}

/** The parts of a phrase. */
const partsOf = (phrase: Phrase): readonly Part[] =>
  typeof phrase === "string" ? [phrase] : phrase;

/** Phrases joined into one, with `separator` between each two. */
const join = (phrases: readonly Phrase[], separator: string): Part[] =>
  phrases.flatMap((phrase, i) =>
    i === 0 ? partsOf(phrase) : [separator, ...partsOf(phrase)],
  );

/** A curve to draw, sampled, in a color. */
export interface PlotCurve {
  readonly sample: CurveSample;
  /**
   * Whether the graph is only dense with points on this curve, as (−2)^x
   * is on 2^x, so it's drawn shimmering instead of solid.
   */
  readonly dense?: boolean;
  /**
   * Whether the curve is drawn dashed: an inequality's boundary where the
   * inequality is strict, so the boundary isn't part of what it describes.
   */
  readonly dashed?: boolean;
  /** The axis the curve's samples run along: x for y = …, y for x = …. */
  readonly along: "x" | "y";
  readonly color: string;
  readonly label: string;
}

/** A point to mark on a plot, with what it is. */
export interface PlotMark {
  readonly x: number;
  readonly y: number;
  readonly label: string;
  /** Whether it's drawn hollow: a boundary point that isn't included. */
  readonly open?: boolean;
}

/**
 * Where a condition holds on a plot, tested at the middle of each cell of a
 * grid over it. Each row, from the top, lists its runs of cells where the
 * condition holds, as `[first, end)` column pairs. A condition in one
 * variable has one row, the plot's whole height.
 */
export interface PlotRegion {
  readonly color: string;
  readonly columns: number;
  readonly rows: readonly (readonly (readonly [number, number])[])[];
}

export interface Plot {
  /** The range of x shown. */
  readonly x: readonly [number, number];
  /** The range of y shown, when it's chosen here and not from the curves. */
  readonly y?: readonly [number, number];
  /** Whether a unit is the same length along both axes, as for a circle. */
  readonly equal: boolean;
  readonly curves: readonly PlotCurve[];
  readonly marks: readonly PlotMark[];
  /** Where an inequality holds, shaded under the curves. */
  readonly region?: PlotRegion;
}

export interface Section {
  readonly title: string;
  readonly rows: readonly Row[];
  /** A sentence under the title. */
  readonly text?: string;
  readonly plot?: Plot;
}

/** A section, worked out when it's asked for: nothing when it has nothing to say. */
export type Step = () => Section | undefined;

/** How far either way of 0 to look for roots, special points and so on. */
const range = 10;
const colors = ["#2d70b3", "#c74440", "#388c46", "#6042a6"];
/** A plot's width over its height, as Plot.svelte draws it. */
const aspect = 2;

/**
 * A node as text, for a plot's labels, which can only hold text, and to
 * tell whether two results look the same. Rows show nodes as math instead.
 * `toDebugString` isn't meant for users; its hyphens are at least shown as
 * minus signs.
 */
export const show = (node: Node) =>
  toDebugString(node, context).replaceAll("-", "−");

/** A float to show, without floating-point noise. */
function decimal(value: number): string {
  if (Number.isNaN(value)) return "no value";
  if (value === Infinity) return "∞";
  if (value === -Infinity) return "−∞";
  return String(Number(value.toPrecision(10))).replace("-", "−");
}

/** A problem from `evaluationProblems`, in words. */
function describeProblem(problem: EvaluationProblem): Phrase {
  switch (problem.kind) {
    case "unknown":
      return [math(problem.symbol), ` has no value`];
    case "circular":
      return [math(problem.symbol), ` refers to itself`];
    case "arity":
      return [
        math(problem.symbol),
        ` takes ${problem.expected} input${problem.expected === 1 ? "" : "s"}, not ${problem.given}`,
      ];
    case "notANumber":
      return [math(problem.node), ` isn't a real number`];
    case "diverges":
      return [math(problem.node), ` diverges`];
    case "noValue":
      return [math(problem.node), ` has no real value`];
    case "inexact":
      return [math(problem.node), ` has no exact value`];
    case "tooLarge":
      return [math(problem.node), ` is too large to work out`];
  }
}

/** A problem from `solveFor` or `solveSet`, in words. */
function describeSolving(
  problem: SolveProblem | NonNullable<SetSolving["problem"]>,
  variable: string,
): Phrase {
  switch (problem.kind) {
    case "endless":
      return "its boundary points go on forever";
    case "otherSymbols":
      return `it has symbols besides ${variable}`;
    case "notEquation":
      return "it isn't one equation";
    case "noVariable":
      return `${variable} drops out`;
    case "degree":
      return `it has ${variable} to the power ${problem.degree} and to lower powers, which can't be solved yet`;
    case "inside":
      return [`${variable} is inside `, math(problem.node)];
  }
}

/** A problem from `findLimit`, in words. */
function describeLimit(problem: LimitProblem): Phrase {
  switch (problem.kind) {
    case "noValue":
      return "no value near there";
    case "sidesDiffer":
      return [
        math(problem.left),
        " from the left, ",
        math(problem.right),
        " from the right",
      ];
    case "oscillates":
      return "oscillates without settling";
    case "unknown":
      return "couldn't be found";
  }
}

/** A problem from `integrate`, in words. */
function describeIntegral(problem: IntegralProblem): string {
  switch (problem.kind) {
    case "noAntiderivative":
      return "no antiderivative could be found";
    case "diverges":
      return "it diverges: the area runs off to infinity";
    case "noValue":
      return "the integrand has no value over part of the interval";
    case "unknown":
      return "couldn't be found";
  }
}

/**
 * A value as a row: exact when it can be, with a decimal beside it, or why
 * there's no value.
 */
function valueRow(label: string, node: Node, scope: Scope = {}): Row {
  const value = evaluateExact(node, scope);
  if (!value) {
    const [problem] = evaluationProblems(node, scope);
    return {
      label,
      value: problem ? describeProblem(problem) : "no real value",
    };
  }
  if (value.kind === "approximate") {
    return { label, value: `≈ ${decimal(evaluateFloat(value))}` };
  }
  const float = decimal(evaluateFloat(value));
  return float === show(value)
    ? { label, value: [math(value)] }
    : { label, value: [math(value)], detail: `≈ ${float}` };
}

/** The variables in `node`, by name, leaving out the names of functions. */
function variablesOf(node: Node): string[] {
  const functions = new Set(
    context.functions?.map(({ name }) => symbolKey(symbol(name))),
  );
  const names = freeSymbols(node).map(symbolKey);
  return [...new Set(names)].filter((name) => !functions.has(name));
}

/** A list of names in words: "x", "x and y", "x, y and z". */
function listed(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

const relationNames = {
  eq: "an equation",
  ne: "an inequation",
  lt: "an inequality",
  le: "an inequality",
  gt: "an inequality",
  ge: "an inequality",
} as const;

/** What kind of thing `node` is, in words. */
function kindOf(node: Node, variables: readonly string[]): string {
  const where =
    variables.length > 0 ? ` in ${listed(variables)}` : " with no variables";
  switch (node.kind) {
    case "relation":
      return node.operators.length > 1
        ? `a chain of relations${where}`
        : `${relationNames[node.operators[0]!]}${where}`;
    case "system":
      return `a system of ${node.relations.length} relations${where}`;
    case "tuple":
      return `a list of ${node.elements.length}`;
    case "vector":
      return `a vector with ${node.entries.length} components`;
    case "matrix":
      return `a ${node.rows.length} × ${node.rows[0]?.length ?? 0} matrix`;
    case "finiteSet":
    case "interval":
    case "setBuilder":
      return "a set";
    case "limit":
      return "a limit";
    case "integral":
      return node.bounds ? "a definite integral" : "an indefinite integral";
    case "summation":
      return "a sum";
    case "product":
      return "a product";
    case "piecewise":
      return "a piecewise function";
    case "derivative":
    case "functionDerivative":
      return "a derivative";
    default:
      return variables.length > 0 ? `an expression${where}` : "a number";
  }
}

/** The section saying how the entry was read. */
const inputSection =
  (node: Node, kind: Phrase): Step =>
  () => ({
    title: "Input",
    rows: [
      { label: "Read as", value: [math(node)] },
      { label: "Kind", value: kind },
    ],
  });

/** A function definition, `f(x, y) = body`, taken apart. */
interface Definition {
  readonly name: Node;
  readonly params: readonly SymbolNode[];
  readonly body: Node;
}

/**
 * `node` as a function definition, if structs reads it as one: its first
 * parameter is bound by the relation itself, as structs binds the
 * parameters of `f(x, y) = …` in its right side.
 */
function definitionOf(node: Node): Definition | undefined {
  if (node.kind !== "relation") return undefined;
  if (bindingAt(node, ["operands", 0, "args", 0])?.binder.length !== 0) {
    return undefined;
  }
  const [left, body] = node.operands as [Node, Node];
  if (left.kind !== "call") return undefined;
  const params = left.args.filter((arg) => arg.kind === "symbol");
  return { name: left.function, params, body };
}

/** What a definition defines, in words. */
function definitionKind(
  { name, params }: Definition,
  others: readonly string[],
): Phrase {
  const of = listed(params.map(symbolKey));
  return [
    "a definition of ",
    math(name),
    `, a function of ${of}` +
      (others.length > 0 ? `, with ${listed(others)}` : ""),
  ];
}

/**
 * The sections for a function definition: its body, explored as an
 * expression in its parameters and anything else it mentions.
 */
function definitionSteps(definition: Definition): Step[] {
  const params = definition.params.map(symbolKey);
  const inBody = variablesOf(definition.body);
  const variables = [
    ...params.filter((p) => inBody.includes(p)),
    ...inBody.filter((v) => !params.includes(v)),
  ];
  return expressionSteps(definition.body, variables);
}

/**
 * Other ways to write `node`, from each of compute's operations, leaving
 * out any that give back what's already shown.
 */
const formsSection =
  (
    node: Node,
    variables: readonly string[],
    title = "Alternate forms",
    first?: Row,
  ): Step =>
  () => {
    const operations: [string, (node: Node) => Node | Conditional][] = [
      ["Arithmetic done", simplifyArithmetic],
      ["Like terms combined", combineLikeTerms],
      ["Expanded", expand],
      ["Factored", factor],
      ["Common factors cancelled", (n) => cancelWhere(n)],
    ];
    if (variables.length > 1) {
      for (const v of variables) {
        operations.push([`Collected in ${v}`, (n) => collect(n, v)]);
      }
    }
    const seen = new Set([show(node)]);
    const rows: Row[] = [];
    for (const [label, operation] of operations) {
      const result = operation(node);
      const { node: form, where } =
        "where" in result ? result : { node: result, where: [] };
      const written = show(form);
      if (equals(form, node) || seen.has(written)) continue;
      seen.add(written);
      rows.push({ label, value: [math(form)], ...whereDetail(where) });
    }
    if (rows.length === 0) return undefined;
    return { title, rows: first ? [first, ...rows] : rows };
  };

/** Nodes shown as math, with `separator` between each two. */
const allOf = (nodes: readonly Node[], separator: string): Part[] =>
  join(
    nodes.map((node) => [math(node)]),
    separator,
  );

/** A row's detail saying where it holds, if only under conditions. */
const whereDetail = (where: readonly Condition[]): { detail?: Phrase } =>
  where.length === 0 ? {} : { detail: ["where ", ...allOf(where, ", ")] };

/** The value of an expression with no variables. */
const valueSection =
  (node: Node): Step =>
  () => ({ title: "Value", rows: [valueRow("Value", node)] });

/** Derivatives: the first and second in one variable, or each partial. */
const derivativesSection =
  (node: Node, variables: readonly string[]): Step =>
  () => {
    const [only] = variables;
    if (variables.length === 1 && only) {
      const first = differentiate(node, only);
      const second = differentiate(first, only);
      return {
        title: "Derivatives",
        rows: [
          { label: `d/d${only}`, value: [math(first)] },
          { label: `d²/d${only}²`, value: [math(second)] },
        ],
      };
    }
    return {
      title: "Partial derivatives",
      rows: variables.map((v) => ({
        label: `∂/∂${v}`,
        value: [math(differentiate(node, v))],
      })),
    };
  };

/** Where an expression in one variable has a value. */
const domainSection =
  (node: Node, v: string): Step =>
  () => {
    const found = restrictions(node, {}, v);
    // Where a power with a negative base is dense, there's a value only at
    // some rationals, which no restriction says, and the restrictions are
    // the solid curve's.
    const dense = denseBranches(node, {}, v);
    const label =
      dense && "branches" in dense && dense.where.length > 0
        ? "Solid where"
        : "Needs";
    const rows: Row[] = found.map((r) => ({ label, value: [math(r)] }));
    if (dense && "branches" in dense) {
      rows.push({
        label:
          dense.where.length > 0
            ? ["Where ", ...allOf(dense.where, " and "), ", needs"]
            : "Needs",
        value: [math(dense.exponent), " = p/q with q odd"],
        detail: "a fraction in lowest terms with an odd denominator",
      });
    }
    return {
      title: "Domain",
      rows:
        rows.length === 0 ? [{ label: "Restrictions", value: "none" }] : rows,
    };
  };

/**
 * The solutions of `equation` for `v` between −range and range: each
 * exactly, with its value.
 */
function solutionsIn(equation: Node, v: string) {
  const solving = solveSet(equation, v);
  if (solving.problem) return { problem: solving.problem };
  const elements = elementsBetween(solving.set, {}, -range, range);
  return { set: solving.set, elements };
}

/** Where an expression in one variable is 0. */
const rootsSection =
  (node: Node, v: string): Step =>
  () => {
    const found = solutionsIn(eq(node, 0), v);
    if (found.problem) {
      return {
        title: "Roots",
        rows: [
          {
            label: "Can't solve",
            value: describeSolving(found.problem, v),
          },
        ],
      };
    }
    const rows: Row[] = [{ label: "All roots", value: [math(found.set)] }];
    if (found.elements && found.elements.length > 0) {
      for (const { exact, at } of found.elements) {
        const written = show(exact);
        const float = decimal(at);
        rows.push({
          label: "Root",
          value: [`${v} = `, math(exact)],
          ...(float !== written && { detail: `≈ ${float}` }),
        });
      }
    }
    return { title: "Roots", rows };
  };

/** Where the derivative of an expression in one variable is 0. */
const criticalSection =
  (node: Node, v: string): Step =>
  () => {
    const first = differentiate(node, v);
    const second = differentiate(first, v);
    const found = solutionsIn(eq(first, 0), v);
    if (found.problem || !found.elements || found.elements.length === 0) {
      return undefined;
    }
    return {
      title: "Critical points",
      text: `Where d/d${v} = 0, between −${range} and ${range}.`,
      rows: found.elements.map(({ exact }) => {
        const value = valueRow("", node, { [v]: exact });
        const curvature = evaluateFloat(second, { [v]: exact });
        const shape =
          curvature > 0
            ? "local minimum (d² > 0)"
            : curvature < 0
              ? "local maximum (d² < 0)"
              : "second derivative is 0";
        return {
          label: "Critical point",
          value: [`${v} = `, math(exact), ", value ", ...partsOf(value.value)],
          detail: shape,
        };
      }),
    };
  };

const specialNames: Record<SpecialPoint["kind"], string> = {
  hole: "Hole",
  pole: "Pole",
  jump: "Jump",
  edge: "Edge of domain",
  isolated: "Isolated point",
};

/**
 * Where an expression in one variable breaks, starts or stops. A pole is
 * called a vertical asymptote only where `compileCurve` lists one, as it
 * does where the pole's run to ±∞ is proven, not only estimated.
 */
const specialSection =
  (node: Node, v: string): Step =>
  () => {
    const { points } = specialPoints(node, {}, v, -range, range);
    if (points.length === 0) return undefined;
    const asymptotes = points.some((p) => p.kind === "pole")
      ? compileCurve(node, {}, v)({ [v]: [-range, range] }, (2 * range) / 400)
          .asymptotes
      : [];
    return {
      title: "Special points",
      text: `Between −${range} and ${range}.`,
      rows: points.map((p) => {
        const proven = p.kind === "pole" && asymptotes.includes(p.at);
        return {
          label: specialNames[p.kind],
          value: [`${v} = `, math(p.exact)],
          detail:
            (proven ? "vertical asymptote, " : "") +
            `from the left ${decimal(p.left ?? NaN)}, from the right ${decimal(p.right ?? NaN)}${p.value === undefined ? "" : `, value ${decimal(p.value)}`}`,
        };
      }),
    };
  };

/**
 * The curves the graph of `node` is dense with points on, as `curve` names
 * them (`y = …`), each with the points of the graph that are on it.
 */
const denseSection =
  (node: Node, v: string, curve: (branch: Node) => Phrase): Step =>
  () => {
    const found = denseBranches(node, {}, v);
    if (!found) return undefined;
    if ("problem" in found) {
      return {
        title: "Dense curves",
        rows: [
          { label: "Can't separate", value: denseProblems[found.problem] },
        ],
      };
    }
    const somewhere = found.where.length > 0;
    return {
      title: "Dense curves",
      text:
        `A negative number to a power with ${v} in it has a real value only where the power is a fraction with an odd denominator. ` +
        `Those points of the graph lie on the curves below, arbitrarily close together, but fill no stretch of any of them` +
        (somewhere ? `; elsewhere the graph is a solid curve.` : "."),
      rows: found.branches.map((branch) => ({
        label: "Dense on",
        value: curve(branch.node),
        detail: [
          ...(somewhere
            ? ["where ", ...allOf(found.where, " and "), ", "]
            : []),
          "at the points where ",
          math(found.exponent),
          ` = p/q in lowest terms, with q odd and p ${branch.numerator}`,
        ],
      })),
    };
  };

/** Why `denseBranches` couldn't separate a graph's dense curves, in words. */
const denseProblems: Record<
  Extract<ReturnType<typeof denseBranches>, { problem: unknown }>["problem"],
  string
> = {
  differentExponents:
    "powers with different exponents, whose signs can be tied together",
  nested: "a power with a negative base inside another",
};

/** Limits of an expression in one variable as it runs off either way. */
const endsSection =
  (node: Node, v: string): Step =>
  () => {
    const ends = [
      [`${v} → ∞`, constants.infinity],
      [`${v} → −∞`, negate(constants.infinity)],
    ] as const;
    return {
      title: "End behavior",
      rows: ends.map(([label, point]) => {
        const found = findLimit(node, v, point);
        return {
          label,
          value: found.value
            ? [math(found.value)]
            : describeLimit(found.problem),
        };
      }),
    };
  };

/** A few exact values of an expression in one variable. */
const tableSection =
  (node: Node, v: string): Step =>
  () => ({
    title: "Values",
    rows: [-2, -1, 0, 1, 2, 3].map((n) =>
      valueRow(`${v} = ${decimal(n)}`, node, { [v]: n }),
    ),
  });

/** A plot of `nodes` along `v`, sampled across `x`. */
function sampled(
  nodes: readonly Node[],
  v: string,
  labels: string[],
  along: "x" | "y" = "x",
  [from, to]: readonly [number, number] = [-range, range],
): PlotCurve[] {
  const step = (to - from) / 800;
  return nodes.flatMap((node, i) => {
    const color = colors[i % colors.length]!;
    const label = labels[i] ?? show(node);
    const found = denseBranches(node, {}, v);
    const dense = found && "branches" in found ? found : undefined;
    // A curve dense everywhere, as (−2)^x is, has no solid part to draw.
    const solid: PlotCurve[] =
      dense && dense.where.length === 0
        ? []
        : [
            {
              sample: compileCurve(node, {}, v)({ [v]: [from, to] }, step),
              along,
              color,
              label,
            },
          ];
    const branches = (dense?.branches ?? []).map((branch): PlotCurve => ({
      sample: compileCurve(branch.node, {}, v, { where: dense!.where })(
        { [v]: [from, to] },
        step,
      ),
      dense: true,
      along,
      color,
      label,
    }));
    return [...solid, ...branches];
  });
}

/**
 * A window across x that shows `xs` (the places worth seeing) with room
 * around them, at least 8 wide and inside the range.
 */
function windowAround(xs: readonly number[]): [number, number] {
  if (xs.length === 0) return [-range, range];
  const low = Math.min(...xs);
  const high = Math.max(...xs);
  const pad = Math.max(4 - (high - low) / 2, (high - low) * 0.3, 1);
  return [Math.max(-range, low - pad), Math.min(range, high + pad)];
}

/** `step`'s answer, or nothing when it throws. */
function attempt<T>(step: () => T): T | undefined {
  try {
    return step();
  } catch {
    return undefined;
  }
}

/**
 * A plot of an expression in one variable, around its roots, critical
 * points and special points, with its roots and critical points marked.
 */
const expressionPlot =
  (node: Node, v: string): Step =>
  () => {
    const roots = solutionsIn(eq(node, 0), v).elements ?? [];
    const first = attempt(() => differentiate(node, v));
    const critical = (first && solutionsIn(eq(first, 0), v).elements) ?? [];
    const special = specialPoints(node, {}, v, -range, range).points;
    const x = windowAround(
      [...roots, ...critical, ...special].map((p) => p.at),
    );
    const marks = [
      ...roots.map(({ at, exact }) => ({
        x: at,
        y: 0,
        label: `root at ${v} = ${show(exact)}`,
      })),
      ...critical.map(({ at, exact }) => ({
        x: at,
        y: evaluateFloat(node, { [v]: exact }),
        label: `critical point at ${v} = ${show(exact)}`,
      })),
    ];
    return {
      title: "Plot",
      rows: [],
      plot: {
        x,
        equal: false,
        curves: sampled([node], v, [show(node)], "x", x),
        marks,
      },
    };
  };

/** All the sections for an expression. */
function expressionSteps(node: Node, variables: readonly string[]): Step[] {
  const steps: Step[] = [formsSection(node, variables)];
  const [only] = variables;
  if (variables.length === 0) return [valueSection(node), ...steps];
  if (variables.length > 1 || !only) {
    return [...steps, derivativesSection(node, variables)];
  }
  return [
    expressionPlot(node, only),
    ...steps,
    domainSection(node, only),
    denseSection(node, only, (branch) => ["y = ", math(branch)]),
    rootsSection(node, only),
    derivativesSection(node, variables),
    criticalSection(node, only),
    specialSection(node, only),
    endsSection(node, only),
    tableSection(node, only),
  ];
}

/** An equation solved for each of its variables. */
const solveSection =
  (node: Relation, variables: readonly string[]): Step =>
  () => {
    const rows: Row[] = [];
    for (const v of variables) {
      const solving = solveFor(node, v);
      if (solving.problem) {
        const set = solveSet(node, v);
        rows.push(
          set.set
            ? {
                label: `${v} ∈`,
                value: [math(set.set)],
                ...whereDetail(set.where),
              }
            : {
                label: `For ${v}`,
                value: [
                  "can't solve: ",
                  ...partsOf(describeSolving(solving.problem, v)),
                ],
              },
        );
        continue;
      }
      rows.push({
        label: `For ${v}`,
        value: [math(solving.solved)],
        ...whereDetail(solving.where),
      });
    }
    return { title: "Solved", rows };
  };

/**
 * The solutions of an equation in one variable, each checked by putting it
 * back in, and a plot of each side meeting at them.
 */
const solutionsSection =
  (node: Relation, v: string): Step =>
  () => {
    const found = solutionsIn(node, v);
    if (found.problem || !found.elements) return undefined;
    const [left, right] = node.operands as [Node, Node];
    const curves = sampled([left, right], v, [show(left), show(right)]);
    const marks = found.elements.map(({ at, exact }) => ({
      x: at,
      y: evaluateFloat(left, { [v]: exact }),
      label: `${v} = ${show(exact)}`,
    }));
    return {
      title: "Solutions",
      text:
        found.elements.length === 0
          ? `No solutions between −${range} and ${range}.`
          : `Between −${range} and ${range}, each put back into the equation.`,
      rows: found.elements.map(({ exact, at }) => {
        const checks = holds(node, { [v]: exact });
        const written = show(exact);
        const float = decimal(at);
        return {
          label: "Solution",
          value: [`${v} = `, math(exact)],
          detail:
            (float === written ? "" : `≈ ${float}, `) +
            (checks === true
              ? "✓ checks out"
              : checks === false
                ? "✗ doesn't check out"
                : "can't be checked"),
        };
      }),
      plot: { x: [-range, range], equal: false, curves, marks },
    };
  };

/** An equation in x and y, drawn from its solutions for y (or else x). */
const curvePlot =
  (node: Relation): Step =>
  () => {
    for (const [solveFor_, along] of [
      ["y", "x"],
      ["x", "y"],
    ] as const) {
      const solving = solveFor(node, solveFor_);
      if (solving.problem) continue;
      const curves = sampled(
        solving.solutions,
        along,
        solving.solutions.map((s) => `${solveFor_} = ${show(s)}`),
        along,
      );
      return {
        title: "Plot",
        rows: [],
        plot: {
          x: [-range, range],
          equal: true,
          // Every curve is part of the one equation, so they share a color.
          curves: curves.map((c) => ({ ...c, color: colors[0]! })),
          marks: [],
        },
      };
    }
    return undefined;
  };

/**
 * The curves an equation in x and y is dense with points on, from its
 * solutions for y (or else x), as `curvePlot` draws them.
 */
const equationDenseSection =
  (node: Relation): Step =>
  () => {
    for (const [solveFor_, along] of [
      ["y", "x"],
      ["x", "y"],
    ] as const) {
      const solving = solveFor(node, solveFor_);
      if (solving.problem) continue;
      const sections = solving.solutions
        .map((solution) =>
          denseSection(solution, along, (branch) => [
            `${solveFor_} = `,
            math(branch),
          ])(),
        )
        .filter((section) => section !== undefined);
      const [first] = sections;
      if (!first) return undefined;
      return { ...first, rows: sections.flatMap((section) => section.rows) };
    }
    return undefined;
  };

/** Whether a relation with no variables is true. */
const truthSection =
  (node: Node): Step =>
  () => {
    const truth = holds(node);
    const rows: Row[] = [
      {
        label: "Holds",
        value: truth === undefined ? "can't be told" : truth ? "true" : "false",
      },
    ];
    if (node.kind === "relation") {
      node.operands.forEach((operand, i) =>
        rows.push(valueRow(`Side ${i + 1}`, operand)),
      );
    }
    return { title: "Truth", rows };
  };

/** Each link of a chain of relations, made an equation. */
const linksOf = (node: Relation): Relation[] =>
  node.operators.map((_, i) => eq(node.operands[i]!, node.operands[i + 1]!));

/** Whether `holds` found a boundary point in what it describes, in words. */
const inclusion = (found: boolean | undefined) =>
  found === true
    ? "included"
    : found === false
      ? "not included"
      : "no value there";

/**
 * The points between −range and range where the sides of an inequality in
 * one variable are equal, each with whether the inequality holds there, and
 * the height of the link's sides there.
 */
function boundaryPoints(node: Relation, v: string) {
  return linksOf(node).flatMap((link) => {
    const found = solutionsIn(link, v);
    return (found.elements ?? []).map(({ exact, at }) => ({
      exact,
      at,
      y: evaluateFloat(link.operands[0]!, { [v]: exact }),
      included: holds(node, { [v]: exact }),
    }));
  });
}

/** An inequality in one variable, solved: every value where it holds. */
const inequalitySolutionsSection =
  (node: Relation, v: string): Step =>
  () => {
    const solving = solveSet(node, v);
    return {
      title: "Solutions",
      rows: [
        solving.set
          ? { label: `${v} ∈`, value: [math(solving.set)] }
          : {
              label: "Can't solve",
              value: describeSolving(solving.problem, v),
            },
      ],
    };
  };

/**
 * An inequality's boundary: each link of the chain made an equation and
 * solved, which is where the inequality can change from true to false. In
 * one variable, its points, each put back in to see whether it's included.
 */
const boundarySection =
  (node: Relation, variables: readonly string[]): Step =>
  () => {
    const links = linksOf(node);
    const [only] = variables;
    const rows: Row[] = [];
    if (variables.length === 1 && only) {
      for (const link of links) {
        const found = solutionsIn(link, only);
        if (found.problem) {
          rows.push({
            label: [math(link)],
            value: [
              "can't solve: ",
              ...partsOf(describeSolving(found.problem, only)),
            ],
          });
          continue;
        }
        for (const { exact, at } of found.elements ?? []) {
          const float = decimal(at);
          rows.push({
            label: "Boundary point",
            value: [`${only} = `, math(exact)],
            detail:
              (float === show(exact) ? "" : `≈ ${float}, `) +
              inclusion(holds(node, { [only]: exact })),
          });
        }
      }
      return {
        title: "Boundary",
        text:
          `Where the sides are equal, between −${range} and ${range}, each put back into the inequality. ` +
          "Besides where a side has no value, these are the only places it can change from true to false.",
        rows:
          rows.length > 0
            ? rows
            : [{ label: "Boundary points", value: "none in this range" }],
      };
    }
    for (const link of links) {
      const solved = solveSection(link, variables)();
      for (const row of solved?.rows ?? []) {
        rows.push(
          links.length > 1
            ? { ...row, label: [math(link), ": ", ...partsOf(row.label)] }
            : row,
        );
      }
    }
    if (rows.length === 0) return undefined;
    return {
      title: "Boundary",
      text: "Where the sides are equal, solved: the inequality can only change from true to false here, or where a side has no value.",
      rows,
    };
  };

/**
 * Where `node` holds across a plot: tested with compute's `compileHolds` at
 * the middle of each cell, in x and y when `y` is given, or else in `v`
 * alone, across x.
 */
function regionOf(
  node: Node,
  [x0, x1]: readonly [number, number],
  y: readonly [number, number] | undefined,
  v = "x",
): PlotRegion {
  const test = compileHolds(node, {}, y ? ["x", "y"] : [v]);
  const columns = y ? 320 : 640;
  const count = y ? columns / aspect : 1;
  const rows = Array.from({ length: count }, (_, r) => {
    const at = y ? y[1] - ((r + 0.5) * (y[1] - y[0])) / count : 0;
    const runs: [number, number][] = [];
    let first: number | undefined;
    for (let c = 0; c <= columns; c++) {
      const x = x0 + ((c + 0.5) * (x1 - x0)) / columns;
      const inside = c < columns && (y ? test(x, at) : test(x)) === true;
      if (inside && first === undefined) first = c;
      if (!inside && first !== undefined) {
        runs.push([first, c]);
        first = undefined;
      }
    }
    return runs;
  });
  return { color: colors[0]!, columns, rows };
}

/** Whether a link of a chain leaves its boundary out: <, > or ≠. */
const strict = (operator: string) =>
  operator === "lt" || operator === "gt" || operator === "ne";

/**
 * An inequality in x and y (or just one of them), shaded where it holds,
 * with its boundary: each link of the chain made an equation and drawn as
 * `curvePlot` draws equations, dashed where the link is strict.
 */
const regionPlot =
  (node: Relation): Step =>
  () => {
    const x = [-range, range] as const;
    const y = [-range / aspect, range / aspect] as const;
    const curves = node.operators.flatMap((operator, i) => {
      const link = eq(node.operands[i]!, node.operands[i + 1]!);
      const plot = attempt(() => curvePlot(link)())?.plot;
      // Labelled by their link, so a boundary in pieces, such as a circle's
      // halves, is one entry in the legend.
      return (plot?.curves ?? []).map((c) => ({
        ...c,
        color: colors[0]!,
        dashed: strict(operator),
        label: show(link),
      }));
    });
    const dashed = curves.some((c) => c.dashed);
    return {
      title: "Plot",
      text:
        "Shaded where the inequality holds" +
        (curves.length === 0
          ? "; its boundary couldn't be solved for, so isn't drawn."
          : dashed
            ? "; its boundary is dashed where it isn't included."
            : ", with its boundary."),
      rows: [],
      plot: {
        x,
        y,
        equal: true,
        curves,
        marks: [],
        region: regionOf(node, x, y),
      },
    };
  };

/**
 * An inequality in one variable: each side drawn as a curve, shaded across
 * where the inequality holds, with its boundary points marked, filled where
 * they're included and hollow where they aren't.
 */
const inequalityPlot =
  (node: Relation, v: string): Step =>
  () => {
    const points = boundaryPoints(node, v);
    const x = windowAround(points.map((p) => p.at));
    const sides = node.operands;
    return {
      title: "Plot",
      text: `Each side drawn against ${v}, shaded where the inequality holds.`,
      rows: [],
      plot: {
        x,
        equal: false,
        curves: sampled(sides, v, sides.map(show), "x", x),
        marks: points.map(({ at, y, exact, included }) => ({
          x: at,
          y,
          label: `${v} = ${show(exact)}, ${inclusion(included)}`,
          open: included !== true,
        })),
        region: regionOf(node, x, undefined, v),
      },
    };
  };

/** A written limit, found. */
const limitSection =
  (node: Node & { kind: "limit" }): Step =>
  () => {
    const found = findLimit(node);
    return {
      title: "Limit",
      rows: [
        found.value
          ? valueRow("Value", found.value)
          : { label: "No limit", value: describeLimit(found.problem) },
      ],
    };
  };

/** A written integral, integrated: its antiderivative, or its value. */
const integralSection =
  (node: Integral): Step =>
  () => {
    const found = integrate(node);
    if (found.problem) {
      return {
        title: "Integral",
        rows: [
          {
            label: node.bounds ? "No value" : "No antiderivative",
            value: describeIntegral(found.problem),
          },
        ],
      };
    }
    if (!node.bounds) {
      const rows: Row[] = [
        { label: "Antiderivative", value: [math(found.value)] },
      ];
      if (found.constant) {
        rows.push({
          label: "Constant",
          value: [math(found.constant), " stands for any number"],
        });
      }
      return { title: "Integral", rows };
    }
    const value = found.value;
    const float = evaluateFloat(value);
    if (value.kind === "approximate") {
      return {
        title: "Integral",
        text: "No antiderivative could be found, so this is estimated numerically.",
        rows: [{ label: "Value", value: `≈ ${decimal(float)}` }],
      };
    }
    const close = decimal(float);
    return {
      title: "Integral",
      rows: [
        Number.isFinite(float) && close !== show(value)
          ? { label: "Value", value: [math(value)], detail: `≈ ${close}` }
          : { label: "Value", value: [math(value)] },
      ],
    };
  };

/**
 * A definite integral with numbers for bounds, drawn as its integrand with
 * the area between it and the axis shaded across the bounds.
 */
const areaPlot =
  (node: Integral): Step =>
  () => {
    if (!node.bounds) return undefined;
    const v = symbolKey(node.variable);
    const others = variablesOf(node.body).filter((name) => name !== v);
    if (others.length > 0) return undefined;
    const ends = [node.bounds.lower, node.bounds.upper].map((b) =>
      evaluateFloat(b),
    );
    if (ends.some(Number.isNaN)) return undefined;
    const [low, high] = [Math.min(...ends), Math.max(...ends)];
    // An infinite bound is shown as far as the plot goes.
    const a = Number.isFinite(low)
      ? low
      : Number.isFinite(high)
        ? high - range
        : -range;
    const b = Number.isFinite(high) ? high : a + 2 * range;
    const to = (end: number) =>
      Number.isFinite(end) ? decimal(end) : end > 0 ? "∞" : "−∞";
    const xSymbol = symbol("x");
    const body = v === "x" ? node.body : substitute(node.body, v, xSymbol);
    const x = windowAround([a, b]);
    // A y range that shows the integrand between the bounds, and the axis.
    const values = Array.from({ length: 201 }, (_, i) =>
      evaluateFloat(body, { x: a + ((b - a) * i) / 200 }),
    ).filter((y) => Number.isFinite(y) && Math.abs(y) < 1e6);
    const bottom = Math.min(0, ...values);
    const top = Math.max(0, ...values);
    const pad = Math.max((top - bottom) * 0.3, 0.5);
    const y = [bottom - pad, top + pad] as const;
    const ySymbol = symbol("y");
    const area = and(
      chain(a, "le", xSymbol, "le", b),
      or(
        chain(0, "le", ySymbol, "le", body),
        chain(body, "le", ySymbol, "le", 0),
      ),
    );
    return {
      title: "Plot",
      text: `The integrand, with the area between it and the axis shaded from ${v} = ${to(low)} to ${to(high)}. Area below the axis counts as negative.`,
      rows: [],
      plot: {
        x,
        y,
        equal: false,
        curves: sampled([body], "x", [show(body)], "x", x),
        marks: [],
        region: regionOf(area, x, y),
      },
    };
  };

/** All the sections for an integral. */
function integralSteps(node: Integral): Step[] {
  const steps: Step[] = [integralSection(node), areaPlot(node)];
  // What it works out to, explored as an expression: the antiderivative of
  // an indefinite integral, or the value of a definite one with variables.
  const found = attempt(() => integrate(node, { constant: false }));
  const value = found?.value;
  if (!value || value.kind === "approximate") return steps;
  const variables = variablesOf(value);
  if (variables.length === 0) return steps;
  return [...steps, ...expressionSteps(value, variables)];
}

/** All the sections for a relation. */
function relationSteps(node: Relation, variables: readonly string[]): Step[] {
  if (variables.length === 0) return [truthSection(node)];
  const isEquation = node.operators.join() === "eq";
  const xy = variables.every((v) => v === "x" || v === "y");
  if (!isEquation) {
    const [only] = variables;
    // In one variable, each side is drawn against it; in y alone, or in x
    // and y, the inequality is drawn as a region of the plane.
    if (variables.length === 1 && only && only !== "y") {
      return [
        inequalityPlot(node, only),
        inequalitySolutionsSection(node, only),
        boundarySection(node, variables),
      ];
    }
    const steps = [boundarySection(node, variables)];
    if (xy) steps.unshift(regionPlot(node));
    return steps;
  }
  const [left, right] = node.operands as [Node, Node];
  const steps: Step[] = [solveSection(node, variables)];
  const [only] = variables;
  if (variables.length === 1 && only) {
    steps.push(solutionsSection(node, only));
  }
  if (variables.length === 2 && xy) {
    steps.unshift(curvePlot(node));
    steps.push(equationDenseSection(node));
  }
  const difference = subtract(left, right);
  steps.push(
    formsSection(difference, variables, "One side minus the other", {
      label: "As written",
      value: [math(difference)],
    }),
  );
  return steps;
}

/** Every section for an entry, in the order to show them. */
export function stepsFor(node: Node): Step[] {
  const variables = variablesOf(node);
  // A definition's parameters are bound, so it has no variables of its own:
  // it's explored as its body.
  const definition = definitionOf(node);
  if (definition) {
    const params = definition.params.map(symbolKey);
    const others = variablesOf(definition.body).filter(
      (v) => !params.includes(v),
    );
    return [
      inputSection(node, definitionKind(definition, others)),
      ...definitionSteps(definition),
    ];
  }
  const steps: Step[] = [inputSection(node, kindOf(node, variables))];
  if (node.kind === "limit") {
    steps.push(limitSection(node));
  } else if (node.kind === "integral") {
    steps.push(...integralSteps(node));
  } else if (node.kind === "relation") {
    steps.push(...relationSteps(node, variables));
  } else if (node.kind === "system") {
    if (variables.length === 0) steps.push(truthSection(node));
  } else if (node.kind === "derivative" || node.kind === "functionDerivative") {
    const carried = differentiate(node);
    steps.push(
      () => ({
        title: "Derivative",
        rows: [{ label: "Carried out", value: [math(carried)] }],
      }),
      ...expressionSteps(carried, variablesOf(carried)),
    );
  } else if (!["tuple", "vector", "matrix", "finiteSet"].includes(node.kind)) {
    steps.push(...expressionSteps(node, variables));
  }
  return steps;
}
