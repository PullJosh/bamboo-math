import { evaluateFloat } from "@bamboo-math/compute";
import { parsePlainText } from "@bamboo-math/parse-plain-text";
import {
  defaultGrammar,
  parseStructs,
  resolveGrammar,
} from "@bamboo-math/strands";
import { describe, expect, test } from "vitest";
import { context, meaningOf, scopeOf, type RowMeaning } from "./interpret";
import type { Dimension } from "./scene/camera";

const { parselets } = resolveGrammar([defaultGrammar()]);

/** What each row means beside the others, written as plain text. */
function meanings(rows: readonly string[], dimension: Dimension) {
  const parsed = rows.map((text) =>
    parseStructs(parsePlainText(text).result ?? [], parselets, context),
  );
  const { scope, repeated } = scopeOf(parsed.map(({ result }) => result));
  return parsed.map((row) => meaningOf(row, scope, repeated, dimension));
}

/** What a row draws, briefly. */
function drawn(meaning: RowMeaning): string {
  const { curves = [], surfaces = [], points = [] } = meaning;
  const { spacePoints = [], region, line } = meaning;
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
  ].join(", ");
}

const only = (text: string, dimension: Dimension) =>
  meanings([text], dimension)[0]!;

test.each<[string, Dimension, string]>([
  ["y = x^2", 2, "curve along x"],
  ["x = 3", 2, "curve along y"],
  ["sin(x)", 2, "curve along x"],
  ["x^2 + y^2 = 9", 2, "curve along x, curve along x"],
  ["y < x", 2, "boundary along x, region"],
  ["(1, 2)", 2, "(1, 2)"],
  ["x > 2", 1, "boundary along y, region, interval"],
  ["x^2 = 4", 1, "curve along y, curve along y, finiteSet"],
  ["3", 1, "finiteSet"],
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
])("%s in %dD draws %s", (text, dimension, expected) => {
  expect(drawn(only(text, dimension))).toBe(expected);
});

test.each<[string, Dimension, string]>([
  ["y = x", 1, "This needs y. Switch to 2D to graph it."],
  ["(1, 2)", 1, "This needs two dimensions. Switch to 2D to graph it."],
  ["z = x", 2, "This needs z. Switch to 3D to graph it."],
  ["x y", 2, "This needs three dimensions. Switch to 3D to graph it."],
  ["(1, 2, 3)", 2, "This needs three dimensions. Switch to 3D to graph it."],
  ["z < x", 3, "Inequalities with z can't be drawn yet."],
  ["y < x", 3, "Inequalities are only shaded where z = 0 yet."],
  ["z + 1", 3, "This isn't an equation, so it has no graph with z."],
])("%s in %dD says: %s", (text, dimension, message) => {
  expect(only(text, dimension).message).toBe(message);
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
  });

  test("a function of two variables is a surface", () => {
    const rows = ["f(x, y) = x y"];
    expect(drawn(meanings(rows, 3)[0]!)).toBe("surface along z");
    expect(meanings(rows, 2)[0]!.message).toBe(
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
    const { repeated } = scopeOf(
      ["a = 1", "a = 2", "b = 3"].map(
        (text) =>
          parseStructs(parsePlainText(text).result!, parselets, context).result,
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
    context,
  );
  expect(meaningOf(unfinished, {}, new Set(), 2).message).toBe(
    "This isn't finished yet.",
  );
});
