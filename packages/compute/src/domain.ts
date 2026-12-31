import {
  freeSymbols,
  substitute,
  symbol,
  symbolKey,
  type Node,
} from "@bamboo-math/structs";
import { casesIn } from "./cases.js";
import { domainTest, holds, relationsOf } from "./holds.js";
import { inline } from "./inline.js";
import { caseBoundaries, pieceAt, variantsOf, withCases } from "./pieces.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import { linksOf, setWhere, type SetSolving } from "./solveSet.js";

/**
 * A `DomainResult` is what {@link domain} returns: either the `set` of numbers
 * where the expression has a value, or a `problem` that says why it couldn't be
 * found. Check `problem` first.
 *
 * The `kind` of the problem is one of these, or one of those listed at
 * {@link SolveProblem}:
 *
 * - `otherSymbols`: the answer depends on another letter, as for `1/(x − a)`.
 *   Give that letter a number in the scope.
 * - `endless`: the expression has gaps that go on forever, as `tan x` does, so
 *   they can't be listed.
 */
export type DomainResult =
  | {
      /**
       * Where the expression has a real value. It's all real numbers (`ℝ`), the
       * empty set, an interval, a finite set of separate points, or several of
       * these joined in increasing order.
       */
      readonly set: Node;
      readonly problem?: undefined;
    }
  | {
      readonly set?: undefined;
      /**
       * Why the domain couldn't be found. `otherSymbols` and `endless` are
       * described above. The others come from solving for the places where the
       * expression starts or stops having a value.
       */
      readonly problem: NonNullable<SetSolving["problem"]>;
    };

/**
 * Finds the domain of an expression: all the real numbers you can put in for
 * the variable and get a real value out. For example, `1/x` works for
 * everything except `0`, so its domain is `(−∞, 0) ∪ (0, ∞)`.
 *
 * The answer is about the expression as it's written, before any simplifying.
 * `x²/x` has no value at `0`, so its domain leaves out `0`, even though it
 * simplifies to `x`. An expression that always has a value gives `ℝ`, all real
 * numbers.
 *
 * If you'd rather have a list of conditions, such as `x ≠ 0`, use
 * {@link restrictions}. It's what this function solves to get its answer, and
 * it works in some cases where this can't.
 *
 * The domain can't always be found, and then the result has a `problem`.
 * `1/(x − a)` needs a number for `a`, and the gaps in `tan x` go on forever. It
 * can also fail because a gap can't be solved for, or because it can't work out
 * where the cases of a piecewise function change. A piecewise function has a
 * value wherever one of its cases applies and that case has a value.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means).
 * @param scope - The values of any other letters, and the definitions of any
 *   functions. With `{ a: 2 }`, `1/(x − a)` gives `(−∞, 2) ∪ (2, ∞)`.
 * @param variable - The name of the variable. Defaults to `"x"`.
 * @returns The domain as a `set`, or a `problem`. Check `problem` first.
 *
 * @example
 * ```ts
 * import { domain } from "@bamboo-math/compute";
 * import { divide, sqrt } from "@bamboo-math/structs";
 *
 * // √(3/x)
 * domain(sqrt(divide(3, "x"))).set; // → (0, ∞)
 * ```
 */
export function domain(
  node: Node,
  scope: Scope = {},
  variable = "x",
): DomainResult {
  const written = inline(node, scope, [variable]);
  const cases = written && casesIn(written, variable);
  if (cases) {
    return (
      domainOfCases(node, scope, variable) ?? {
        problem: { kind: "inside", node: cases },
      }
    );
  }
  const found = restrictions(node, scope, variable).map((r) =>
    withNumbers(r, scope, variable),
  );
  const others = found.some((r) =>
    freeSymbols(r).some((s) => symbolKey(s) !== variable),
  );
  if (others) return { problem: { kind: "otherSymbols" } };
  const v =
    found.flatMap(freeSymbols).find((s) => symbolKey(s) === variable) ??
    symbol(variable);
  const { set, problem } = setWhere(
    found.flatMap(relationsOf).flatMap(linksOf),
    v,
    (value) => found.every((r) => holds(r, { [variable]: value }) === true),
  );
  return problem ? { problem } : { set };
}

/** The domain of an expression with cases. Nothing if they can't be told apart. */
function domainOfCases(
  node: Node,
  scope: Scope,
  variable: string,
): DomainResult | undefined {
  const written = withCases(node, scope, variable);
  if (!written) return undefined;
  const ready = withNumbers(written, scope, variable);
  const cases = caseBoundaries(ready, variable);
  const variants = variantsOf(ready, variable);
  if (!cases || !variants) return undefined;
  const boundaries = [
    ...cases,
    ...variants.flatMap((v) => restrictions(v, {}, variable)).flatMap(linksOf),
  ];
  const others = boundaries.some((r) =>
    freeSymbols(r).some((s) => symbolKey(s) !== variable),
  );
  if (others) return { problem: { kind: "otherSymbols" } };
  const v =
    freeSymbols(ready).find((s) => symbolKey(s) === variable) ??
    symbol(variable);
  const { set, problem } = setWhere(boundaries, v, (value) => {
    const piece = pieceAt(ready, variable, value, {});
    if (piece === "none") return false;
    if (piece === "unknown") return undefined;
    return (
      restrictions(piece, {}, variable).every(
        (r) => holds(r, { [variable]: value }) === true,
      ) &&
      // A case can leave something like 1/0, without the variable in it.
      domainTest(substitute(piece, v, value), {}, [])()
    );
  });
  return problem ? { problem } : { set };
}

/** `relation` with the numbers `scope` gives its symbols put in. */
function withNumbers(relation: Node, scope: Scope, variable: string): Node {
  let out = relation;
  for (const s of freeSymbols(relation)) {
    const key = symbolKey(s);
    const value = scope[key];
    if (key !== variable && typeof value === "number") {
      out = substitute(out, s, value);
    }
  }
  return out;
}
