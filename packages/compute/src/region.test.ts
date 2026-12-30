import {
  abs,
  add,
  and,
  call,
  chain,
  constants,
  divide,
  eq,
  ge,
  gt,
  le,
  lt,
  multiply,
  ne,
  not,
  or,
  piecewise,
  power,
  sqrt,
  subtract,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileRegion, type RegionSample } from "./index.js";
import type { Scope } from "./scope.js";

const over = (
  condition: Node,
  size = 5,
  step = 0.1,
  scope: Scope = {},
): RegionSample =>
  compileRegion(condition, scope, ["x", "y"])(
    { x: [-size, size], y: [-size, size] },
    step,
  );

/** The area the triangles fill, each counted whichever way round it is. */
function area({ positions: p, triangles }: RegionSample): number {
  let total = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 2 * triangles[i + k]!) as [
      number,
      number,
      number,
    ];
    total +=
      Math.abs(
        (p[b]! - p[a]!) * (p[c + 1]! - p[a + 1]!) -
          (p[c]! - p[a]!) * (p[b + 1]! - p[a + 1]!),
      ) / 2;
  }
  return total;
}

const length = (line: readonly (readonly [number, number])[]) =>
  line
    .slice(1)
    .reduce(
      (sum, [x, y], i) => sum + Math.hypot(x - line[i]![0], y - line[i]![1]),
      0,
    );
const total = (sample: RegionSample, included: boolean) =>
  sample.sides
    .filter((side) => side.included === included)
    .reduce((sum, side) => sum + length(side.line), 0);

const circle = add(power("x", 2), power("y", 2));
const product = multiply("x", "y");

describe("solved regions", () => {
  test.each<[string, Node, number]>([
    ["y > x", gt("y", "x"), 50],
    ["x > 2", gt("x", 2), 30],
    ["x² + y² < 9", lt(circle, 9), 9 * Math.PI],
    [
      "0 < y ≤ 4 − x²",
      chain(0, "lt", "y", "le", subtract(4, power("x", 2))),
      32 / 3,
    ],
    ["xy > 0", gt(product, 0), 50],
    ["y ≠ x", ne("y", "x"), 100],
    ["y < √x", lt("y", sqrt("x")), 25 + (2 / 3) * 5 ** 1.5],
    ["y < 0 or y > 3", or(lt("y", 0), gt("y", 3)), 70],
    ["not y < 0", not(lt("y", 0)), 50],
  ])("%s fills its area", (_, condition, expected) => {
    expect(area(over(condition))).toBeCloseTo(expected, 0);
  });

  test("sides are included where the relation is", () => {
    const strict = over(lt("y", "x"));
    expect(total(strict, false)).toBeCloseTo(10 * Math.SQRT2);
    expect(total(strict, true)).toBe(0);
    expect(total(over(le("y", "x")), true)).toBeCloseTo(10 * Math.SQRT2);
  });

  test("a sliver far thinner than the step is found", () => {
    const thin = over(and(gt("y", 1), lt("y", 1.001)));
    expect(area(thin)).toBeCloseTo(0.01, 6);
  });

  test("holes and asymptotes are the boundary's", () => {
    const hole = over(lt("y", divide(power("x", 2), "x")));
    expect(hole.holes).toEqual([[0, 0]]);
    expect(over(lt("y", divide(1, "x"))).asymptotes).toEqual([
      { variable: "x", at: 0 },
    ]);
  });

  test("a circle's halves don't end in dots, but √x does", () => {
    expect(over(lt(circle, 9))).toMatchObject({ dots: [], holes: [] });
    expect(over(le("y", sqrt("x")))).toMatchObject({
      dots: [[0, 0]],
      holes: [],
    });
    expect(over(lt("y", sqrt("x")))).toMatchObject({
      dots: [],
      holes: [[0, 0]],
    });
  });

  test("where a boundary jumps, each end is a dot if it's in the region", () => {
    const jump = piecewise([["x", gt("x", 0)]], 2);
    const [below, upTo] = [over(lt("y", jump)), over(le("y", jump))];
    expect(below).toMatchObject({ dots: [[0, 0]], holes: [[0, 2]] });
    expect(below.sides).toHaveLength(2);
    expect(below.sides.every(({ included }) => !included)).toBe(true);
    expect(upTo.dots).toHaveLength(2);
    expect(over(ge("y", jump))).toMatchObject({
      dots: [[0, 2]],
      holes: [[0, 0]],
    });
  });

  test("a circle's edge has no gap, whether or not it's included", () => {
    const squares = add(power("x", 2), power("y", 2));
    for (const condition of [le(squares, 9), lt(squares, 9)]) {
      for (const { line } of over(condition).sides) {
        expect([line[0]![0], line.at(-1)![0]]).toEqual([-3, 3]);
      }
    }
  });
});

describe("regions that can't be solved", () => {
  test("sin(xy) > 0 fills only where it holds, up to its sides", () => {
    const sample = over(gt(call(constants.sin, product), 0), 3, 0.05);
    const { positions: p, triangles, sides } = sample;
    let wrong = 0;
    for (let i = 0; i < triangles.length; i += 3) {
      const corners = [0, 1, 2].map((k) => 2 * triangles[i + k]!);
      const x = corners.reduce((sum, c) => sum + p[c]!, 0) / 3;
      const y = corners.reduce((sum, c) => sum + p[c + 1]!, 0) / 3;
      if (Math.sin(x * y) < -0.02) wrong++;
    }
    expect(wrong).toBe(0);
    expect(sides.length).toBeGreaterThan(0);
    for (const side of sides) {
      expect(side.included).toBe(false);
      for (const [x, y] of side.line) {
        expect(Math.abs(Math.sin(x * y))).toBeLessThan(1e-4);
      }
    }
  });

  test("its area matches counting", () => {
    let count = 0;
    const n = 1500;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const [x, y] = [i, j].map((k) => -3 + (6 * (k + 0.5)) / n) as [
          number,
          number,
        ];
        if (Math.sin(x * y) > 0) count++;
      }
    }
    const sampled = area(over(gt(call(constants.sin, product), 0), 3, 0.05));
    expect(sampled).toBeCloseTo((36 * count) / n ** 2, 1);
  });

  test("≥ includes its sides", () => {
    const sample = over(ge(call(constants.sin, product), 0), 3, 0.05);
    expect(total(sample, true)).toBeGreaterThan(10);
    expect(total(sample, false)).toBe(0);
  });

  test("a closed boundary is one line that ends where it starts", () => {
    // |x|³ + |y|³ < 8
    const cubes = add(power(abs("x"), 3), power(abs("y"), 3));
    const { sides } = over(lt(cubes, 8));
    expect(sides).toHaveLength(1);
    const { line } = sides[0]!;
    expect(line.at(-1)![0]).toBeCloseTo(line[0]![0], 9);
    expect(line.at(-1)![1]).toBeCloseTo(line[0]![1], 9);
  });

  test("a pole is never included", () => {
    // 1/sin(xy) ≥ 0 jumps past 0 without reaching it.
    const sample = over(
      ge(divide(1, call(constants.sin, product)), 0),
      3,
      0.05,
    );
    expect(total(sample, true)).toBe(0);
    expect(total(sample, false)).toBeGreaterThan(10);
  });

  test("the triangles don't leave the rectangle", () => {
    const { positions } = over(gt(call(constants.sin, product), 0), 3, 0.07);
    expect(positions.every((n) => Math.abs(n) <= 3)).toBe(true);
  });
});

describe("equations", () => {
  const sin = (node: Node) => call(constants.sin, node);
  const cubic = add(power("y", 3), "y", power("x", 2));
  /** The furthest any point of the curve is from solving `f = 0`. */
  const furthest = (
    sample: RegionSample,
    f: (x: number, y: number) => number,
  ) =>
    Math.max(
      ...sample.sides.flatMap(({ line }) =>
        line.map(([x, y]) => Math.abs(f(x, y))),
      ),
    );

  test("is only its curve", () => {
    const sample = over(eq(add(power("y", 3), "y"), power("x", 3)));
    expect(sample.triangles).toHaveLength(0);
    expect(sample.sides).toHaveLength(1);
    expect(sample.sides[0]!.included).toBe(true);
    expect(furthest(sample, (x, y) => y ** 3 + y - x ** 3)).toBeLessThan(1e-9);
    expect(total(sample, true)).toBeGreaterThan(14);
  });

  test("crosses itself", () => {
    // Two loops, each as far as 3 from the origin.
    const x2 = power("x", 2);
    const y2 = power("y", 2);
    const sample = over(
      eq(power(add(x2, y2), 2), multiply(9, subtract(x2, y2))),
      5,
      0.05,
    );
    expect(total(sample, true)).toBeCloseTo(15.73, 1);
  });

  test("that only touches 0 is drawn like one that crosses it", () => {
    const squared = over(eq(power(cubic, 2), 0));
    const crossing = over(eq(cubic, 0));
    expect(squared.sides).toHaveLength(1);
    expect(total(squared, true)).toBeCloseTo(total(crossing, true), 1);
  });

  test("has no line along a pole", () => {
    const tan = call(constants.tan, product);
    const sample = over(eq(tan, 1), 3, 0.05);
    const worst = furthest(sample, (x, y) => Math.tan(x * y) - 1);
    expect(worst).toBeLessThan(1e-6);
  });

  test("folds back in tips narrower than the samples", () => {
    // Each branch but the first turns back where xy is an odd π/2 and more.
    const sample = over(eq("y", sin(product)), 10, 0.1);
    const f = (x: number, y: number) => y - Math.sin(x * y);
    expect(furthest(sample, f)).toBeLessThan(1e-9);
    expect(sample.dots).toEqual([]);
    // No line stops short of the edge.
    for (const { line } of sample.sides) {
      for (const [x] of [line[0]!, line.at(-1)!]) {
        expect(Math.abs(x)).toBeCloseTo(10, 9);
      }
    }
  });

  test("has points that stand apart", () => {
    const sample = over(
      eq(add(power(sin(symbol("x")), 2), power(sin(subtract("y", 1)), 2)), 0),
      3,
      0.07,
    );
    expect(sample.sides).toEqual([]);
    const places = sample.dots.map((p) => p.map((n) => n.toFixed(4)).join());
    expect(places.sort()).toEqual(["0.0000,-2.1416", "0.0000,1.0000"]);
  });

  test("goes on to the edge of where it has values", () => {
    // y is e^(y − 3)/x, which is closer to 0 than the samples are.
    const ln = (node: string) => call(constants.ln, node);
    const { sides } = over(
      eq(add(ln("x"), ln("y")), subtract("y", 3)),
      5,
      0.13,
    );
    const low = sides.flatMap(({ line }) => line).filter(([, y]) => y < 0.1);
    expect(Math.max(...low.map(([x]) => x))).toBe(5);
  });

  test("with no solutions, or that's always true, has no curve", () => {
    const cos = call(constants.cos, product);
    for (const equation of [
      eq(sin(product), 2),
      eq(add(power(sin(product), 2), power(cos, 2)), 1),
    ]) {
      expect(over(equation)).toMatchObject({ sides: [], dots: [] });
    }
  });
});

test("the scope gives values and definitions, but not the variables", () => {
  const scope = { a: 2, y: 7, b: multiply("a", "x") };
  expect(area(over(gt("x", "a"), 5, 0.1, scope))).toBeCloseTo(30);
  expect(area(over(gt("y", "b"), 5, 0.1, scope))).toBeCloseTo(50, 1);
});

test("the places to sample at can be listed", () => {
  const sample = compileRegion(gt("y", "x"), {}, ["x", "y"]);
  const places = { x: [-1, 0, 1], y: [-1, 0, 1] };
  expect(area(sample({ x: [-2, 2], y: [-2, 2] }, places))).toBeCloseTo(8);
});

test("a region that's only dense fills nothing", () => {
  const sample = over(lt("y", power(-1, "x")));
  expect(sample.triangles).toHaveLength(0);
  expect(sample.sides).toEqual([]);
  // y < xˣ is dense only where x < 0.
  const part = over(lt("y", power("x", "x")), 2, 0.05);
  expect(Math.min(...part.positions.filter((_, i) => i % 2 === 0))).toBe(0);
});

test("an equation fills nothing", () => {
  expect(over(eq("y", "x")).triangles).toHaveLength(0);
});

test("a missing range throws", () => {
  const sample = compileRegion(gt("y", "x"), {}, ["x", "y"]);
  expect(() => sample({ x: [0, 1] }, 0.1)).toThrow(/range and step for y/);
});

describe("lines too close together to trace", () => {
  const rings = add(power("x", 2), power("y", 2));
  const xy = multiply("x", "y");
  const waves = [call(constants.sin, rings), call(constants.cos, xy)] as const;
  /** How much of the window is filled as crowded. */
  const covered = ({ areas }: RegionSample) =>
    areas.reduce((sum, [[a, b], [c, d]]) => sum + (c - a) * (d - b), 0);

  test.each<[string, Node, number, number]>([
    ["an equation's", eq(...waves), 40, 6400],
    ["an equation's, farther out", eq(...waves), 300, 360_000],
    ["an inequality's", lt(...waves), 40, 6400],
    [
      "only where they bound the region",
      and(lt(...waves), gt(add("x", "y"), 0)),
      300,
      180_000,
    ],
    [
      "only as far as they go",
      eq(add("x", multiply(3, call(constants.sin, multiply(5000, xy)))), "y"),
      10,
      // Between y = x − 3 and y = x + 3.
      400 - 17 ** 2,
    ],
  ])("are filled: %s", (_, condition, size, expected) => {
    const share = covered(over(condition, size, size / 100)) / expected;
    expect(share).toBeGreaterThan(0.95);
    expect(share).toBeLessThan(1.05);
  });

  // Tracing this much takes CI longer than the usual 5 seconds.
  test("the rest is still traced", { timeout: 60_000 }, () => {
    const { areas, sides } = over(eq(...waves), 20, 0.1);
    const isNear = ([u, v]: readonly [number, number]) => Math.hypot(u, v) < 3;
    expect(areas.flat().some(isNear)).toBe(false);
    expect(sides.flatMap(({ line }) => line).some(isNear)).toBe(true);
  });

  const cubes = add(power("x", 3), power("y", 3));
  test.each<[string, Node]>([
    ["a loop that crosses itself", eq(cubes, multiply(3, xy))],
    ["a grid of lines", eq(call(constants.sin, "x"), call(constants.sin, "y"))],
    ["lines with poles between", eq(call(constants.tan, xy), 1)],
    ["lines it only touches", eq(call(constants.sin, xy), 1)],
    ["an inequality", lt(cubes, multiply(3, xy))],
    // Lines with poles between take CI longer than the usual 5 seconds.
  ])("none are, at any size: %s", { timeout: 60_000 }, (_, condition) => {
    for (const size of [10, 1, 1e-3, 1e-6]) {
      expect(over(condition, size, size / 112).areas).toEqual([]);
    }
  });
});

describe("a boundary too dense to sample", () => {
  const wave = call(constants.cos, power(2, "x"));
  const sampled = (condition: Node) =>
    compileRegion(condition, {}, ["x", "y"])({ x: [10, 12], y: [-3, 3] }, 0.02);
  /** The least and greatest y a region's bands have. */
  const reach = ({ bands }: RegionSample) => {
    const ys = bands.flat(2).map(([, y]) => y);
    return [Math.min(...ys), Math.max(...ys)] as const;
  };

  test.each<[string, Node, number, number]>([
    ["all of it", lt("y", wave), -1, 1],
    ["only where it bounds the region", chain(0, "lt", "y", "lt", wave), 0, 1],
  ])("is given as a band, %s", (_, condition, low, high) => {
    const sample = sampled(condition);
    expect(sample.bands).toHaveLength(1);
    const [least, most] = reach(sample);
    expect(least).toBeCloseTo(low, 1);
    expect(most).toBeCloseTo(high, 1);
  });

  test("the region is filled up to it", () => {
    const filled = area(sampled(lt("y", wave)));
    // From −3 to −1, and anything up to 1 where the band covers it.
    expect(filled).toBeGreaterThan(3.99);
    expect(filled).toBeLessThan(8.01);
  });
});

test.each<[string, Node, number]>([
  ["an equation", eq(abs("x"), "x"), 18],
  ["an inequality", le(abs("x"), "x"), 18],
  ["an identity", le("x", "x"), 36],
  [
    "one a float can't quite tell",
    eq(
      add(
        power(call(constants.sin, symbol("x")), 2),
        power(call(constants.cos, symbol("x")), 2),
      ),
      1,
    ),
    36,
  ],
  ["one only near it", eq(add(power("x", 20), 1), 1), 0],
  ["one that's never so", lt("x", "x"), 0],
])("fills where both sides are the same: %s", (_, condition, filled) => {
  expect(area(over(condition, 3, 0.1))).toBeCloseTo(filled, 1);
});

// The grid has no line at 0, where the edge is.
test.each<[string, Node, boolean, number]>([
  ["|x| = x", eq(abs("x"), "x"), true, 1],
  ["x = |x|", eq("x", abs("x")), true, 1],
  ["x ≠ |x|", ne("x", abs("x")), false, -1],
])("%s has one line for its edge", (_, condition, included, side) => {
  const sample = over(condition, 3.01, 0.137);
  expect(sample.dots).toEqual([]);
  expect(sample.sides).toHaveLength(1);
  expect(sample.sides[0]!.included).toBe(included);
  for (const [x] of sample.sides[0]!.line) expect(x).toBeCloseTo(0, 6);
  expect(area(sample)).toBeCloseTo(3.01 * 6.02, 4);
  const xs = sample.positions.filter((_x, i) => i % 2 === 0);
  expect(Math.max(...xs.map((x) => side * x))).toBeCloseTo(3.01);
  expect(Math.min(...xs.map((x) => side * x))).toBeCloseTo(0, 6);
});

test("an equation that fills an area is cut down by the rest of its chain", () => {
  const sample = over(chain("x", "eq", abs("x"), "lt", 2), 3.01, 0.137);
  expect(area(sample)).toBeCloseTo(2 * 6.02, 4);
  expect(sample.sides.map(({ included }) => included)).toEqual([true, false]);
  // Where another equation has to hold too, there's only its curve.
  const ray = over(chain("y", "eq", abs("x"), "eq", "x"), 3.01, 0.137);
  expect(ray.triangles).toHaveLength(0);
  expect(total(ray, true)).toBeCloseTo(3.01 * Math.SQRT2, 4);
});

test("an equation can fill an area and have a curve elsewhere", () => {
  const input = eq(multiply(subtract(abs("x"), "x"), add("x", "y")), 0);
  const { sides } = over(input, 3.01, 0.137);
  expect(sides).toHaveLength(2);
  for (const [x, y] of sides[1]!.line) {
    expect(x).toBeLessThan(0);
    expect(x + y).toBeCloseTo(0, 6);
  }
});

describe("what has no area", () => {
  const sin = (node: Node) => call(constants.sin, node);
  const place = ([x, y]: readonly number[]) =>
    [x!, y!].map((n) => Number(n.toFixed(4)) + 0).join();
  const dotsOf = (condition: Node) =>
    over(condition, 3, 0.07).dots.map(place).sort();
  const holesOf = (condition: Node) =>
    over(condition, 3, 0.07).holes.map(place).sort();
  const squares = add(power("x", 2), power("y", 2));

  test("≠ leaves out lines, solved or not", () => {
    for (const condition of [
      ne(sin(product), 0),
      ne(sin(symbol("x")), 0),
      ne(subtract(power("x", 3), "x"), 0),
    ]) {
      const sample = over(condition, 3, 0.07);
      expect(area(sample)).toBeCloseTo(36);
      expect(total(sample, false)).toBeGreaterThan(5);
      expect(total(sample, true)).toBe(0);
    }
  });

  test("or a point, or a hole in a curve", () => {
    expect(holesOf(ne(add(abs("x"), abs("y")), 0))).toEqual(["0,0"]);
    expect(holesOf(ne(squares, 0))).toEqual(["0,0"]);
    expect(holesOf(gt(squares, 0))).toEqual(["0,0"]);
    expect(holesOf(chain("y", "eq", "x", "ne", 2))).toEqual(["2,2"]);
    expect(holesOf(chain(add(power("y", 3), "y"), "eq", "x", "ne", 2))).toEqual(
      ["2,1"],
    );
  });

  test("two equations are the points where they meet", () => {
    expect(dotsOf(chain("x", "eq", "y", "eq", 2))).toEqual(["2,2"]);
    expect(dotsOf(and(eq(squares, 5), eq("y", power("x", 2))))).toEqual(
      // y² + y = 5 at y = (√21 − 1)/2.
      ["-1.3384,1.7913", "1.3384,1.7913"],
    );
    // The line only touches the circle.
    expect(dotsOf(and(eq(squares, 4), eq("y", 2)))).toEqual(["0,2"]);
  });

  test("≤ can hold only where it's equal", () => {
    expect(dotsOf(le(squares, 0))).toEqual(["0,0"]);
    expect(dotsOf(le(add(abs(subtract("x", 1)), abs("y")), 0))).toEqual([
      "1,0",
    ]);
    const line = over(le(power(subtract("x", "y"), 2), 0));
    expect(line.triangles).toHaveLength(0);
    expect(total(line, true)).toBeCloseTo(10 * Math.SQRT2);
  });

  test("a curve stops where the rest of its chain does", () => {
    const sample = over(chain("y", "eq", sin(product), "lt", "x"), 3, 0.05);
    expect(sample.sides.length).toBeGreaterThan(0);
    for (const { line, included } of sample.sides) {
      expect(included).toBe(true);
      for (const [x, y] of line) {
        expect(Math.abs(y - Math.sin(x * y))).toBeLessThan(1e-3);
        expect(y).toBeLessThan(x + 1e-9);
      }
    }
  });

  test("links with no variables only say whether the rest can hold", () => {
    expect(total(over(chain("x", "eq", 2, "lt", 3)), true)).toBeCloseTo(10);
    expect(over(chain("x", "eq", 2, "gt", 3)).sides).toEqual([]);
  });
});
