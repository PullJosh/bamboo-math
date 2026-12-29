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

/** Two ways from a place, neither along the other, for each side of a line. */
const nudges = [
  [3.1e-7, 4.3e-7, 5.9e-7],
  [-4.7e-7, 2.9e-7, 3.7e-7],
];

const beside = (at: readonly number[], by: readonly number[], way: number) =>
  at.map((t, axis) => t + way * by[axis]! * Math.max(1, Math.abs(t)));

/** Whether `field` is 0 at a place and beside it too, not only on a line. */
export const isLevel = (field: Field, at: readonly number[]): boolean =>
  field(at) === 0 && nudges.every((by) => field(beside(at, by, 1)) === 0);

/** Whether `field` is 0 at a place, and on some side of it too. */
export const besideLevel = (field: Field, at: readonly number[]): boolean =>
  field(at) === 0 &&
  nudges.some((by) => [1, -1].some((way) => field(beside(at, by, way)) === 0));

/** 0 for sides as near as rounding leaves equal ones, or else `difference`. */
function settled(difference: number, a: number, b: number): number {
  if (!Number.isFinite(difference)) return difference;
  const least = 1e-15 * Math.max(Math.abs(a), Math.abs(b));
  return Math.abs(difference) <= least ? 0 : difference;
}

/** The bounds that all have to hold for `node` to. */
export function boundsOf(node: Node, compile: (node: Node) => Field): Bound[] {
  if (node.kind === "relation") {
    const sides = node.operands.map(compile);
    return node.operators.map((operator, i) => {
      const [a, b] = [sides[i]!, sides[i + 1]!];
      const margin = margins[operator];
      const field: Field = (at) => {
        const [left, right] = [a(at), b(at)];
        return settled(margin(left, right), left, right);
      };
      const included = !["lt", "gt", "ne"].includes(operator);
      return {
        // Sides that are equal all around are no boundary: `≤` holds there.
        field: included
          ? (at) => {
              const value = field(at);
              return value === 0 && isLevel(field, at) ? 1 : value;
            }
          : field,
        included,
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
    return settled(a - b, a, b);
  };
}
