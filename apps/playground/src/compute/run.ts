import * as compute from "@math-libraries/compute";
import type { Computation, Rule } from "@math-libraries/compute";
import * as structs from "@math-libraries/structs";
import type { Node } from "@math-libraries/structs";

// Example code is run here with every structs and compute export in scope,
// plus `input` for the card's input node, so the code a card shows is exactly
// the code that ran.

const scope: Record<string, unknown> = { ...structs };
for (const [name, value] of Object.entries(compute)) {
  if (name in scope) throw new Error(`structs and compute both export ${name}`);
  scope[name] = value;
}
const names = Object.keys(scope);
const values = Object.values(scope);

export type Outcome =
  { ok: true; value: unknown } | { ok: false; error: Error };

/**
 * Runs example code. A single expression is its own result; code with a
 * `return` statement is run as a function body.
 */
export function run(code: string, input?: Node): Outcome {
  const body = /\breturn\b/.test(code) ? code : `return (${code});`;
  try {
    const fn = new Function(...names, "input", body) as (
      ...args: unknown[]
    ) => unknown;
    return { ok: true, value: fn(...values, input) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
}

/** What a computation card's code returns: a computation, or one with the custom rules its steps use. */
export type Ran =
  | Computation
  | { readonly computation: Computation; readonly rules: readonly Rule[] };

/** A card's computation and any custom rules needed to describe it. */
export function computationOf(ran: Ran): {
  computation: Computation;
  rules: readonly Rule[];
} {
  return "computation" in ran ? ran : { computation: ran, rules: [] };
}
