import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, subsup, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";

// The `scripts` plugin's bead reading, read through `readAloud` with the
// bead types of `defaults()` and no run readers. Expected strings are written
// by hand from MathSpeak's rules (#68) and the words chosen in #74.

const { beadTypes } = resolvePlugins([defaults()]);
const config = resolvePlugins([
  definePlugin("beads", () => ({ beads: beadTypes }))(),
]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

const sup = (contents: Strand) => bead(subsup, {}, { sup: contents });
const sub = (contents: Strand) => bead(subsup, {}, { sub: contents });

describe("subsup", () => {
  test.each([
    ["verbose", "x Superscript n Baseline plus 1"],
    ["brief", "x Sup n Base plus 1"],
    ["superbrief", "x Sup n Base plus 1"],
  ] as const)("a superscript, %s", (verbosity, expected) => {
    const contents = [...chars("x"), sup(chars("n")), ...chars("+1")];
    expect(read(contents, verbosity)).toBe(expected);
  });

  test.each([
    ["verbose", "x Subscript i Baseline plus 1"],
    ["brief", "x Sub i Base plus 1"],
    ["superbrief", "x Sub i Base plus 1"],
  ] as const)("a subscript, %s", (verbosity, expected) => {
    const contents = [...chars("x"), sub(chars("i")), ...chars("+1")];
    expect(read(contents, verbosity)).toBe(expected);
  });

  test.each([
    ["verbose", "cap T Subscript n minus 1 Superscript 2 Baseline plus 5"],
    ["brief", "cap T Sub n minus 1 Sup 2 Base plus 5"],
    ["superbrief", "cap T Sub n minus 1 Sup 2 Base plus 5"],
  ] as const)(
    "both scripts read the subscript first, %s",
    (verbosity, expected) => {
      const both = bead(subsup, {}, { sub: chars("n-1"), sup: chars("2") });
      const contents = [...chars("T"), both, ...chars("+5")];
      expect(read(contents, verbosity)).toBe(expected);
    },
  );

  test.each([
    ["verbose", "x squared plus x cubed"],
    ["brief", "x squared plus x cubed"],
    ["superbrief", "x squared plus x cubed"],
  ] as const)(
    "an exponent of just 2 or 3 is squared or cubed, %s",
    (verbosity, expected) => {
      const contents = [
        ...chars("x"),
        sup(chars("2")),
        ...chars("+x"),
        sup(chars("3")),
      ];
      expect(read(contents, verbosity)).toBe(expected);
    },
  );

  test("other exponents, or exponents with more in them, use Superscript", () => {
    expect(read([...chars("x"), sup(chars("4"))])).toBe("x Superscript 4");
    expect(read([...chars("x"), sup(chars("2n"))])).toBe("x Superscript 2 n");
    expect(read([...chars("x"), sup(chars("23"))])).toBe("x Superscript 2 3");
  });

  test("a squared exponent inside a script is still squared", () => {
    expect(read([...chars("e"), sup([...chars("x"), sup(chars("2"))])])).toBe(
      "e Superscript x squared",
    );
  });

  test("an empty script is blank", () => {
    expect(read([...chars("x"), sup([])], "brief")).toBe("x Sup blank");
  });
});
