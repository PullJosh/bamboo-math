import { describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  resolvePlugins,
  type Verbosity,
} from "../../index.js";
import { readAloud } from "../../reading.js";
import { bead, matrix, subsup, type Strand } from "@math-libraries/strands";
import { chars } from "../../fixtures/index.js";

// The `matrices` plugin's bead reading, read through `readAloud` with the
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

const cells = (rows: Strand[][]) =>
  bead(
    matrix,
    {},
    { cells: rows.map((row) => row.map((entry) => ({ entry }))) },
  );

describe("matrix", () => {
  const twoByThree = cells([
    [chars("a"), chars("b"), chars("c")],
    [chars("d"), [], chars("f")],
  ]);

  test.each([
    [
      "verbose",
      "Start 2 By 3 Matrix 1st Row 1st Column a 2nd Column b 3rd Column c 2nd Row 1st Column d 2nd Column blank 3rd Column f EndMatrix",
    ],
    [
      "brief",
      "Start 2 By 3 Matrix 1st Row 1st Column a 2nd Column b 3rd Column c 2nd Row 1st Column d 2nd Column blank 3rd Column f EndMatrix",
    ],
    [
      "superbrief",
      "2 By 3 Matrix 1st Row 1st Column a 2nd Column b 3rd Column c 2nd Row 1st Column d 2nd Column blank 3rd Column f EndMatrix",
    ],
  ] as const)("every row and column is named, %s", (verbosity, expected) => {
    expect(read([twoByThree], verbosity)).toBe(expected);
  });

  test("a one-column matrix still names its column", () => {
    expect(read([cells([[chars("a")], [chars("b")]])])).toBe(
      "Start 2 By 1 Matrix 1st Row 1st Column a 2nd Row 1st Column b EndMatrix",
    );
  });

  test("a cell never ends with Baseline", () => {
    const scripted = cells([
      [
        [...chars("x"), sup(chars("n"))],
        [...chars("y"), sup(chars("n"))],
      ],
    ]);
    expect(read([scripted, ...chars("+1")], "brief")).toBe(
      "Start 1 By 2 Matrix 1st Row 1st Column x Sup n 2nd Column y Sup n EndMatrix plus 1",
    );
  });

  test("inside a script, cells come back to the script's level silently", () => {
    const scripted = cells([[[...chars("x"), sub(chars("i"))], chars("y")]]);
    expect(read([...chars("e"), sup([scripted])])).toBe(
      "e Superscript Start 1 By 2 Matrix 1st Row 1st Column x Super Subscript i 2nd Column y EndMatrix",
    );
  });
});
