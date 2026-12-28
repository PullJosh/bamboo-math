import {
  isCondition,
  type Node,
  type Relation,
  type RelationOperator,
} from "@bamboo-math/structs";

// A condition as functions that change sign where it starts to fail, for
// sampling where it holds without solving anything.

/** A function of a place, given as its coordinates. */
export type Field = (at: readonly number[]) => number;

/** A function over 0 where a condition holds, and under 0 or `NaN` elsewhere. */
export interface Bound {
  readonly field: Field;
  readonly included: boolean;
}

const nowhere: Bound = { field: () => NaN, included: false };

/** How far a pair of values is from failing each relation. */
const margins: Record<RelationOperator, (a: number, b: number) => number> = {
  lt: (a, b) => b - a,
  le: (a, b) => b - a,
  gt: (a, b) => a - b,
  ge: (a, b) => a - b,
  ne: (a, b) => Math.abs(a - b),
  // True only on a surface, so never throughout any solid.
  eq: (a, b) => -Math.abs(a - b),
};

/** The bounds that all have to hold for `node` to. */
export function boundsOf(node: Node, compile: (node: Node) => Field): Bound[] {
  if (node.kind === "relation") {
    const sides = node.operands.map(compile);
    return node.operators.map((operator, i) => {
      const [a, b] = [sides[i]!, sides[i + 1]!];
      const margin = margins[operator];
      return {
        field: (at) => margin(a(at), b(at)),
        included: operator === "le" || operator === "ge" || operator === "eq",
      };
    });
  }
  if (node.kind === "system") {
    return node.relations.flatMap((r) => boundsOf(r, compile));
  }
  if (!isCondition(node) || node.kind !== "apply") return [nowhere];
  const parts = node.args.map((arg) => boundsOf(arg, compile));
  switch (node.operator) {
    case "and":
      return parts.flat();
    case "or": {
      const each = parts.map(together);
      return [
        {
          // A part with no value there doesn't matter if another holds.
          field: (at) => {
            let most = NaN;
            for (const { field } of each) {
              const value = field(at);
              if (!(value <= most) && !Number.isNaN(value)) most = value;
            }
            return most;
          },
          included: each.every(({ included }) => included),
        },
      ];
    }
    case "not": {
      const { field, included } = together(parts[0]!);
      return [{ field: (at) => -field(at), included: !included }];
    }
    default:
      return [nowhere];
  }
}

/** One bound that holds where all of `bounds` do. */
function together(bounds: readonly Bound[]): Bound {
  if (bounds.length === 1) return bounds[0]!;
  return {
    field: (at) => Math.min(...bounds.map(({ field }) => field(at))),
    included: bounds.every(({ included }) => included),
  };
}

/** Whether `node` is one equation. */
export const isEquation = (node: Node): node is Relation =>
  node.kind === "relation" && node.operators.join() === "eq";

/** How much greater the left of an equation is than the right. */
export function differenceField(
  { operands }: Relation,
  compile: (node: Node) => Field,
): Field {
  const [left, right] = [compile(operands[0]!), compile(operands[1]!)];
  return (at) => {
    const [a, b] = [left(at), right(at)];
    if (!Number.isFinite(a - b)) return a - b;
    // Sides as near as rounding leaves equal ones are equal.
    const least = 1e-15 * Math.max(Math.abs(a), Math.abs(b));
    return Math.abs(a - b) <= least ? 0 : a - b;
  };
}
