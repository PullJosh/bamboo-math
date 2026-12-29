import type { Node } from "@bamboo-math/structs";

// Telling what a value is, to show it: a struct is drawn as math, a list of
// them as math in a row, and anything else as a value in one line.

const nodeKinds: ReadonlySet<string> = new Set([
  "rational",
  "approximate",
  "symbol",
  "constant",
  "apply",
  "relation",
  "system",
  "finiteSet",
  "interval",
  "setBuilder",
  "call",
  "lambda",
  "derivative",
  "functionDerivative",
  "limit",
  "summation",
  "product",
  "piecewise",
  "vector",
  "matrix",
  "tuple",
] satisfies Node["kind"][]);

/**
 * Whether a value is a struct, drawn as math. Other values have a `kind`
 * too, such as a `SolveProblem`, so the kind must be a node's.
 */
export const isNode = (value: unknown): value is Node =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  nodeKinds.has(String((value as { kind?: unknown }).kind));

/** Whether a value is a list with a struct in it, drawn with math. */
export const hasNode = (value: unknown): value is unknown[] =>
  Array.isArray(value) && value.some(isNode);

/**
 * A value in one line: numbers as JavaScript writes them (NaN and Infinity
 * included, which JSON can't hold), strings quoted, and anything else by
 * its kind, a list of its kinds, or JSON.
 */
export function shown(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((v) => (typeof v === "object" && v && "kind" in v ? String(v.kind) : shown(v))).join(", ")}]`;
  }
  return JSON.stringify(value);
}

/** What running some code gave: a value, or the error it threw. */
export type Shown =
  | {
      ok: true;
      value: unknown;
      /**
       * Whether the value is the input itself, by identity, where that
       * can't be seen from the value: a worker's results are copies.
       */
      same?: boolean;
      /**
       * What the value is, in words, where it can't be shown itself: a
       * worker can't send a function back.
       */
      described?: string;
    }
  | { ok: false; error: { name: string; message: string } };
