import { rational, type Relation } from "@bamboo-math/structs";
import { besideLevel, differenceField, isLevel, type Field } from "./bounds.js";
import { compileFloatOf } from "./float.js";
import { holds } from "./holds.js";
import type { Links } from "./links.js";
import type { Scope } from "./scope.js";

// An equation that holds not only on a curve or surface, but all over some area
// or space, as |x| = x does where x ≥ 0. It fills that, as an inequality does.

/** Links sorted for a grid, from {@link compileLevels}. */
export interface Leveled {
  /**
   * The links, with those that are equal all over some area or space among the
   * inequalities, for what they fill or leave out.
   */
  readonly links: Links;
  /**
   * Those that are, each with what else of it there is: how much greater its
   * left is than its right, with no value where they're equal all around.
   */
  readonly level: readonly { link: Relation; rest: Field }[];
}

/**
 * Prepares to tell which equations and `≠` of `links` have sides that are equal
 * all over some area or space, and returns a function that tells it on a grid,
 * or gives nothing if none have.
 */
export function compileLevels(
  links: Links,
  scope: Scope,
  variables: readonly string[],
): (grid: readonly (readonly number[])[]) => Leveled | undefined {
  const all = [...links.equations, ...links.exclusions].map((link) => {
    const difference = differenceField(link, (node) =>
      compileFloatOf(node, scope, variables),
    );
    const equation: Relation = { ...link, operators: ["eq"] };
    const rest: Field = (at) =>
      besideLevel(difference, at) ? NaN : difference(at);
    return { link, equation, difference, rest };
  });
  return (grid) => {
    const level = all.filter(({ equation, difference }) =>
      hasLevel(equation, scope, variables, difference, grid),
    );
    if (level.length === 0) return undefined;
    const isOther = (link: Relation) =>
      level.every((each) => each.link !== link);
    return {
      links: {
        equations: links.equations.filter(isOther),
        exclusions: links.exclusions.filter(isOther),
        inequalities: [...level.map(({ link }) => link), ...links.inequalities],
      },
      level,
    };
  };
}

/**
 * Whether the sides of `equation` are equal all around some place on the grid
 * at `lines`. `difference` is that of its sides.
 */
function hasLevel(
  equation: Relation,
  scope: Scope,
  variables: readonly string[],
  difference: Field,
  lines: readonly (readonly number[])[],
): boolean {
  // Places some way into cells, for no more of them than it takes to find one.
  const every = lines.map((line) => Math.max(Math.floor(line.length / 24), 1));
  const starts = lines.map((line, axis) =>
    line.flatMap((t, i) => {
      const next = line[i + 1];
      return i % every[axis]! === 0 && next !== undefined
        ? [t + 0.391 * (next - t)]
        : [];
    }),
  );
  const at = lines.map(() => 0);
  const look = (axis: number): boolean =>
    axis === lines.length
      ? isLevel(difference, at) && isExact()
      : starts[axis]!.some((t) => {
          at[axis] = t;
          return look(axis + 1);
        });
  /** Whether it's really so, and not only too near for a float to tell. */
  const isExact = () => {
    const place = Object.fromEntries(
      variables.map((name, axis) => {
        const digits = 10 ** (3 - Math.floor(Math.log10(Math.abs(at[axis]!))));
        const isWhole = digits >= 1 && Number.isSafeInteger(digits);
        const [n, d] = isWhole
          ? [Math.round(at[axis]! * digits), digits]
          : [Math.round(at[axis]!), 1];
        return [name, rational(n, d)];
      }),
    );
    return holds(equation, { ...scope, ...place }) === true;
  };
  return look(0);
}
