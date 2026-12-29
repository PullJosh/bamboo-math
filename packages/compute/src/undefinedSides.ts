import { children, type Node } from "@bamboo-math/structs";
import { compileFloat } from "./float.js";
import { domainTest, relationsOf } from "./holds.js";
import { inline } from "./inline.js";
import { isConditionKnown } from "./problems.js";
import type { Scope } from "./scope.js";

type Test = (...values: number[]) => boolean;

/**
 * For a condition that can't be told at a point, compiles a test of whether
 * that's because a side has no real value there, as `1/x > 0` has none at
 * `0`. A piecewise function takes such a condition not to hold.
 *
 * The test is false where the value is only unknown: a symbol has none in
 * `scope`, a limit isn't worked out, or a number is too large for a float.
 * It's also false where the two can't be told apart.
 *
 * @param params - The names bound around the condition, outermost first. The
 *   test takes their values innermost first, and then those of `variables`.
 */
export function undefinedTest(
  condition: Node,
  scope: Scope,
  variables: readonly string[],
  params: readonly string[],
): Test {
  if (!isConditionKnown(condition, scope, variables, params)) {
    return () => false;
  }
  const names = [...params].reverse().concat(variables);
  const tests = relationsOf(condition)
    .flatMap((relation) => relation.operands)
    .map((side) => unknownTest(side, scope, names));
  return (...values) => !tests.some((test) => test(...values));
}

/** Kinds whose parts have variables of their own, so aren't looked into. */
const opaque = new Set<Node["kind"]>([
  "derivative",
  "integral",
  "limit",
  "summation",
  "product",
  "lambda",
  "functionDerivative",
]);

/** `node` and every part of it that has no variable of its own. */
function partsOf(node: Node): Node[] {
  if (opaque.has(node.kind)) return [node];
  return [node, ...children(node).flatMap(([child]) => partsOf(child))];
}

/**
 * Compiles a test of whether `side` is `NaN` without being undefined, as
 * `x² − x²` is where `x²` is too large for a float.
 */
function unknownTest(side: Node, scope: Scope, names: readonly string[]): Test {
  const value = compileFloat(side, scope, names);
  const written = inline(side, scope, names);
  if (!written) return () => true;
  const parts = partsOf(written).map((part) => {
    const partValue = compileFloat(part, scope, names);
    let inDomain: Test | undefined;
    return (...values: number[]) => {
      const found = partValue(...values);
      const isSuspect = Number.isNaN(found)
        ? opaque.has(part.kind)
        : !Number.isFinite(found);
      if (!isSuspect) return false;
      inDomain ??= domainTest(part, scope, names);
      return inDomain(...values);
    };
  });
  return (...values) =>
    Number.isNaN(value(...values)) && parts.some((part) => part(...values));
}
