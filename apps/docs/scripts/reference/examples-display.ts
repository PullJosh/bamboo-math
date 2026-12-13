// What an example shows of a value its code returned: structs as math, with
// strands writing them and KaTeX drawing them, and other values as text,
// records or tables. The `Example` component (src/components/Example.tsx)
// draws what this works out.

import katex from "katex";

import type { Display } from "../../src/components/example-display.ts";

/** The packages' ways of showing a struct, gathered for the generator. */
export interface Writer {
  /** `toDebugString`, from structs. */
  debug(node: unknown, context: unknown): string;
  /**
   * Whether a value is a struct. Plenty of values have a `kind` (compute's
   * problems, an example's own rows), so it must also be a node's kind, and
   * a tree `validate` can walk. Structs has no such test of its own.
   */
  isNode(value: unknown): boolean;
  /** The node as LaTeX, or the kinds of the parts no writer writes. */
  latex(
    node: unknown,
    context: unknown,
  ): { latex: string } | { unwritten: string[] };
}

/**
 * Writes structs as LaTeX the way the packages do: `writeStrand` with the
 * default grammar's writers, then `serializeLatex` with the built-in bead
 * types and the names the input copies LaTeX with.
 */
export async function strandsWriter(): Promise<Writer> {
  const strands = await import("@math-libraries/strands");
  const structs = await import("@math-libraries/structs");
  const grammar = strands.resolveGrammar([strands.defaultGrammar()]);
  // Strands has no list of its bead types, so this one is written out here,
  // as the example apps' is.
  const beadTypes = [
    strands.char,
    strands.fraction,
    strands.subsup,
    strands.radical,
    strands.matrix,
    strands.sum,
    strands.integral,
    strands.limit,
    strands.piecewise,
    strands.system,
  ];
  type Node = Parameters<typeof structs.toDebugString>[0];
  type Context = Parameters<typeof structs.toDebugString>[1] & object;
  return {
    debug: (node, context) =>
      structs.toDebugString(
        node as Node,
        (context ?? undefined) as Context | undefined,
      ),
    isNode(value) {
      if (
        typeof value !== "object" ||
        value === null ||
        Array.isArray(value) ||
        !nodeKinds.has(String((value as { kind?: unknown }).kind))
      ) {
        return false;
      }
      try {
        structs.validate(value as Node);
        return true;
      } catch {
        return false;
      }
    },
    latex(node, context) {
      const ctx = (context ?? {}) as Context;
      let written: ReturnType<typeof strands.writeStrand>;
      try {
        written = strands.writeStrand(node as Node, grammar.writers, ctx);
      } catch {
        // A malformed tree, built on purpose to show `validate` catching it.
        return { unwritten: [] };
      }
      const { issues, result } = written;
      if (issues.length > 0) {
        return { unwritten: issues.map((issue) => issue.node.kind) };
      }
      return {
        latex: strands.serializeLatex(result, beadTypes, {
          names: {
            functions: structs.functionsOf(ctx).map(({ name }) => name),
            symbols: grammar.names.symbols,
          },
        }),
      };
    },
  };
}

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
  "integral",
  "limit",
  "vector",
  "matrix",
  "tuple",
]);

/** KaTeX's HTML for some LaTeX. Throws on LaTeX that KaTeX can't read. */
export function renderLatex(latex: string, display = false): string {
  return katex.renderToString(display ? latex : `\\displaystyle ${latex}`, {
    displayMode: display,
    // Examples write emoji and other symbols KaTeX has no metrics for.
    strict: "ignore",
    throwOnError: true,
  });
}

/** The most rows a table shows before the value is left to its JSON. */
const maxRows = 40;

/**
 * How a value is shown: a struct as math (or as `toDebugString` text where
 * strands can't write it), a list with structs in it item by item, a flat
 * object field by field, a list of objects or tuples as a table, a short
 * value as JavaScript writes it, and anything bigger as its JSON.
 */
export function toDisplay(
  value: unknown,
  writer: Writer,
  context: unknown,
): Display {
  const node = (v: unknown): Display => {
    let text: string;
    try {
      text = writer.debug(v, context);
    } catch {
      // A malformed tree, built on purpose to show `validate` catching it.
      return { kind: "json" };
    }
    const written = writer.latex(v, context);
    if ("latex" in written) {
      return { html: renderLatex(written.latex, false), kind: "math" };
    }
    return { kind: "text", text, unwritten: [...new Set(written.unwritten)] };
  };
  const cell = (v: unknown): Display | undefined => {
    if (writer.isNode(v)) return node(v);
    if (isPrimitive(v)) return { kind: "value", text: oneLine(v) };
    const line = oneLine(v);
    // A short array or object of plain values, such as a path.
    if (line.length <= 48 && !containsNode(v, writer)) {
      return { kind: "value", text: line };
    }
    return undefined;
  };

  if (writer.isNode(value)) return node(value);
  if (isPrimitive(value)) return { kind: "value", text: oneLine(value) };

  if (Array.isArray(value)) {
    if (value.length === 0) return { kind: "value", text: "[]" };
    if (value.some((item) => writer.isNode(item))) {
      const items = value.map(cell);
      if (items.every((item) => item !== undefined)) {
        return { items: items as Display[], kind: "list" };
      }
    }
    if (value.every(isPrimitive)) {
      const line = oneLine(value);
      return line.length <= 80
        ? { kind: "value", text: line }
        : { kind: "json" };
    }
    if (value.length <= maxRows && value.every(isPlainObject)) {
      const columns = [
        ...new Set(value.flatMap((row) => Object.keys(row as object))),
      ];
      const rows = value.map((row) =>
        columns.map((column) =>
          column in (row as object)
            ? cell((row as Record<string, unknown>)[column])
            : { kind: "value" as const, text: "" },
        ),
      );
      if (rows.every((row) => row.every((c) => c !== undefined))) {
        return { columns, kind: "table", rows: rows as Display[][] };
      }
    }
    if (
      value.length <= maxRows &&
      value.every((row) => Array.isArray(row) && row.length <= 6)
    ) {
      const rows = (value as unknown[][]).map((row) => row.map(cell));
      if (rows.every((row) => row.every((c) => c !== undefined))) {
        return { columns: [], kind: "table", rows: rows as Display[][] };
      }
    }
    return { kind: "json" };
  }

  if (isPlainObject(value)) {
    const entries = Object.entries(value as object).filter(
      ([, v]) => v !== undefined,
    );
    if (entries.length <= 10) {
      const fields = entries.map(([name, v]) => ({ name, value: cell(v) }));
      if (fields.every((field) => field.value !== undefined)) {
        return {
          fields: fields as { name: string; value: Display }[],
          kind: "record",
        };
      }
    }
    // An object of objects, such as a registry keyed by id: a row each.
    if (
      entries.length <= maxRows &&
      entries.every(([, v]) => isPlainObject(v) && !writer.isNode(v))
    ) {
      const columns = [
        ...new Set(entries.flatMap(([, v]) => Object.keys(v as object))),
      ];
      const rows = entries.map(([key, v]) => [
        { kind: "value" as const, text: key },
        ...columns.map((column) =>
          column in (v as object)
            ? cell((v as Record<string, unknown>)[column])
            : { kind: "value" as const, text: "" },
        ),
      ]);
      if (rows.every((row) => row.every((c) => c !== undefined))) {
        return {
          columns: ["", ...columns],
          kind: "table",
          rows: rows as Display[][],
        };
      }
    }
  }
  return { kind: "json" };
}

/** Every kind strands couldn't write, anywhere in a display. */
export function unwrittenIn(display: Display | undefined): string[] {
  if (!display) return [];
  switch (display.kind) {
    case "text":
      return display.unwritten;
    case "list":
      return display.items.flatMap(unwrittenIn);
    case "record":
      return display.fields.flatMap((field) => unwrittenIn(field.value));
    case "table":
      return display.rows.flat().flatMap(unwrittenIn);
    default:
      return [];
  }
}

function isPrimitive(value: unknown): boolean {
  return (
    value === null ||
    (typeof value !== "object" && typeof value !== "function") ||
    typeof value === "function"
  );
}

function isPlainObject(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function containsNode(value: unknown, writer: Writer): boolean {
  if (writer.isNode(value)) return true;
  if (typeof value !== "object" || value === null) return false;
  return Object.values(value).some((v) => containsNode(v, writer));
}

/** A value in one line, as a JavaScript literal. */
export function oneLine(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "function") {
    return `[Function ${value.name || "anonymous"}]`;
  }
  if (Array.isArray(value)) return `[${value.map(oneLine).join(", ")}]`;
  const entries = Object.entries(value as object).filter(
    ([, v]) => v !== undefined,
  );
  if (entries.length === 0) return "{}";
  const key = (k: string) =>
    /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
  return `{ ${entries.map(([k, v]) => `${key(k)}: ${oneLine(v)}`).join(", ")} }`;
}

function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "function") {
    return `[Function ${value.name || "anonymous"}]`;
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    return String(value);
  }
  return value;
}

/** JSON with short arrays and objects kept on one line, so trees stay compact. */
export function formatJson(input: unknown, width = 72): string {
  const plain = (v: unknown) => JSON.stringify(v) ?? "undefined";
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
  return format(JSON.parse(JSON.stringify(input, jsonReplacer) ?? "null"), "");
}
