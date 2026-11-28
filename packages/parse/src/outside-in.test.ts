import { describe, expect, test } from "vitest";
import {
  defineInfixParselet,
  defineJuxtapositionParselet,
  defineLeafParselet,
  definePostfixParselet,
  definePrefixParselet,
  defineScope,
  parse,
  type Parselet,
  type ParseResult,
  type Reader,
  type Scope,
  type SourceMapEntry,
} from "@math-libraries/parse";

// The outside-in test of the parselet extension point (root ADR 0004): a
// small language over characters, written the way a third-party author would,
// importing only from the package's entry. Results are trees, written out by
// `show` with brackets around every operation.

type Expr =
  | { kind: "number"; value: number }
  | { kind: "letter"; name: string }
  | { kind: "depth"; depth: number }
  | { kind: "negate"; operand: Expr }
  | { kind: "operator"; op: string; left: Expr; right: Expr }
  | { kind: "factorial"; operand: Expr }
  | { kind: "product"; left: Expr; right: Expr }
  | { kind: "group"; inner: Expr };

type ToyParselet = Parselet<string, Expr, undefined>;
type ToyReader = Reader<string, Expr, undefined>;

const isDigit = (c: string) => c >= "0" && c <= "9";
const isLetter = (c: string) => c >= "a" && c <= "z";

const number: ToyParselet = defineLeafParselet({
  parse(reader) {
    let digits = reader.consume(isDigit);
    if (digits === undefined) return undefined;
    let next;
    while ((next = reader.consume(isDigit)) !== undefined) digits += next;
    return { kind: "number", value: Number(digits) };
  },
});

const letter: ToyParselet = defineLeafParselet({
  parse(reader) {
    const name = reader.consume(isLetter);
    return name === undefined ? undefined : { kind: "letter", name };
  },
});

/** How many brackets are open around what's being parsed. */
const bracketDepth: Scope<number> = defineScope(0);

const brackets: ToyParselet = defineLeafParselet({
  parse(reader: ToyReader) {
    if (reader.consume((c) => c === "(") === undefined) return undefined;
    const start = reader.gap;
    const inner = reader.withScope(
      bracketDepth,
      reader.scope(bracketDepth) + 1,
      () => reader.parseRight(),
    );
    if (inner === undefined) return undefined;
    const end = reader.gap;
    if (reader.consume((c) => c === ")") === undefined) {
      return reader.decline("unmatchedBracket");
    }
    const group: Expr = { kind: "group", inner };
    reader.giveRange(group, { inner: { start, end } });
    return group;
  },
});

/** `#` stands for how many brackets are open around it. */
const depth: ToyParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume((c) => c === "#") === undefined) return undefined;
    return { kind: "depth", depth: reader.scope(bracketDepth) };
  },
});

const negate: ToyParselet = definePrefixParselet({
  bindingPower: 25,
  parse(reader) {
    if (reader.consume((c) => c === "-") === undefined) return undefined;
    const operand = reader.parseRight();
    return operand && { kind: "negate", operand };
  },
});

const operator = (
  op: string,
  bindingPower: number,
  associativity: "left" | "right",
): ToyParselet =>
  defineInfixParselet({
    bindingPower,
    associativity,
    parse(reader, left) {
      if (reader.consume((c) => c === op) === undefined) return undefined;
      const right = reader.parseRight();
      if (right === undefined) return reader.decline("missingOperand");
      return { kind: "operator", op, left, right };
    },
  });

const factorial: ToyParselet = definePostfixParselet({
  bindingPower: 40,
  parse(reader, left) {
    if (reader.consume((c) => c === "!") === undefined) return undefined;
    return { kind: "factorial", operand: left };
  },
});

const product: ToyParselet = defineJuxtapositionParselet({
  bindingPower: 20,
  combine: (left, right) => ({ kind: "product", left, right }),
});

const language: readonly ToyParselet[] = [
  number,
  letter,
  brackets,
  depth,
  negate,
  operator("+", 10, "left"),
  operator("*", 20, "left"),
  operator("^", 30, "right"),
  factorial,
  product,
];

const read = (text: string): ParseResult<Expr> =>
  parse([...text], language, undefined);

function show(expr: Expr | undefined): string {
  if (expr === undefined) return "nothing";
  switch (expr.kind) {
    case "number":
      return String(expr.value);
    case "letter":
      return expr.name;
    case "depth":
      return `depth${expr.depth}`;
    case "negate":
      return `(-${show(expr.operand)})`;
    case "operator":
      return `(${show(expr.left)}${expr.op}${show(expr.right)})`;
    case "factorial":
      return `(${show(expr.operand)}!)`;
    case "product":
      return `(${show(expr.left)}·${show(expr.right)})`;
    case "group":
      return `[${show(expr.inner)}]`;
  }
}

describe("a language built only from the entry", () => {
  test.each([
    ["1+2*3", "(1+(2*3))"],
    ["2^3^4", "(2^(3^4))"],
    ["-x^2", "(-(x^2))"],
    ["3!+1", "((3!)+1)"],
    ["2xy+1", "(((2·x)·y)+1)"],
    ["2(x+1)", "(2·[(x+1)])"],
    ["#(#(#))", "(depth0·[(depth1·[depth2])])"],
  ])("%s is %s", (text, expected) => {
    const parsed = read(text);
    expect(parsed.issues).toEqual([]);
    expect(show(parsed.result)).toBe(expected);
  });

  test("an unfinished source has issues and fragments", () => {
    const parsed = read("2x+");
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues.map((issue) => issue.kind)).toEqual([
      "missingOperand",
    ]);
    expect(parsed.fragments.map((fragment) => show(fragment.result))).toEqual([
      "(2·x)",
    ]);
  });

  test("a parselet declines with its own issue kind", () => {
    const parsed = read("(1+2");
    expect(parsed.issues).toEqual([
      expect.objectContaining({ kind: "unmatchedBracket" }),
    ]);
  });

  test("the source map gives each result its range", () => {
    const parsed = read("1+(23)");
    const ranges = (
      entries: readonly SourceMapEntry<Expr>[],
    ): [string, number, number, string?][] =>
      entries.flatMap((entry) => [
        [
          show(entry.result),
          entry.range.start,
          entry.range.end,
          ...(entry.inner
            ? [`inner ${entry.inner.start}-${entry.inner.end}`]
            : []),
        ] as [string, number, number, string?],
        ...ranges(entry.parts),
      ]);
    expect(ranges(parsed.sourceMap)).toEqual([
      ["(1+[23])", 0, 6],
      ["1", 0, 1],
      ["[23]", 2, 6, "inner 3-5"],
      ["23", 3, 5],
    ]);
  });
});

test("the entry's values are parse and the define functions", async () => {
  expect(Object.keys(await import("@math-libraries/parse")).sort()).toEqual([
    "defineInfixParselet",
    "defineJuxtapositionParselet",
    "defineLeafParselet",
    "definePostfixParselet",
    "definePrefixParselet",
    "defineScope",
    "parse",
  ]);
});
