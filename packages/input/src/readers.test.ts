import { describe, expect, test } from "vitest";
import {
  bead,
  defaultBeadTypes,
  defaultReaders,
  defaults,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  readAloud,
  resolvePlugins,
  subsup,
  sum,
  system,
  type SlotNames,
  type Strand,
  type Verbosity,
} from "./index.js";
import { withOwnReaders } from "./define-bead.js";
import { chars } from "./fixtures/index.js";

// The built-in bead readers, read through `readAloud` with the bead types
// of `defaults()`, and no run readers. Expected strings are written by hand from MathSpeak's rules
// (#68) and the words chosen in #74.

const config = resolvePlugins([defaults()]);
const readers = withOwnReaders(config.beadTypes, {});

function read(contents: Strand, verbosity: Verbosity = "verbose"): string {
  return readAloud(contents, config, { readers, runReaders: [], verbosity });
}

describe("defaultReaders", () => {
  test("has a bead reader for every built-in bead type", () => {
    expect(Object.keys(defaultReaders).sort()).toEqual(
      defaultBeadTypes.map((type) => type.name).sort(),
    );
    expect(read(chars("x"))).toBe("x");
  });
});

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

const root = (radicand: Strand, index: Strand | null = null) =>
  bead(radical, {}, { radicand, index });

describe("radical", () => {
  test.each([
    ["verbose", "StartRoot x plus 1 EndRoot"],
    ["brief", "StartRoot x plus 1 EndRoot"],
    ["superbrief", "Root x plus 1 EndRoot"],
  ] as const)("a square root, %s", (verbosity, expected) => {
    expect(read([root(chars("x+1"))], verbosity)).toBe(expected);
  });

  test.each([
    ["verbose", "RootIndex 3 StartRoot x EndRoot"],
    ["brief", "RootIndex 3 StartRoot x EndRoot"],
    ["superbrief", "Index 3 Root x EndRoot"],
  ] as const)("with an index, %s", (verbosity, expected) => {
    expect(read([root(chars("x"), chars("3"))], verbosity)).toBe(expected);
  });

  test("an empty index is blank", () => {
    expect(read([root(chars("x"), [])])).toBe(
      "RootIndex blank StartRoot x EndRoot",
    );
  });

  test.each([
    [
      "verbose",
      "NestedRootIndex n NestedStartRoot RootIndex m StartRoot x EndRoot NestedEndRoot",
    ],
    [
      "brief",
      "NestRootIndex n NestStartRoot RootIndex m StartRoot x EndRoot NestEndRoot",
    ],
    ["superbrief", "NestIndex n NestRoot Index m Root x EndRoot NestEndRoot"],
  ] as const)("nested roots, %s", (verbosity, expected) => {
    const nested = root([root(chars("x"), chars("m"))], chars("n"));
    expect(read([nested], verbosity)).toBe(expected);
  });

  test.each([
    [
      "verbose",
      "NestedTwiceStartRoot NestedStartRoot StartRoot x EndRoot NestedEndRoot NestedTwiceEndRoot",
    ],
    [
      "brief",
      "NestTwiceStartRoot NestStartRoot StartRoot x EndRoot NestEndRoot NestTwiceEndRoot",
    ],
    [
      "superbrief",
      "NestTwiceRoot NestRoot Root x EndRoot NestEndRoot NestTwiceEndRoot",
    ],
  ] as const)("roots nested twice, %s", (verbosity, expected) => {
    expect(read([root([root([root(chars("x"))])])], verbosity)).toBe(expected);
  });

  test("a script at the end of the radicand says Baseline before EndRoot", () => {
    expect(read([root([...chars("x"), sup(chars("m"))], chars("n"))])).toBe(
      "RootIndex n StartRoot x Superscript m Baseline EndRoot",
    );
  });
});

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

describe("sum and limit", () => {
  test.each(["verbose", "brief", "superbrief"] as const)(
    "a sum's limits are Underscript and Overscript, %s",
    (verbosity) => {
      const both = bead(sum, {}, { lower: chars("n=1"), upper: chars("∞") });
      expect(read([both, ...chars("a")], verbosity)).toBe(
        "sigma summation Underscript n equals 1 Overscript infinity Endscripts a",
      );
    },
  );

  test("only the limits that are there are read", () => {
    expect(read([bead(sum, {}, { lower: chars("i") }), ...chars("a")])).toBe(
      "sigma summation Underscript i Endscripts a",
    );
    expect(read([bead(sum, {}, { upper: chars("n") }), ...chars("a")])).toBe(
      "sigma summation Overscript n Endscripts a",
    );
    expect(read([bead(sum), ...chars("a")])).toBe("sigma summation a");
  });

  test("an empty limit is blank", () => {
    expect(read([bead(sum, {}, { lower: [] })])).toBe(
      "sigma summation Underscript blank Endscripts",
    );
  });

  test.each(["verbose", "brief", "superbrief"] as const)(
    "a limit, %s",
    (verbosity) => {
      const lim = bead(limit, {}, { lower: chars("x→0") });
      expect(read([lim, ...chars("f")], verbosity)).toBe(
        "limit Underscript x right arrow 0 Endscripts f",
      );
    },
  );

  test("a limit with both", () => {
    expect(
      read([bead(limit, {}, { lower: chars("n"), upper: chars("2") })]),
    ).toBe("limit Underscript n Overscript 2 Endscripts");
  });
});

describe("integral", () => {
  test.each([
    ["verbose", "integral Subscript 0 Superscript 1 Baseline x d x"],
    ["brief", "integral Sub 0 Sup 1 Base x d x"],
    ["superbrief", "integral Sub 0 Sup 1 Base x d x"],
  ] as const)(
    "its limits are scripts, the lower first, %s",
    (verbosity, expected) => {
      const both = bead(integral, {}, { lower: chars("0"), upper: chars("1") });
      expect(read([both, ...chars("xdx")], verbosity)).toBe(expected);
    },
  );

  test("only the limits that are there are read", () => {
    expect(
      read([bead(integral, {}, { lower: chars("R") }), ...chars("f")]),
    ).toBe("integral Subscript cap R Baseline f");
    expect(read([bead(integral), ...chars("f")])).toBe("integral f");
  });
});

const cases = (...items: [value: Strand, condition: Strand][]) =>
  bead(
    piecewise,
    { separator: "if" },
    { cases: items.map(([value, condition]) => ({ value, condition })) },
  );

describe("piecewise", () => {
  const absolute = cases(
    [[...chars("x"), sup(chars("2"))], chars("x<0")],
    [chars("x"), chars("x>0")],
  );

  test.each([
    [
      "verbose",
      "StartLayout Enlarged left brace, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x greater than 0, EndLayout",
    ],
    [
      "brief",
      "StartLayout, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x greater than 0, EndLayout",
    ],
    [
      "superbrief",
      "Layout, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x greater than 0, EndLayout",
    ],
  ] as const)("cases with if, %s", (verbosity, expected) => {
    expect(read([absolute], verbosity)).toBe(expected);
  });

  test("an empty condition is if, blank", () => {
    expect(read([cases([chars("0"), []])])).toBe(
      "StartLayout Enlarged left brace, 1st Case, 0, if, blank, EndLayout",
    );
  });

  test("if is said whatever separator is drawn", () => {
    const comma = bead(
      piecewise,
      { separator: "," },
      { cases: [{ value: chars("1"), condition: chars("x") }] },
    );
    expect(read([comma], "brief")).toBe(
      "StartLayout, 1st Case, 1, if, x, EndLayout",
    );
  });

  test("a value ending in a script says no Baseline before if", () => {
    expect(read([cases([[...chars("x"), sub(chars("n"))], chars("n")])])).toBe(
      "StartLayout Enlarged left brace, 1st Case, x Subscript n, if, n, EndLayout",
    );
  });
});

const equations = (...items: Strand[]) =>
  bead(system, {}, { equations: items.map((equation) => ({ equation })) });

describe("system", () => {
  const three = equations(chars("x+y=7"), chars("x-y=1"), []);

  test.each([
    [
      "verbose",
      "StartLayout Enlarged left brace 1st Row x plus y equals 7 2nd Row x minus y equals 1 3rd Row blank EndLayout",
    ],
    [
      "brief",
      "StartLayout 1st Row x plus y equals 7 2nd Row x minus y equals 1 3rd Row blank EndLayout",
    ],
    [
      "superbrief",
      "Layout 1st Row x plus y equals 7 2nd Row x minus y equals 1 3rd Row blank EndLayout",
    ],
  ] as const)("each equation is a row, %s", (verbosity, expected) => {
    expect(read([three], verbosity)).toBe(expected);
  });
});

describe("names", () => {
  test("every slot of every built-in has a short name", () => {
    for (const reader of Object.values(defaultReaders)) {
      for (const names of Object.values(reader.slots) as SlotNames[]) {
        expect(names.short).toBeTypeOf("string");
      }
    }
  });
});
