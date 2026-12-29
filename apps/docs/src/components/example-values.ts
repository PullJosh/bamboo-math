// What an example shows of a value its code returned: structs as math, with
// strands writing them as strands and a read-only math input drawing them
// (MathView.tsx), and other values as text,
// records or tables. The reference generator works this out when it builds
// the Examples pages, and the editor (src/editor) as its code runs, so both
// show values the same way. The `Example` component (Example.tsx) draws it.

import type { Strand } from "@bamboo-math/strands";

import type { Display } from "./example-display.ts";

export { unwrittenIn } from "./example-display.ts";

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
  /** The node as a strand, or the kinds of the parts no writer writes. */
  strand(
    node: unknown,
    context: unknown,
  ): { strand: Strand } | { unwritten: string[] };
}

/**
 * Writes structs as strands the way the packages do: `writeStrand` with the
 * default grammar's writers.
 */
export async function strandsWriter(): Promise<Writer> {
  const strands = await import("@bamboo-math/strands");
  const structs = await import("@bamboo-math/structs");
  const grammar = strands.resolveGrammar([strands.defaultGrammar()]);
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
    strand(node, context) {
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
      return { strand: result };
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
  "summation",
  "product",
  "piecewise",
  "limit",
  "vector",
  "matrix",
  "tuple",
]);

/** How many values deep a value is shown, inside records and lists. */
const maxDepth = 3;

/** The most rows a table shows before the value is left to its JSON. */
const maxRows = 40;

/**
 * How a value is shown: a struct as math (or as `toDebugString` text where
 * strands can't write it), a list with structs in it item by item, a flat
 * object field by field, a list of objects or tuples as a table, an image of
 * a graph as itself, a short value as JavaScript writes it, and anything
 * bigger as its JSON.
 */
export function toDisplay(
  shown: unknown,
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
    const written = writer.strand(v, context);
    if ("strand" in written) return { kind: "math", strand: written.strand };
    return { kind: "text", text, unwritten: [...new Set(written.unwritten)] };
  };
  /**
   * A value inside another: a struct or short value as it is, and anything
   * else, such as a list of structs in a record, shown as a value of its own
   * a few levels deep. `undefined` where only its JSON can show it.
   */
  const cell = (v: unknown, depth: number): Display | undefined => {
    if (writer.isNode(v)) return node(v);
    if (isPrimitive(v)) return { kind: "value", text: oneLine(v) };
    const line = oneLine(v);
    // A short array or object of plain values, such as a path.
    if (line.length <= 48 && !containsNode(v, writer)) {
      return { kind: "value", text: line };
    }
    if (depth >= maxDepth) return undefined;
    const inner = shape(v, depth + 1);
    return inner.kind === "json" ? undefined : inner;
  };

  const shape = (value: unknown, depth: number): Display => {
    const within = (v: unknown) => cell(v, depth);
    if (writer.isNode(value)) return node(value);
    if (isPrimitive(value)) return { kind: "value", text: oneLine(value) };

    if (Array.isArray(value)) {
      if (value.length === 0) return { kind: "value", text: "[]" };
      if (value.some((item) => writer.isNode(item))) {
        const items = value.map(within);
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
              ? within((row as Record<string, unknown>)[column])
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
        const rows = (value as unknown[][]).map((row) => row.map(within));
        if (rows.every((row) => row.every((c) => c !== undefined))) {
          return { columns: [], kind: "table", rows: rows as Display[][] };
        }
      }
      // A list of anything else, item by item, such as a list of records.
      if (value.length <= maxRows) {
        const items = value.map(within);
        if (items.every((item) => item !== undefined)) {
          return { items: items as Display[], kind: "list" };
        }
      }
      return { kind: "json" };
    }

    if (isGraphImage(value)) {
      const { alt, height, svg, width } = value;
      return { alt, height, kind: "image", svg, width };
    }

    if (isPlainObject(value)) {
      const entries = Object.entries(value as object).filter(
        ([, v]) => v !== undefined,
      );
      if (entries.length <= 10) {
        const fields = entries.map(([name, v]) => ({
          name,
          value: within(v),
        }));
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
              ? within((v as Record<string, unknown>)[column])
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
  };

  return shape(shown, 0);
}

/**
 * Whether a value's JSON adds something to its display: whether the display
 * doesn't already show the whole value as text, or as the image it is.
 */
export function showsJson(value: unknown, display: Display | undefined) {
  return (
    typeof value === "object" &&
    value !== null &&
    display?.kind !== "value" &&
    display?.kind !== "image" &&
    !(
      display?.kind === "record" &&
      display.fields.every((field) => field.value.kind === "value")
    )
  );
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

/** Whether a value is an image of a graph, from graph's `graphImage`. */
function isGraphImage(
  value: unknown,
): value is { alt: string; height: number; svg: string; width: number } {
  if (!isPlainObject(value)) return false;
  const { alt, height, svg, width } = value as Record<string, unknown>;
  return (
    typeof svg === "string" &&
    svg.startsWith("<svg") &&
    typeof alt === "string" &&
    typeof width === "number" &&
    typeof height === "number"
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
  if (value instanceof Set) return `new Set(${oneLine([...value])})`;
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
  if (value instanceof Set) return [...value];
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
