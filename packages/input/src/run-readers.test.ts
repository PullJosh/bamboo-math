import { describe, expect, test } from "vitest";
import {
  bead,
  charBead,
  chunkBoundary,
  defaultFunctionNameReader,
  defaultFunctionNames,
  defaults,
  defineFunctionNames,
  defineLetterParselet,
  definePlugin,
  fraction,
  fractionBead,
  functionNames,
  mixedNumberReader,
  negativeReader,
  numberReader,
  parseStructs,
  readAloud,
  resolvePlugins,
  type Bead,
  type InputConfig,
  type EditDirection,
  type RunReader,
  type Strand,
  type Verbosity,
} from "./index.js";
import { symbol } from "@math-libraries/structs";
import { chars } from "./fixtures/index.js";

// The built-in run readers (#108), read inside whole-expression reading.
// Expected strings are written by hand from #108's resolution.

/** The run readers of `defaults()`, in priority order. */
const builtInRunReaders = resolvePlugins([defaults()]).runReaders;

/** An input of chars and fractions, read with these run readers in order. */
const readsWith = (runReaders: readonly RunReader[]) =>
  definePlugin("reads", () => ({
    beads: [charBead, fractionBead],
    runReaders,
  }));

const frac = (numerator: Strand, denominator: Strand) =>
  bead(fraction, {}, { numerator, denominator });

function read(
  contents: Strand,
  runReaders: readonly RunReader[] = builtInRunReaders,
  verbosity: Verbosity = "verbose",
): string {
  const config = resolvePlugins([readsWith(runReaders)()]);
  return readAloud(contents, config, { verbosity });
}

describe("numbers", () => {
  test("a run of digits is one numeral", () => {
    expect(read(chars("312+x"), [numberReader])).toBe("312 plus x");
  });

  test.each([
    ["3.14", "3.14"],
    [".5+1", ".5 plus 1"],
    ["3.+1", "3 period plus 1"],
    ["1,000", "1 comma 000"],
    ["007", "007"],
    ["1.2.3", "1.2 .3"],
    ["x.5", "x .5"],
  ])("%s reads as %s", (text, expected) => {
    expect(read(chars(text), [numberReader])).toBe(expected);
  });
});

describe("mixed numbers", () => {
  // The fraction in a mixed number is said by the fraction's own bead
  // reader. This one says simple numeric fractions in words, as #108
  // expects of the built-in one.
  const words: Record<string, string> = {
    "5/8": "five eighths",
    "1/2": "one half",
  };
  const numericFraction: typeof fractionBead.read = {
    ...fractionBead.read,
    speech: (numericBead, context) => {
      const key = `${text(numericBead.slots.numerator)}/${text(numericBead.slots.denominator)}`;
      return words[key]
        ? [words[key]]
        : fractionBead.read.speech!(numericBead, context);
    },
  };

  function readMixed(
    contents: Strand,
    runReaders: readonly RunReader[] = builtInRunReaders,
  ): string {
    const config = resolvePlugins([readsWith(runReaders)()], {
      fraction: { read: numericFraction },
    });
    return readAloud(contents, config, { verbosity: "verbose" });
  }

  test("a digit run before a numeric fraction reads with and", () => {
    expect(readMixed([...chars("3"), frac(chars("5"), chars("8"))])).toBe(
      "3 and five eighths",
    );
    expect(
      readMixed([...chars("12"), frac(chars("1"), chars("2")), ...chars("+x")]),
    ).toBe("12 and one half plus x");
  });

  test.each([
    ["a numerator of 0", "0", "8"],
    ["a numerator past 9", "10", "11"],
    ["a denominator past 99", "1", "100"],
    ["a denominator of 0", "1", "0"],
    ["a letter", "x", "2"],
    ["an empty slot", "", "2"],
  ])("a fraction with %s is not part of a mixed number", (_, num, den) => {
    const contents = [...chars("3"), frac(chars(num), chars(den))];
    expect(readMixed(contents)).toBe(readMixed(contents, [numberReader]));
    expect(readMixed(contents)).not.toContain(" and ");
  });

  test("a decimal before a fraction is not a mixed number", () => {
    expect(readMixed([...chars("3.5"), frac(chars("5"), chars("8"))])).toBe(
      "3.5 five eighths",
    );
  });
});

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

describe("negative", () => {
  test.each([
    ["-3", "negative 3"],
    ["−x", "negative x"],
    ["3−−2", "3 minus negative 2"],
    ["x=-2", "x equals negative 2"],
    ["2⋅-3", "2 times negative 3"],
    [
      "(-1,-2)",
      "left parenthesis negative 1 comma negative 2 right parenthesis",
    ],
    ["[-1", "left bracket negative 1"],
    ["x<-1", "x less than negative 1"],
    ["a-b", "a minus b"],
    [")-1", "right parenthesis minus 1"],
  ])("%s reads as %s", (text, expected) => {
    expect(read(chars(text), [numberReader, negativeReader])).toBe(expected);
  });

  test("a minus after a bead other than a char is minus", () => {
    const contents = [frac(chars("1"), chars("2")), ...chars("-1")];
    expect(read(contents, [negativeReader])).toBe("one half minus 1");
  });
});

describe("priority", () => {
  test("the built-in run readers read a whole expression together", () => {
    expect(read(chars("-2.5sin3x=ln10-x"))).toBe(
      "negative 2.5 sine 3 x equals natural log 10 minus x",
    );
  });

  test("the first run reader in the list that matches takes the run", () => {
    const contents = [...chars("3"), frac(chars("5"), chars("8"))];
    expect(read(contents, [mixedNumberReader, numberReader])).toBe(
      "3 and five eighths",
    );
    expect(read(contents, [numberReader, mixedNumberReader])).toBe(
      "3 five eighths",
    );
  });

  test("among the built-ins, a mixed number comes before a number", () => {
    expect(read([...chars("3"), frac(chars("5"), chars("8"))])).toBe(
      "3 and five eighths",
    );
  });

  test("an author's run reader in a plugin after the defaults wins over them", () => {
    const digitsOneByOne: RunReader = {
      read: (strand, start) =>
        /^[0-9]$/.test(text(strand.slice(start, start + 1)))
          ? { length: 1, speech: [`digit ${text([strand[start]!])}`] }
          : undefined,
    };
    const digits = definePlugin("digits", () => ({
      runReaders: [digitsOneByOne],
    }));
    const readIn = (config: InputConfig) =>
      readAloud(chars("-12"), config, { verbosity: "verbose" });
    expect(readIn(resolvePlugins([defaults(), digits()]))).toBe(
      "negative digit 1 digit 2",
    );
    expect(readIn(resolvePlugins([digits(), defaults()]))).toBe("negative 12");
  });
});

describe("partial runs", () => {
  // A reading that covers only part of a run, such as a selection or a
  // chunk key's stop, is given only that part.
  test.each([
    ["312", 0, 2, "31"],
    ["312", 1, 3, "12"],
    ["3.14", 1, 4, ".14"],
    ["3.14", 0, 2, "3 period"],
    ["sinx", 0, 2, "s i"],
    ["arcsin", 3, 6, "sine"],
    ["x-2", 1, 3, "negative 2"],
  ] as const)("%s from %i to %i reads %s", (whole, start, end, expected) => {
    expect(read(chars(whole).slice(start, end))).toBe(expected);
  });

  test("part of a mixed number reads only that part", () => {
    const mixed = [...chars("12"), frac(chars("5"), chars("8"))];
    expect(read(mixed.slice(1))).toBe("2 and five eighths");
    expect(read(mixed.slice(0, 2))).toBe("12");
    expect(read(mixed.slice(2))).toBe("five eighths");
  });
});

describe("chunk boundaries", () => {
  // A chunk is one bead, or a run a run reader reads as one (ADR 0017).
  // Each case lists every offset's next boundary forward and backward;
  // undefined is the strand's edge.
  function boundaries(contents: Strand, direction: EditDirection) {
    return Array.from({ length: contents.length + 1 }, (_, offset) =>
      chunkBoundary(contents, offset, direction, builtInRunReaders),
    );
  }

  test("a number is one chunk; from inside it, the stop is its edge", () => {
    // 3 1 2 + x
    const contents = chars("312+x");
    expect(boundaries(contents, "forward")).toEqual([3, 3, 3, 4, 5, undefined]);
    expect(boundaries(contents, "backward")).toEqual([
      undefined,
      0,
      0,
      0,
      3,
      4,
    ]);
  });

  test("a function name is one chunk, and the letters around it are each one", () => {
    // x s i n y
    const contents = chars("xsiny");
    expect(boundaries(contents, "forward")).toEqual([1, 4, 4, 4, 5, undefined]);
    expect(boundaries(contents, "backward")).toEqual([
      undefined,
      0,
      1,
      1,
      1,
      4,
    ]);
  });

  test("plain beads are each one chunk", () => {
    const contents = [...chars("a+"), frac(chars("12"), chars("x"))];
    expect(boundaries(contents, "forward")).toEqual([1, 2, 3, undefined]);
    expect(boundaries(contents, "backward")).toEqual([undefined, 0, 1, 2]);
  });

  test("a negative sign and the number after it are two chunks", () => {
    expect(boundaries(chars("-3.5"), "forward")).toEqual([
      1,
      4,
      4,
      4,
      undefined,
    ]);
    expect(boundaries(chars("-3.5"), "backward")).toEqual([
      undefined,
      0,
      1,
      1,
      1,
    ]);
  });

  test("a mixed number is one chunk", () => {
    const contents = [
      ...chars("3"),
      frac(chars("5"), chars("8")),
      ...chars("x"),
    ];
    expect(boundaries(contents, "forward")).toEqual([2, 2, 3, undefined]);
    expect(boundaries(contents, "backward")).toEqual([undefined, 0, 0, 2]);
  });

  test("chunks follow the run readers given", () => {
    expect(chunkBoundary(chars("312"), 0, "forward", [])).toBe(1);
    expect(chunkBoundary(chars("sin"), 3, "backward", [])).toBe(2);
  });
});

function text(strand: readonly Bead[]): string {
  return strand
    .map((character) => String(character.properties.value ?? ""))
    .join("");
}
