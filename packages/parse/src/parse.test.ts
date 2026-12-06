import { describe, expect, expectTypeOf, test } from "vitest";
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
  type SourceMapEntry,
} from "./index.js";

// A toy calculator over characters: nothing here knows about beads or
// structs. Results are small trees, so each one has its own identity.

type Expr =
  | { num: number }
  | { op: string; left: Expr; right: Expr }
  | { paren: Expr }
  | { post: string; operand: Expr }
  | { pre: string; operand: Expr }
  | { name: string };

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

/**
 * The range of the first entry for `result` in a parse's source map, looked up
 * by identity: enough for these tests, whose results are all distinct objects.
 */
function rangeOf<Result>(parsed: ParseResult<Result>, result: Result) {
  const find = (
    entries: readonly SourceMapEntry<Result>[],
  ): SourceMapEntry<Result> | undefined => {
    for (const entry of entries) {
      if (entry.result === result) return entry;
      const found = find(entry.parts);
      if (found) return found;
    }
    return undefined;
  };
  return find(parsed.sourceMap)?.range;
}

/** A result written out with brackets around every operation. */
function show(expr: Expr | undefined): string {
  if (expr === undefined) return "nothing";
  if ("num" in expr) return String(expr.num);
  if ("paren" in expr) return `paren${show(expr.paren)}`;
  if ("post" in expr) return `(${show(expr.operand)}${expr.post})`;
  if ("name" in expr) return expr.name;
  if ("pre" in expr) return `(${expr.pre}${show(expr.operand)})`;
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

describe("postfix parselets", () => {
  /** A postfix operator written as one character. */
  const postfix = (post: string, bindingPower: number): CalcParselet =>
    definePostfixParselet({
      bindingPower,
      parse(reader, left) {
        if (reader.consume((c) => c === post) === undefined) return undefined;
        return { post, operand: left };
      },
    });
  const factorial = postfix("!", 40);
  const percent = postfix("%", 15);

  test.each([
    ["3!", "(3!)"],
    ["3!!", "((3!)!)"],
    ["2*3!", "(2*(3!))"],
    ["3!*2", "((3!)*2)"],
    ["2^3!", "(2^(3!))"],
    ["2*3%", "((2*3)%)"],
    ["2+3%", "(2+(3%))"],
    ["2+3%*4", "(2+((3%)*4))"],
  ])("%s is %s", (text, expected) => {
    expect(show(calc(text, [...calculator, factorial, percent]).result)).toBe(
      expected,
    );
  });

  test("a postfix parselet that declines is rewound", () => {
    // `!` only after a single digit.
    const smallFactorial: CalcParselet = definePostfixParselet({
      bindingPower: 40,
      parse(reader, left) {
        if (reader.consume((c) => c === "!") === undefined) return undefined;
        return "num" in left && left.num < 10
          ? { post: "!", operand: left }
          : undefined;
      },
    });
    expect(show(calc("3!", [number, smallFactorial]).result)).toBe("(3!)");
    const parsed = calc("12!", [number, smallFactorial]);
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues).toEqual([
      { kind: "unexpected", range: { path: [], start: 2, end: 3 } },
    ]);
  });

  test("a postfix result's range starts at its operand", () => {
    const parsed = calc("1+23!", [...calculator, factorial]);
    const sum = parsed.result as Extract<Expr, { op: string }>;
    expect(rangeOf(parsed, sum.right)).toEqual({ path: [], start: 2, end: 5 });
  });
});

describe("prefix parselets", () => {
  /** A prefix operator written as one character. */
  const prefix = (pre: string, bindingPower: number): CalcParselet =>
    definePrefixParselet({
      bindingPower,
      parse(reader) {
        if (reader.consume((c) => c === pre) === undefined) return undefined;
        const operand = reader.parseRight();
        return operand && { pre, operand };
      },
    });
  const negative = prefix("-", 25);
  const withNegative = [number, negative, plus, minus, times, power];

  test.each([
    ["-2", "(-2)"],
    ["--2", "(-(-2))"],
    ["-2*3", "((-2)*3)"],
    ["-2^3", "(-(2^3))"],
    ["2*-3", "(2*(-3))"],
    ["1--2", "(1-(-2))"],
    ["-2+-3", "((-2)+(-3))"],
  ])("%s is %s", (text, expected) => {
    expect(show(calc(text, withNegative).result)).toBe(expected);
  });

  test("a prefix result's range starts at its operator", () => {
    const parsed = calc("1+-23", withNegative);
    const sum = parsed.result as Extract<Expr, { op: string }>;
    expect(rangeOf(parsed, sum.right)).toEqual({ path: [], start: 2, end: 5 });
  });

  test("a prefix parselet that declines is rewound", () => {
    // `-` only before a digit.
    const negativeNumber: CalcParselet = definePrefixParselet({
      bindingPower: 25,
      parse(reader) {
        if (reader.consume((c) => c === "-") === undefined) return undefined;
        const operand = reader.parseRight();
        return operand && "num" in operand ? { pre: "-", operand } : undefined;
      },
    });
    // The outer `-` declines once its operand is `-2`, so the parse is stuck
    // on it, not after it.
    const parsed = calc("--2", [negativeNumber, number]);
    expect(parsed.issues).toEqual([
      { kind: "unexpected", range: { path: [], start: 0, end: 1 } },
    ]);
    expect(parsed.fragments.map((f) => show(f.result))).toEqual(["(-2)"]);
  });
});

describe("juxtaposition parselets", () => {
  const isLetter = (c: string) => c >= "a" && c <= "z";
  /** A letter is a name. */
  const letter: CalcParselet = defineLeafParselet({
    parse(reader) {
      const name = reader.consume(isLetter);
      return name === undefined ? undefined : { name };
    },
  });
  /** Two operands side by side, as a product written `·`. */
  const product = (bindingPower: number): CalcParselet =>
    defineJuxtapositionParselet({
      bindingPower,
      combine: (left, right) => ({ op: "·", left, right }),
    });
  const letters = [number, letter, ...calculator.slice(1), product(20)];

  test.each([
    ["2a", "(2·a)"],
    ["ab", "(a·b)"],
    ["a2", "(a·2)"],
    ["abc", "((a·b)·c)"],
    ["2a^3", "(2·(a^3))"],
    ["2a*3", "((2·a)*3)"],
    ["2*3a", "((2*3)·a)"],
    ["1+2a", "(1+(2·a))"],
    ["2a+b", "((2·a)+b)"],
  ])("%s is %s", (text, expected) => {
    expect(show(calc(text, letters).result)).toBe(expected);
  });

  test("a juxtaposition result's range covers both operands", () => {
    const parsed = calc("1+2ab", letters);
    const sum = parsed.result as Extract<Expr, { op: string }>;
    expect(rangeOf(parsed, sum.right)).toEqual({ path: [], start: 2, end: 5 });
  });

  test("a juxtaposition parselet declines by combining nothing", () => {
    // Only a number followed by a letter.
    const coefficient: CalcParselet = defineJuxtapositionParselet({
      bindingPower: 20,
      combine: (left, right) =>
        "num" in left && "name" in right ? { op: "·", left, right } : undefined,
    });
    expect(show(calc("2a", [number, letter, coefficient]).result)).toBe(
      "(2·a)",
    );
    const parsed = calc("a2", [number, letter, coefficient]);
    expect(parsed.issues).toEqual([
      { kind: "unexpected", range: { path: [], start: 1, end: 2 } },
    ]);
  });

  test("parselets at one binding power share one parse of the right operand", () => {
    let letterParses = 0;
    const countedLetter: CalcParselet = defineLeafParselet({
      parse(reader) {
        const name = reader.consume(isLetter);
        if (name === undefined) return undefined;
        letterParses++;
        return { name };
      },
    });
    // A juxtaposition that only joins two letters, tried first.
    const word: CalcParselet = defineJuxtapositionParselet({
      bindingPower: 20,
      combine: (left, right) =>
        "name" in left && "name" in right
          ? { name: left.name + right.name }
          : undefined,
    });
    const parselets = [number, countedLetter, word, product(20)];
    expect(show(calc("2a", parselets).result)).toBe("(2·a)");
    expect(letterParses).toBe(1);
    letterParses = 0;
    expect(show(calc("ab", parselets).result)).toBe("ab");
    expect(letterParses).toBe(2);
  });

  test("parselets at different binding powers each parse the right operand", () => {
    // `#` joins tighter than `^`, and the product looser.
    const tight: CalcParselet = defineJuxtapositionParselet({
      bindingPower: 40,
      combine: (left, right) =>
        "name" in left && "name" in right
          ? { op: "#", left, right }
          : undefined,
    });
    const parselets = [...letters, tight];
    expect(show(calc("ab^2", parselets).result)).toBe("(a·(b^2))");
    expect(show(calc("2ab", parselets).result)).toBe("(2·(a#b))");
  });
});

describe("starting an operand juxtaposed after another", () => {
  const isLetter = (c: string) => c >= "a" && c <= "z";
  /** Letters, noting whether each started an operand juxtaposed. */
  const seen: string[] = [];
  const letter: CalcParselet = defineLeafParselet({
    parse(reader) {
      const name = reader.consume(isLetter);
      if (name === undefined) return undefined;
      seen.push(`${name}${reader.juxtaposed ? " juxtaposed" : ""}`);
      return { name };
    },
  });
  const product: CalcParselet = defineJuxtapositionParselet({
    bindingPower: 20,
    combine: (left, right) => ({ op: "·", left, right }),
  });
  /** `-` before an operand, but never one juxtaposed after another. */
  const negative: CalcParselet = definePrefixParselet({
    bindingPower: 25,
    parse(reader) {
      if (reader.juxtaposed) return undefined;
      if (reader.consume((c) => c === "-") === undefined) return undefined;
      const operand = reader.parseRight();
      return operand && { pre: "-", operand };
    },
  });

  test.each([
    ["a", ["a"]],
    ["ab", ["a", "b juxtaposed"]],
    ["abc", ["a", "b juxtaposed", "c juxtaposed"]],
    ["a+b", ["a", "b"]],
    ["2a", ["a juxtaposed"]],
    ["a^b", ["a", "b"]],
  ])("in %s, the letters are %j", (text, expected) => {
    seen.length = 0;
    calc(text, [number, letter, plus, power, product]);
    expect(seen).toEqual(expected);
  });

  test("only the parselet that starts the operand is juxtaposed", () => {
    // A `-` that doesn't care: the letter it parses after it isn't juxtaposed.
    const anyNegative: CalcParselet = definePrefixParselet({
      bindingPower: 25,
      parse(reader) {
        if (reader.consume((c) => c === "-") === undefined) return undefined;
        seen.push(`- ${reader.juxtaposed ? "juxtaposed" : ""}`.trim());
        const operand = reader.parseRight();
        return operand && { pre: "-", operand };
      },
    });
    seen.length = 0;
    const parsed = calc("a-b", [letter, anyNegative, product]);
    expect(show(parsed.result)).toBe("(a·(-b))");
    expect(seen).toEqual(["a", "- juxtaposed", "b"]);
  });

  test("a parselet can parse what follows as an operand juxtaposed after another", () => {
    // `@` takes the operand after it as if it were written right after one.
    const at: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "@") === undefined) return undefined;
        const operand = reader.parseRight({ juxtaposed: true });
        return operand && { pre: "@", operand };
      },
    });
    seen.length = 0;
    expect(show(calc("@ab", [letter, at, product]).result)).toBe("(@(a·b))");
    expect(seen).toEqual(["a juxtaposed", "b juxtaposed"]);
    expect(calc("@-a", [letter, at, negative]).result).toBeUndefined();
  });

  test.each([
    ["-a", "(-a)"],
    ["a-b", "(a-b)"],
    ["1+2a-3", "((1+(2·a))-3)"],
    ["2a*-3", "((2·a)*(-3))"],
  ])(
    "a prefix that won't start a juxtaposed operand: %s is %s",
    (text, expected) => {
      const parsed = calc(text, [
        number,
        letter,
        negative,
        plus,
        minus,
        times,
        product,
      ]);
      expect(show(parsed.result)).toBe(expected);
    },
  );
});

describe("scopes", () => {
  /** How many brackets the parse is inside. */
  const depth = defineScope(0);
  /** `d` is how many brackets it's inside. */
  const depthLeaf: CalcParselet = defineLeafParselet({
    parse: (reader) =>
      reader.consume((c) => c === "d") === undefined
        ? undefined
        : { num: reader.scope(depth) },
  });
  /** `(`, what follows inside one more bracket, and `)`. */
  const paren: CalcParselet = defineLeafParselet({
    parse(reader) {
      if (reader.consume((c) => c === "(") === undefined) return undefined;
      const inner = reader.withScope(depth, reader.scope(depth) + 1, () =>
        reader.parseRight(),
      );
      if (reader.consume((c) => c === ")") === undefined) return undefined;
      return inner && { paren: inner };
    },
  });
  const parselets = [number, depthLeaf, paren, plus, times];

  test.each([
    ["d", "0"],
    ["(d)", "paren1"],
    ["((d))", "parenparen2"],
    ["(d+(d)*d)", "paren(1+(paren2*1))"],
    ["(d)+d", "(paren1+0)"],
    ["d+(d)+d", "((0+paren1)+0)"],
    ["((d)+d)*d", "(paren(paren2+1)*0)"],
  ])("%s is %s", (text, expected) => {
    expect(show(calc(text, parselets).result)).toBe(expected);
  });

  test("a scope set by a parselet that declines doesn't reach the next one", () => {
    // `(` that never finds its `)`, tried before the real one.
    const unclosed: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "(") === undefined) return undefined;
        reader.withScope(depth, 10, () => reader.parseRight());
        return undefined;
      },
    });
    expect(show(calc("(d)", [unclosed, ...parselets]).result)).toBe("paren1");
  });

  test("a scope reaches a nested source", () => {
    type Item = string | readonly Item[];
    const boxDepth = defineScope("outside");
    const word: Parselet<Item, Expr, undefined> = defineLeafParselet({
      parse: (reader) =>
        reader.consume((i) => i === "w") === undefined
          ? undefined
          : { name: reader.scope(boxDepth) },
    });
    const box: Parselet<Item, Expr, undefined> = defineLeafParselet({
      parse(reader) {
        const gap = reader.gap;
        const item = reader.consume((i) => typeof i !== "string");
        if (item === undefined || typeof item === "string") return undefined;
        const inner = reader.withScope(boxDepth, "inside", () =>
          reader.parseChild(item, gap),
        );
        return inner && { paren: inner };
      },
    });
    const product: Parselet<Item, Expr, undefined> =
      defineJuxtapositionParselet({
        bindingPower: 20,
        combine: (left, right) => ({ op: "·", left, right }),
      });
    const parsed = parse(["w", ["w"], "w"], [word, box, product], undefined);
    expect(show(parsed.result)).toBe("((outside·pareninside)·outside)");
  });

  test("a scope that doesn't reach nested sources starts over in one", () => {
    type Item = string | readonly Item[];
    const boxDepth = defineScope(0, { reachesNestedSources: false });
    const word: Parselet<Item, Expr, undefined> = defineLeafParselet({
      parse: (reader) =>
        reader.consume((i) => i === "w") === undefined
          ? undefined
          : { num: reader.scope(boxDepth) },
    });
    const box: Parselet<Item, Expr, undefined> = defineLeafParselet({
      parse(reader) {
        const gap = reader.gap;
        const item = reader.consume((i) => typeof i !== "string");
        if (item === undefined || typeof item === "string") return undefined;
        const outer = reader.scope(boxDepth);
        const inner = reader.withScope(boxDepth, outer + 1, () =>
          reader.parseChild(item, gap),
        );
        return inner && { paren: inner };
      },
    });
    const parsed = parse([[[["w"]]]], [word, box], undefined);
    expect(show(parsed.result)).toBe("parenparenparen0");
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

  test.each([0, -10])(
    "a leaf takes everything after it, even at binding power %i, as the top level does",
    (bindingPower) => {
      const paren: CalcParselet = defineLeafParselet({
        parse(reader) {
          if (reader.consume((c) => c === "(") === undefined) return undefined;
          const inner = reader.parseRight();
          if (reader.consume((c) => c === ")") === undefined) return undefined;
          return inner && { paren: inner };
        },
      });
      const loose = operator(";", bindingPower);
      const parselets = [paren, loose, ...calculator];
      expect(show(calc("1;2+3", parselets).result)).toBe("(1;(2+3))");
      expect(show(calc("(1;2+3)", parselets).result)).toBe("paren(1;(2+3))");
    },
  );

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

describe("parsing an operand up to a gap", () => {
  // `I` takes everything up to its `;` as its operand, like an integral sign
  // taking everything up to its `dx`, then goes on after it, though `;` is
  // also an operator its operand would otherwise take. Each `I` inside it
  // has a `;` of its own.
  const upToSemicolon: CalcParselet = defineLeafParselet({
    parse(reader) {
      if (reader.consume((c) => c === "I") === undefined) return undefined;
      let offset = 0;
      let open = 0;
      for (let item; (item = reader.peek(offset)) !== undefined; offset++) {
        if (item === "I") open++;
        if (item === ";" && open-- === 0) break;
      }
      if (reader.peek(offset) === undefined) return undefined;
      const end = reader.gap + offset;
      const operand = reader.parseRight({ end });
      if (operand === undefined || reader.gap !== end) return undefined;
      reader.consume();
      return { pre: "I", operand };
    },
  });
  const parselets = [upToSemicolon, operator(";", 5), ...calculator];

  test.each([
    ["I1+2;", "(I(1+2))"],
    ["I1;;2", "((I1);2)"],
    ["I1+2;*3", "((I(1+2))*3)"],
    ["2*I1+2;+3", "((2*(I(1+2)))+3)"],
    ["I12;", "(I12)"],
    ["II1;+2;", "(I((I1)+2))"],
  ])("%s is %s", (text, expected) => {
    expect(show(calc(text, parselets).result)).toBe(expected);
  });

  test("items from the gap on are out of sight, as if the source ended there", () => {
    const seen: (string | undefined)[] = [];
    const peeker: CalcParselet = defineLeafParselet({
      parse(reader) {
        seen.push(reader.peek(1));
        return number.parse(reader);
      },
    });
    // The digits run on past the gap, but the number stops at it.
    const split: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "S") === undefined) return undefined;
        const first = reader.parseRight({ end: reader.gap + 1 });
        const second = reader.parseRight();
        return first && second && { op: "S", left: first, right: second };
      },
    });
    expect(show(calc("S12", [split, peeker]).result)).toBe("(1S2)");
    expect(seen[0]).toBeUndefined();
  });

  test("a nested source isn't cut short by a gap in the source around it", () => {
    type Item = string | readonly Item[];
    const digit: Parselet<Item, Expr, undefined> = defineLeafParselet({
      parse(reader) {
        const item = reader.consume((i) => typeof i === "string" && isDigit(i));
        return item === undefined ? undefined : { num: Number(item) };
      },
    });
    const box: Parselet<Item, Expr, undefined> = defineLeafParselet({
      parse(reader) {
        const gap = reader.gap;
        const item = reader.consume((i) => typeof i !== "string");
        if (item === undefined || typeof item === "string") return undefined;
        const inner = reader.parseChild(item, gap);
        return inner && { paren: inner };
      },
    });
    const plusItem: Parselet<Item, Expr, undefined> = defineInfixParselet({
      bindingPower: 10,
      associativity: "left",
      parse(reader, left) {
        if (reader.consume((i) => i === "+") === undefined) return undefined;
        const right = reader.parseRight();
        return right && { op: "+", left, right };
      },
    });
    const first: Parselet<Item, Expr, undefined> = defineLeafParselet({
      parse(reader) {
        if (reader.consume((i) => i === "F") === undefined) return undefined;
        return reader.parseRight({ end: reader.gap + 1 });
      },
    });
    const parsed = parse<Item, Expr, undefined>(
      ["F", ["1", "+", "2"]],
      [first, digit, box, plusItem],
      undefined,
    );
    expect(show(parsed.result)).toBe("paren(1+2)");
  });
});

describe("source ranges", () => {
  test("every result has the gaps it was parsed between", () => {
    const parsed = calc("12+3*45");
    const sum = parsed.result as Extract<Expr, { op: string }>;
    const product = sum.right as Extract<Expr, { op: string }>;
    expect(rangeOf(parsed, sum)).toEqual({ path: [], start: 0, end: 7 });
    expect(rangeOf(parsed, sum.left)).toEqual({ path: [], start: 0, end: 2 });
    expect(rangeOf(parsed, product)).toEqual({ path: [], start: 3, end: 7 });
    expect(rangeOf(parsed, product.left)).toEqual({
      path: [],
      start: 3,
      end: 4,
    });
    expect(rangeOf(parsed, product.right)).toEqual({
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
    expect(rangeOf(parsed, group)).toEqual({ path: [], start: 2, end: 5 });
    expect(rangeOf(parsed, group.paren)).toEqual({
      path: [],
      start: 3,
      end: 4,
    });
  });

  test("an entry holds the entries recorded while it was parsed, its left operand first", () => {
    const parsed = calc("12+3*45");
    const outline = (entry: SourceMapEntry<Expr>): unknown => [
      show(entry.result),
      entry.range.start,
      entry.range.end,
      ...entry.parts.map(outline),
    ];
    expect(parsed.sourceMap.map(outline)).toEqual([
      [
        "(12+(3*45))",
        0,
        7,
        ["12", 0, 2],
        ["(3*45)", 3, 7, ["3", 3, 4], ["45", 5, 7]],
      ],
    ]);
  });

  test("a result that appears twice gets two entries, one for each range", () => {
    const pi: Expr = { name: "pi" };
    const shared: CalcParselet = defineLeafParselet({
      parse: (reader) =>
        reader.consume((c) => c === "p") === undefined ? undefined : pi,
    });
    const parsed = calc("p+p", [shared, ...calculator]);
    const [sum] = parsed.sourceMap;
    expect(sum!.parts.map((part) => part.result)).toEqual([pi, pi]);
    expect(sum!.parts.map((part) => part.range)).toEqual([
      { path: [], start: 0, end: 1 },
      { path: [], start: 2, end: 3 },
    ]);
  });

  /** `a~b`, which builds a - (-b), giving the `-b` it builds its range. */
  const tilde: CalcParselet = defineInfixParselet({
    bindingPower: 10,
    associativity: "left",
    parse(reader, left) {
      const start = reader.gap;
      if (reader.consume((c) => c === "~") === undefined) return undefined;
      const operand = reader.parseRight();
      if (operand === undefined) return undefined;
      const negated: Expr = { pre: "-", operand };
      reader.giveRange(negated, { start });
      return { op: "-", left, right: negated };
    },
  });

  test("a parselet gives a range to a node it builds inside its result", () => {
    const parsed = calc("1~23", [...calculator, tilde]);
    const difference = parsed.result as Extract<Expr, { op: string }>;
    expect(rangeOf(parsed, difference)).toEqual({ path: [], start: 0, end: 4 });
    expect(rangeOf(parsed, difference.right)).toEqual({
      path: [],
      start: 1,
      end: 4,
    });
  });

  test("a range given by a parselet that then declines is dropped", () => {
    const giveUp: CalcParselet = defineInfixParselet({
      bindingPower: 10,
      associativity: "left",
      parse(reader, left) {
        if (reader.consume((c) => c === "~") === undefined) return undefined;
        reader.giveRange(left, { start: 0, end: 2 });
        return undefined;
      },
    });
    const parsed = calc("1~2", [...calculator, giveUp, tilde]);
    const difference = parsed.result as Extract<Expr, { op: string }>;
    expect(rangeOf(parsed, difference.left)).toEqual({
      path: [],
      start: 0,
      end: 1,
    });
  });

  test("a range given without a start starts where the parselet's result does", () => {
    const prime: CalcParselet = definePostfixParselet({
      bindingPower: 40,
      parse(reader, left) {
        if (reader.consume((c) => c === "'") === undefined) return undefined;
        const primed: Expr = { post: "'", operand: left };
        reader.giveRange(primed);
        return { post: "!", operand: primed };
      },
    });
    const parsed = calc("1+23'", [...calculator, prime]);
    const sum = parsed.result as Extract<Expr, { op: string }>;
    const outer = sum.right as Extract<Expr, { post: string }>;
    expect(rangeOf(parsed, outer.operand)).toEqual({
      path: [],
      start: 2,
      end: 5,
    });
  });

  describe("the range inside brackets", () => {
    const paren: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "(") === undefined) return undefined;
        const start = reader.gap;
        const inner = reader.parseRight();
        const end = reader.gap;
        if (reader.consume((c) => c === ")") === undefined) return undefined;
        if (inner === undefined) return undefined;
        const result = { paren: inner };
        reader.giveRange(result, { inner: { start, end } });
        return result;
      },
    });
    const entryOf = (text: string) =>
      calc(text, [paren, ...calculator]).sourceMap[0]!;

    test("a parselet gives it to its own result", () => {
      const entry = entryOf("(1+2)");
      expect(entry.range).toEqual({ path: [], start: 0, end: 5 });
      expect(entry.inner).toEqual({ path: [], start: 1, end: 4 });
    });

    test("it's inside the innermost brackets when brackets are around brackets", () => {
      expect(entryOf("((12))").inner).toEqual({ path: [], start: 2, end: 4 });
    });

    test("a result not in brackets has none", () => {
      expect(entryOf("1+2").inner).toBeUndefined();
    });
  });

  test("something the parse didn't produce has no range", () => {
    expect(rangeOf(calc("1+2"), { num: 1 })).toBeUndefined();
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

describe("nested sources", () => {
  // A toy nested source: an item is a character or a box, a list of items
  // parsed as a source of its own. The step into a box is its gap in the
  // source around it.
  type Item = string | readonly Item[];
  type BoxParselet = Parselet<Item, Expr, undefined>;

  const isText = (item: Item): item is string => typeof item === "string";
  const digit: BoxParselet = defineLeafParselet({
    parse(reader) {
      const item = reader.consume((i) => isText(i) && isDigit(i));
      return item === undefined ? undefined : { num: Number(item) };
    },
  });
  const boxedOperator = (op: string, bindingPower: number): BoxParselet =>
    defineInfixParselet({
      bindingPower,
      associativity: "left",
      parse(reader, left) {
        if (reader.consume((i) => i === op) === undefined) return undefined;
        const right = reader.parseRight();
        return right && { op, left, right };
      },
    });
  const box: BoxParselet = defineLeafParselet({
    parse(reader) {
      const gap = reader.gap;
      const item = reader.consume((i) => !isText(i));
      if (item === undefined || isText(item)) return undefined;
      const inner = reader.parseChild(item, gap);
      return inner && { paren: inner };
    },
  });
  const boxes = [digit, box, boxedOperator("+", 10), boxedOperator("*", 20)];
  const parseBoxes = (source: Item[]) => parse(source, boxes, undefined);

  test("a parselet parses a nested source as part of its result", () => {
    expect(show(parseBoxes(["1", "*", ["2", "+", "3"]]).result)).toBe(
      "(1*paren(2+3))",
    );
  });

  test("after a nested source, parsing goes on where it left off", () => {
    expect(show(parseBoxes([["1", "+", "2"], "*", "3"]).result)).toBe(
      "(paren(1+2)*3)",
    );
  });

  test.each<[string, Item[]]>([
    ["is incomplete", ["1", "*", ["2", "+"]]],
    ["is empty", ["1", "*", []]],
  ])("a nested source that %s doesn't parse", (_, source) => {
    expect(parseBoxes(source).result).toBeUndefined();
  });

  test("results in a nested source have ranges in it, after the steps into it", () => {
    const parsed = parseBoxes(["1", "*", ["2", "+", ["3"]]]);
    const product = parsed.result as Extract<Expr, { op: string }>;
    const group = product.right as Extract<Expr, { paren: Expr }>;
    const sum = group.paren as Extract<Expr, { op: string }>;
    const inner = sum.right as Extract<Expr, { paren: Expr }>;
    expect(rangeOf(parsed, group)).toEqual({ path: [], start: 2, end: 3 });
    expect(rangeOf(parsed, sum)).toEqual({ path: [2], start: 0, end: 3 });
    expect(rangeOf(parsed, sum.left)).toEqual({ path: [2], start: 0, end: 1 });
    expect(rangeOf(parsed, inner)).toEqual({ path: [2], start: 2, end: 3 });
    expect(rangeOf(parsed, inner.paren)).toEqual({
      path: [2, 2],
      start: 0,
      end: 1,
    });
  });

  test("the reader's gap is where the next item starts", () => {
    const gaps: number[] = [];
    const spy: BoxParselet = defineLeafParselet({
      parse(reader) {
        gaps.push(reader.gap);
        return undefined;
      },
    });
    parse(["1", "+", ["2"]], [spy, ...boxes], undefined);
    expect(gaps).toEqual([0, 2, 0]);
  });

  describe("that don't parse", () => {
    /** `+` that says its operand is missing when none follows. */
    const strictPlus: BoxParselet = defineInfixParselet({
      bindingPower: 10,
      associativity: "left",
      parse(reader, left) {
        if (reader.consume((i) => i === "+") === undefined) return undefined;
        const right = reader.parseRight();
        if (right === undefined) return reader.decline("missingOperand");
        return { op: "+", left, right };
      },
    });
    const strictBoxes = [digit, box, strictPlus];

    test.each<[string, Item[], { kind: string; range: unknown }]>([
      [
        "an empty nested source is empty",
        ["1", "+", []],
        { kind: "empty", range: { path: [2], start: 0, end: 0 } },
      ],
      [
        "a nested source stuck before its end is unexpected there",
        ["1", "+", ["2", "?"]],
        { kind: "unexpected", range: { path: [2], start: 1, end: 2 } },
      ],
      [
        "an issue inside a nested source is the innermost one",
        ["1", "+", ["2", "+"]],
        { kind: "missingOperand", range: { path: [2], start: 1, end: 2 } },
      ],
      [
        "issues are found in nested sources of nested sources",
        [[[]]],
        { kind: "empty", range: { path: [0, 0], start: 0, end: 0 } },
      ],
    ])("%s", (_, source, issue) => {
      const parsed = parse(source, strictBoxes, undefined);
      expect(parsed.result).toBeUndefined();
      expect(parsed.issues).toEqual([issue]);
    });
  });
});

// Issues: what a parselet declines with, and what the core records itself.

const range = (start: number, end: number) => ({ path: [], start, end });

/** An infix operator that says its operand is missing when none follows. */
const strict = (op: string, bindingPower: number): CalcParselet =>
  defineInfixParselet({
    bindingPower,
    associativity: "left",
    parse(reader, left) {
      if (reader.consume((c) => c === op) === undefined) return undefined;
      const right = reader.parseRight();
      if (right === undefined) return reader.decline("missingOperand");
      return { op, left, right };
    },
  });

const strictPlus = strict("+", 10);

describe("declining with an issue", () => {
  test("gives an issue of the parselet's kind, for what it consumed", () => {
    const parsed = calc("12+", [number, strictPlus]);
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues).toEqual([
      { kind: "missingOperand", range: range(2, 3) },
    ]);
    expect(parsed.fragments).toEqual([
      { result: { num: 12 }, range: range(0, 2) },
    ]);
  });

  /** `(` and what follows, up to a `)` that has to be there. */
  const paren: CalcParselet = defineLeafParselet({
    parse(reader) {
      if (reader.consume((c) => c === "(") === undefined) return undefined;
      const inner = reader.parseRight();
      if (inner === undefined) return undefined;
      if (reader.consume((c) => c === ")") === undefined) {
        return reader.decline("unmatchedBracket");
      }
      return { paren: inner };
    },
  });

  /** `#` is recognized, but nothing can be made of it. */
  const unsupportedHash: CalcParselet = defineLeafParselet({
    parse(reader) {
      if (reader.consume((c) => c === "#") === undefined) return undefined;
      return reader.decline("unsupported");
    },
  });

  /** `?` is zero. */
  const questionAsZero: CalcParselet = defineLeafParselet({
    parse: (reader) =>
      reader.consume((c) => c === "?") === undefined ? undefined : { num: 0 },
  });

  /** `?` is recognized, but nothing can be made of it. */
  const unsupportedQuestion: CalcParselet = defineLeafParselet({
    parse(reader) {
      if (reader.consume((c) => c === "?") === undefined) return undefined;
      return reader.decline("unsupported");
    },
  });

  test("an issue of any kind a parselet names", () => {
    const parsed = calc("(1+2", [paren, number, strictPlus]);
    expect(parsed.issues).toEqual([
      { kind: "unmatchedBracket", range: range(0, 4) },
    ]);
    expect(parsed.fragments.map((f) => [show(f.result), f.range])).toEqual([
      ["(1+2)", range(1, 4)],
    ]);
  });

  test("only the innermost issue is reported", () => {
    // The bracket is unmatched because the `+` has no operand, and only the
    // `+` is reported.
    const parsed = calc("(1+", [paren, number, strictPlus]);
    expect(parsed.issues).toEqual([
      { kind: "missingOperand", range: range(2, 3) },
    ]);
    expect(parsed.fragments).toEqual([
      { result: { num: 1 }, range: range(1, 2) },
    ]);
  });

  test("an operand that declines with an issue hides its operator's", () => {
    const parsed = calc("1+#", [unsupportedHash, number, strictPlus]);
    expect(parsed.issues).toEqual([
      { kind: "unsupported", range: range(2, 3) },
    ]);
    expect(parsed.fragments).toEqual([
      { result: { num: 1 }, range: range(0, 1) },
    ]);
  });

  test("an issue doesn't count once another parselet gets past it", () => {
    const parsed = calc("?+", [
      unsupportedQuestion,
      questionAsZero,
      strictPlus,
    ]);
    expect(parsed.issues).toEqual([
      { kind: "missingOperand", range: range(1, 2) },
    ]);
  });

  test("an issue doesn't count when the parselet doesn't decline", () => {
    const changesItsMind: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "?") === undefined) return undefined;
        reader.decline("unsupported");
        return { num: 0 };
      },
    });
    expect(calc("?+", [changesItsMind, plus]).issues).toEqual([
      { kind: "unexpected", range: range(1, 2) },
    ]);
  });
});

describe("skipping and continuing", () => {
  test("the item the parse is stuck on is skipped, and a new fragment starts after it", () => {
    const parsed = calc("1+2?3*4");
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues).toEqual([{ kind: "unexpected", range: range(3, 4) }]);
    expect(parsed.fragments.map((f) => [show(f.result), f.range])).toEqual([
      ["(1+2)", range(0, 3)],
      ["(3*4)", range(4, 7)],
    ]);
  });

  test.each([
    ["?1", [range(0, 1)], [range(1, 2)]],
    ["1?", [range(1, 2)], [range(0, 1)]],
    ["1??2", [range(1, 2), range(2, 3)], [range(0, 1), range(3, 4)]],
    ["?", [range(0, 1)], []],
    [
      "1?2?3",
      [range(1, 2), range(3, 4)],
      [range(0, 1), range(2, 3), range(4, 5)],
    ],
  ])(
    "in %s, every stuck item is an issue between fragments",
    (text, issues, fragments) => {
      const parsed = calc(text);
      expect(parsed.issues).toEqual(
        issues.map((issueRange) => ({ kind: "unexpected", range: issueRange })),
      );
      expect(parsed.fragments.map((f) => f.range)).toEqual(fragments);
    },
  );

  test("an item in an issue already reported isn't reported again", () => {
    /** `()` with nothing between, which is `empty`. */
    const emptyParens: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "(") === undefined) return undefined;
        if (reader.consume((c) => c === ")") === undefined) return undefined;
        return reader.decline("empty");
      },
    });
    // After the `(` is skipped, the parse is stuck on the `)`, which is in
    // the `empty` issue.
    const parsed = calc("1+()", [emptyParens, ...calculator]);
    expect(parsed.issues).toEqual([{ kind: "empty", range: range(2, 4) }]);
    expect(parsed.fragments.map((f) => f.range)).toEqual([range(0, 1)]);
  });

  describe("past everything the stuck parselet took itself", () => {
    /** A single letter other than `f` is a name. */
    const letter: CalcParselet = defineLeafParselet({
      parse(reader) {
        const name = reader.consume((c) => c >= "g" && c <= "z");
        return name === undefined ? undefined : { name };
      },
    });
    /** `fn` takes the operand after it, and is missing one without it. */
    const fn: CalcParselet = defineLeafParselet({
      parse(reader) {
        if (reader.consume((c) => c === "f") === undefined) return undefined;
        if (reader.consume((c) => c === "n") === undefined) return undefined;
        const operand = reader.parseRight({ bindingPower: 25 });
        if (operand === undefined) return reader.decline("missingOperand");
        return { pre: "fn", operand };
      },
    });
    const parselets = [fn, letter, ...calculator];

    test.each([
      // Not `n` after skipping the `f`: the `n` is part of the name.
      ["fn", [["missingOperand", range(0, 2)]], []],
      [
        "fn?1",
        [
          ["missingOperand", range(0, 2)],
          ["unexpected", range(2, 3)],
        ],
        [range(3, 4)],
      ],
      ["2+fn", [["missingOperand", range(2, 4)]], [range(0, 1)]],
    ])("in %s", (text, issues, fragments) => {
      const parsed = calc(text, parselets);
      expect(parsed.issues).toEqual(
        issues.map(([kind, issueRange]) => ({ kind, range: issueRange })),
      );
      expect(parsed.fragments.map((f) => f.range)).toEqual(fragments);
    });

    test("but not past what it parsed inside it", () => {
      // The `(` is skipped, and what follows it is a fragment.
      const paren: CalcParselet = defineLeafParselet({
        parse(reader) {
          if (reader.consume((c) => c === "(") === undefined) return undefined;
          const inner = reader.parseRight();
          if (inner === undefined) return undefined;
          if (reader.consume((c) => c === ")") === undefined) {
            return reader.decline("unmatchedBracket");
          }
          return { paren: inner };
        },
      });
      const parsed = calc("(1+2", [paren, ...calculator]);
      expect(parsed.fragments.map((f) => f.range)).toEqual([range(1, 4)]);
    });
  });

  test("a fragment's results all have ranges", () => {
    const parsed = calc("1?2+3");
    const sum = parsed.fragments[1]!.result as Extract<Expr, { op: string }>;
    expect(rangeOf(parsed, sum)).toEqual(range(2, 5));
    expect(rangeOf(parsed, sum.left)).toEqual(range(2, 3));
    expect(rangeOf(parsed, sum.right)).toEqual(range(4, 5));
  });
});

describe("infix parselets with an operator test", () => {
  /**
   * AI-GENERATED DESCRIPTION: `×` or `*`: either is a product, written as it
   * was typed.
   */
  const product: CalcParselet = defineInfixParselet({
    bindingPower: 20,
    associativity: "left",
    operator: (c) => c === "×" || c === "*",
    parse(reader, left, written) {
      const right = reader.parseRight();
      return right && { op: written, left, right };
    },
  });

  test("parse gets the operator the core consumed", () => {
    expect(show(calc("2×3*4", [number, plus, product]).result)).toBe(
      "((2×3)*4)",
    );
  });

  test.each([
    ["×3", [range(0, 1)], [range(1, 2)]],
    ["2+*3", [range(2, 3)], [range(0, 1), range(3, 4)]],
  ])(
    "a leading operator in %s is a missingOperand issue",
    (text, issueRanges, fragmentRanges) => {
      const parsed = calc(text, [number, plus, product]);
      expect(parsed.issues).toEqual(
        issueRanges.map((r) => ({ kind: "missingOperand", range: r })),
      );
      expect(parsed.fragments.map((f) => f.range)).toEqual(fragmentRanges);
    },
  );

  test("an operator right after an operand isn't missing its left", () => {
    // The juxtaposition is tried first and finds the first `×` where its
    // right operand would start. Only the second `×` has nothing on its left.
    const sideBySide: CalcParselet = defineJuxtapositionParselet({
      bindingPower: 20,
      combine: (left, right) => ({ op: "·", left, right }),
    });
    const parsed = calc("2××3", [number, sideBySide, product]);
    expect(parsed.issues).toEqual([
      { kind: "missingOperand", range: range(2, 3) },
    ]);
  });

  test("an operator test doesn't report what a starter can parse", () => {
    const negative: CalcParselet = definePrefixParselet({
      bindingPower: 25,
      parse(reader) {
        if (reader.consume((c) => c === "*") === undefined) return undefined;
        const operand = reader.parseRight();
        return operand && { pre: "*", operand };
      },
    });
    expect(show(calc("*3", [number, negative, product]).result)).toBe("(*3)");
  });

  test("a type guard narrows what consume returns", () => {
    type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
    const digit = defineLeafParselet<string, number, undefined>({
      parse(reader) {
        const consumed = reader.consume((c): c is Digit => isDigit(c));
        expectTypeOf(consumed).toEqualTypeOf<Digit | undefined>();
        return consumed === undefined ? undefined : Number(consumed);
      },
    });
    expect(parse([..."7"], [digit], undefined).result).toBe(7);
  });

  test("without an operator test, a leading operator is unexpected", () => {
    expect(calc("+3").issues).toEqual([
      { kind: "unexpected", range: range(0, 1) },
    ]);
  });
});
