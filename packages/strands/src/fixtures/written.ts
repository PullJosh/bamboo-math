import {
  identical,
  toDebugString,
  validate,
  type Node,
} from "@bamboo-math/structs";
import { expect } from "vitest";
import { defaultGrammar } from "../default-grammar.js";
import { resolveGrammar } from "../grammar.js";
import { parseStructs } from "../parse-structs.js";
import type { Strand } from "../strand.js";
import { writeStrand } from "../write-strand.js";

// Helpers for this package's writer tests: not exported from the fixtures.

const grammar = resolveGrammar([defaultGrammar()]);

/**
 * A strand as text: `[n/d]` for a fraction, `^{…}` and `_{…}` for scripts,
 * `lim_{…}` for a limit, `∑_{…}^{…}` for a sum, `∏_{…}^{…}` for a product,
 * `{…;…}` for a system's lines, `{… if …;… otherwise}` for cases, and
 * `[…,…;…,…]` for a matrix's cells.
 */
export function text(strand: Strand): string {
  return strand
    .map((b) => {
      const slot = (name: string) => {
        const contents = b.slots[name];
        return Array.isArray(contents) ? text(contents as Strand) : "";
      };
      switch (b.type) {
        case "char":
          return (b.properties as { value: string }).value;
        case "fraction":
          return `[${slot("numerator")}/${slot("denominator")}]`;
        case "subsup":
          return b.slots.sup ? `^{${slot("sup")}}` : `_{${slot("sub")}}`;
        case "radical":
          return b.slots.index
            ? `root{${slot("index")}}{${slot("radicand")}}`
            : `√{${slot("radicand")}}`;
        case "integral":
          return b.slots.lower
            ? `∫_{${slot("lower")}}^{${slot("upper")}}`
            : "∫";
        case "sum":
          return `∑_{${slot("lower")}}^{${slot("upper")}}`;
        case "product":
          return `∏_{${slot("lower")}}^{${slot("upper")}}`;
        case "limit":
          return `lim_{${slot("lower")}}`;
        case "system": {
          const lines = b.slots.equations as { equation: Strand }[];
          return `{${lines.map(({ equation }) => text(equation)).join(";")}}`;
        }
        case "piecewise": {
          const { separator } = b.properties as { separator: string };
          const lines = (
            b.slots.cases as { value: Strand; condition: Strand }[]
          ).map(
            ({ value, condition }) =>
              `${text(value)} ${separator} ${text(condition)}`,
          );
          if (b.slots.otherwise) lines.push(`${slot("otherwise")} otherwise`);
          return `{${lines.join(";")}}`;
        }
        case "matrix": {
          const rows = b.slots.cells as { entry: Strand }[][];
          const cells = rows.map((row) =>
            row.map(({ entry }) => text(entry)).join(","),
          );
          return `[${cells.join(";")}]`;
        }
        default:
          return `<${b.type}>`;
      }
    })
    .join("");
}

/** `node` written with the default grammar's writers. */
export const write = (node: Node) => writeStrand(node, grammar.writers, {});

/** `strand` parsed with the default grammar's parselets. */
export const parse = (strand: Strand) =>
  parseStructs(strand, grammar.parselets, {}).result!;

/** `node` written with the default grammar, as text, expecting no issues. */
export function written(node: Node): string {
  const { result, issues } = write(node);
  expect(issues).toEqual([]);
  return text(result);
}

/**
 * Checks that `typed` parses, writes and parses back to an identical
 * struct: the same value, written the same way.
 */
export function expectReadsBackExactly(typed: Strand): void {
  const node = parse(typed);
  const back = parse(write(node).result);
  expect(validate(node)).toEqual([]);
  expect(validate(back)).toEqual([]);
  expect(identical(back, node), toDebugString(back)).toBe(true);
}
