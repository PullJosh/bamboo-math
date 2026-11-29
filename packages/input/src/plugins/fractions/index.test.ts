import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  definePlugin,
  fractions,
  handleKeyPress,
  resolvePlugins,
  typing,
  type InputConfig,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, fraction, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";
import { caret } from "../../fixtures/scenarios.js";

// The `fractions` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const readingConfig = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, readingConfig, { verbosity });
}

const frac = (numerator: Strand, denominator: Strand) =>
  bead(fraction, {}, { numerator, denominator });

describe("fraction", () => {
  test.each([
    ["verbose", "StartFraction a Over b EndFraction"],
    ["brief", "StartFrac a Over b EndFrac"],
    ["superbrief", "Frac a Over b EndFrac"],
  ] as const)("a fraction, %s", (verbosity, expected) => {
    expect(read([frac(chars("a"), chars("b"))], verbosity)).toBe(expected);
  });

  test.each(["verbose", "brief", "superbrief"] as const)(
    "a small fraction of digits is read with an ordinal, %s",
    (verbosity) => {
      expect(read([frac(chars("1"), chars("2"))], verbosity)).toBe("one half");
    },
  );

  test.each([
    ["1", "3", "one third"],
    ["2", "3", "two thirds"],
    ["3", "2", "three halves"],
    ["5", "8", "five eighths"],
    ["1", "12", "one twelfth"],
    ["7", "20", "seven twentieths"],
    ["1", "25", "one twenty fifth"],
    ["9", "99", "nine ninety ninths"],
  ])("%s over %s is %s", (numerator, denominator, expected) => {
    expect(read([frac(chars(numerator), chars(denominator))])).toBe(expected);
  });

  test.each([
    ["20", "5", "StartFraction 2 0 Over 5 EndFraction"],
    ["1", "100", "StartFraction 1 Over 1 0 0 EndFraction"],
    ["3", "1", "StartFraction 3 Over 1 EndFraction"],
    ["0", "4", "StartFraction 0 Over 4 EndFraction"],
    ["1", "04", "StartFraction 1 Over 0 4 EndFraction"],
    ["1", "x", "StartFraction 1 Over x EndFraction"],
  ])("%s over %s keeps StartFraction", (numerator, denominator, expected) => {
    expect(read([frac(chars(numerator), chars(denominator))])).toBe(expected);
  });

  test("a small fraction of digits doesn't count as nested", () => {
    expect(read([frac([frac(chars("3"), chars("5"))], chars("8"))])).toBe(
      "StartFraction three fifths Over 8 EndFraction",
    );
  });
});

describe("fractions options", () => {
  /** The key handlers whose keys include `key`. */
  function keyHandlersFor(config: InputConfig, key: string) {
    return config.keyHandlers.filter(({ keys }) =>
      keys?.some((entry) => entry === key),
    );
  }

  test("fractions({ slashKey: false }) keeps the fraction but not the / key", () => {
    const config = resolvePlugins([
      defaults({ fractions: { slashKey: false } }),
    ]);
    expect(config.beadTypes.map(({ name }) => name)).toContain("fraction");
    expect(keyHandlersFor(config, "/")).toEqual([]);
  });

  test("fractions({ numeratorRule }) decides what / puts in the numerator", () => {
    const config = resolvePlugins([
      typing(),
      fractions({ numeratorRule: (_strand, gap) => gap }),
    ]);
    const state = { ...createState(chars("2x")), selection: caret(2) };
    expect(
      handleKeyPress(state, { key: "/" }, config, { platform: "other" })?.state
        .root,
    ).toEqual([
      ...chars("2x"),
      bead(fraction, {}, { numerator: [], denominator: [] }),
    ]);
  });
});
