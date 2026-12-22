import { describe, expect, test } from "vitest";
import {
  clipLine,
  colorOf,
  distanceTo,
  distanceToField,
  heightField,
  landscape,
  landscapeCells,
  patchSide,
  sheet,
  vertexFloats,
  type CurvePoint,
  type Mesh,
  type Patch,
} from "./shapes";

const style = { color: colorOf("#000000"), levels: false };
const { NaN: none } = Number;

/** Each vertex of a mesh, as its place and its normal. */
const verticesOf = ({ vertices }: Mesh) =>
  Array.from({ length: vertices.length / vertexFloats }, (_, i) => {
    const floats = [
      ...vertices.slice(i * vertexFloats, (i + 1) * vertexFloats),
    ];
    return { at: floats.slice(0, 3), normal: floats.slice(3) };
  });

test("colors", () => {
  expect(colorOf("#ff0033", 0.5)).toEqual([1, 0, 0.2, 0.5]);
});

test.each<[string, CurvePoint[], CurvePoint[][]]>([
  [
    "inside",
    [
      [0, 0],
      [1, 1],
    ],
    [
      [
        [0, 0],
        [1, 1],
      ],
    ],
  ],
  [
    "outside",
    [
      [0, 3],
      [1, 4],
    ],
    [],
  ],
  [
    "leaves",
    [
      [0, 0],
      [1, 4],
    ],
    [
      [
        [0, 0],
        [0.5, 2],
      ],
    ],
  ],
  [
    "passes through",
    [
      [0, -4],
      [1, 4],
    ],
    [
      [
        [0.25, -2],
        [0.75, 2],
      ],
    ],
  ],
  [
    "leaves and comes back",
    [
      [0, 0],
      [1, 4],
      [2, 0],
    ],
    [
      [
        [0, 0],
        [0.5, 2],
      ],
      [
        [1.5, 2],
        [2, 0],
      ],
    ],
  ],
])("a line clipped to −2 to 2: %s", (_, points, expected) => {
  expect(clipLine(points, -2, 2)).toEqual(expected);
});

test("a line's sheet goes from below to above, facing across it", () => {
  const mesh = sheet(
    [
      [0, 0],
      [2, 0],
    ],
    3,
    style.color,
  );
  expect(verticesOf(mesh)).toEqual([
    { at: [0, 0, -3], normal: [-0, 1, 0] },
    { at: [0, 0, 3], normal: [-0, 1, 0] },
    { at: [2, 0, -3], normal: [-0, 1, 0] },
    { at: [2, 0, 3], normal: [-0, 1, 0] },
  ]);
  expect(mesh.indices).toHaveLength(6);
});

test.each<[string, [number, number][], number]>([
  [
    "passing by",
    [
      [-5, 3],
      [5, 3],
    ],
    3,
  ],
  [
    "ending before the middle",
    [
      [4, 3],
      [8, 6],
    ],
    5,
  ],
  [
    "through the middle",
    [
      [-1, -1],
      [1, 1],
    ],
    0,
  ],
])("how near a line comes: %s", (_, points, expected) => {
  expect(distanceTo(points)).toBeCloseTo(expected);
});

describe("a surface from its heights", () => {
  test("its places and the way it faces", () => {
    // z = x, at −1, 0 and 1 each way.
    const heights = [-1, -1, -1, 0, 0, 0, 1, 1, 1];
    const mesh = heightField(heights, 3, 1, 2, style);
    const vertices = verticesOf(mesh);
    expect(vertices[1]!.at).toEqual([-1, 0, -1]);
    expect(vertices[8]!.at).toEqual([1, 1, 1]);
    for (const { normal } of vertices) {
      expect(normal[0]).toBeCloseTo(-Math.SQRT1_2);
      expect(normal[1]).toBeCloseTo(0);
      expect(normal[2]).toBeCloseTo(Math.SQRT1_2);
    }
    expect(mesh.indices).toHaveLength(4 * 6);
  });

  test("its heights can be along any axis", () => {
    const heights = [5, 6, 7, 8];
    const at = (axis: number) =>
      verticesOf(heightField(heights, 2, 1, axis, style))[1]!.at;
    expect(at(0)).toEqual([6, -1, 1]);
    expect(at(1)).toEqual([-1, 6, 1]);
    expect(at(2)).toEqual([-1, 1, 6]);
  });

  test.each([
    ["whole", [0, 0, 0, 0], 2],
    ["missing a corner", [none, 0, 0, 0], 1],
    ["missing another corner", [0, none, 0, 0], 1],
    ["missing two", [none, none, 0, 0], 0],
    ["breaking from above the ball to below it", [5, 5, -5, -5], 0],
  ])("a cell %s has %3$d triangles", (_, heights, triangles) => {
    const mesh = heightField(heights, 2, 1, 2, style);
    expect(mesh.indices).toHaveLength(triangles * 3);
  });

  test("how near it comes, leaving out where there's none", () => {
    const heights = [none, none, none, none, 4, none, none, none, 2];
    expect(distanceToField(heights, 3, 1)).toBeCloseTo(Math.sqrt(6));
    expect(distanceToField([none, none, none, none], 2, 1)).toBe(Infinity);
  });
});

describe("a landscape", () => {
  /** A patch around the middle of the surface `heightAt`. */
  const patch = (
    step: number,
    heightAt: (x: number, y: number) => number,
  ): Patch => {
    const corner = (-landscapeCells / 2) * step;
    const heights = Array.from({ length: patchSide ** 2 }, (_, k) =>
      heightAt(
        corner + (Math.floor(k / patchSide) - 1) * step,
        corner + ((k % patchSide) - 1) * step,
      ),
    );
    return { heights, step, corner: [corner, corner] };
  };

  /** How much of the plane its triangles cover, seen from above. */
  const areaOf = (mesh: Mesh) => {
    const vertices = verticesOf(mesh);
    let area = 0;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(
        (k) => vertices[mesh.indices[i + k]!]!.at,
      ) as [number[], number[], number[]];
      area +=
        Math.abs(
          (b[0]! - a[0]!) * (c[1]! - a[1]!) - (c[0]! - a[0]!) * (b[1]! - a[1]!),
        ) / 2;
    }
    return area;
  };

  test("each patch surrounds the last, with no hole and no overlap", () => {
    const flat = () => 0;
    const mesh = landscape([patch(1, flat), patch(2, flat)], 2, style);
    expect(areaOf(mesh)).toBeCloseTo((2 * landscapeCells) ** 2);
  });

  test("its patches meet without a gap where the surface bends", () => {
    const bent = (x: number, y: number) => x * x + y * y;
    const mesh = landscape([patch(1, bent), patch(2, bent)], 2, style);
    const place = mesh.vertices;
    // At x = 64, the inner patch's edge, y = 1 is halfway along a larger
    // cell's side, from y = 0 to 2: heights 4096 and 4100.
    const k = (landscapeCells + 1) * patchSide + landscapeCells / 2 + 2;
    const o = k * vertexFloats;
    expect([...place.slice(o, o + 3)]).toEqual([64, 1, 4098]);
  });

  test("a jump at a pole isn't joined, and a steep slope is", () => {
    const pole = (x: number) => 50 / (x + 0.5);
    const cliff = (x: number) => 50 * x;
    const covered = (landscapeCells * 1) ** 2;
    expect(areaOf(landscape([patch(1, pole)], 2, style))).toBeCloseTo(
      covered - landscapeCells,
    );
    expect(areaOf(landscape([patch(1, cliff)], 2, style))).toBeCloseTo(covered);
  });
});
