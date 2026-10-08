import {
  children,
  nodeAt,
  replaceAt,
  type Node,
} from "@math-libraries/structs";
import type { Rule, RuleContext, StepOf } from "./rule.js";
import type { AnyStep, Computation, Highlight, Path } from "./trace.js";

/** One rule or several, tried in order. */
export type Rules<R extends Rule> = R | readonly R[];

export interface ApplyOptions {
  /**
   * Rewrite exactly the node at this path. Throws if no rule matches there.
   * Without it, `applyRule` makes one pass over the tree.
   */
  readonly at?: Path;
  /** Only look inside the subtree at this path. */
  readonly within?: Path;
  readonly context?: RuleContext;
}

export interface UntilDoneOptions {
  readonly within?: Path;
  readonly context?: RuleContext;
  /** Throw if this many steps are taken and rules still match. Defaults to 1000. */
  readonly maxSteps?: number;
}

export interface FindOptions {
  readonly within?: Path;
  readonly context?: RuleContext;
}

const listOf = <R extends Rule>(rules: Rules<R>): readonly R[] =>
  Array.isArray(rules) ? rules : [rules as R];

const pathText = (path: Path) =>
  path.length === 0
    ? "the root"
    : `[${path.map((s) => JSON.stringify(s)).join(", ")}]`;

/** The node holding the one at `path`, if it isn't the root. */
function parentOf(root: Node, path: Path): Node | undefined {
  for (let length = path.length - 1; length >= 0; length--) {
    const parent = nodeAt(root, path.slice(0, length));
    if (parent) return parent;
  }
  return undefined;
}

function nodeAtOrThrow(root: Node, path: Path): Node {
  const node = nodeAt(root, path);
  if (!node) throw new RangeError(`There is no node at ${pathText(path)}`);
  return node;
}

/** The paths of every node in the subtree at `start`, children before parents. */
function postOrder(root: Node, start: Path): Path[] {
  const paths: Path[] = [];
  const walk = (node: Node, path: Path) => {
    for (const [child, steps] of children(node))
      walk(child, [...path, ...steps]);
    paths.push(path);
  };
  walk(nodeAtOrThrow(root, start), start);
  return paths;
}

function contextAt(root: Node, path: Path, context: RuleContext): RuleContext {
  const parent = parentOf(root, path);
  const { parent: _, ...rest } = context;
  return parent ? { ...rest, parent } : rest;
}

const prefix = (at: Path, path: Path): Path => [...at, ...path];

function liftHighlights(
  at: Path,
  highlights: readonly Highlight[],
): Highlight[] {
  return highlights.map((h) => ({
    ...h,
    before: h.before.map((p) => prefix(at, p)),
    after: h.after.map((p) => prefix(at, p)),
  }));
}

/** A step taken on the node at `at`, rewritten so its snapshots are `root`. */
function liftStep<S extends AnyStep>(step: S, root: Node, at: Path): S {
  if (at.length === 0) return step;
  return {
    ...step,
    before: replaceAt(root, at, step.before),
    after: replaceAt(root, at, step.after),
    at: prefix(at, step.at),
    highlights: liftHighlights(at, step.highlights),
    ...(step.substeps && {
      substeps: step.substeps.map((s) => liftStep(s, root, at)),
    }),
  };
}

/** Rewrites the node at `path` with the first rule that matches, if any. */
function tryRules<R extends Rule>(
  root: Node,
  path: Path,
  rules: readonly R[],
  context: RuleContext,
): { root: Node; step: StepOf<R> } | undefined {
  const node = nodeAtOrThrow(root, path);
  const local = contextAt(root, path, context);
  for (const rule of rules) {
    const details = rule.match(node, local);
    if (details === undefined) continue;
    const rewrite = rule.rewrite(node, details, local);
    const after = replaceAt(root, path, rewrite.result);
    const step = {
      rule: rule.id,
      validity: rule.validity,
      details,
      before: root,
      after,
      at: path,
      highlights: liftHighlights(path, rewrite.highlights ?? []),
      ...(rewrite.substeps &&
        rewrite.substeps.length > 0 && {
          substeps: rewrite.substeps.map((s) => liftStep(s, root, path)),
        }),
    } as unknown as StepOf<R>;
    return { root: after, step };
  }
  return undefined;
}

/**
 * Applies rules to `node`. With `at`, rewrites exactly that node with the first
 * rule that matches, and throws if none does. Otherwise makes one bottom-up
 * pass, rewriting every node a rule matches: one step per match.
 */
export function applyRule<R extends Rule>(
  node: Node,
  rules: Rules<R>,
  options: ApplyOptions = {},
): Computation<StepOf<R>> {
  const list = listOf(rules);
  const context = options.context ?? {};
  if (options.at) {
    const done = tryRules(node, options.at, list, context);
    if (!done) {
      const ids = list.map((r) => r.id).join(", ");
      throw new Error(`No rule (${ids}) matches at ${pathText(options.at)}`);
    }
    return { result: done.root, steps: [done.step] };
  }
  let root = node;
  const steps: StepOf<R>[] = [];
  for (const path of postOrder(node, options.within ?? [])) {
    const done = tryRules(root, path, list, context);
    if (!done) continue;
    root = done.root;
    steps.push(done.step);
  }
  return { result: root, steps };
}

/**
 * Makes passes with `applyRule` until no rule matches anywhere. Throws once
 * more than `maxSteps` steps have been taken, so rules that undo each other
 * can't loop forever.
 */
export function applyUntilDone<R extends Rule>(
  node: Node,
  rules: Rules<R>,
  options: UntilDoneOptions = {},
): Computation<StepOf<R>> {
  const maxSteps = options.maxSteps ?? 1000;
  let root = node;
  const steps: StepOf<R>[] = [];
  for (;;) {
    const pass = applyRule(root, rules, {
      within: options.within,
      context: options.context,
    });
    if (pass.steps.length === 0) return { result: root, steps };
    steps.push(...pass.steps);
    root = pass.result;
    if (steps.length > maxSteps) {
      throw new Error(`Rules still matched after ${maxSteps} steps`);
    }
  }
}

/** The paths of every node a rule matches, children before parents. */
export function findMatches(
  node: Node,
  rules: Rules<Rule>,
  options: FindOptions = {},
): Path[] {
  const list = listOf(rules);
  const context = options.context ?? {};
  return postOrder(node, options.within ?? []).filter((path) => {
    const local = contextAt(node, path, context);
    const target = nodeAt(node, path)!;
    return list.some((rule) => rule.match(target, local) !== undefined);
  });
}

/**
 * One computation after another: `next` runs on the first one's result, and
 * the steps are joined.
 */
export function andThen<S, T>(
  first: Computation<S>,
  next: (node: Node) => Computation<T>,
): Computation<S | T> {
  const second = next(first.result);
  return { result: second.result, steps: [...first.steps, ...second.steps] };
}
