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
  defaultFunctions,
  defaults,
  defineNameParselet,
  definePlugin,
  fractionBead,
  knownFunctions,
  parseStructs,
  readAloud,
  resolvePlugins,
  type InputConfig,
  type RunReader,
  type Strand,
  type Verbosity,
} from "../../index.js";
import { defaultNameReader, nameReader } from "./index.js";
import { chars } from "../../fixtures/index.js";

// The `names` plugin: its function names, read inside whole-expression
// reading (#108), and its options.

/** The run readers of `defaults()`, in priority order. */
const builtInRunReaders = resolvePlugins([defaults()]).runReaders;

/** An input of chars and fractions, read with these run readers in order. */
const readsWith = (runReaders: readonly RunReader[]) =>
  definePlugin("reads", () => ({
    beads: [charBead, fractionBead],
    runReaders,
  }));

function read(
  contents: Strand,
  runReaders: readonly RunReader[] = builtInRunReaders,
  verbosity: Verbosity = "verbose",
): string {
  const config = resolvePlugins([readsWith(runReaders)()]);
  return readAloud(contents, config, { verbosity });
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
    expect(read(chars(text), [defaultNameReader])).toBe(expected);
  });

  test("the default functions are the known functions", () => {
    expect(Object.keys(defaultFunctions)).toEqual([...knownFunctions]);
  });

  test("declared symbols win, as they do in parsing", () => {
    const symbols = ["cost"];
    const reader = nameReader(defaultFunctions, symbols);
    expect(read(chars("cost+cos"), [reader])).toBe("cost plus cosine");
    const parsed = parseStructs(
      chars("cost"),
      [defineNameParselet({ symbols })],
      {},
    );
    expect(parsed.result).toEqual(symbol("cost"));
  });

  test("the longest name at a position wins", () => {
    const reader = nameReader({ ab: "short", abc: "long" });
    expect(read(chars("abcab"), [reader])).toBe("long short");
  });
});

describe("names options", () => {
  /** The contents parsed with a config's parselets. */
  const parse = (config: InputConfig, contents: Strand) =>
    parseStructs(contents, config.parselets!, {}).result;

  test("names({ constants }) chooses the constants", () => {
    const config = resolvePlugins([defaults({ names: { constants: [] } })]);
    expect(parse(config, chars("e"))).toEqual(symbol("e"));
  });

  test("names({ symbols }) parses and reads a name as one symbol", () => {
    const config = resolvePlugins([defaults({ names: { symbols: ["cost"] } })]);
    expect(parse(config, chars("cost+1"))).toEqual(
      add(symbol("cost"), integer(1)),
    );
    const reading = {
      verbosity: "verbose" as const,
    };
    expect(readAloud(chars("cost"), config, reading)).toBe("cost");
  });

  test("names({ functions }) parses and reads an added name alike", () => {
    const config = resolvePlugins([
      defaults({
        names: { functions: { ...defaultFunctions, lcm: "L C M" } },
      }),
    ]);
    expect(parse(config, chars("lcm(4,6)"))).toEqual(
      call(symbol("lcm"), integer(4), integer(6)),
    );
    expect(readAloud(chars("lcmx"), config, { verbosity: "verbose" })).toBe(
      "L C M x",
    );
  });

  test("names({ functions }) leaves a name out of both", () => {
    const { log: _, ...withoutLog } = defaultFunctions;
    const config = resolvePlugins([
      defaults({ names: { functions: withoutLog } }),
    ]);
    expect(parse(config, chars("logx"))).toEqual(
      multiply.implicit(symbol("l"), symbol("o"), symbol("g"), symbol("x")),
    );
    expect(readAloud(chars("logx"), config, { verbosity: "verbose" })).toBe(
      "l o g x",
    );
  });

  test("∞ parses without the symbols plugin", () => {
    const config = resolvePlugins([defaults({ symbols: false })]);
    expect(parse(config, chars("∞"))).toEqual(constant("infinity"));
  });
});
