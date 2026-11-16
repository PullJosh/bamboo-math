import { describe, expect, test } from "vitest";
import {
  add,
  call,
  constant,
  integer,
  multiply,
  symbol,
} from "@math-libraries/structs";
import {
  charBead,
  defaultGrammar,
  defaultNameReader,
  defaults,
  defaultSpokenFunctions,
  defineNameReader,
  definePlugin,
  fractionBead,
  knownFunctions,
  parseStructs,
  readAloud,
  replace,
  resolveGrammar,
  resolvePlugins,
  screenReader,
  type Grammar,
  type GrammarPiece,
  type InputConfig,
  type RunReader,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";

// Names read aloud as the grammar parses them (ADR 0031): the name reader
// finds names with the grammar's `names`, and says functions as the
// `screenReader` plugin's `spokenFunctions` say them.

const grammarOf = (pieces: readonly GrammarPiece[] = [defaultGrammar()]) =>
  resolveGrammar(pieces);

/** An input of chars and fractions, read with these run readers. */
const readsWith = (runReaders: readonly RunReader[]) =>
  definePlugin("reads", () => ({
    beads: [charBead, fractionBead],
    runReaders,
  }));

function read(
  contents: Strand,
  runReaders: readonly RunReader[] = [defaultNameReader],
  grammar: Grammar | null = grammarOf(),
): string {
  const config: InputConfig = {
    ...resolvePlugins([readsWith(runReaders)()]),
    ...(grammar && { grammar }),
  };
  return readAloud(contents, config, { verbosity: "verbose" });
}

describe("function names", () => {
  test.each([
    ["sinx", "sine x"],
    ["cos(x)", "cosine left parenthesis x right parenthesis"],
    ["tanθ", "tangent theta"],
    ["sec+csc+cot", "secant plus cosecant plus cotangent"],
    ["arcsin", "arc sine"],
    ["arccos+arctan", "arc cosine plus arc tangent"],
    ["log+ln", "log plus natural log"],
    ["exp", "exp"],
    ["xsiny", "x sine y"],
    ["cost", "cosine t"],
    ["Sin", "cap S i n"],
    ["si", "s i"],
    ["sinh", "hyperbolic sine"],
    ["sinhx", "hyperbolic sine x"],
  ])("%s reads as %s", (text, expected) => {
    expect(read(chars(text))).toBe(expected);
  });

  test("every known function has a spoken form", () => {
    expect(Object.keys(defaultSpokenFunctions)).toEqual([...knownFunctions]);
  });

  test("with no grammar, no names are read", () => {
    expect(read(chars("sinx"), [defaultNameReader], null)).toBe("s i n x");
  });

  test("declared symbols win, as they do in parsing", () => {
    const grammar = grammarOf([
      defaultGrammar({ names: { symbols: ["cost"] } }),
    ]);
    expect(read(chars("cost+cos"), [defaultNameReader], grammar)).toBe(
      "cost plus cosine",
    );
    expect(parseStructs(chars("cost"), grammar.parselets, {}).result).toEqual(
      symbol("cost"),
    );
  });

  test("the longest name at a position wins", () => {
    const grammar = grammarOf([
      defaultGrammar({ names: { functions: ["ab", "abc"] } }),
    ]);
    const reader = defineNameReader({ ab: "short", abc: "long" });
    expect(read(chars("abcab"), [reader], grammar)).toBe("long short");
  });

  test("a function with no spoken form is read as it's typed", () => {
    const grammar = grammarOf([
      defaultGrammar({ names: { functions: [...knownFunctions, "lcm"] } }),
    ]);
    expect(read(chars("lcmx"), [defaultNameReader], grammar)).toBe("lcm x");
  });
});

describe("the grammar and the screen reader together", () => {
  /** The config of `defaults()`, with `screenReader` set up, and a grammar. */
  const configOf = (
    grammar: Grammar,
    spokenFunctions?: Record<string, string>,
  ): InputConfig => ({
    ...resolvePlugins([
      defaults(),
      ...(spokenFunctions ? [replace(screenReader({ spokenFunctions }))] : []),
    ]),
    grammar,
  });
  const parse = (config: InputConfig, contents: Strand) =>
    parseStructs(contents, config.grammar!.parselets, {}).result;
  const readIn = (config: InputConfig, contents: Strand) =>
    readAloud(contents, config, { verbosity: "verbose" });

  test("the grammar's constants choose what e is", () => {
    const config = configOf(
      grammarOf([defaultGrammar({ names: { constants: [] } })]),
    );
    expect(parse(config, chars("e"))).toEqual(symbol("e"));
  });

  test("a declared symbol is parsed and read as one symbol", () => {
    const config = configOf(
      grammarOf([defaultGrammar({ names: { symbols: ["cost"] } })]),
    );
    expect(parse(config, chars("cost+1"))).toEqual(
      add(symbol("cost"), integer(1)),
    );
    expect(readIn(config, chars("cost"))).toBe("cost");
  });

  test("an added function is parsed by the grammar and said by the screen reader", () => {
    const config = configOf(
      grammarOf([
        defaultGrammar({ names: { functions: [...knownFunctions, "lcm"] } }),
      ]),
      { ...defaultSpokenFunctions, lcm: "L C M" },
    );
    expect(parse(config, chars("lcm(4,6)"))).toEqual(
      call(symbol("lcm"), integer(4), integer(6)),
    );
    expect(readIn(config, chars("lcmx"))).toBe("L C M x");
  });

  test("a spoken form for a name the grammar doesn't parse is never said", () => {
    const config = configOf(grammarOf(), {
      ...defaultSpokenFunctions,
      lcm: "L C M",
    });
    expect(readIn(config, chars("lcm"))).toBe("l c m");
  });

  test("a function the grammar leaves out is letters to both", () => {
    const config = configOf(
      grammarOf([
        defaultGrammar({
          names: { functions: knownFunctions.filter((f) => f !== "log") },
        }),
      ]),
    );
    expect(parse(config, chars("logx"))).toEqual(
      multiply.implicit(symbol("l"), symbol("o"), symbol("g"), symbol("x")),
    );
    expect(readIn(config, chars("logx"))).toBe("l o g x");
  });

  test("∞ parses as infinity", () => {
    expect(parse(configOf(grammarOf()), chars("∞"))).toEqual(
      constant("infinity"),
    );
  });
});
