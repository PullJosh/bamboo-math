import { describe, expect, test } from "vitest";
import { defaultFunctions, type Context } from "@bamboo-math/structs";
import { bead, fraction, type Strand } from "@bamboo-math/strands";
import { definePlugin, readStrand, type Verbosity } from "./index.js";
import { charBead } from "./plugins/typing/index.js";
import { chars } from "./fixtures/index.js";

// A strand read aloud as an input reads its contents when it takes focus
// (#245), with no input and no DOM, so code on the page can name math the
// way the input reads it.

const overX = (): Strand => [
  bead(fraction, {}, { numerator: chars("1"), denominator: chars("x") }),
];

describe("readStrand", () => {
  test.each<{
    name: string;
    strand: Strand;
    verbosity?: Verbosity;
    heard: string;
  }>([
    { name: "an empty strand", strand: [], heard: "blank" },
    { name: "a sum", strand: chars("2+x"), heard: "2 plus x" },
    {
      name: "a function name, found by the grammar",
      strand: chars("sinx"),
      heard: "sine x",
    },
    {
      name: "a fraction, verbose by default",
      strand: overX(),
      heard: "StartFraction 1 Over x EndFraction",
    },
    {
      name: "a fraction, brief",
      strand: overX(),
      verbosity: "brief",
      heard: "StartFrac 1 Over x EndFrac",
    },
  ])("reads $name", ({ strand, verbosity, heard }) => {
    expect(readStrand(strand, verbosity && { verbosity })).toBe(heard);
  });

  test("reads names as letters without a grammar", () => {
    expect(readStrand(chars("sinx"), { grammar: null })).toBe("s i n x");
  });

  test("reads a name the structs context declares as a function", () => {
    const structsContext: Context = {
      functions: [
        ...defaultFunctions,
        { name: "lcm", parenthesesRequired: false },
      ],
    };
    expect(readStrand(chars("lcmx"))).toBe("l c m x");
    expect(readStrand(chars("lcmx"), { structsContext })).toBe("lcm x");
  });

  test("reads with the plugins and overrides it's given", () => {
    const plain = definePlugin("plain", () => ({ beads: [charBead] }));
    expect(
      readStrand(chars("ab"), {
        plugins: [plain()],
        overrides: {
          char: {
            read: { name: "letter", slots: {}, speech: () => ["letter"] },
          },
        },
      }),
    ).toBe("letter letter");
  });
});
