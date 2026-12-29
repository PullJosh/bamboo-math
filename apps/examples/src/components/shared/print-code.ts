// Writes a struct or a strand as TypeScript that builds it with the
// packages' helpers: `add(multiply(2, "x"), 1)` rather than its JSON.
//
// Each node gets the simplest helper call that rebuilds it exactly. Rather
// than knowing every helper's rules (how `add` flattens sums, what style
// `fraction` records), the printer tries calls in order of preference, runs
// each, and keeps the first whose result is identical to the node, down to
// key order not mattering. A node no helper rebuilds is written as an object
// literal, with its children still written with helpers. So the TypeScript
// always builds exactly the value it was printed from.
import type { Bead, Strand } from "@bamboo-math/strands";
import type { Node } from "@bamboo-math/structs";
import { strandsLanguage, structsLanguage, type CodeLanguage } from "./code";
import type { Inspected } from "./inspect.svelte";

// Code as a tree, so it can be written on one line or broken over several.

export type Doc =
  | string
  | { readonly call: string; readonly args: readonly Doc[] }
  | { readonly array: readonly Doc[] }
  | { readonly object: readonly (readonly [string, Doc])[] }
  | { readonly spread: Doc };

const call = (name: string, ...args: Doc[]): Doc => ({ call: name, args });
/** An integer string as a number literal where it's exactly one. */
const integerLiteral = (digits: string): string =>
  Number.isSafeInteger(Number(digits))
    ? String(Number(digits))
    : literal(digits);
const literal = (value: unknown): string =>
  typeof value === "bigint" ? `${value}n` : JSON.stringify(value);
export const keyOf = (key: string) =>
  /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);

export function compact(doc: Doc): string {
  if (typeof doc === "string") return doc;
  if ("call" in doc) return `${doc.call}(${doc.args.map(compact).join(", ")})`;
  if ("array" in doc) return `[${doc.array.map(compact).join(", ")}]`;
  if ("spread" in doc) return `...${compact(doc.spread)}`;
  if (doc.object.length === 0) return "{}";
  return `{ ${doc.object.map(([k, v]) => `${keyOf(k)}: ${compact(v)}`).join(", ")} }`;
}

const width = 64;

/** The code, on one line if it fits and broken over lines if not. */
function pretty(doc: Doc, indent = ""): string {
  const flat = compact(doc);
  if (typeof doc === "string" || indent.length + flat.length <= width) {
    return flat;
  }
  const inner = indent + "  ";
  const lines = (items: string[], open: string, close: string) =>
    `${open}\n${items.map((item) => `${inner}${item},`).join("\n")}\n${indent}${close}`;
  if ("spread" in doc) return `...${pretty(doc.spread, indent)}`;
  if ("call" in doc) {
    return lines(
      doc.args.map((arg) => pretty(arg, inner)),
      `${doc.call}(`,
      ")",
    );
  }
  if ("array" in doc) {
    return lines(
      doc.array.map((item) => pretty(item, inner)),
      "[",
      "]",
    );
  }
  return lines(
    doc.object.map(([k, v]) => `${keyOf(k)}: ${pretty(v, inner)}`),
    "{",
    "}",
  );
}

// Running candidates.

function run(language: CodeLanguage, code: string): unknown {
  const names = Object.keys(language.values).filter((name) =>
    /^[A-Za-z_$][\w$]*$/.test(name),
  );
  return new Function(...names, `return (${code});`)(
    ...names.map((name) => language.values[name]),
  );
}

/** Whether two values are the same JSON, whatever order their keys are in. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const list = b as unknown[];
    return a.length === list.length && a.every((x, i) => same(x, list[i]));
  }
  const ka = Object.keys(a).filter(
    (k) => (a as Record<string, unknown>)[k] !== undefined,
  );
  const kb = Object.keys(b).filter(
    (k) => (b as Record<string, unknown>)[k] !== undefined,
  );
  return (
    ka.length === kb.length &&
    ka.every((k) =>
      same(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
      ),
    )
  );
}

/** The first candidate that builds `value`, if any. */
function firstThatBuilds(
  language: CodeLanguage,
  value: unknown,
  candidates: readonly (Doc | undefined)[],
  wrap: (code: string) => string = (code) => code,
): Doc | undefined {
  for (const candidate of candidates) {
    if (candidate === undefined) continue;
    try {
      if (same(run(language, wrap(compact(candidate))), value)) {
        return candidate;
      }
    } catch {
      // A candidate that throws just isn't the one.
    }
  }
  return undefined;
}

// Structs

const isNode = (value: unknown): value is Node =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  typeof (value as { kind?: unknown }).kind === "string";

/** A node written two ways: as a node, and as the shorthand helpers take. */
interface Forms {
  /** Builds the node: `symbol("x")`, `integer(2)`. */
  readonly node: Doc;
  /** What `toNode` turns into it, where a helper takes a `NodeLike`: `"x"`, `2`. */
  readonly like: Doc;
}

const isIdentifier = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name);

/** Applies whose helper is named for the operator and takes the args. */
const variadic = new Set([
  "add",
  "multiply",
  "and",
  "or",
  "union",
  "intersection",
]);
const unary = new Set(["negate", "abs", "sign", "factorial", "not"]);
const binary = new Set(["divide", "power", "root", "setDifference"]);
const styledVariants: Record<string, Record<string, Record<string, string>>> = {
  multiply: { sign: { implicit: "implicit", times: "times", dot: "dot" } },
  divide: { notation: { slash: "slash", obelus: "obelus" } },
  abs: { notation: { function: "function" } },
};

function structForms(node: Node): Forms {
  const memo = new Map<unknown, Forms>();
  const formsOf = (child: Node): Forms => {
    let forms = memo.get(child);
    if (!forms) {
      forms = nodeForms(child, formsOf);
      memo.set(child, forms);
    }
    return forms;
  };
  return formsOf(node);
}

function nodeForms(node: Node, formsOf: (child: Node) => Forms): Forms {
  const nodeDoc = nodeDocOf(node, formsOf);
  // The shorthand a helper turns back into the node, where there is one.
  let like: Doc = nodeDoc;
  const record = node as unknown as Record<string, unknown>;
  if (node.kind === "rational" && !record.style && node.denominator === "1") {
    const n = BigInt(node.numerator);
    like =
      n >= BigInt(Number.MIN_SAFE_INTEGER) &&
      n <= BigInt(Number.MAX_SAFE_INTEGER)
        ? String(n)
        : `${n}n`;
  } else if (
    node.kind === "symbol" &&
    !record.style &&
    !record.subscript &&
    Object.keys(record).length === 2
  ) {
    like = literal(node.name);
  }
  const checked = firstThatBuilds(
    structsLanguage,
    node,
    [like],
    (code) => `toNode(${code})`,
  );
  return { node: nodeDoc, like: checked ?? nodeDoc };
}

function nodeDocOf(node: Node, formsOf: (child: Node) => Forms): Doc {
  const record = node as unknown as Record<string, unknown>;
  const style = record.style as Record<string, unknown> | undefined;

  // The node as a whole, style and all.
  const whole = firstThatBuilds(
    structsLanguage,
    node,
    helperCandidates(node, formsOf),
  );
  if (whole) return whole;

  if (style) {
    // Brackets around a node built without them.
    if (Array.isArray(style.grouped) && style.grouped.length > 0) {
      const { grouped: brackets, ...rest } = style;
      const inner = {
        ...record,
        ...(Object.keys(rest).length > 0 ? { style: rest } : {}),
      };
      if (Object.keys(rest).length === 0) delete inner.style;
      const wrap = (doc: Doc) => {
        for (const bracket of [...(brackets as string[])].reverse()) {
          doc =
            bracket === "round"
              ? call("grouped", doc)
              : call("grouped", doc, literal(bracket));
        }
        return doc;
      };
      const innerForms = formsOf(inner as unknown as Node);
      const groupedDoc = firstThatBuilds(structsLanguage, node, [
        wrap(innerForms.like),
        wrap(innerForms.node),
      ]);
      if (groupedDoc) return groupedDoc;
    }
    // The style set on a node built without it.
    const { style: _, ...bare } = record;
    const withStyle = call(
      "withStyle",
      formsOf(bare as unknown as Node).node,
      valueDoc(style, formsOf),
    );
    const styled = firstThatBuilds(structsLanguage, node, [withStyle]);
    if (styled) return styled;
  }

  return valueDoc(node, formsOf);
}

/** A value as a literal, with the nodes in it written with helpers. */
function valueDoc(value: unknown, formsOf: (child: Node) => Forms): Doc {
  if (Array.isArray(value)) {
    return { array: value.map((item) => valueDoc(item, formsOf)) };
  }
  if (typeof value === "object" && value !== null) {
    return {
      object: Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [
          k,
          isNode(v) && v !== value ? formsOf(v).node : valueDoc(v, formsOf),
        ]),
    };
  }
  return literal(value);
}

/** Helper calls that might build the node, best first. */
function helperCandidates(
  node: Node,
  formsOf: (child: Node) => Forms,
): (Doc | undefined)[] {
  const like = (child: Node) => formsOf(child).like;
  const asNode = (child: Node) => formsOf(child).node;
  /** A symbol given to a helper as its name, where it can be. */
  const name = (symbol: Node) =>
    symbol.kind === "symbol" && Object.keys(symbol).length === 2
      ? literal(symbol.name)
      : asNode(symbol);
  const record = node as unknown as Record<string, unknown>;
  const style = record.style as Record<string, unknown> | undefined;

  switch (node.kind) {
    case "rational":
      return [
        call("integer", integerLiteral(node.numerator)),
        call(
          "rational",
          integerLiteral(node.numerator),
          integerLiteral(node.denominator),
        ),
        ...fractionCandidates(node.numerator, node.denominator, style),
        ...decimalCandidates(node.numerator, node.denominator, style),
      ];
    case "approximate":
      return [
        call("approximate", literal(node.value)),
        call(
          "approximate",
          literal(node.value),
          literal(record.significantDigits),
        ),
      ];
    case "symbol":
      return [
        node.subscript
          ? call("symbol", literal(node.name), like(node.subscript))
          : call("symbol", literal(node.name)),
      ];
    case "constant":
      return [
        isIdentifier(node.name)
          ? `constants.${node.name}`
          : `constants[${literal(node.name)}]`,
      ];
    case "apply": {
      const args = node.args.map(like);
      const op = node.operator;
      const candidates: (Doc | undefined)[] = [];
      // A variant for the style it carries, as `multiply.implicit`.
      for (const [field, variants] of Object.entries(
        styledVariants[op] ?? {},
      )) {
        const variant = style && variants[String(style[field])];
        if (variant) candidates.push(call(`${op}.${variant}`, ...args));
      }
      if (op === "add" && node.args.length === 2) {
        const [a, b] = node.args;
        if (b!.kind === "apply" && b!.operator === "negate") {
          candidates.push(call("subtract", like(a!), like(b!.args[0]!)));
        }
      }
      if (op === "root" && node.args.length === 2) {
        candidates.push(call("sqrt", args[0]!));
        candidates.push(call("sqrt.showIndex", args[0]!));
      }
      if (variadic.has(op) || unary.has(op) || binary.has(op)) {
        candidates.push(call(op, ...args));
      }
      if (op === "power" && style?.onFunction) {
        candidates.push(
          call("power.onFunction", asNode(node.args[0]!), args[1]!),
        );
      }
      candidates.push(call("apply", literal(op), { array: args }));
      return candidates;
    }
    case "relation": {
      const operands = node.operands.map(like);
      return [
        node.operators.length === 1
          ? call(node.operators[0]!, operands[0]!, operands[1]!)
          : undefined,
        call(
          "chain",
          operands[0]!,
          ...node.operators.flatMap((op, i) => [literal(op), operands[i + 1]!]),
        ),
      ];
    }
    case "system":
      return [call("system", ...node.relations.map(asNode))];
    case "finiteSet":
      return [call("emptySet"), call("finiteSet", ...node.elements.map(like))];
    case "interval": {
      const interval = node as unknown as Record<string, unknown>;
      return [
        call(
          "interval",
          literal(interval.lowerClosed ? "[" : "("),
          like(node.lower),
          like(node.upper),
          literal(interval.upperClosed ? "]" : ")"),
        ),
      ];
    }
    case "setBuilder":
      return [
        call("setBuilder", like(node.element), {
          array: node.bindings.map((binding) =>
            binding.domain
              ? { array: [name(binding.variable), like(binding.domain)] }
              : name(binding.variable),
          ),
        }),
        call(
          "setBuilder",
          like(node.element),
          {
            array: node.bindings.map((binding) =>
              binding.domain
                ? { array: [name(binding.variable), like(binding.domain)] }
                : name(binding.variable),
            ),
          },
          { array: node.conditions.map(like) },
        ),
      ];
    case "call": {
      const args = node.args.map(like);
      return [
        call("call", like(node.function), ...args),
        node.args.length <= 2
          ? call("call.bare", like(node.function), ...args)
          : undefined,
      ];
    }
    case "lambda":
      return [
        call("lambda", { array: node.params.map(name) }, like(node.body)),
      ];
    case "derivative":
      return [call("derivative", like(node.body), ...node.variables.map(name))];
    case "functionDerivative":
      return [
        call("functionDerivative", like(node.function)),
        call("functionDerivative", like(node.function), String(node.order)),
      ];
    case "limit":
      return [
        node.side
          ? call(
              "limit",
              like(node.body),
              name(node.variable),
              like(node.point),
              literal(node.side),
            )
          : call(
              "limit",
              like(node.body),
              name(node.variable),
              like(node.point),
            ),
      ];
    case "summation":
    case "product":
      return [
        call(
          node.kind,
          like(node.body),
          name(node.variable),
          like(node.bounds.lower),
          like(node.bounds.upper),
        ),
      ];
    case "piecewise":
      return [
        call(
          "piecewise",
          {
            array: node.cases.map(({ value, condition }) => ({
              array: [like(value), like(condition)],
            })),
          },
          ...(node.otherwise ? [like(node.otherwise)] : []),
        ),
      ];
    case "vector":
      return [
        call("vector", { array: node.entries.map(like) }),
        call(
          "vector",
          { array: node.entries.map(like) },
          literal(node.orientation),
        ),
      ];
    case "matrix":
      return [
        call("matrix", {
          array: node.rows.map((row) => ({ array: row.map(like) })),
        }),
      ];
    case "tuple":
      return [
        call("tuple", ...node.elements.map(like)),
        call("tuple.bare", ...node.elements.map(like)),
      ];
    default:
      return [];
  }
}

/** `fraction(n, d)` as written: the style records the scale it was written at. */
function fractionCandidates(
  numerator: string,
  denominator: string,
  style: Record<string, unknown> | undefined,
): Doc[] {
  if (style?.notation !== "fraction" && style?.notation !== "mixed") return [];
  const n = BigInt(numerator);
  const d = BigInt(denominator);
  const docs: Doc[] = [];
  // Written over a multiple of the denominator, such as 2/4.
  for (const scale of [BigInt(String(style.scale ?? "1"))]) {
    const sn = integerLiteral(String(n * scale));
    const sd = integerLiteral(String(d * scale));
    if (style.notation === "fraction") docs.push(call("fraction", sn, sd));
    else {
      const whole = (n < 0n ? -n : n) / d;
      const rest = ((n < 0n ? -n : n) - whole * d) * scale;
      docs.push(
        call(
          "mixed",
          integerLiteral(String(n < 0n ? -whole : whole)),
          integerLiteral(String(rest)),
          sd,
        ),
      );
    }
  }
  return docs;
}

/** `decimal("0.50")` and `percent("50")`, from the value and its style. */
function decimalCandidates(
  numerator: string,
  denominator: string,
  style: Record<string, unknown> | undefined,
): Doc[] {
  const notation = style?.notation;
  if (notation !== "decimal" && notation !== "percent") return [];
  const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
  const scaledUp = BigInt(numerator) * (notation === "percent" ? 100n : 1n);
  const divisor =
    gcd(scaledUp < 0n ? -scaledUp : scaledUp, BigInt(denominator)) || 1n;
  const n = scaledUp / divisor;
  const d = BigInt(denominator) / divisor;
  let places = 0;
  while (places <= 30 && 10n ** BigInt(places) % d !== 0n) places++;
  if (places > 30) return [];
  if (typeof style?.places === "number") {
    places = Math.max(places, style.places);
  }
  const scaled = (n < 0n ? -n : n) * (10n ** BigInt(places) / d);
  const text = scaled.toString().padStart(places + 1, "0");
  const whole = text.slice(0, text.length - places);
  const fraction = text.slice(text.length - places);
  let digits = `${n < 0n ? "-" : ""}${whole}${places > 0 ? "." + fraction : ""}`;
  if (style?.leadingZero === false) digits = digits.replace(/^(-?)0\./, "$1.");
  if (style?.trailingPoint === true) digits += ".";
  const helper = notation === "percent" ? "percent" : "decimal";
  return [call(helper, literal(digits))];
}

/** A struct as TypeScript that builds it with the structs helpers. */
export function printStruct(node: Node): string {
  return finish(structsLanguage, node, structForms(node).node);
}

// Strands

const isBead = (value: unknown): value is Bead =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Bead).type === "string" &&
  typeof (value as Bead).slots === "object";

function strandDoc(strand: Strand): Doc {
  if (!Array.isArray(strand)) return valueLiteral(strand);
  return {
    array: strand.map((bead) =>
      isBead(bead) ? beadDoc(bead) : valueLiteral(bead),
    ),
  };
}

/** A slot's contents: a strand, null, or a slot array's items. */
function slotDoc(value: unknown): Doc {
  if (value === null) return "null";
  if (Array.isArray(value) && (value.length === 0 || isBead(value[0]))) {
    return strandDoc(value as Strand);
  }
  if (Array.isArray(value)) return { array: value.map(slotDoc) };
  if (typeof value === "object") {
    return {
      object: Object.entries(value as object).map(([k, v]) => [k, slotDoc(v)]),
    };
  }
  return literal(value);
}

const isEmptySlot = (value: unknown) =>
  value === null || (Array.isArray(value) && value.length === 0);

function beadDoc(bead: Bead): Doc {
  const properties = Object.entries(bead.properties ?? {});
  const slots = Object.entries(bead.slots ?? {});
  const props: Doc = {
    object: properties.map(([k, v]) => [k, valueLiteral(v)]),
  };
  const filled = slots.filter(([, v]) => !isEmptySlot(v));
  const slotsOf = (entries: [string, unknown][]): Doc => ({
    object: entries.map(([k, v]) => [k, slotDoc(v)]),
  });
  const type = isIdentifier(bead.type) ? bead.type : undefined;
  const candidates: (Doc | undefined)[] = type
    ? [
        properties.length === 0 && filled.length === 0
          ? call("bead", type)
          : undefined,
        filled.length === 0 ? call("bead", type, props) : undefined,
        call("bead", type, props, slotsOf(filled)),
        call("bead", type, props, slotsOf(slots)),
      ]
    : [];
  return (
    firstThatBuilds(strandsLanguage, bead, candidates) ?? {
      object: [
        ["type", literal(bead.type)],
        ["properties", props],
        ["slots", slotsOf(slots)],
      ],
    }
  );
}

function valueLiteral(value: unknown): Doc {
  if (Array.isArray(value)) return { array: value.map(valueLiteral) };
  if (typeof value === "object" && value !== null) {
    return {
      object: Object.entries(value).map(([k, v]) => [k, valueLiteral(v)]),
    };
  }
  return literal(value);
}

/** A strand as TypeScript that builds it with the strands helpers. */
export function printStrand(strand: Strand): string {
  return finish(strandsLanguage, strand, strandDoc(strand));
}

/** The code, checked once more as a whole, or the JSON if it's wrong. */
function finish(language: CodeLanguage, value: unknown, doc: Doc): string {
  const checked = firstThatBuilds(language, value, [doc]);
  return checked ? pretty(checked) : JSON.stringify(value, null, 2);
}

/**
 * A piece of a preview as code, for a view to lay out: helper calls where
 * they build it exactly, and literals where not.
 */
export function docOf(target: Inspected): Doc {
  switch (target.kind) {
    case "struct":
      return checked(
        structsLanguage,
        target.value,
        structForms(target.value).node,
      );
    case "strand":
      return checked(strandsLanguage, target.value, strandDoc(target.value));
    case "bead":
      return checked(strandsLanguage, target.value, beadDoc(target.value));
    case "item":
      return slotDoc(target.value);
  }
}

function checked(language: CodeLanguage, value: unknown, doc: Doc): Doc {
  return firstThatBuilds(language, value, [doc]) ?? valueLiteral(value);
}
