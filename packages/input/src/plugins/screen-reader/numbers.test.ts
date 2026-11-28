import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type RunReader,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import {
  bead,
  fraction,
  type Bead,
  type Strand,
} from "@math-libraries/strands";
import { negativeReader, numberReader } from "./run-readers.js";
import { charBead } from "../typing/index.js";
import { fractionBead } from "../fractions/index.js";
import { chars } from "../../fixtures/index.js";

// The screen reader's number run readers (#108), read inside whole-expression
// reading. Expected strings are written by hand from #108's resolution.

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

function text(strand: readonly Bead[]): string {
  return strand
    .map((character) => String(character.properties.value ?? ""))
    .join("");
}
