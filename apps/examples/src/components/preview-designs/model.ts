// Strands and structs as one kind of tree, so a design can draw either. A
// node has a short label (`x`, `+`, `fraction`), what kind of thing it is,
// any other details, and groups of children: a bead's slots, or a struct's
// fields that hold nodes.
import type { Bead, Strand } from "@math-libraries/strands";
import type { Node } from "@math-libraries/structs";
import type { Inspected } from "../shared/inspect.svelte";

export interface TreeNode {
  readonly tone: "bead" | "struct" | "item";
  /** The bead type or struct kind. */
  readonly type: string;
  /** What the node reads as: a char's character, an operator's sign. */
  readonly label: string;
  /** Whether the label is the node's own text, as a char or a symbol is. */
  readonly literal: boolean;
  readonly details: readonly (readonly [string, string])[];
  readonly groups: readonly TreeGroup[];
  /** The bead, struct or slot item the node is drawn from. */
  readonly target: Inspected;
}

export interface TreeGroup {
  readonly name: string;
  /** Whether the name says nothing a reader needs, as a sum's `args`. */
  readonly implicit: boolean;
  /** An optional slot that's absent. */
  readonly absent: boolean;
  readonly children: readonly TreeNode[];
  /** The strand the group is, where it's a slot holding one. */
  readonly strand?: Strand;
}

const show = (value: unknown) => JSON.stringify(value);

// Strands

const isBead = (value: unknown): value is Bead =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Bead).type === "string";

export function strandTree(strand: Strand): TreeNode[] {
  return strand.map(beadTree);
}

function beadTree(bead: Bead): TreeNode {
  const value = bead.properties?.value;
  const isChar = bead.type === "char" && typeof value === "string";
  return {
    tone: "bead",
    type: bead.type,
    label: isChar ? value : bead.type,
    literal: isChar,
    details: Object.entries(bead.properties ?? {})
      .filter(([key]) => !(isChar && key === "value"))
      .map(([key, v]) => [key, show(v)]),
    groups: Object.entries(bead.slots ?? {}).map(([name, contents]) =>
      slotGroup(name, contents),
    ),
    target: { kind: "bead", value: bead },
  };
}

function slotGroup(name: string, contents: unknown): TreeGroup {
  if (contents === null || contents === undefined) {
    return { name, implicit: false, absent: true, children: [] };
  }
  const list = contents as unknown[];
  if (list.length === 0 || isBead(list[0])) {
    return {
      name,
      implicit: false,
      absent: false,
      children: (list as Strand).map(beadTree),
      strand: list as Strand,
    };
  }
  // A slot array: its items, or a grid's rows of items.
  const item = (slots: unknown, label: string): TreeNode => ({
    tone: "item",
    type: "item",
    label,
    literal: false,
    details: [],
    groups: Array.isArray(slots)
      ? slots.map((cell, i) => ({
          name: `${i + 1}`,
          implicit: false,
          absent: false,
          children: [item(cell, `item ${i + 1}`)],
        }))
      : Object.entries(slots as object).map(([n, c]) => slotGroup(n, c)),
    target: { kind: "item", value: slots },
  });
  return {
    name,
    implicit: false,
    absent: false,
    children: list.map((entry, i) =>
      item(entry, Array.isArray(entry) ? `row ${i + 1}` : `item ${i + 1}`),
    ),
  };
}

// Structs

const isNode = (value: unknown): value is Node =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  typeof (value as { kind?: unknown }).kind === "string";

const operatorSigns: Record<string, string> = {
  add: "+",
  multiply: "×",
  divide: "÷",
  power: "^",
  negate: "−",
  root: "√",
  abs: "|·|",
  factorial: "!",
  plusMinus: "±",
  and: "and",
  or: "or",
  not: "not",
  union: "∪",
  intersection: "∩",
  setDifference: "∖",
};

const relationSigns: Record<string, string> = {
  eq: "=",
  ne: "≠",
  lt: "<",
  le: "≤",
  gt: ">",
  ge: "≥",
};

/** Fields whose name a reader doesn't need: the node's main children. */
const implicitFields = new Set([
  "args",
  "operands",
  "elements",
  "entries",
  "relations",
]);

export function structTree(node: Node): TreeNode {
  const record = node as unknown as Record<string, unknown>;
  const used = new Set(["kind"]);
  let label: string = node.kind;
  let literal = false;
  if (node.kind === "rational") {
    label =
      node.denominator === "1"
        ? node.numerator
        : `${node.numerator}/${node.denominator}`;
    literal = true;
    used.add("numerator").add("denominator");
  } else if (node.kind === "symbol" || node.kind === "constant") {
    label = node.name;
    literal = true;
    used.add("name");
  } else if (node.kind === "apply") {
    label = operatorSigns[node.operator] ?? node.operator;
    used.add("operator");
  } else if (node.kind === "relation") {
    label = node.operators.map((op) => relationSigns[op] ?? op).join(" ");
    used.add("operators");
  }
  const details: [string, string][] = [];
  const groups: TreeGroup[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (used.has(key) || value === undefined) continue;
    if (isNode(value)) {
      groups.push({
        name: key,
        implicit: false,
        absent: false,
        children: [structTree(value)],
      });
    } else if (
      Array.isArray(value) &&
      value.length > 0 &&
      value.every(isNode)
    ) {
      groups.push({
        name: key,
        implicit: implicitFields.has(key),
        absent: false,
        children: value.map(structTree),
      });
    } else if (
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value)
    ) {
      // An object of settings, as a style: each under its full name.
      for (const [k, v] of Object.entries(value)) {
        details.push([`${key}.${k}`, show(v)]);
      }
    } else {
      details.push([key, show(value)]);
    }
  }
  return {
    tone: "struct",
    type: node.kind,
    label,
    literal,
    details,
    groups,
    target: { kind: "struct", value: node },
  };
}
