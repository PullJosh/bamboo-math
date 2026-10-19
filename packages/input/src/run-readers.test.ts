import { describe, expect, test } from "vitest";
import {
  bead,
  char,
  charReader,
  defaultFunctionNameReader,
  defaultFunctionNames,
  defaultRunReaders,
  defineFunctionNames,
  defineReader,
  fraction,
  fractionReader,
  mixedNumberReader,
  negativeReader,
  numberReader,
  readAloud,
  type Bead,
  type RunReader,
  type Strand,
  type Verbosity,
} from "./index.js";
import { chars } from "./fixtures/index.js";

// The default run readers (#108), read inside whole-expression reading.
// Expected strings are written by hand from #108's resolution.

const config = { beadTypes: [char, fraction] };
const frac = (numerator: Strand, denominator: Strand) =>
  bead(fraction, {}, { numerator, denominator });
const readers = { char: charReader, fraction: fractionReader };

function read(
  contents: Strand,
  runReaders: readonly RunReader[] = defaultRunReaders,
  verbosity: Verbosity = "verbose",
): string {
  return readAloud(contents, config, { readers, runReaders, verbosity });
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
  const numericFractionReader = defineReader(fraction, {
    ...fractionReader,
    speech: (bead, context) => {
      const key = `${text(bead.slots.numerator)}/${text(bead.slots.denominator)}`;
      return words[key] ? [words[key]] : fractionReader.speech!(bead, context);
    },
  });

  function readMixed(
    contents: Strand,
    runReaders: readonly RunReader[] = defaultRunReaders,
  ): string {
    return readAloud(contents, config, {
      readers: { char: charReader, fraction: numericFractionReader },
      runReaders,
      verbosity: "verbose",
    });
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
    expect(read(contents, [negativeReader])).toBe(
      "StartFraction 1 Over 2 EndFraction minus 1",
    );
  });
});

describe("priority", () => {
  test("the default run readers read a whole expression together", () => {
    expect(read(chars("-2.5sin3x=ln10-x"))).toBe(
      "negative 2.5 sine 3 x equals natural log 10 minus x",
    );
  });

  test("the first run reader in the list that matches takes the run", () => {
    const contents = [...chars("3"), frac(chars("5"), chars("8"))];
    expect(read(contents, [mixedNumberReader, numberReader])).toBe(
      "3 and StartFraction 5 Over 8 EndFraction",
    );
    expect(read(contents, [numberReader, mixedNumberReader])).toBe(
      "3 StartFraction 5 Over 8 EndFraction",
    );
  });

  test("in the default list, a mixed number comes before a number", () => {
    expect(read([...chars("3"), frac(chars("5"), chars("8"))])).toBe(
      "3 and StartFraction 5 Over 8 EndFraction",
    );
  });

  test("an author's run reader listed first wins over the defaults", () => {
    const digitsOneByOne: RunReader = {
      read: (strand, start) =>
        /^[0-9]$/.test(text(strand.slice(start, start + 1)))
          ? { length: 1, speech: [`digit ${text([strand[start]!])}`] }
          : undefined,
    };
    expect(read(chars("-12"), [digitsOneByOne, ...defaultRunReaders])).toBe(
      "negative digit 1 digit 2",
    );
    expect(read(chars("-12"), [...defaultRunReaders, digitsOneByOne])).toBe(
      "negative 12",
    );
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
    expect(read(mixed.slice(1))).toBe(
      "2 and StartFraction 5 Over 8 EndFraction",
    );
    expect(read(mixed.slice(0, 2))).toBe("12");
    expect(read(mixed.slice(2))).toBe("StartFraction 5 Over 8 EndFraction");
  });
});

function text(strand: readonly Bead[]): string {
  return strand.map((bead) => String(bead.properties.value ?? "")).join("");
}
