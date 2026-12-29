import {
  add,
  children,
  eq,
  equals,
  freeSymbols,
  multiply,
  substitute,
  symbolKey,
  type Node,
  type Piecewise,
  type Relation,
} from "@bamboo-math/structs";
import { casesIn } from "./cases.js";
import { carryOut } from "./differentiate.js";
import { holds, relationsOf } from "./holds.js";
import { inline } from "./inline.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import {
  elementsBetween,
  linksOf,
  signsIn,
  solveSet,
  type SetElement,
  type SetSolving,
} from "./solveSet.js";
import { undefinedTest } from "./undefinedSides.js";
import { mapChildren, rewriteBottomUp } from "./walk.js";

// Piecewise functions taken apart. Between two neighbouring places where a
// condition can start or stop holding, the same cases hold throughout, so an
// expression with cases in it is the same as one without. What knows how to
// work with expressions that have no cases, as limits and integrals do, is
// given that one, on each stretch.

/** The most ways of choosing cases that are looked at. */
const mostVariants = 64;

/**
 * `node` with `scope`'s definitions written in and its derivatives carried
 * out, for telling where it has a value: each derivative has 0 times what's
 * differentiated added, since it needs a value too. Nothing unless it's a
 * piecewise function of `variable`, or when this can't be done.
 */
export function withCases(
  node: Node,
  scope: Scope,
  variable: string,
): Node | undefined {
  const written = inline(node, scope, [variable]);
  if (!written || !casesIn(written, variable)) return undefined;
  try {
    return rewriteBottomUp(written, (n) =>
      n.kind === "derivative"
        ? add(carryOut(n), multiply(0, n.body))
        : carryOut(n),
    );
  } catch (error) {
    if (error instanceof TypeError) return undefined;
    throw error;
  }
}

/** The names a node binds in its body. */
function namesBoundBy(node: Node): string[] {
  switch (node.kind) {
    case "summation":
    case "product":
    case "integral":
    case "limit":
      return [symbolKey(node.variable)];
    case "derivative":
      return node.variables.map(symbolKey);
    case "lambda":
      return node.params.map(symbolKey);
    default:
      return [];
  }
}

/** Whether `node` depends on the variable named `variable`. */
export const hasVariable = (node: Node, variable: string) =>
  freeSymbols(node).some((s) => symbolKey(s) === variable);

/**
 * `node` with one of the values of each piecewise function of `variable` in
 * it, in every way they can be chosen, whether or not those cases ever hold
 * together. None of what's given has cases in it. Nothing when there are too
 * many ways.
 */
export function variantsOf(node: Node, variable: string): Node[] | undefined {
  const cases = casesIn(node, variable);
  if (!cases) return [node];
  const values = cases.cases.map(({ value }) => value);
  if (cases.otherwise) values.push(cases.otherwise);
  const found: Node[] = [];
  for (const value of values) {
    const chosen = variantsOf(replaced(node, cases, value), variable);
    if (!chosen || found.length + chosen.length > mostVariants) {
      return undefined;
    }
    for (const each of chosen) {
      if (!found.some((seen) => equals(seen, each))) found.push(each);
    }
  }
  return found;
}

/** `node` with `by` in place of each piecewise function equal to `target`. */
function replaced(node: Node, target: Piecewise, by: Node): Node {
  if (node.kind === "piecewise" && equals(node, target)) return by;
  return mapChildren(node, (child) => replaced(child, target, by));
}

/**
 * Equations in `variable` with every place among their solutions where a
 * different case of a piecewise function in `node` can start to hold. Some
 * of their solutions may be no such place. Nothing when they can't be told,
 * as inside a sum where a condition depends on its index.
 *
 * `node` must have its definitions written out and its derivatives carried
 * out.
 */
export function caseBoundaries(
  node: Node,
  variable: string,
): Relation[] | undefined {
  const found: Relation[] = [];
  const include = (relation: Relation) => {
    if (!found.some((r) => equals(r, relation))) found.push(relation);
  };
  /** Whether all of them could be told. */
  const walk = (n: Node, bound: readonly string[]): boolean => {
    if (!hasVariable(n, variable)) return true;
    if (n.kind === "piecewise") {
      for (const { condition } of n.cases) {
        if (bound.some((name) => hasVariable(condition, name))) return false;
        for (const relation of relationsOf(condition)) {
          const variants = variantsOf(relation, variable);
          if (!variants) return false;
          for (const each of variants) {
            boundariesOfRelation(each as Relation, variable).forEach(include);
          }
        }
      }
    }
    const names = namesBoundBy(n);
    // The variable a node binds isn't the one outside it.
    if (names.includes(variable) && casesIn(n, variable)) return false;
    return children(n).every(([child]) => walk(child, [...bound, ...names]));
  };
  return walk(node, []) ? found : undefined;
}

/** Equations with every place where a relation can start or stop holding. */
export function boundariesOfRelation(relation: Relation, variable: string) {
  return [
    ...linksOf(relation),
    ...relation.operands
      .flatMap((side) => restrictions(side, {}, variable))
      .flatMap(linksOf),
    ...signsIn(relation).map((u) => eq(u, 0)),
  ];
}

/** What an expression with cases is, where some of them hold. */
export type Piece =
  /** The expression with no cases in it. */
  | Node
  /** No value, since no case holds. */
  | "none"
  /** It can't be told which case holds. */
  | "unknown";

/**
 * What `node` is where `variable` is `point`: itself, with the value of the
 * case that holds there in place of each piecewise function of `variable`.
 */
export function pieceAt(
  node: Node,
  variable: string,
  point: number | Node,
  scope: Scope,
): Piece {
  const here = { ...scope, [variable]: point };
  let stopped: "none" | "unknown" | undefined;
  const walk = (n: Node): Node => {
    if (stopped || !hasVariable(n, variable)) return n;
    if (n.kind !== "piecewise") return mapChildren(n, walk);
    const index = caseAt(n, here);
    if (index === undefined) stopped = "unknown";
    const value =
      index === undefined ? undefined : (n.cases[index]?.value ?? n.otherwise);
    if (value) return walk(value);
    stopped ??= "none";
    return n;
  };
  const piece = walk(node);
  return stopped ?? piece;
}

/**
 * `node` with the value of the case that holds in place of every piecewise
 * function in it, where all its symbols have the values in `scope`.
 */
export function settled(node: Node, scope: Scope): Piece {
  let stopped: "none" | "unknown" | undefined;
  const walk = (n: Node): Node => {
    if (stopped) return n;
    if (n.kind !== "piecewise") return mapChildren(n, walk);
    const index = caseAt(n, scope);
    const value =
      index === undefined ? undefined : (n.cases[index]?.value ?? n.otherwise);
    if (value) return walk(value);
    stopped = index === undefined ? "unknown" : "none";
    return n;
  };
  const piece = walk(node);
  return stopped ?? piece;
}

/**
 * The index of the first case that holds, or how many cases there are when
 * none does. Nothing when it can't be told.
 */
export function caseAt(node: Piecewise, scope: Scope): number | undefined {
  for (const [i, { condition }] of node.cases.entries()) {
    const holding = holds(condition, scope);
    if (holding) return i;
    if (holding === undefined && !undefinedTest(condition, scope, [], [])()) {
      return undefined;
    }
  }
  return node.cases.length;
}

/** A stretch of the line where the same cases hold throughout. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
  readonly piece: Piece;
}

/** An expression with cases, taken apart by {@link takenApart}. */
export interface Pieces {
  /**
   * The places from `from` to `to`, inclusive, where different cases may
   * start to hold, in order. Nothing when they can't all be listed.
   */
  readonly breaks: (
    from: number,
    to: number,
    scope: Scope,
  ) => SetElement[] | undefined;
  /** What the expression is at a point. */
  readonly at: (point: number | Node, scope: Scope) => Piece;
  /** What it is right beside a point, from above (1) or from below (−1). */
  readonly beside: (at: number, side: 1 | -1, scope: Scope) => Piece;
  /**
   * What it is on each stretch from one break to the next, between `from`
   * and `to`. Nothing when the breaks can't be listed.
   */
  readonly stretches: (
    from: number,
    to: number,
    scope: Scope,
  ) => Stretch[] | undefined;
}

/** Whether two places are the same, but for rounding. */
const samePlace = (a: number, b: number) =>
  a === b ||
  (Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b)));

/** A point strictly between `a` and `b`, in order, either perhaps infinite. */
export function pointBetween(a: number, b: number): number {
  if (Number.isFinite(a) && Number.isFinite(b)) return a + (b - a) / 2;
  if (Number.isFinite(a)) return a + Math.max(1, Math.abs(a));
  if (Number.isFinite(b)) return b - Math.max(1, Math.abs(b));
  return 0;
}

/**
 * Takes apart an expression with cases in `variable`, which must have its
 * definitions written out and its derivatives carried out. The scope each
 * function is given has the values of its other symbols. Nothing when the
 * places where different cases start to hold can't be solved for.
 */
export function takenApart(node: Node, variable: string): Pieces | undefined {
  const boundaries = caseBoundaries(node, variable);
  if (!boundaries) return undefined;
  const solved: { boundary: Relation; solving: SetSolving }[] = [];
  for (const boundary of boundaries) {
    const solving = solveSet(boundary, variable);
    // Sides that are equal whatever the variable is never cross.
    if (solving.problem?.kind === "noVariable") continue;
    if (solving.problem) return undefined;
    solved.push({ boundary, solving });
  }

  /** A boundary's solutions, solved again where a symbol's value changes how. */
  const solutionsIn = (
    { boundary, solving }: (typeof solved)[number],
    scope: Scope,
  ): Node | "none" | undefined => {
    if (solving.where.every((c) => holds(c, scope) !== false)) {
      return solving.set;
    }
    let numbered: Node = boundary;
    for (const s of freeSymbols(boundary)) {
      const value = scope[symbolKey(s)];
      if (symbolKey(s) !== variable && typeof value === "number") {
        numbered = substitute(numbered, s, value);
      }
    }
    const again = solveSet(numbered, variable);
    return again.problem?.kind === "noVariable" ? "none" : again.set;
  };

  const breaks: Pieces["breaks"] = (from, to, scope) => {
    const found: SetElement[] = [];
    for (const each of solved) {
      const set = solutionsIn(each, scope);
      if (set === "none") continue;
      const elements = set && elementsBetween(set, scope, from, to);
      if (!elements) return undefined;
      found.push(...elements);
    }
    const sorted = found.sort((a, b) => a.at - b.at);
    return sorted.filter(
      ({ at }, i) => i === 0 || !samePlace(at, sorted[i - 1]!.at),
    );
  };

  const at: Pieces["at"] = (point, scope) =>
    pieceAt(node, variable, point, scope);

  const beside: Pieces["beside"] = (point, side, scope) => {
    if (!Number.isFinite(point)) {
      const all = breaks(-Infinity, Infinity, scope);
      if (!all) return "unknown";
      return at(
        point > 0
          ? pointBetween(all.at(-1)?.at ?? -Infinity, Infinity)
          : pointBetween(-Infinity, all[0]?.at ?? Infinity),
        scope,
      );
    }
    const size = Math.max(1, Math.abs(point));
    // Endless breaks can still be listed near the point.
    for (const reach of [Infinity, 100, 1, 1e-2, 1e-4, 1e-6]) {
      const end = point + side * reach * size;
      const near = breaks(Math.min(point, end), Math.max(point, end), scope);
      if (!near) continue;
      const others = near
        .map((p) => p.at)
        .filter((p) => !samePlace(p, point))
        .sort((a, b) => side * (a - b));
      const next = others[0] ?? end;
      return at(
        pointBetween(Math.min(point, next), Math.max(point, next)),
        scope,
      );
    }
    return "unknown";
  };

  const stretches: Pieces["stretches"] = (from, to, scope) => {
    const inside = breaks(from, to, scope)
      ?.map((p) => p.at)
      .filter((p) => !samePlace(p, from) && !samePlace(p, to));
    if (!inside) return undefined;
    const ends = [from, ...inside, to];
    return ends.slice(1).map((end, i) => ({
      from: ends[i]!,
      to: end,
      piece: at(pointBetween(ends[i]!, end), scope),
    }));
  };

  return { breaks, at, beside, stretches };
}
