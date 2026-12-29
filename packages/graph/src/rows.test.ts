import {
  compileFloat,
  compileHolds,
  evaluateFloat,
} from "@bamboo-math/compute";
import { parsePlainText } from "@bamboo-math/parse-plain-text";
import {
  defaultGrammar,
  parseStructs,
  resolveGrammar,
} from "@bamboo-math/strands";
import { describe, expect, test } from "vitest";
import {
  rowContext,
  rowMeaning,
  rowScope,
  type Dimension,
  type RowMeaning,
} from "./rows.js";

const { parselets } = resolveGrammar([defaultGrammar()]);

/** What each row means beside the others, written as plain text. */
function meanings(rows: readonly string[], dimension: Dimension) {
  const parsed = rows.map((text) =>
    parseStructs(parsePlainText(text).result ?? [], parselets, rowContext),
  );
  const { scope, repeated } = rowScope(parsed.map(({ result }) => result));
  return parsed.map((row) => rowMeaning(row, scope, repeated, dimension));
}

/** What a row draws, briefly. */
function drawn(meaning: RowMeaning): string {
  const { curves = [], surfaces = [], points = [] } = meaning;
  const { spacePoints = [], region, line, solid } = meaning;
  return [
    ...curves.map(({ along, boundary }) =>
      boundary ? `boundary along ${along}` : `curve along ${along}`,
    ),
    ...(region ? ["region"] : []),
    ...points.map(({ x, y }) => `(${x}, ${y})`),
    ...surfaces.map(({ axis, shared }) =>
      shared ? `part along ${axis}` : `surface along ${axis}`,
    ),
    ...spacePoints.map(({ x, y, z }) => `(${x}, ${y}, ${z})`),
    ...(line ? [line.kind] : []),
    ...(solid ? [solid.surface ? "traced" : "solid"] : []),
  ].join(", ");
}

const only = (text: string, dimension: Dimension) =>
  meanings([text], dimension)[0]!;

test.each<[string, Dimension, string]>([
  ["y = x^2", 2, "curve along x"],
  ["x = 3", 2, "curve along y"],
  ["sin(x)", 2, "curve along x"],
  ["(x y)^3 = 1", 2, "curve along x"],
  ["x^2 + y^2 = 9", 2, "curve along x, curve along x"],
  ["(x + y)^3 = 1", 2, "curve along x"],
  // Dividing by x would lose the line x = 0.
  ["x y = 0", 2, "curve along y, curve along x"],
  ["x y = x", 2, "curve along y, curve along x"],
  ["x y^2 + y = 1", 2, "region"],
  ["x y = 1", 2, "curve along x"],
  // What can't be solved is only its sides.
  ["x^3 + y^3 = 3x y", 2, "region"],
  ["y = sin(x y)", 2, "region"],
  ["cos(x) = x", 2, "region"],
  ["x^3 + y^3 = 3x y", 3, "region"],
  ["y < x", 2, "region"],
  ["(1, 2)", 2, "(1, 2)"],
  ["x > 2", 1, "region, interval"],
  ["x^2 = 4", 1, "curve along y, curve along y, finiteSet"],
  ["3", 1, "finiteSet"],
  // What can't be solved, or not so that it can be listed, is still a set.
  ["cos(x) = x", 1, "region, setBuilder"],
  ["2^x = 8", 1, "region, setBuilder"],
  ["sin(x) > 0", 1, "region, setBuilder"],
  ["sin(x^2) = 0", 1, "region, setBuilder"],
  // Only some of the numbers everywhere solve it, not all of them.
  ["(-1)^x > 0", 1, "region, setBuilder"],
  ["1, 2, 3", 1, "finiteSet"],
  ["{1, 2, 3}", 1, "finiteSet"],
  ["[1, 3)", 1, "interval"],
  ["{(1, 2), (3, 4)}", 2, "(1, 2), (3, 4)"],
  ["y = x^2", 3, "curve along x"],
  ["z = x + y", 3, "surface along z"],
  ["x + y = z", 3, "surface along z"],
  ["x y", 3, "surface along z"],
  ["z = 1/x", 3, "surface along z"],
  [
    "x^2 + y^2 + z^2 = 9",
    3,
    [
      "part along z, part along z",
      "part along y, part along y",
      "part along x, part along x",
    ].join(", "),
  ],
  ["(1, 2, 3)", 3, "(1, 2, 3)"],
  ["z > x y", 3, "solid"],
  ["0 < z <= x", 3, "solid"],
  // Nothing has to be solved for.
  ["sin(x y z) > y", 3, "solid"],
  ["x^3 + y^3 + z^3 = 3x y z + z", 3, "traced"],
  ["sin(x y z) = z", 3, "traced"],
  ["z^3 + z = x", 3, "surface along x"],
  // Dividing by x or y loses where they're 0.
  ["x y z = 0", 3, "surface along x, surface along y, surface along z"],
  ["x y z = x", 3, "surface along x, surface along z"],
  [
    "(x^2 + y^2 - 4) z = 0",
    3,
    "part along y, part along y, part along x, part along x, surface along z",
  ],
  // Here that's only the line x = y = 0, which z = y/x goes straight up at.
  ["x z = y", 3, "surface along z"],
  ["x y z = 1", 3, "surface along z"],
  // Some factors can be solved for and some can't.
  ["(z - x) (sin(x y z) - z) = 0", 3, "surface along z, traced"],
  // What's in the plane is there too, for the camera to leave behind.
  ["y < x", 3, "region, solid"],
  // Nor for a region, but what's only a line is found by solving.
  ["sin(x y) > 0", 2, "region"],
  ["sin(x y) + y > x", 2, "region"],
  ["sin(x y) + y > x", 3, "region, solid"],
  ["sin(x y) != 0", 2, "region"],
  // One that holds wherever it has a value is filled, as x ≤ x is.
  ["x = x", 1, "region, constant"],
  ["x = x", 2, "region"],
  ["x - x = 0", 2, "region"],
  ["z = z", 3, "solid"],
  ["|x| = x", 3, "traced"],
  ["x = |x|", 3, "traced"],
  ["|x - 50| = x - 50", 3, "traced"],
  // What doesn't depend on x, y or z only says whether the rest can hold.
  ["x + y - y = x", 2, "region"],
  ["x = 2 < 3", 2, "curve along y"],
  ["x = 2 = 2", 3, "curve along y"],
  // An equation in a chain, only where the rest holds.
  ["z = x < 3", 3, "surface along z"],
  ["y = x < 3", 3, "region, surface along y"],
  ["z^3 + z = sin(x y z) < 3", 3, "traced"],
  ["x = y = z", 3, "traced"],
  ["x = y = 2", 2, "region"],
  // Dense with points, in space too.
  ["y < (-1)^x", 3, "boundary along x, region, surface along y, solid"],
  ["z < (-1)^x", 3, "surface along z, solid"],
  ["y = x^x", 3, "curve along x, surface along y"],
  ["y = 2^x", 3, "curve along x"],
  // The dense part of the second, where the first is steep.
  ["x^x = y z", 3, "surface along z, surface along y"],
  ["x^2 = y z", 3, "surface along z"],
])("%s in %dD draws %s", (text, dimension, expected) => {
  expect(drawn(only(text, dimension))).toBe(expected);
});

test.each<[string, Dimension, string]>([
  ["y = x", 1, "This needs y. Switch to 2D to graph it."],
  ["1, 2, 3", 2, "This is a set of numbers. Switch to 1D to graph it."],
  ["{1, 2}", 3, "This is a set of numbers. Switch to 1D to graph it."],
  ["{1, 1/0}", 1, "This isn't a real number."],
  ["f(x) = y", 1, "y isn't defined."],
  ["(1, 2)", 1, "This needs two dimensions. Switch to 2D to graph it."],
  ["z = x", 2, "This needs z. Switch to 3D to graph it."],
  ["x y", 2, "This needs three dimensions. Switch to 3D to graph it."],
  ["(1, 2, 3)", 2, "This needs three dimensions. Switch to 3D to graph it."],
  ["z < x", 2, "This needs z. Switch to 3D to graph it."],
  [
    "z < (-1)^((-1)^x)",
    3,
    "Its solutions are dense in a way this can't work out, so it isn't drawn.",
  ],
  [
    "z = (-1)^x + (-1)^y",
    3,
    "Its solutions are dense in places this can't work out, so only part of it is drawn.",
  ],
  ["z + 1", 3, "This isn't an equation, so it has no graph with z."],
])("%s in %dD says: %s", (text, dimension, message) => {
  const needs = /Switch to (\d)D/.exec(message)?.[1];
  expect(only(text, dimension).message).toEqual({
    text: message,
    warning: true,
    ...(needs && { needs: Number(needs) }),
  });
});

test.each<[string, Dimension, boolean]>([
  ["y = a x", 2, true],
  ["1/0", 2, true],
  ["(1, 1/0)", 2, true],
  // Results, though nothing is drawn for them.
  ["1 + 2", 2, false],
  ["2 + 2 = 5", 2, false],
  ["int_0^4 x dx", 2, false],
])("whether what %s in %dD says is a warning: %s", (text, dimension, warns) => {
  const { message } = only(text, dimension);
  expect(message?.text).toBeTruthy();
  expect(message?.warning ?? false).toBe(warns);
});

test.each<[string, 1 | 2 | 3]>([
  ["x = x + 1", 1],
  ["x = x + 1", 2],
  ["z = z + 1", 3],
  ["x > x", 2],
  ["x = 2 > 3", 1],
  ["x = 2 > 3", 2],
  ["z < 3 < 2", 3],
])("%s in %dD says it's never true", (text, dimension) => {
  const { message, ...rest } = only(text, dimension);
  expect(message?.text).toBe("This is never true.");
  expect(rest).toEqual({});
});

test("a warning from the plane is gone where the number line has a graph", () => {
  expect(only("(-2)^x = 5", 2).message?.warning).toBe(true);
  expect(only("cos(x) = x", 1).message).toBeUndefined();
});

test("an inequality in x and y says nothing in 3D, where it's a solid", () => {
  expect(only("y < x", 3).message).toBeUndefined();
  expect(only("sin(x y) + y > x", 3).message).toBeUndefined();
});

describe("integrals", () => {
  test.each<[string, Dimension, string, string]>([
    ["int_0^4 x dx", 2, "= 8", "curve along x, region"],
    ["int_0^4 y dy", 2, "= 8", "curve along y, region"],
    ["int_0^4 t dt", 2, "= 8", "curve along x, region"],
    ["int_0^4 y dy", 3, "= 8", "curve along y, region"],
    // The outer variable's axis, along the inner integral's value.
    ["int_0^4 int_0^4 (x+y) dy dx", 2, "= 64", "curve along x, region"],
    ["int_0^4 int_0^4 (x+y) dx dy", 2, "= 64", "curve along y, region"],
    ["int_0^4 int_0^4 (x+t) dx dt", 2, "= 64", "curve along x, region"],
  ])("%s in %dD says %s and draws %s", (text, dimension, message, expected) => {
    const meaning = only(text, dimension);
    expect(meaning.message?.text).toBe(message);
    expect(drawn(meaning)).toBe(expected);
  });

  test.each<[string, string, string]>([
    ["int_0^4 y dy", "y", "x"],
    ["int_0^4 x dx", "x", "y"],
  ])("the area of %s is along %s", (text, along, across) => {
    const { relation } = only(text, 2).region!;
    const inside = compileHolds(relation, {}, [along, across]);
    expect([inside(3, 1), inside(1, 3), inside(5, 1)]).toEqual([
      true,
      false,
      false,
    ]);
  });

  /** Whether a surface of `row`'s volume along `axis` is over a place. */
  const over = (row: RowMeaning, axis: string, place: [number, number]) => {
    const across = ["x", "y", "z"].filter((other) => other !== axis);
    return row
      .surfaces!.filter((surface) => surface.axis === axis)
      .map(({ node, where }) =>
        where!.every((c) => compileHolds(c, {}, across)(...place))
          ? compileFloat(node, {}, across)(...place)
          : undefined,
      );
  };

  test("a double integral is a volume in 3D: a top, a base and sides", () => {
    const row = only("int_0^4 int_0^4 (x+y) dy dx", 3);
    expect(row.message?.text).toBe("= 64");
    expect(over(row, "z", [1, 2])).toEqual([3, 0]);
    expect(over(row, "z", [5, 2])).toEqual([undefined, undefined]);
    // At y = 0 the top is at z = x, and at y = 4 it's at x + 4.
    expect(over(row, "y", [1, 0.5])).toEqual([0, 4]);
    expect(over(row, "y", [1, 3])).toEqual([undefined, 4]);
    expect(over(row, "x", [1, 3])).toEqual([undefined, 4]);
  });

  test("an inner bound can use the outer variable", () => {
    const row = only("int_0^4 int_0^x (x+y) dy dx", 3);
    expect(over(row, "z", [3, 2])).toEqual([5, 0]);
    expect(over(row, "z", [2, 3])).toEqual([undefined, undefined]);
    expect(over(row, "y", [3, 1])).toEqual([0, 3]);
    // At x = 0 it has no width.
    expect(over(row, "x", [1, 1])).toEqual([undefined, 4]);
  });

  test.each([
    ["int_0^4 int_0^1 (x+y) dx dy", "z", "x", "y"],
    ["int_0^4 int_0^1 (x+z) dz dx", "y", "z", "x"],
    ["int_0^4 int_0^1 (s+t) ds dt", "z", "y", "x"],
    ["int_0^4 int_0^1 (x+t) dx dt", "z", "x", "y"],
  ])("%s has its height along %s", (text, height, inner, outer) => {
    expect(only(text, 3).surfaces!.map(({ axis }) => axis)).toEqual([
      ...[height, height],
      ...[inner, inner],
      ...[outer, outer],
    ]);
  });

  test.each([
    ["int_0^4 int_0^1 x dx dx", "curve along x, region"],
    ["int_0^x int_0^1 (s+t) ds dt", "curve along x"],
  ])("%s isn't a volume", (text, expected) => {
    expect(drawn(only(text, 3))).toBe(expected);
  });
});

describe("rows that use each other", () => {
  test("a number gets a slider, and moves what uses it", () => {
    const [a, plane] = meanings(["a = 2", "x = a"], 3);
    expect(a!.slider).toBe(2);
    expect(drawn(plane!)).toBe("curve along y");
  });

  test("a name no row defines is missing", () => {
    expect(only("y = a x", 2).missing).toBe("a");
    expect(only("z = a x", 3).missing).toBe("a");
    expect(only("z > a x", 3).missing).toBe("a");
  });

  test.each<[string, Dimension, string]>([
    ["P = (1, 2)", 2, "(1, 2)"],
    ["P = (1, 2), (3, 4)", 2, "(1, 2), (3, 4)"],
    ["P = (1, 2, 3)", 3, "(1, 2, 3)"],
    ["P = (1, 2, 3), (4, 5, 6)", 3, "(1, 2, 3), (4, 5, 6)"],
    ["P = {1, 2}", 1, "finiteSet"],
    ["P = 1, 2", 1, "finiteSet"],
  ])("%s is drawn in %dD, and so is P", (text, dimension, expected) => {
    expect(meanings([text, "P"], dimension).map(drawn)).toEqual([
      expected,
      expected,
    ]);
  });

  test.each<Dimension>([1, 2, 3])(
    "a name defined twice says so in %dD",
    (d) => {
      expect(meanings(["a = 1", "a = 2"], d)[0]!.message?.text).toBe(
        "a is defined more than once.",
      );
    },
  );

  test("a function of two variables is a surface", () => {
    const rows = ["f(x, y) = x y"];
    expect(drawn(meanings(rows, 3)[0]!)).toBe("surface along z");
    expect(meanings(rows, 2)[0]!.message?.text).toBe(
      "This needs three dimensions. Switch to 3D to graph it.",
    );
  });

  test("the number line knows what rows define", () => {
    const [, solutions] = meanings(["a = 2", "x > a"], 1);
    const line = solutions!.line!;
    if (line.kind !== "interval") throw new Error(`It's a ${line.kind}.`);
    expect(evaluateFloat(line.lower, {})).toBe(2);
    expect(line.lowerClosed).toBe(false);
  });

  test("a name defined twice isn't guessed at", () => {
    const { repeated } = rowScope(
      ["a = 1", "a = 2", "b = 3"].map(
        (text) =>
          parseStructs(parsePlainText(text).result!, parselets, rowContext)
            .result,
      ),
    );
    expect([...repeated]).toEqual(["a"]);
  });
});

test("an empty row says nothing, and an unfinished one says so", () => {
  expect(only("", 2)).toEqual({});
  const unfinished = parseStructs(
    [...parsePlainText("y = x").result!, ...parsePlainText("x + 1").result!]
      .slice(0, 2)
      .concat(parsePlainText("x + 1").result!.slice(1, 2)),
    parselets,
    rowContext,
  );
  expect(rowMeaning(unfinished, {}, new Set(), 2).message?.text).toBe(
    "This isn't finished yet.",
  );
});
