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
 * What {@link domain} returns: either the `set`
 * where the expression has a value, or the `problem` that kept it from being
 * found. Check `problem` first.
 */
export type DomainResult =
  | {
      /**
       * Where the expression has a real value:
       * `ℝ`, `∅`, an interval, a finite set of lone points, or a union of
       * these in increasing order.
       */
      readonly set: Node;
      readonly problem?: undefined;
    }
  | {
      readonly set?: undefined;
      /**
       * Why the domain couldn't be found:
       * `otherSymbols` when a restriction depends on a symbol without a
       * number, `endless` when a restriction's boundaries go on forever, or
       * the problem solving one of them.
       */
      readonly problem: NonNullable<SetSolving["problem"]>;
    };

/**
 * Finds the real numbers at which an expression in
 * `variable` has a real value, as one set: `√(3/x)` gives `(0, ∞)`, and
 * `1/x` gives `(−∞, 0) ∪ (0, ∞)`. An expression with no
 * {@link restrictions} gives `ℝ`.
 *
 * It's where every one of the expression's {@link restrictions} holds, so
 * like them it's read from the expression as written: `x²/x` leaves out
 * `0`. The restrictions' boundaries are solved with {@link solveSet}, and
 * the result is in the form `solveSet` gives an inequality: intervals and
 * lone points, in increasing order. Definitions and functions given in
 * `scope` are followed, and symbols it gives numbers are put in, so
 * `1/(x − a)` with `a = 2` gives `(−∞, 2) ∪ (2, ∞)`.
 *
 * A piecewise function has a value where a case holds whose own value does.
 *
 * It can't always be found, and then `problem` says why, as for
 * {@link solveSet}: `otherSymbols` when a restriction depends on a symbol
 * without a number, as `x − a ≠ 0` does without one for `a`; `endless` when
 * a restriction's boundaries go on forever, as `tan x`'s do; `inside` for a
 * piecewise function whose cases can't be told apart; or the problem solving
 * a boundary.
 *
 * @param variable - The name of the variable. Defaults to `"x"`.
 *
 * @example
 * ```ts
 * import { domain } from "@bamboo-math/compute";
 * import { divide, sqrt } from "@bamboo-math/structs";
 *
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
