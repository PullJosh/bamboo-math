import { testSerializers } from "@math-libraries/strands/fixtures";
import { describe, expect, test } from "vitest";
import {
  defineBead,
  definePlugin,
  h,
  readSlot,
  resolvePlugins,
  type InputConfig,
  type RunReader,
  type Verbosity,
} from "./index.js";
import { readAloud } from "./reading.js";
import { type AnyBeadDefinition } from "./plugin.js";
import {
  bead,
  col,
  colArray,
  fraction,
  grid,
  optional,
  row,
  slot,
  type Bead,
  type Strand,
} from "@math-libraries/strands";
import { charBead } from "./plugins/typing/index.js";
import { fractionBead } from "./plugins/fractions/index.js";
import { chars } from "./fixtures/index.js";

// Whole-expression reading, MathSpeak-style, straight from the beads, with
// the readings that come with their bead types (ADR 0029). Expected strings
// are written by hand from MathSpeak's rules (#68) and the words chosen in
// #74.

/** A config of these bead types and run readers, in one plugin. */
function configOf(
  beads: readonly AnyBeadDefinition[],
  runReaders: readonly RunReader[] = [],
): InputConfig {
  return resolvePlugins([
    definePlugin("test", () => ({ beads, runReaders }))(),
  ]);
}

/** The bead types' `render`, for these tests, which only read. */
const unrendered = () => h("span");

const config = configOf([charBead, fractionBead]);

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { verbosity });
}

describe("chars", () => {
  test("letters and digits are read as they are", () => {
    expect(read(chars("x2"))).toBe("x 2");
  });

  test("symbols are said by their names, not their glyphs", () => {
    expect(read(chars("a-b⋅c<d"))).toBe("a minus b times c less than d");
  });

  test("capitals are said with cap", () => {
    expect(read(chars("X+Δ"))).toBe("cap X plus cap Delta");
  });

  test("an empty input is blank", () => {
    expect(read([])).toBe("blank");
  });
});

const frac = (numerator: Strand, denominator: Strand) =>
  bead(fraction, {}, { numerator, denominator });

describe("fractions", () => {
  const simple = [frac(chars("1"), chars("x"))];

  test.each([
    ["verbose", "StartFraction 1 Over x EndFraction"],
    ["brief", "StartFrac 1 Over x EndFrac"],
    ["superbrief", "Frac 1 Over x EndFrac"],
  ] as const)("a simple fraction, %s", (verbosity, expected) => {
    expect(read(simple, verbosity)).toBe(expected);
  });

  test.each([
    ["verbose", "StartFraction blank Over 2 EndFraction"],
    ["brief", "StartFrac blank Over 2 EndFrac"],
    ["superbrief", "Frac blank Over 2 EndFrac"],
  ] as const)("an empty slot is blank, %s", (verbosity, expected) => {
    expect(read([frac([], chars("2"))], verbosity)).toBe(expected);
  });

  const nested = [frac([frac(chars("x"), chars("y"))], chars("z"))];

  test.each([
    [
      "verbose",
      "StartStartFraction StartFraction x Over y EndFraction OverOver z EndEndFraction",
    ],
    [
      "brief",
      "StartStartFrac StartFrac x Over y EndFrac OverOver z EndEndFrac",
    ],
    ["superbrief", "NestFrac Frac x Over y EndFrac NestOver z NestEndFrac"],
  ] as const)("a fraction nested once, %s", (verbosity, expected) => {
    expect(read(nested, verbosity)).toBe(expected);
  });

  // 1 over (a over (b over c)), plus d.
  const twice = [
    frac(chars("1"), [frac(chars("a"), [frac(chars("b"), chars("c"))])]),
    ...chars("+d"),
  ];

  test.each([
    [
      "verbose",
      "StartStartStartFraction 1 OverOverOver StartStartFraction a OverOver StartFraction b Over c EndFraction EndEndFraction EndEndEndFraction plus d",
    ],
    [
      "brief",
      "StartStartStartFrac 1 OverOverOver StartStartFrac a OverOver StartFrac b Over c EndFrac EndEndFrac EndEndEndFrac plus d",
    ],
    [
      "superbrief",
      "NestTwiceFrac 1 NestTwiceOver NestFrac a NestOver Frac b Over c EndFrac NestEndFrac NestTwiceEndFrac plus d",
    ],
  ] as const)(
    "nesting counts by the deepest fraction inside, %s",
    (verbosity, expected) => {
      expect(read(twice, verbosity)).toBe(expected);
    },
  );

  test("superbrief names deeper nesting by number", () => {
    const deep = frac(
      [frac([frac([frac(chars("a"), chars("b"))], chars("c"))], chars("d"))],
      chars("e"),
    );
    expect(read([deep], "superbrief")).toBe(
      "Nest3Frac NestTwiceFrac NestFrac Frac a Over b EndFrac NestOver c NestEndFrac NestTwiceOver d NestTwiceEndFrac Nest3Over e Nest3EndFrac",
    );
  });
});

// A test bead type with script slots, read the way a subsup is: subscript
// first, each slot at its script level.
const scripts = defineBead({
  serialize: testSerializers,
  name: "scripts",
  layout: col({ readFrom: "bottom" }, optional("sup"), optional("sub")),
  render: unrendered,
  read: {
    name: "scripts",
    slots: {
      sup: { name: "superscript", short: "sup" },
      sub: { name: "subscript", short: "sub" },
    },
    speech: () => [
      readSlot("sub", { level: "subscript" }),
      readSlot("sup", { level: "superscript" }),
    ],
  },
});

const sup = (contents: Strand) => bead(scripts, {}, { sup: contents });
const sub = (contents: Strand) => bead(scripts, {}, { sub: contents });

function readScripts(
  contents: Strand,
  verbosity: Verbosity = "verbose",
): string {
  return readAloud(contents, configOf([charBead, fractionBead, scripts]), {
    verbosity,
  });
}

describe("script levels", () => {
  test.each([
    ["verbose", "x Superscript 2 Baseline plus 1"],
    ["brief", "x Sup 2 Base plus 1"],
    ["superbrief", "x Sup 2 Base plus 1"],
  ] as const)(
    "Baseline comes back before what follows a script, %s",
    (verbosity, expected) => {
      expect(
        readScripts(
          [...chars("x"), sup(chars("2")), ...chars("+1")],
          verbosity,
        ),
      ).toBe(expected);
    },
  );

  test("nothing is said for the baseline at the very end", () => {
    expect(readScripts([...chars("x"), sub(chars("n"))])).toBe("x Subscript n");
  });

  test.each([
    ["verbose", "x Superscript a Super Subscript b"],
    ["brief", "x Sup a Sup Sub b"],
  ] as const)(
    "nested levels are named from the baseline, %s",
    (verbosity, expected) => {
      expect(
        readScripts(
          [...chars("x"), sup([...chars("a"), sub(chars("b"))])],
          verbosity,
        ),
      ).toBe(expected);
    },
  );

  test("after a nested script, the outer level is restated", () => {
    const contents = [
      ...chars("x"),
      sup([...chars("a"), sub(chars("n")), ...chars("+a")]),
      ...chars("=y"),
    ];
    expect(readScripts(contents)).toBe(
      "x Superscript a Super Subscript n Superscript plus a Baseline equals y",
    );
    expect(readScripts(contents, "brief")).toBe(
      "x Sup a Sup Sub n Sup plus a Base equals y",
    );
  });

  test("leaving two levels at once names only the level come back to", () => {
    const contents = [
      ...chars("x"),
      sup([...chars("a"), sup(chars("2"))]),
      ...chars("+1"),
    ];
    expect(readScripts(contents)).toBe(
      "x Superscript a Super Superscript 2 Baseline plus 1",
    );
  });

  test("a script at the end of a fraction's slot says Baseline before the end", () => {
    expect(
      readScripts([frac(chars("1"), [...chars("a"), sub(chars("n"))])]),
    ).toBe("StartFraction 1 Over a Subscript n Baseline EndFraction");
  });

  test("a bead with both scripts reads the subscript first", () => {
    const both = bead(scripts, {}, { sub: chars("n-1"), sup: chars("2") });
    expect(readScripts([...chars("T"), both])).toBe(
      "cap T Subscript n minus 1 Superscript 2",
    );
  });

  test("a script following another script says Baseline between them", () => {
    expect(readScripts([...chars("x"), sub(chars("a")), sup(chars("b"))])).toBe(
      "x Subscript a Baseline Superscript b",
    );
    expect(
      readScripts([...chars("x"), sub(chars("a")), sup(chars("b"))], "brief"),
    ).toBe("x Sub a Base Sup b");
  });

  test("an empty script is blank at its level", () => {
    expect(readScripts([...chars("x"), sup([]), ...chars("+1")])).toBe(
      "x Superscript blank Baseline plus 1",
    );
  });

  test("a fraction inside a script is read at the script's level", () => {
    expect(
      readScripts([...chars("x"), sup([frac(chars("1"), chars("y"))])]),
    ).toBe("x Superscript StartFraction 1 Over y EndFraction");
  });

  test("a cell marker drops the level at the cell's end, with no Baseline", () => {
    const pair = defineBead({
      serialize: testSerializers,
      name: "pair",
      layout: row(slot("left"), slot("right")),
      render: unrendered,
      read: {
        name: "pair",
        slots: { left: { name: "left" }, right: { name: "right" } },
        speech: () => [
          "Start",
          readSlot("left", { cell: true }),
          "Next",
          readSlot("right", { cell: true }),
          "End",
        ],
      },
    });
    const contents = [
      bead(
        pair,
        {},
        {
          left: [...chars("x"), sup(chars("a"))],
          right: [...chars("y"), sub(chars("b"))],
        },
      ),
      ...chars("+1"),
    ];
    expect(
      readAloud(contents, configOf([charBead, fractionBead, scripts, pair]), {
        verbosity: "verbose",
      }),
    ).toBe("Start x Superscript a Next y Subscript b End plus 1");
  });
});

describe("the generic fallback", () => {
  function readGeneric(
    type: AnyBeadDefinition,
    contents: Strand,
    verbosity: Verbosity = "verbose",
  ): string {
    return readAloud(contents, configOf([charBead, type]), { verbosity });
  }

  const absolute = defineBead({
    serialize: testSerializers,
    name: "absolute",
    layout: slot("inside"),
    render: unrendered,
    read: { name: "absolute value", slots: { inside: { name: "contents" } } },
  });

  test.each([
    ["verbose", "Start absolute value, x, End absolute value"],
    ["brief", "Start absolute value, x, End absolute value"],
    ["superbrief", "absolute value, x, End absolute value"],
  ] as const)(
    "one slot is read between Start and End, %s",
    (verbosity, expected) => {
      const contents = [bead(absolute, {}, { inside: chars("x") })];
      expect(readGeneric(absolute, contents, verbosity)).toBe(expected);
    },
  );

  test("an empty slot is blank", () => {
    expect(readGeneric(absolute, [bead(absolute)])).toBe(
      "Start absolute value, blank, End absolute value",
    );
  });

  test("several slots are each named, in reading order", () => {
    const binomial = defineBead({
      serialize: testSerializers,
      name: "binomial",
      layout: col(
        { readFrom: "bottom" },
        slot("top"),
        optional("middle"),
        slot("bottom"),
      ),
      render: unrendered,
      read: {
        name: "stack",
        slots: {
          top: { name: "top" },
          middle: { name: "middle" },
          bottom: { name: "bottom" },
        },
      },
    });
    const contents = [
      bead(binomial, {}, { top: chars("n"), bottom: chars("k") }),
    ];
    expect(readGeneric(binomial, contents)).toBe(
      "Start stack, bottom, k, top, n, End stack",
    );
  });

  test("slot-array items are named by ordinal", () => {
    const list = defineBead({
      serialize: testSerializers,
      name: "list",
      layout: colArray("items", row(slot("key"), slot("value"))),
      render: unrendered,
      read: {
        name: "list",
        slots: { key: { name: "key" }, value: { name: "value" } },
        arrays: { items: { item: "Entry" } },
      },
    });
    const contents = [
      bead(
        list,
        {},
        {
          items: [
            { key: chars("a"), value: chars("1") },
            { key: chars("b"), value: [] },
          ],
        },
      ),
    ];
    expect(readGeneric(list, contents)).toBe(
      "Start list, 1st Entry, key, a, 1st Entry, value, 1, 2nd Entry, key, b, 2nd Entry, value, blank, End list",
    );
  });

  test("grid cells are named by row and column", () => {
    const table = defineBead({
      serialize: testSerializers,
      name: "table",
      layout: grid("cells", slot("entry")),
      render: unrendered,
      read: {
        name: "table",
        slots: { entry: { name: "entry" } },
        arrays: { cells: { item: "cell" } },
      },
    });
    const contents = [
      bead(
        table,
        {},
        {
          cells: [
            [{ entry: chars("a") }, { entry: chars("b") }],
            [{ entry: chars("c") }, { entry: [] }],
          ],
        },
      ),
    ];
    expect(readGeneric(table, contents)).toBe(
      "Start table, 1st Row 1st Column, a, 1st Row 2nd Column, b, 2nd Row 1st Column, c, 2nd Row 2nd Column, blank, End table",
    );
  });
});

describe("bead readers", () => {
  test("a reading missing a slot's name throws as plugins combine", () => {
    const broken = definePlugin("broken", () => ({
      overrides: {
        fraction: {
          read: { name: "fraction", slots: { numerator: { name: "n" } } },
        },
      },
    }));
    const beads = definePlugin("beads", () => ({
      beads: [charBead, fractionBead],
    }));
    expect(() => resolvePlugins([beads(), broken()])).toThrow(
      `The reading of "fraction" has no name for slot "denominator".`,
    );
  });

  test("slot names are checked against the bead type", () => {
    defineBead({
      ...fraction,
      render: unrendered,
      read: {
        name: "fraction",
        // @ts-expect-error: the fraction has no "top" slot.
        slots: { top: { name: "top" }, denominator: { name: "denominator" } },
      },
    });
  });

  test("a speech function is given the verbosity and the ancestors", () => {
    const seen: string[] = [];
    const watching = resolvePlugins(
      [definePlugin("test", () => ({ beads: [charBead, fractionBead] }))()],
      {
        char: {
          read: {
            name: "character",
            speech: (character, { verbosity, ancestors }) => {
              seen.push(
                `${verbosity} ${ancestors.map((a) => a.type).join(">")}`,
              );
              return [character.properties.value];
            },
          },
        },
      },
    );
    readAloud([frac([frac(chars("x"), [])], [])], watching, {
      verbosity: "brief",
    });
    expect(seen).toEqual(["brief fraction>fraction"]);
  });

  test("the built-in readings read chars and fractions", () => {
    expect(read([frac(chars("1"), chars("y"))], "brief")).toBe(
      "StartFrac 1 Over y EndFrac",
    );
  });

  test("run readers, in order, take runs of beads before bead readers do", () => {
    const digits: RunReader = {
      read(strand, start) {
        let end = start;
        while (end < strand.length && /\d/.test(value(strand[end]!))) end++;
        if (end === start) return undefined;
        const run = strand.slice(start, end).map(value).join("");
        return { length: end - start, speech: [run] };
      },
    };
    const never: RunReader = {
      read: (strand, start) =>
        value(strand[start]!) === "1"
          ? { length: 1, speech: ["one"] }
          : undefined,
    };
    const runs = configOf([charBead, fractionBead], [digits, never]);
    expect(readAloud(chars("312+x"), runs, { verbosity: "verbose" })).toBe(
      "312 plus x",
    );
  });
});

function value(candidate: Bead): string {
  return String(candidate.properties.value ?? "");
}
