import {
  eq,
  freeSymbols,
  symbolKey,
  type Node,
  type Relation,
  type RelationOperator,
} from "@bamboo-math/structs";
import { compileHolds } from "./holds.js";
import type { Scope } from "./scope.js";

// A condition as its separate relations, for finding the parts of its graph
// with no area or volume: what an equation in it cuts everything down to, what
// `≠` leaves out, and where `≤` only comes to be equal.

/** The relations between two sides that all have to hold for a condition to. */
export interface Links {
  readonly equations: readonly Relation[];
  /** Those with `≠`. */
  readonly exclusions: readonly Relation[];
  readonly inequalities: readonly Relation[];
}

/**
 * The links of `condition`, or nothing if it isn't only relations that all have
 * to hold. Those with none of `variables` in them are left out if they hold,
 * and give "never" if they don't.
 */
export function splitLinks(
  condition: Node,
  scope: Scope,
  variables: readonly string[],
): Links | "never" | undefined {
  const all = separate(condition);
  if (!all) return undefined;
  const varies = all.filter((link) => dependsOn(link, scope, variables));
  const constant = all.filter((link) => !varies.includes(link));
  if (constant.some((link) => compileHolds(link, scope, [])() !== true)) {
    return "never";
  }
  const having = (...operators: RelationOperator[]) =>
    varies.filter((link) => operators.includes(link.operators[0]!));
  return {
    equations: having("eq"),
    exclusions: having("ne"),
    inequalities: having("lt", "le", "gt", "ge"),
  };
}

/** Whether `node` has any of `variables` in it, itself or by the scope. */
function dependsOn(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): boolean {
  const seen = new Set<string>();
  const looks = (part: Node): boolean =>
    freeSymbols(part)
      .map(symbolKey)
      .some((name) => {
        if (variables.includes(name)) return true;
        if (seen.has(name)) return false;
        seen.add(name);
        const value = scope[name];
        return typeof value === "object" && looks(value);
      });
  return looks(node);
}

/** Each link of a condition's relations on its own, if all have to hold. */
function separate(node: Node): Relation[] | undefined {
  if (node.kind === "relation") {
    return node.operators.map((operator, i): Relation => ({
      ...eq(node.operands[i]!, node.operands[i + 1]!),
      operators: [operator],
    }));
  }
  const parts =
    node.kind === "system"
      ? node.relations
      : node.kind === "apply" && node.operator === "and"
        ? node.args
        : [];
  const found = parts.map(separate);
  return found.length > 0 && found.every((part) => part !== undefined)
    ? found.flat()
    : undefined;
}
