import {
  and,
  divide,
  eq,
  equals,
  integer,
  ne,
  substitute,
  subtract,
  symbolKey,
  type Condition,
  type Node,
  type Piecewise,
  type Relation,
  type SymbolNode,
} from "@bamboo-math/structs";
import { cancel } from "./cancel.js";
import { evaluateExact } from "./exact.js";
import { evaluateFloat } from "./float.js";
import { holds, relationsOf } from "./holds.js";
import { tidied } from "./likeTerms.js";
import { findLimit } from "./limit.js";
import {
  boundariesOfRelation,
  caseAt,
  hasVariable,
  pieceAt,
  pointBetween,
  takenApart,
  variantsOf,
  type Pieces,
} from "./pieces.js";
import type { SetElement } from "./solveSet.js";

// The derivative of a piecewise function. Inside a case it's the derivative
// of the case's value. At a point where the cases change, it's whatever the
// slope approaches from both sides, if they agree, which neither case's own
// derivative can say: |x| has none at 0, though x ≥ 0 has the value x there.

/**
 * The derivative of `node` in `variable`, whose conditions contain it.
 *
 * @param d - Differentiates one of the cases' values.
 */
export function deriveCases(
  node: Piecewise,
  variable: SymbolNode,
  d: (value: Node) => Node,
): Node {
  const name = symbolKey(variable);
  const derived: Piecewise = {
    ...node,
    cases: node.cases.map(({ value, condition }) => ({
      value: d(value),
      condition,
    })),
    ...(node.otherwise && { otherwise: d(node.otherwise) }),
  };
  return (
    checkedAtEdges(node, derived, variable, name) ??
    withoutEdges(derived, variable, name)
  );
}

/** A case of a piecewise function. */
type Case = Piecewise["cases"][number];

/**
 * `derived` put right at each place where the cases of `node` change. Nothing
 * when those places can't be listed.
 */
function checkedAtEdges(
  node: Piecewise,
  derived: Piecewise,
  variable: SymbolNode,
  name: string,
): Piecewise | undefined {
  // The same conditions, to find where the outer cases alone change.
  const outer = takenApart(
    {
      ...node,
      cases: node.cases.map(({ condition }, i) => ({
        value: integer(i),
        condition,
      })),
      ...(node.otherwise && { otherwise: integer(node.cases.length) }),
    },
    name,
  );
  const whole = takenApart(node, name);
  const breaks = outer?.breaks(-Infinity, Infinity, {});
  if (!whole || !breaks) return undefined;

  // Only the cases that hold on a stretch have a derivative of their own.
  const used = new Set<number>();
  const ends = [-Infinity, ...breaks.map((p) => p.at), Infinity];
  for (const [i, end] of ends.slice(1).entries()) {
    const index = caseAt(node, { [name]: pointBetween(ends[i]!, end) });
    if (index === undefined) return undefined;
    used.add(index);
  }
  const removed: SetElement[] = [];
  const added: Case[] = [];
  for (const at of breaks) {
    if (!whole.breaks(at.at, at.at, {})) return undefined;
    const slope = slopeAt(whole, at, variable);
    if (slope === "same") continue;
    if (slope) {
      const own = pieceAt(derived, name, at.exact, {});
      const given =
        typeof own !== "string" && substitute(own, variable, at.exact);
      const index = caseAt(node, { [name]: at.exact });
      const isKept = index !== undefined && used.has(index);
      if (isKept && given && isSame(given, slope)) continue;
      added.push({ value: slope, condition: eq(variable, at.exact) });
    }
    removed.push(at);
  }

  const cases = derived.cases
    .filter((_, i) => used.has(i))
    .map(({ value, condition }) => ({
      value,
      condition: without(condition, removed, breaks, variable),
    }));
  const isOtherwiseUsed = used.has(node.cases.length);
  const left = removed.filter(
    (p) => !added.some((c) => equals(c.condition, eq(variable, p.exact))),
  );
  // What's left over is a case of its own once points are taken out of it.
  if (derived.otherwise && isOtherwiseUsed && left.length) {
    // Written before the rest, its condition would hold where theirs do.
    const others = left.map((p) => ne(variable, p.exact));
    return {
      ...rest(derived),
      cases: [
        ...cases,
        ...added,
        { value: derived.otherwise, condition: joined(others) },
      ],
    };
  }
  return {
    ...rest(derived),
    cases: [...cases, ...added],
    ...(derived.otherwise &&
      isOtherwiseUsed && { otherwise: derived.otherwise }),
  };
}

/** `node` without its `otherwise`. */
function rest(node: Piecewise): Piecewise {
  const { otherwise: _, ...others } = node;
  return others;
}

/**
 * The derivative at a point where cases change, from the slopes to points
 * beside it. `same` when the same expression goes on through the point, and
 * nothing when there's no derivative there, or it can't be told.
 */
function slopeAt(
  whole: Pieces,
  { at, exact }: SetElement,
  variable: SymbolNode,
): Node | "same" | undefined {
  const here = whole.at(exact, {});
  const [left, right] = [whole.beside(at, -1, {}), whole.beside(at, 1, {})];
  if (
    typeof here === "string" ||
    typeof left === "string" ||
    typeof right === "string"
  ) {
    return undefined;
  }
  if (equals(here, left) && equals(here, right)) return "same";
  const value = substitute(here, variable, exact);
  const slopeFrom = (piece: Node, side: "left" | "right") => {
    const slope = cancel(
      divide(tidied(subtract(piece, value)), tidied(subtract(variable, exact))),
    );
    const found = findLimit(slope, variable, exact, { side }).value;
    if (!found || found.kind === "approximate") return undefined;
    const isInfinite = Math.abs(evaluateFloat(found)) === Infinity;
    return isInfinite ? undefined : found;
  };
  const [below, above] = [slopeFrom(left, "left"), slopeFrom(right, "right")];
  return below && above && isSame(below, above) ? below : undefined;
}

/** Whether two values are known to be the same. */
function isSame(a: Node, b: Node): boolean {
  if (equals(a, b)) return true;
  const difference = evaluateExact(subtract(a, b));
  return difference !== undefined && equals(difference, integer(0));
}

const joined = (conditions: readonly Condition[]): Condition =>
  conditions.length === 1 ? conditions[0]! : and(...conditions);

/**
 * `condition` with the points `removed` taken out: `x ≥ 0` without `0` is
 * `x > 0`, and `x ≠ 2` is joined to one that can't be changed that way.
 * It's only as before at the rest of `breaks`.
 */
function without(
  condition: Condition,
  removed: readonly SetElement[],
  breaks: readonly SetElement[],
  variable: SymbolNode,
): Condition {
  const name = symbolKey(variable);
  const holdsAt = (c: Condition, p: SetElement) =>
    holds(c, { [name]: p.exact }) === true;
  const taken = removed.filter((p) => holdsAt(condition, p));
  if (!taken.length) return condition;
  const strict = tightened(condition, (link) =>
    taken.some((p) => holdsAt(link, p)),
  );
  const isRight = breaks.every(
    (p) => holdsAt(strict, p) === (holdsAt(condition, p) && !taken.includes(p)),
  );
  if (isRight) return strict;
  return joined([condition, ...taken.map((p) => ne(variable, p.exact))]);
}

/**
 * A relation or system with `≤` and `≥` made strict in each link that `test`
 * picks, given it as an equation. Any other condition is as it was, since
 * the same change under a `not` would add points.
 */
function tightened(
  condition: Condition,
  test: (link: Relation) => boolean,
): Condition {
  const strict = (r: Relation): Relation => ({
    ...r,
    operators: r.operators.map((operator, i) => {
      if (operator !== "le" && operator !== "ge") return operator;
      if (!test(eq(r.operands[i]!, r.operands[i + 1]!))) return operator;
      return operator === "le" ? "lt" : "gt";
    }),
  });
  if (condition.kind === "relation") return strict(condition);
  if (condition.kind === "system") {
    return { ...condition, relations: condition.relations.map(strict) };
  }
  return condition;
}

/**
 * `derived` with no value anywhere its cases may change, for when those
 * places can't be listed, as for `x < a`.
 */
function withoutEdges(
  derived: Piecewise,
  variable: SymbolNode,
  name: string,
): Piecewise {
  const edges: Relation[] = [];
  const cases: Case[] = [];
  /** What must be added for `condition` to hold at none of the edges. */
  const excluded = (condition?: Condition) =>
    edges
      .filter((edge) => !condition || !leavesOut(condition, edge))
      .map(({ operands: [a, b] }) => ne(a!, b!));
  for (const { value, condition } of derived.cases) {
    for (const relation of relationsOf(condition)) {
      const variants = variantsOf(relation, name);
      if (!variants) {
        throw new TypeError(
          "Can't differentiate a piecewise with so many cases.",
        );
      }
      for (const edge of variants.flatMap((r) =>
        boundariesOfRelation(r as Relation, name),
      )) {
        const isNew = !edges.some((e) => equals(e, edge));
        if (isNew && hasVariable(edge, name)) edges.push(edge);
      }
    }
    // An equation holds only at edges.
    if (
      condition.kind === "relation" &&
      condition.operators.includes("eq") &&
      hasVariable(condition, name)
    ) {
      continue;
    }
    const strict = tightened(condition, (link) => hasVariable(link, name));
    const others = excluded(strict);
    cases.push({
      value,
      condition: others.length ? joined([strict, ...others]) : strict,
    });
  }
  if (!derived.otherwise) return { ...derived, cases };
  const last = { value: derived.otherwise, condition: joined(excluded()) };
  return { ...rest(derived), cases: [...cases, last] };
}

/** Whether `condition` has a link that fails wherever `edge` holds. */
function leavesOut(condition: Condition, edge: Relation): boolean {
  const relations =
    condition.kind === "relation"
      ? [condition]
      : condition.kind === "system"
        ? condition.relations
        : [];
  return relations.some((r) =>
    r.operators.some((operator, i) => {
      if (!["lt", "gt", "ne"].includes(operator)) return false;
      const [a, b] = [r.operands[i]!, r.operands[i + 1]!];
      return equals(edge, eq(a, b)) || equals(edge, eq(b, a));
    }),
  );
}
