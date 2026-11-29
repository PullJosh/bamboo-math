import { describe, expect, test } from "vitest";
import {
  add,
  call,
  constants,
  defaultFunctions,
  integer,
  multiply,
  symbol,
  type Context,
  type FunctionDeclaration,
} from "@math-libraries/structs";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  screenReader,
  type InputConfig,
  type RunReader,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import {
  defaultGrammar,
  parseStructs,
  resolveGrammar,
  type Grammar,
  type GrammarPiece,
  type Strand,
} from "@math-libraries/strands";
import { defaultNameReader, defineNameReader } from "./run-readers.js";
import { replace } from "../../compose.js";
import { charBead } from "../typing/index.js";
import { fractionBead } from "../fractions/index.js";
import { chars } from "../../fixtures/index.js";

// Names read aloud as the grammar parses them (ADR 0031): the name reader
// finds names with the grammar's `names` and the structs context's function
// names (root ADR 0002), and says functions as the `screenReader` plugin's
// `spokenFunctions` say them.

/** A function called with or without parentheses, as `sin x`. */
const optional = (name: string): FunctionDeclaration => ({
  name,
  parenthesesRequired: false,
});
/** A context with the default functions and these. */
const withFunctions = (...names: string[]): Context => ({
  functions: [...defaultFunctions, ...names.map(optional)],
});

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
  structsContext?: Context,
): string {
  const config: InputConfig = {
    ...resolvePlugins([readsWith(runReaders)()]),
    ...(grammar && { grammar }),
  };
  return readAloud(contents, config, {
    verbosity: "verbose",
    ...(structsContext && { structsContext }),
  });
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
    const context = { functions: [optional("ab"), optional("abc")] };
    const reader = defineNameReader({ ab: "short", abc: "long" });
    expect(read(chars("abcab"), [reader], grammarOf(), context)).toBe(
      "long short",
    );
  });

  test("a function with no spoken form is read as it's typed", () => {
    expect(
      read(
        chars("lcmx"),
        [defaultNameReader],
        grammarOf(),
        withFunctions("lcm"),
      ),
    ).toBe("lcm x");
  });

  test("changing the structs context re-reads runs of letters", () => {
    expect(read(chars("lcmx"))).toBe("l c m x");
    const context = withFunctions("lcm");
    expect(read(chars("lcmx"), [defaultNameReader], grammarOf(), context)).toBe(
      "lcm x",
    );
    const noFunctions = { functions: [] };
    expect(
      read(chars("sinx"), [defaultNameReader], grammarOf(), noFunctions),
    ).toBe("s i n x");
  });
});

describe("the grammar and the screen reader together", () => {
  /** The config of `defaults()`, with `screenReader` set up, and a grammar. */
  const configOf = (
    grammar: Grammar,
    spokenFunctions?: Record<string, string | null>,
  ): InputConfig => ({
    ...resolvePlugins([
      defaults(),
      ...(spokenFunctions ? [replace(screenReader({ spokenFunctions }))] : []),
    ]),
    grammar,
  });
  const parse = (
    config: InputConfig,
    contents: Strand,
    structsContext: Context = {},
  ) => parseStructs(contents, config.grammar!.parselets, structsContext).result;
  const readIn = (
    config: InputConfig,
    contents: Strand,
    structsContext: Context = {},
  ) => readAloud(contents, config, { verbosity: "verbose", structsContext });

  test("a declared symbol is parsed and read as one symbol", () => {
    const config = configOf(
      grammarOf([defaultGrammar({ names: { symbols: ["cost"] } })]),
    );
    expect(parse(config, chars("cost+1"))).toEqual(
      add(symbol("cost"), integer(1)),
    );
    expect(readIn(config, chars("cost"))).toBe("cost");
  });

  test("a function the context adds is parsed by the grammar and said by the screen reader", () => {
    const config = configOf(grammarOf(), { lcm: "L C M" });
    const context = withFunctions("lcm");
    expect(parse(config, chars("lcm(4,6)"), context)).toEqual(
      call(symbol("lcm"), integer(4), integer(6)),
    );
    expect(readIn(config, chars("lcmx"), context)).toBe("L C M x");
  });

  test("a spoken form for a name the context doesn't declare is never said", () => {
    const config = configOf(grammarOf(), { lcm: "L C M" });
    expect(readIn(config, chars("lcm"))).toBe("l c m");
  });

  test.each<[string, Record<string, string | null>, string, string]>([
    ["keeps the defaults", {}, "sinx+lnx", "sine x plus natural log x"],
    ["adds a function", { sgn: "sign" }, "sgnx+sinx", "sign x plus sine x"],
    ["replaces a default", { ln: "L N" }, "lnx+sinx", "L N x plus sine x"],
    [
      "removes a default with null",
      { sin: null },
      "sinx+lnx",
      "sin x plus natural log x",
    ],
  ])("spokenFunctions %s", (_name, spokenFunctions, text, expected) => {
    const config = configOf(grammarOf(), spokenFunctions);
    expect(readIn(config, chars(text), withFunctions("sgn"))).toBe(expected);
  });

  test("a function the context leaves out is letters to both", () => {
    const config = configOf(grammarOf());
    const context = {
      functions: defaultFunctions.filter(({ name }) => name !== "log"),
    };
    expect(parse(config, chars("logx"), context)).toEqual(
      multiply.implicit(symbol("l"), symbol("o"), symbol("g"), symbol("x")),
    );
    expect(readIn(config, chars("logx"), context)).toBe("l o g x");
  });

  test("∞ parses as infinity", () => {
    expect(parse(configOf(grammarOf()), chars("∞"))).toEqual(
      constants.infinity,
    );
  });
});
