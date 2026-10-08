import {
  nodeAt,
  replaceAt,
  type Apply,
  type Node,
} from "@math-libraries/structs";
import { applyRule } from "../../engine.js";
import { isSum, isWholeSum } from "../../polynomial.js";
import type { Rule, RuleContext } from "../../rule.js";
import { defineRule } from "../../rule.js";
import type { AnyStep, Path } from "../../trace.js";
import { differenceOfCubes, sumOfCubes } from "./cubes.js";
import { gcf } from "./gcf.js";
import { grouping } from "./grouping.js";
import { differenceOfSquares, perfectSquare } from "./squares.js";
import { ac, trinomial } from "./trinomials.js";

/**
 * The built-in factoring methods in textbook order: the greatest common factor
 * first, then two-term patterns, then trinomials, then grouping.
 */
export const factoringMethods = [
  gcf,
  differenceOfSquares,
  sumOfCubes,
  differenceOfCubes,
  perfectSquare,
  trinomial,
  ac,
  grouping,
] as const;

/** Paths of the sums inside a factored node: each factor, or a power's base. */
function sumFactors(node: Node): Path[] {
  if (node.kind !== "apply") return [];
  switch (node.operator) {
    case "multiply":
      return node.args.flatMap((arg, i) =>
        sumFactors(arg)
          .map((p) => ["args", i, ...p])
          .concat(isSum(arg) ? [["args", i]] : []),
      );
    case "negate":
      return sumFactors(node.args[0]!)
        .map((p): Path => ["args", 0, ...p])
        .concat(isSum(node.args[0]!) ? [["args", 0]] : []);
    case "power":
      return isSum(node.args[0]!) ? [["args", 0]] : [];
    default:
      return [];
  }
}

interface Splice {
  readonly root: Node;
  /** The product the factors were spliced into. */
  readonly at: Path;
  /** Where a path in the unspliced tree ends up. */
  readonly mapPath: (path: Path) => Path[];
}

const startsWith = (path: Path, prefix: Path) =>
  prefix.length <= path.length && prefix.every((s, i) => s === path[i]);

/**
 * When the factor at `path` was just factored into a product and sits in a
 * product itself, its factors join the outer product: `2(x - 3)(x + 3)`, not
 * `2((x - 3)(x + 3))`.
 */
function splice(root: Node, path: Path): Splice | undefined {
  if (path.length < 2 || path.at(-2) !== "args") return undefined;
  const at = path.slice(0, -2);
  const i = path.at(-1) as number;
  const parent = nodeAt(root, at);
  const inner = nodeAt(root, path);
  const isProduct = (n: Node | undefined): n is Apply =>
    n?.kind === "apply" && n.operator === "multiply";
  if (!isProduct(parent) || !isProduct(inner) || inner.style?.grouped) {
    return undefined;
  }
  const m = inner.args.length;
  const args = [
    ...parent.args.slice(0, i),
    ...inner.args,
    ...parent.args.slice(i + 1),
  ];
  const mapPath = (p: Path): Path[] => {
    if (!startsWith(p, at) || p.length === at.length) return [p];
    const j = p[at.length + 1] as number;
    const rest = p.slice(at.length + 2);
    if (j < i) return [p];
    if (j > i) return [[...at, "args", j + m - 1, ...rest]];
    if (rest.length === 0) {
      return inner.args.map((_, k) => [...at, "args", i + k]);
    }
    const k = rest[1] as number;
    return [[...at, "args", i + k, ...rest.slice(2)]];
  };
  return { root: replaceAt(root, at, { ...parent, args }), at, mapPath };
}

/** A step, and the last of its substeps, retargeted to the product it spliced into. */
function retarget(step: AnyStep, spliced: Splice): AnyStep {
  const substeps = step.substeps;
  return {
    ...step,
    at: spliced.at,
    after: spliced.root,
    highlights: step.highlights.map((h) => ({
      ...h,
      after: h.after.flatMap(spliced.mapPath),
    })),
    ...(substeps && {
      substeps: [...substeps.slice(0, -1), retarget(substeps.at(-1)!, spliced)],
    }),
  };
}

/** Factors `node` completely, returning steps local to it. */
function factorCompletely(
  node: Node,
  context: RuleContext,
): { result: Node; steps: AnyStep[] } {
  const methods: readonly Rule[] =
    context.settings?.methods ?? factoringMethods;
  const { parent: _, ...rest } = context;
  let root = node;
  const steps: AnyStep[] = [];
  const visit = (path: Path, depth: number) => {
    if (depth > 32) throw new Error("Factoring did not finish");
    const target = nodeAt(root, path)!;
    const method = methods.find((m) => m.match(target, rest) !== undefined);
    if (!method) return;
    const done = applyRule(root, method, { at: path, context: rest });
    const factors = sumFactors(nodeAt(done.result, path)!).map((p) => [
      ...path,
      ...p,
    ]);
    const spliced = splice(done.result, path);
    steps.push(spliced ? retarget(done.steps[0]!, spliced) : done.steps[0]!);
    root = spliced?.root ?? done.result;
    const next = spliced ? factors.flatMap(spliced.mapPath) : factors;
    // Last first, so splicing a factor doesn't move the ones still to visit.
    for (const factor of next.reverse()) visit(factor, depth + 1);
  };
  visit([], 0);
  return { result: root, steps };
}

export const factorCompletelyRule = defineRule({
  id: "factor.completely",
  validity: "valid",
  match(node, context) {
    if (!isWholeSum(node, context)) return undefined;
    const done = factorCompletely(node, context);
    if (done.steps.length === 0) return undefined;
    return { methods: done.steps.map((s) => s.rule) };
  },
  rewrite(node, _details, context) {
    const done = factorCompletely(node, context);
    return { result: done.result, substeps: done.steps };
  },
  describe: () => ["Factor completely"],
});
