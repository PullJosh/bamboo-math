import { describe, expect, test } from "vitest";
import {
  defineInfixParselet,
  defineLeafParselet,
  parse,
  type Parselet,
} from "./index.js";

// A toy calculator over characters: nothing here knows about beads or
// structs. Results are small trees, so each one has its own identity.

type Expr =
  { num: number } | { op: string; left: Expr; right: Expr } | { paren: Expr };

type CalcParselet = Parselet<string, Expr, undefined>;

const isDigit = (c: string) => c >= "0" && c <= "9";

const number: CalcParselet = defineLeafParselet({
  parse(reader) {
    let digits = reader.consume(isDigit);
    if (digits === undefined) return undefined;
    let next;
    while ((next = reader.consume(isDigit)) !== undefined) digits += next;
    return { num: Number(digits) };
  },
});

/** An infix operator written as one character. */
const operator = (
  op: string,
  bindingPower: number,
  associativity: "left" | "right" = "left",
): CalcParselet =>
  defineInfixParselet({
    bindingPower,
    associativity,
    parse(reader, left) {
      if (reader.consume((c) => c === op) === undefined) return undefined;
      const right = reader.parseRight();
      return right && { op, left, right };
    },
  });

const plus = operator("+", 10);
const minus = operator("-", 10);
const times = operator("*", 20);
const power = operator("^", 30, "right");
const calculator = [number, plus, minus, times, power];

const calc = (text: string, parselets: readonly CalcParselet[] = calculator) =>
  parse([...text], parselets, undefined);

/** A result written out with brackets around every operation. */
function show(expr: Expr | undefined): string {
  if (expr === undefined) return "nothing";
  if ("num" in expr) return String(expr.num);
  if ("paren" in expr) return `paren${show(expr.paren)}`;
  return `(${show(expr.left)}${expr.op}${show(expr.right)})`;
}

describe("leaves", () => {
  test("a leaf parselet builds the result", () => {
    expect(calc("42", [number]).result).toEqual({ num: 42 });
  });
});

describe("binding power", () => {
  test.each([
    ["1+2*3", "(1+(2*3))"],
    ["1*2+3", "((1*2)+3)"],
    ["1+2*3^4", "(1+(2*(3^4)))"],
    ["1^2*3+4", "(((1^2)*3)+4)"],
  ])("%s is %s", (text, expected) => {
    expect(show(calc(text).result)).toBe(expected);
  });
});

describe("declining and try order", () => {
  /** `**` as power: takes one `*`, then declines unless another follows. */
  const doubleStar: CalcParselet = defineInfixParselet({
    bindingPower: 30,
    associativity: "right",
    parse(reader, left) {
      if (reader.consume((c) => c === "*") === undefined) return undefined;
      if (reader.consume((c) => c === "*") === undefined) return undefined;
      const right = reader.parseRight();
      return right && { op: "**", left, right };
    },
  });

  /** A number with its digits read backwards, if it ends in `r`. */
  const reversed: CalcParselet = defineLeafParselet({
    parse(reader) {
      let digits = "";
      let next;
      while ((next = reader.consume(isDigit)) !== undefined) {
        digits = next + digits;
      }
      if (reader.consume((c) => c === "r") === undefined) return undefined;
      return { num: Number(digits) };
    },
  });

  test.each([
    ["2**3*4", [number, doubleStar, times], "((2**3)*4)"],
    ["2*3**4", [number, doubleStar, times], "(2*(3**4))"],
    ["12r+3", [reversed, number, plus], "(21+3)"],
    ["12+3r", [reversed, number, plus], "(12+3)"],
  ] as const)(
    "a parselet that declines is rewound: %s is %s",
    (text, parselets, expected) => {
      expect(show(calc(text, parselets).result)).toBe(expected);
    },
  );

  test("the first parselet that doesn't decline wins", () => {
    const seven = defineLeafParselet<string, Expr, undefined>({
      parse: (reader) => (reader.consume(isDigit) ? { num: 7 } : undefined),
    });
    expect(show(calc("1+2", [seven, number, plus]).result)).toBe("(7+7)");
    expect(show(calc("1+2", [number, seven, plus]).result)).toBe("(1+2)");
  });

  test("a leaf parselet can parse an expression after what it consumed", () => {
    const paren: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "(") === undefined) return undefined;
        const inner = reader.parseRight();
        if (inner === undefined) return undefined;
        if (reader.consume((c) => c === ")") === undefined) return undefined;
        return { paren: inner };
      },
    });
    expect(show(calc("(1+2)*3", [paren, ...calculator]).result)).toBe(
      "(paren(1+2)*3)",
    );
  });

  test("peek looks ahead without taking", () => {
    // A minus that only subtracts when a digit follows it directly.
    const tightMinus: CalcParselet = defineInfixParselet({
      bindingPower: 10,
      associativity: "left",
      parse(reader, left) {
        if (reader.peek() !== "-" || !isDigit(reader.peek(1) ?? "")) {
          return undefined;
        }
        reader.consume();
        const right = reader.parseRight();
        return right && { op: "-", left, right };
      },
    });
    expect(show(calc("5-3", [number, tightMinus]).result)).toBe("(5-3)");
    expect(calc("5--3", [number, tightMinus]).result).toBeUndefined();
  });
});

describe("source ranges", () => {
  test("every result has the gaps it was parsed between", () => {
    const parsed = calc("12+3*45");
    const sum = parsed.result as Extract<Expr, { op: string }>;
    const product = sum.right as Extract<Expr, { op: string }>;
    expect(parsed.rangeOf(sum)).toEqual({ path: [], start: 0, end: 7 });
    expect(parsed.rangeOf(sum.left)).toEqual({ path: [], start: 0, end: 2 });
    expect(parsed.rangeOf(product)).toEqual({ path: [], start: 3, end: 7 });
    expect(parsed.rangeOf(product.left)).toEqual({
      path: [],
      start: 3,
      end: 4,
    });
    expect(parsed.rangeOf(product.right)).toEqual({
      path: [],
      start: 5,
      end: 7,
    });
  });

  test("a result a leaf parses after what it consumed has its own range", () => {
    const paren: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "(") === undefined) return undefined;
        const inner = reader.parseRight();
        if (reader.consume((c) => c === ")") === undefined) return undefined;
        return inner && { paren: inner };
      },
    });
    const parsed = calc("2*(3)", [paren, ...calculator]);
    const product = parsed.result as Extract<Expr, { op: string }>;
    const group = product.right as Extract<Expr, { paren: Expr }>;
    expect(parsed.rangeOf(group)).toEqual({ path: [], start: 2, end: 5 });
    expect(parsed.rangeOf(group.paren)).toEqual({ path: [], start: 3, end: 4 });
  });

  test("something the parse didn't produce has no range", () => {
    expect(calc("1+2").rangeOf({ num: 1 })).toBeUndefined();
  });
});

describe("sources that don't parse", () => {
  test("an empty source has no result and an empty issue", () => {
    const parsed = calc("");
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues).toEqual([
      { kind: "empty", range: { path: [], start: 0, end: 0 } },
    ]);
    expect(parsed.fragments).toEqual([]);
  });

  test("where the parse gets stuck is an issue, after a fragment", () => {
    const parsed = calc("12+");
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues).toEqual([
      { kind: "unexpected", range: { path: [], start: 2, end: 3 } },
    ]);
    expect(parsed.fragments).toEqual([
      { result: { num: 12 }, range: { path: [], start: 0, end: 2 } },
    ]);
  });

  test("a source that parses has no issues and no fragments", () => {
    const parsed = calc("1+2");
    expect(parsed.issues).toEqual([]);
    expect(parsed.fragments).toEqual([]);
  });
});

describe("associativity", () => {
  test.each([
    ["8-4-2", "((8-4)-2)"],
    ["1+2-3+4", "(((1+2)-3)+4)"],
    ["2^3^2", "(2^(3^2))"],
    ["2^3^2*4", "((2^(3^2))*4)"],
  ])("%s is %s", (text, expected) => {
    expect(show(calc(text).result)).toBe(expected);
  });
});
