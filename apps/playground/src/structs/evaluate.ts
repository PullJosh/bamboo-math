import * as structs from "@math-libraries/structs";

// Examples are written as source strings and run here with every structs
// export in scope, so the code a card shows is exactly the code that ran.

export type Outcome =
  { ok: true; value: unknown } | { ok: false; error: Error };

const names = Object.keys(structs);
const values = Object.values(structs);

/**
 * Runs example code. A single expression is its own result; code with a
 * `return` statement is run as a function body.
 */
export function run(code: string): Outcome {
  const body = /\breturn\b/.test(code) ? code : `return (${code});`;
  try {
    const fn = new Function(...names, body) as (...args: unknown[]) => unknown;
    return { ok: true, value: fn(...values) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
}

/** Runs code that must succeed, for values a card can't show without. */
export function value<T>(code: string): T {
  const outcome = run(code);
  if (!outcome.ok) throw outcome.error;
  return outcome.value as T;
}

/**
 * JSON with short arrays and objects kept on one line, so trees stay compact.
 * Bigints, which JSON can't hold, are written as `123n` strings.
 */
export function formatJson(input: unknown, width = 72): string {
  const replacer = (_key: string, v: unknown) =>
    typeof v === "bigint" ? `${v}n` : v;
  const plain = (v: unknown) => JSON.stringify(v, replacer) ?? "undefined";
  const format = (v: unknown, indent: string): string => {
    const inline = plain(v);
    if (
      v === null ||
      typeof v !== "object" ||
      indent.length + inline.length <= width
    ) {
      return inline;
    }
    const inner = indent + "  ";
    const parts = Array.isArray(v)
      ? v.map((item) => inner + format(item, inner))
      : Object.entries(v)
          .filter(([, item]) => item !== undefined)
          .map(
            ([key, item]) =>
              `${inner}${JSON.stringify(key)}: ${format(item, inner)}`,
          );
    const [open, close] = Array.isArray(v) ? ["[", "]"] : ["{", "}"];
    return `${open}\n${parts.join(",\n")}\n${indent}${close}`;
  };
  return format(JSON.parse(JSON.stringify(input, replacer)), "");
}
