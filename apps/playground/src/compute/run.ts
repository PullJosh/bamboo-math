import * as compute from "@math-libraries/compute";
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
/** Every name example code has in scope. */
export const names = Object.keys(scope);
const values = Object.values(scope);

export type Outcome =
  { ok: true; value: unknown } | { ok: false; error: Error };

/**
 * The code as a function of every name in scope and `input`. Code with a
 * `return` statement is a function body. Otherwise it's a single
 * expression, which is its own result, or failing that statements, such as
 * a loop, which give nothing.
 */
function compiled(code: string): (...args: unknown[]) => unknown {
  if (!/\breturn\b/.test(code)) {
    try {
      // On its own line, so a closing line comment can't swallow it.
      return new Function(...names, "input", `return (${code}\n);`) as (
        ...args: unknown[]
      ) => unknown;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return new Function(...names, "input", code) as (
    ...args: unknown[]
  ) => unknown;
}

/**
 * Runs example code. A single expression is its own result; code with a
 * `return` statement is run as a function body, and other statements too.
 */
export function run(code: string, input?: Node): Outcome {
  try {
    return { ok: true, value: compiled(code)(...values, input) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
}
