import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type InputConfig,
  type RunReader,
  type Verbosity,
} from "./index.js";
import { readAloud } from "./reading.js";
import { chunkBoundary } from "./run-readers.js";
import { type EditDirection } from "./structure-edits.js";
import {
  bead,
  defaultGrammar,
  fraction,
  resolveGrammar,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import {
  mixedNumberReader,
  numberReader,
} from "./plugins/screen-reader/run-readers.js";
import { charBead } from "./plugins/typing/index.js";
import { fractionBead } from "./plugins/fractions/index.js";
import { chars } from "./fixtures/index.js";

// Run readers inside whole-expression reading: priority, partial runs and
// chunk boundaries (#108), with the built-in run readers of `defaults()`.

/** The run readers of `defaults()`, in priority order. */
const builtInRunReaders = resolvePlugins([defaults()]).runReaders;

/** The grammar the name reader finds names with. */
const grammar = resolveGrammar([defaultGrammar()]);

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
  const config = { ...resolvePlugins([readsWith(runReaders)()]), grammar };
  return readAloud(contents, config, { verbosity });
}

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

  test("a grammar without mixed numbers reads the number and fraction apart", () => {
    const contents = [...chars("12"), frac(chars("5"), chars("8"))];
    const config = {
      ...resolvePlugins([defaults()]),
      grammar: resolveGrammar([
        defaultGrammar({ numbers: { mixedNumbers: false } }),
      ]),
    };
    expect(readAloud(contents, config, { verbosity: "verbose" })).toBe(
      "12 five eighths",
    );
    expect(chunkBoundary(contents, 0, "forward", config)).toBe(2);
    expect(chunkBoundary(contents, 2, "forward", config)).toBe(3);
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
      readAloud(chars("-12"), { ...config, grammar }, { verbosity: "verbose" });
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
      chunkBoundary(contents, offset, direction, {
        runReaders: builtInRunReaders,
        grammar,
      }),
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
    expect(chunkBoundary(chars("312"), 0, "forward", { runReaders: [] })).toBe(
      1,
    );
    expect(chunkBoundary(chars("sin"), 3, "backward", { runReaders: [] })).toBe(
      2,
    );
  });
});

function text(strand: readonly Bead[]): string {
  return strand
    .map((character) => String(character.properties.value ?? ""))
    .join("");
}
