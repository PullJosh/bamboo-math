import { describe, expect, test } from "vitest";
import {
  abs,
  add,
  call,
  constant,
  constants,
  divide,
  integer,
  eq,
  grouped,
  multiply,
  negate,
  power,
  subtract,
  tuple,
  symbol,
  defaultFunctions,
  type Context,
  type FunctionDeclaration,
  type Node,
} from "@math-libraries/structs";
import {
  bead,
  defaultNameParselet,
  defineNameParselet,
  parseStructs,
  subsup,
  type Strand,
  type StructsParselet,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Letters, constants and functions (#160), through `parseStructs`. Expected
// structs are written by hand from #150's defaults. Beads hold no spaces, so
// `sin x` is typed as `sinx`.

/** A function called only with parentheses, as `f(x)`. */
const required = (name: string): FunctionDeclaration => ({
  name,
  parenthesesRequired: true,
});
/** A function called with or without parentheses, as `sin x`. */
const optional = (name: string): FunctionDeclaration => ({
  name,
  parenthesesRequired: false,
});

/**
 * The beads written by `text`, where `²` is a script bead with superscript 2
 * and `₂` one with subscript 2.
 */
function beads(text: string): Strand {
  return text.split(/(²|₂)/).flatMap((part) => {
    if (part === "²") return [bead(subsup, {}, { sup: chars("2") })];
    if (part === "₂") return [bead(subsup, {}, { sub: chars("2") })];
    return chars(part);
  });
}

const parsed = (text: string, context: Context = {}) =>
  parseStructs(beads(text), defaultGrammarParselets, context);

/** The default parselets, with `names` in place of the default name parselet. */
const withNames = (names: StructsParselet) =>
  defaultGrammarParselets.map((parselet) =>
    parselet === defaultNameParselet ? names : parselet,
  );

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

const x = symbol("x");

const y = symbol("y");

const sin = constant("sin");

const cos = constant("cos");

describe("letters", () => {
  test.each<[string, Node]>([
    ["x", symbol("x")],
    ["θ", symbol("θ")],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });
});

describe("function names", () => {
  test.each<[string, Node]>([
    ["sinx", call.bare(sin, x)],
    ["sin(x)", call(sin, x)],
    [
      "sin2x+1",
      add(call.bare(sin, multiply.implicit(integer(2), x)), integer(1)),
    ],
    ["sin(x)y", multiply.implicit(call(sin, x), y)],
    ["sinxcosx", multiply.implicit(call.bare(sin, x), call.bare(cos, x))],
    ["sinxy", call.bare(sin, multiply.implicit(x, y))],
    ["sinx-1", subtract(call.bare(sin, x), integer(1))],
    ["sin-x", call.bare(sin, negate(x))],
    ["sinx=1", eq(call.bare(sin, x), integer(1))],
    ["sinx,y", tuple.bare(call.bare(sin, x), y)],
    ["sinx×2", multiply.times(call.bare(sin, x), integer(2))],
    ["sinx÷2", divide.obelus(call.bare(sin, x), integer(2))],
    [
      "sin2x÷2",
      divide.obelus(
        call.bare(sin, multiply.implicit(integer(2), x)),
        integer(2),
      ),
    ],
    [
      "6÷2sinx",
      divide.obelus(
        integer(6),
        multiply.implicit(integer(2), call.bare(sin, x)),
      ),
    ],
    ["sinx²", call.bare(sin, power(x, integer(2)))],
    ["sin(x)²", power(call(sin, x), integer(2))],
    ["xsinx", multiply.implicit(x, call.bare(sin, x))],
    ["2sinx", multiply.implicit(integer(2), call.bare(sin, x))],
    ["sincosx", call.bare(sin, call.bare(cos, x))],
    ["sin(x+1)", call(sin, add(x, integer(1)))],
    ["sin(x)+1", add(call(sin, x), integer(1))],
    ["sinθ", call.bare(sin, symbol("θ"))],
    ["arcsinx", call.bare(constant("arcsin"), x)],
    ["cost", call.bare(cos, symbol("t"))],
    ["lnx", call.bare(constant("ln"), x)],
    ["Sinx", multiply.implicit(symbol("S"), constant("i"), symbol("n"), x)],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });
});

describe("function names and absolute value bars", () => {
  test.each<[string, Node]>([
    ["sin|x|", call.bare(sin, abs(x))],
    ["|sinx|", abs(call.bare(sin, x))],
    ["|sinx|+1", add(abs(call.bare(sin, x)), integer(1))],
    ["|sinx|y", multiply.implicit(abs(call.bare(sin, x)), y)],
    ["sin|x|y", call.bare(sin, multiply.implicit(abs(x), y))],
    ["sinx|y|", call.bare(sin, multiply.implicit(x, abs(y)))],
    ["|sin|x||", abs(call.bare(sin, abs(x)))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });
});

describe("function names that don't parse", () => {
  test.each([
    ["sin", "missingOperand", range(0, 3)],
    // The innermost issue: the `+` is missing what's on its left.
    ["sin+1", "missingOperand", range(3, 4)],
    ["sin()", "empty", range(0, 5)],
    ["sin(x", "unmatchedBracket", range(0, 5)],
  ])("%s is %s", (text, kind, expected) => {
    expect(parsed(text).issues).toEqual([{ kind, range: expected }]);
  });

  test.each<[string, [Node, ReturnType<typeof range>][]]>([
    // Not `in`: the parse skips all of the name it's stuck on.
    ["sin", []],
    ["sin+1", [[integer(1), range(4, 5)]]],
    ["2sin", [[integer(2), range(0, 1)]]],
  ])("the fragments of %s", (text, fragments) => {
    expect(parsed(text).fragments.map((f) => [f.result, f.range])).toEqual(
      fragments,
    );
  });
});

describe("source ranges of a call", () => {
  test("the factors of the argument of sin 2x + 1 have their own ranges", () => {
    // The product itself is built by the function's parselet, so it has no
    // range of its own and borrows the call's.
    const { rangeAt } = parsed("sin2x+1");
    expect(rangeAt(["args", 0])).toEqual(range(0, 5));
    expect(rangeAt(["args", 0, "args", 0, "args", 0])).toEqual(range(3, 4));
    expect(rangeAt(["args", 0, "args", 0, "args", 1])).toEqual(range(4, 5));
  });

  test("the function in sin x has its own range", () => {
    const { rangeAt, nodeAround } = parsed("sinx");
    expect(rangeAt(["function"])).toEqual(range(0, 3));
    expect(rangeAt(["args", 0])).toEqual(range(3, 4));
    expect(nodeAround({ path: [], gap: 1 })?.path).toEqual(["function"]);
  });

  test("π is the shared constant", () => {
    expect(parsed("π").result).toBe(constants.pi);
    expect(parsed("e").result).toBe(constants.e);
    expect(parsed("sinx").result).toMatchObject({ function: constants.sin });
  });

  test("the function in a call that needs parentheses has its own range", () => {
    const { rangeAt } = parsed("lcm(a,b)", {
      functions: [...defaultFunctions, required("lcm")],
    });
    expect(rangeAt(["function"])).toEqual(range(0, 3));
    expect(rangeAt(["args", 0])).toEqual(range(4, 5));
  });

  test("what's in the parentheses has its own range", () => {
    const { rangeAt } = parsed("sin(x+1)");
    expect(rangeAt([])).toEqual(range(0, 8));
    expect(rangeAt(["args", 0])).toEqual(range(4, 7));
  });
});

describe("declared multi-letter symbol names", () => {
  const speed = symbol("speed");
  const cost = symbol("cost");
  const names = defineNameParselet({ symbols: ["speed", "cost"] });
  const declared = (text: string, context: Context = {}) =>
    parseStructs(beads(text), withNames(names), context);

  test.each<[string, Node]>([
    ["speed", speed],
    ["2speed", multiply.implicit(integer(2), speed)],
    ["speedt", multiply.implicit(speed, symbol("t"))],
    [
      "spee",
      multiply.implicit(symbol("s"), symbol("p"), constant("e"), constant("e")),
    ],
    ["speed²", power(speed, integer(2))],
    ["sinspeed", call.bare(sin, speed)],
    ["cost", cost],
    ["sinxcost", call.bare(sin, multiply.implicit(x, cost))],
  ])("%s", (text, expected) => {
    expect(declared(text).result).toEqual(expected);
  });

  test("a declared name the context lists as a function is called", () => {
    const context: Context = { functions: [required("speed")] };
    expect(declared("speed(t)", context).result).toEqual(
      call(speed, symbol("t")),
    );
  });
});

describe("constants", () => {
  test.each<[string, Node]>([
    ["π", constant("pi")],
    ["∞", constant("infinity")],
    ["e", constant("e")],
    ["i", constant("i")],
    ["2πr", multiply.implicit(integer(2), constant("pi"), symbol("r"))],
    ["e²", power(constant("e"), integer(2))],
    ["-∞", negate(constant("infinity"))],
    ["2∞", multiply.implicit(integer(2), constant("infinity"))],
    ["sin∞", call.bare(sin, constant("infinity"))],
    ["π∞", multiply.implicit(constant("pi"), constant("infinity"))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each<[string, Node]>([
    ["e", symbol("e")],
    ["i", constant("i")],
    ["π", constant("pi")],
  ])("with a context's constants of only i, %s", (text, expected) => {
    const context: Context = { constants: ["i"] };
    expect(
      parseStructs(beads(text), defaultGrammarParselets, context).result,
    ).toEqual(expected);
  });

  const e = symbol("e");
  const i = symbol("i");
  test.each<[string, Context, Node]>([
    ["e", { variables: [{ symbol: e }] }, e],
    ["i", { constants: ["e", "i"], variables: [{ symbol: i }] }, i],
    ["e(x)", { functions: [required("e")] }, call(e, x)],
    ["e", { variables: [{ symbol: symbol("e", integer(1)) }] }, constant("e")],
    ["i", { constants: ["e", "i"] }, constant("i")],
  ])("%s in the context %j", (text, context, expected) => {
    expect(
      parseStructs(beads(text), defaultGrammarParselets, context).result,
    ).toEqual(expected);
  });
});

describe("symbols that name functions", () => {
  const f = symbol("f");
  const functions: Context = {
    functions: [...defaultFunctions, required("f")],
  };
  test.each<[string, Node]>([
    ["f(x)", call(f, x)],
    ["f(x,y)", call(f, x, y)],
    ["fx", multiply.implicit(f, x)],
    ["f(x)y", multiply.implicit(call(f, x), y)],
    ["2f(x)", multiply.implicit(integer(2), call(f, x))],
    ["f(x)²", power(call(f, x), integer(2))],
    ["f(x)+1", add(call(f, x), integer(1))],
    ["sinxf(x)", multiply.implicit(call.bare(sin, x), call(f, x))],
    ["g(x)", multiply.implicit(symbol("g"), grouped(x))],
  ])("with f listed, %s", (text, expected) => {
    expect(parsed(text, functions).result).toEqual(expected);
  });

  test.each<[string, Node]>([
    ["f(x)", multiply.implicit(f, grouped(x))],
    ["fx", multiply.implicit(f, x)],
  ])("with nothing listed, %s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });
});

describe("a script on a function name", () => {
  const log = constant("log");
  test.each<[string, Node]>([
    ["sin²x", power.onFunction(call.bare(sin, x), integer(2))],
    ["sin²(x)", power.onFunction(call(sin, x), integer(2))],
    [
      "sin²x+1",
      add(power.onFunction(call.bare(sin, x), integer(2)), integer(1)),
    ],
    ["log₂x", call.bare(log, x, integer(2))],
    ["log₂(8)", call(log, integer(8), integer(2))],
    ["log(8,2)", call(log, integer(8), integer(2))],
    ["logx", call.bare(log, x)],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test("a subscript on any other function name is unsupported", () => {
    expect(parsed("sin₂x").issues).toEqual([
      { kind: "unsupported", range: range(0, 4) },
    ]);
  });
});

describe("function names", () => {
  test.each<[string, Node]>([
    ["sinhx", call.bare(constant("sinh"), x)],
    ["cosh(x)", call(constant("cosh"), x)],
    ["tanh²x", power.onFunction(call.bare(constant("tanh"), x), integer(2))],
  ])("%s calls a known hyperbolic function", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  const lcm = symbol("lcm");
  const given = (text: string) =>
    parsed(text, { functions: [optional("sin"), optional("lcm")] }).result;

  test.each<[string, Node]>([
    ["lcm(4,6)", call(lcm, integer(4), integer(6))],
    ["lcmx", call.bare(lcm, x)],
    ["lcm²x", power.onFunction(call.bare(lcm, x), integer(2))],
    ["sinx", call.bare(sin, x)],
  ])("%s calls a given name", (text, expected) => {
    expect(given(text)).toEqual(expected);
  });

  test("a name left out is letters", () => {
    expect(given("cosx")).toEqual(
      multiply.implicit(symbol("c"), symbol("o"), symbol("s"), x),
    );
  });

  test("a subscript on a given name is unsupported", () => {
    expect(given("lcm₂x")).toBeUndefined();
  });

  test("a declared symbol name wins over a function name", () => {
    const both = defineNameParselet({ symbols: ["lcm"] });
    const context: Context = { functions: [optional("lcm")] };
    const result = parseStructs(beads("lcm"), withNames(both), context).result;
    expect(result).toEqual(lcm);
  });

  test("changing the context re-splits runs of letters", () => {
    expect(parsed("lcmx").result).toEqual(
      multiply.implicit(symbol("l"), symbol("c"), symbol("m"), x),
    );
    const context: Context = {
      functions: [...defaultFunctions, optional("lcm")],
    };
    expect(parsed("lcmx", context).result).toEqual(call.bare(lcm, x));
  });

  test("a longer name that needs parentheses is one name in a run", () => {
    const area = symbol("area");
    const context: Context = {
      functions: [...defaultFunctions, required("area")],
    };
    expect(parsed("2area(r)", context).result).toEqual(
      multiply.implicit(integer(2), call(area, symbol("r"))),
    );
    expect(parsed("area", context).result).toEqual(area);
  });
});
