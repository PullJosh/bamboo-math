import { describe, expect, test } from "vitest";
import { add, integer, symbol } from "@math-libraries/structs";
import {
  charBead,
  defaultFunctionNameReader,
  defaultFunctionNames,
  defaults,
  defineFunctionNames,
  defineLetterParselet,
  definePlugin,
  fractionBead,
  functionNames,
  parseStructs,
  readAloud,
  resolvePlugins,
  type InputConfig,
  type RunReader,
  type Strand,
  type Verbosity,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";

// The `letters` plugin: its function names, read inside whole-expression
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
    ["sinh", "sine h"],
  ])("%s reads as %s", (text, expected) => {
    expect(read(chars(text), [defaultFunctionNameReader])).toBe(expected);
  });

  test("authors add names with defineFunctionNames", () => {
    const names = defineFunctionNames({
      ...defaultFunctionNames,
      sinh: "hyperbolic sine",
    });
    expect(read(chars("sinh+sin"), [names])).toBe("hyperbolic sine plus sine");
  });

  test("the default names are the names parsing finds", () => {
    expect(Object.keys(defaultFunctionNames)).toEqual([...functionNames]);
  });

  test("declared symbol names win, as they do in parsing", () => {
    const letters = { symbolNames: ["cost"] };
    const names = defineFunctionNames(defaultFunctionNames, letters);
    expect(read(chars("cost+cos"), [names])).toBe("cost plus cosine");
    const parsed = parseStructs(
      chars("cost"),
      [defineLetterParselet(letters)],
      {},
    );
    expect(parsed.result).toEqual(symbol("cost"));
  });

  test("the longest name at a position wins", () => {
    const names = defineFunctionNames({ ab: "short", abc: "long" });
    expect(read(chars("abcab"), [names])).toBe("long short");
  });
});

describe("letters options", () => {
  /** The contents parsed with a config's parselets. */
  const parse = (config: InputConfig, contents: Strand) =>
    parseStructs(contents, config.parselets!, {}).result;

  test("letters({ constants }) chooses the constants", () => {
    const config = resolvePlugins([defaults({ letters: { constants: [] } })]);
    expect(parse(config, chars("e"))).toEqual(symbol("e"));
  });

  test("letters({ symbolNames }) parses and reads a name as one symbol", () => {
    const config = resolvePlugins([
      defaults({ letters: { symbolNames: ["cost"] } }),
    ]);
    expect(parse(config, chars("cost+1"))).toEqual(
      add(symbol("cost"), integer(1)),
    );
    const reading = {
      verbosity: "verbose" as const,
    };
    expect(readAloud(chars("cost"), config, reading)).toBe("cost");
  });

  test("letters({ functionNames }) reads the given function names", () => {
    const config = resolvePlugins([
      defaults({ letters: { functionNames: { sinh: "hyperbolic sine" } } }),
    ]);
    const reading = {
      verbosity: "verbose" as const,
    };
    expect(readAloud(chars("sinh"), config, reading)).toBe("hyperbolic sine");
  });
});
