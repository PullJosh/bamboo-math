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
  restrictions,
  simplifyArithmetic,
  solveFor,
  solveSet,
  specialPoints,
  type Conditional,
  type CurveSample,
  type EvaluationProblem,
  type LimitProblem,
  type Scope,
  type SolveProblem,
  type SpecialPoint,
} from "@math-libraries/compute";
import {
  constants,
  defaultFunctions,
  eq,
  equals,
  freeSymbols,
  negate,
  subtract,
  symbol,
  symbolKey,
  toDebugString,
  type Context,
  type Condition,
  type Node,
  type Relation,
} from "@math-libraries/structs";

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

/** One line of a section: a label and what's found. */
export interface Row {
  readonly label: string;
  /** What's found: words alone, or words and math. */
  readonly value: string | readonly Part[];
  /** A smaller note beside the value, such as a decimal for an exact value. */
  readonly detail?: string;
}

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
}

export interface Plot {
  /** The range of x shown. */
  readonly x: readonly [number, number];
  /** Whether a unit is the same length along both axes, as for a circle. */
  readonly equal: boolean;
  readonly curves: readonly PlotCurve[];
  readonly marks: readonly PlotMark[];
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

/**
 * A node as text, for labels and notes, and for math no writer writes yet.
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
function describeProblem(problem: EvaluationProblem): string {
  switch (problem.kind) {
    case "unknown":
      return `${show(problem.symbol)} has no value`;
    case "circular":
      return `${show(problem.symbol)} refers to itself`;
    case "arity":
      return `${show(problem.symbol)} takes ${problem.expected} input${problem.expected === 1 ? "" : "s"}, not ${problem.given}`;
    case "notANumber":
      return `${show(problem.node)} isn't a real number`;
    case "noValue":
      return `${show(problem.node)} has no real value`;
    case "inexact":
      return `${show(problem.node)} has no exact value`;
    case "tooLarge":
      return `${show(problem.node)} is too large to work out`;
  }
}

/** A problem from `solveFor`, in words. */
function describeSolving(problem: SolveProblem, variable: string): string {
  switch (problem.kind) {
    case "notEquation":
      return "it isn't one equation";
    case "noVariable":
      return `${variable} drops out`;
    case "degree":
      return `${variable} is raised to the power ${problem.degree}; only up to ${variable}² can be solved`;
    case "inside":
      return `${variable} is inside ${show(problem.node)}`;
  }
}

/** A problem from `findLimit`, in words. */
function describeLimit(problem: LimitProblem): string {
  switch (problem.kind) {
    case "noValue":
      return "no value near there";
    case "sidesDiffer":
      return `${show(problem.left)} from the left, ${show(problem.right)} from the right`;
    case "oscillates":
      return "oscillates without settling";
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
    case "derivative":
    case "functionDerivative":
      return "a derivative";
    default:
      return variables.length > 0 ? `an expression${where}` : "a number";
  }
}

/** The section saying how the entry was read. */
const inputSection =
  (node: Node, variables: readonly string[]): Step =>
  () => ({
    title: "Input",
    rows: [
      { label: "Read as", value: [math(node)] },
      { label: "Kind", value: kindOf(node, variables) },
    ],
  });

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

/** A row's detail saying where it holds, if only under conditions. */
const whereDetail = (where: readonly Condition[]): { detail?: string } =>
  where.length === 0 ? {} : { detail: `where ${where.map(show).join(", ")}` };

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
      const region = dense.where.map(show).join(" and ");
      rows.push({
        label: region ? `Where ${region}, needs` : "Needs",
        value: `${show(dense.exponent)} = p/q with q odd`,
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
        const valueParts =
          typeof value.value === "string" ? [value.value] : value.value;
        return {
          label: "Critical point",
          value: [`${v} = `, math(exact), ", value ", ...valueParts],
          detail: shape,
        };
      }),
    };
  };

const specialNames: Record<SpecialPoint["kind"], string> = {
  hole: "Hole",
  pole: "Vertical asymptote",
  jump: "Jump",
  edge: "Edge of domain",
  isolated: "Isolated point",
};

/** Where an expression in one variable breaks, starts or stops. */
const specialSection =
  (node: Node, v: string): Step =>
  () => {
    const { points } = specialPoints(node, {}, v, -range, range);
    if (points.length === 0) return undefined;
    return {
      title: "Special points",
      text: `Between −${range} and ${range}.`,
      rows: points.map((p) => ({
        label: specialNames[p.kind],
        value: [`${v} = `, math(p.exact)],
        detail: `from the left ${decimal(p.left ?? NaN)}, from the right ${decimal(p.right ?? NaN)}${p.value === undefined ? "" : `, value ${decimal(p.value)}`}`,
      })),
    };
  };

/**
 * The curves the graph of `node` is dense with points on, as `curve` names
 * them (`y = …`), each with the points of the graph that are on it.
 */
const denseSection =
  (node: Node, v: string, curve: (branch: Node) => string): Step =>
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
    const region = found.where.map(show).join(" and ");
    const exponent = show(found.exponent);
    return {
      title: "Dense curves",
      text:
        `A negative number to a power with ${v} in it has a real value only where the power is a fraction with an odd denominator. ` +
        `Those points of the graph lie on the curves below, arbitrarily close together, but fill no stretch of any of them` +
        (region ? `; elsewhere the graph is a solid curve.` : "."),
      rows: found.branches.map((branch) => ({
        label: "Dense on",
        value: curve(branch.node),
        detail:
          (region ? `where ${region}, ` : "") +
          `at the points where ${exponent} = p/q in lowest terms, with q odd and p ${branch.numerator}`,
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
              sample: compileCurve(node, {}, v)(from, to, step),
              along,
              color,
              label,
            },
          ];
    const branches = (dense?.branches ?? []).map((branch): PlotCurve => ({
      sample: compileCurve(branch.node, {}, v, { where: dense!.where })(
        from,
        to,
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
    denseSection(node, only, (branch) => `y = ${show(branch)}`),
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
                value: `can't solve: ${describeSolving(solving.problem, v)}`,
              },
        );
        continue;
      }
      // The solved equation's right side, since an equation can't be
      // written as math yet.
      const { solved } = solving;
      rows.push({
        label: `For ${v}`,
        value:
          solved.kind === "relation" && solved.operands.length === 2
            ? [`${v} = `, math(solved.operands[1]!)]
            : [math(solved)],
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
          denseSection(
            solution,
            along,
            (branch) => `${solveFor_} = ${show(branch)}`,
          )(),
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

/**
 * An inequality's boundary: each link of the chain made an equation and
 * solved, which is where the inequality can change from true to false.
 */
const boundarySection =
  (node: Relation, variables: readonly string[]): Step =>
  () => {
    const rows: Row[] = [];
    node.operators.forEach((_, i) => {
      const link = eq(node.operands[i]!, node.operands[i + 1]!);
      for (const v of variables) {
        const set = solveSet(link, v);
        if (set.set) {
          rows.push({
            label: `${show(link)}, ${v} ∈`,
            value: [math(set.set)],
          });
        }
      }
    });
    if (rows.length === 0) return undefined;
    return {
      title: "Boundary",
      text: "Where each side is equal: the inequality can only change from true to false here.",
      rows,
    };
  };

/**
 * An inequality in x and y (or just one of them), drawn by its boundary:
 * each link of the chain made an equation and drawn as `curvePlot` draws
 * equations, dashed where the link is strict.
 */
const boundaryPlot =
  (node: Relation): Step =>
  () => {
    const curves = node.operators.flatMap((operator, i) => {
      const link = eq(node.operands[i]!, node.operands[i + 1]!);
      const plot = curvePlot(link)()?.plot;
      if (!plot) return [];
      const strict = operator === "lt" || operator === "gt";
      return plot.curves.map((c) => ({
        ...c,
        color: colors[i % colors.length]!,
        dashed: strict,
      }));
    });
    if (curves.length === 0) return undefined;
    const strict = curves.some((c) => c.dashed);
    return {
      title: "Plot",
      text:
        "The boundary, where the sides are equal" +
        (strict
          ? "; dashed where the inequality is strict, so the boundary isn't included."
          : "."),
      rows: [],
      plot: { x: [-range, range], equal: true, curves, marks: [] },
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

/** All the sections for a relation. */
function relationSteps(node: Relation, variables: readonly string[]): Step[] {
  if (variables.length === 0) return [truthSection(node)];
  const isEquation = node.operators.join() === "eq";
  const xy = variables.every((v) => v === "x" || v === "y");
  if (!isEquation) {
    const steps = [boundarySection(node, variables)];
    if (xy && !node.operators.includes("ne")) steps.unshift(boundaryPlot(node));
    return steps;
  }
  const [left, right] = node.operands as [Node, Node];
  // A definition of a function, `f(x) = …`, is explored as its body.
  if (
    left.kind === "call" &&
    left.function.kind === "symbol" &&
    left.args.every((arg) => arg.kind === "symbol")
  ) {
    const params = left.args.flatMap((a) =>
      a.kind === "symbol" ? [symbolKey(a)] : [],
    );
    return expressionSteps(
      right,
      variablesOf(right).filter((v) => params.includes(v)),
    );
  }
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
  const steps: Step[] = [inputSection(node, variables)];
  if (node.kind === "limit") {
    steps.push(limitSection(node));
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
