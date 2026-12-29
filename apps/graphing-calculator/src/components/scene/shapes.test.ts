import { describe, expect, test } from "vitest";
import type { Vec3 } from "./camera";
import {
  clipLine,
  colorOf,
  distanceTo,
  distanceToMesh,
  isAround,
  placedSolid,
  sheet,
  sheetRows,
  surfaceMesh,
  vanishing,
  vertexFloats,
  waveIn,
  type CurvePoint,
  type Mesh,
} from "./shapes";

const style = { color: colorOf("#000000"), levels: false };

/** Each vertex of a mesh, as its place and its normal. */
const verticesOf = ({ vertices }: Mesh) =>
  Array.from({ length: vertices.length / vertexFloats }, (_, i) => {
    const floats = [
      ...vertices.slice(i * vertexFloats, (i + 1) * vertexFloats),
    ];
    return { at: floats.slice(0, 3), normal: floats.slice(3, 6) };
  });

test.each([
  ["around the middle", [0, 0, 0], true],
  ["above it", [0, 0, 2], false],
  ["beside it", [2, 0, 0], false],
])("a closed mesh %s", (_, [x, y, z], expected) => {
  // A tetrahedron, 1 or more from its middle to its corners.
  const corners = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ].map(([a, b, c]) => [a! + x!, b! + y!, c! + z!]);
  const vertices = new Float32Array(4 * vertexFloats);
  corners.forEach((corner, i) => vertices.set(corner, i * vertexFloats));
  const indices = new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]);
  expect(isAround({ vertices, indices, ...style })).toBe(expected);
});

describe("a wave between a band's ends", () => {
  const between = (from: number, to: number) =>
    waveIn(
      [
        [
          [from, -from],
          [from, from],
        ],
        [
          [to, -to],
          [to, to],
        ],
      ],
      0.5,
    );

  test("it goes to both, and no further", () => {
    const wave = between(1, 3);
    for (const [t, v] of wave) {
      expect(t).toBeGreaterThanOrEqual(1);
      expect(t).toBeLessThanOrEqual(3);
      expect(Math.abs(v)).toBeLessThanOrEqual(t + 1e-9);
    }
    const at = (t: number) => wave.find(([other]) => other === t)![1];
    // Crests are a wave apart, and troughs halfway between them.
    expect([1, 1.5, 2].map(at)).toEqual([1, 1.5, 2]);
    expect([1.25, 1.75].map(at)).toEqual([-1.25, -1.75]);
  });

  test("it stays where it is when the band starts elsewhere", () => {
    const later = between(1.6, 3);
    const same = between(1, 3).filter(([t]) => t >= 1.6);
    expect(later).toHaveLength(same.length);
    for (const [i, [t, v]] of later.entries()) {
      expect(t).toBeCloseTo(same[i]![0], 9);
      expect(v).toBeCloseTo(same[i]![1], 9);
    }
  });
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

test.each<[string, Vec3[], number[]]>([
  [
    "a plane",
    [
      [0, 1, 0],
      [0, 1, 0],
      [0, -1, 0],
    ],
    [0, 0, 0, 1],
  ],
  [
    "a bent sheet",
    [
      [1, 0, 0],
      [0.6, 0.8, 0],
      [0, 1, 0],
    ],
    [0, 0, 1, 2],
  ],
  [
    "a dome",
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [0, 0, 0, 0],
  ],
  ["nothing", [], [0, 0, 0, 0]],
])("where %s vanishes from", (_, normals, expected) => {
  expect(vanishing(normals.flatMap((n) => [0, 0, 0, ...n, 0]))).toEqual(
    expected,
  );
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
  const vertices = verticesOf(mesh);
  expect(vertices).toHaveLength(2 * (sheetRows + 1));
  expect([0, sheetRows, sheetRows + 1].map((i) => vertices[i])).toEqual([
    { at: [0, 0, -3], normal: [-0, 1, 0] },
    { at: [0, 0, 3], normal: [-0, 1, 0] },
    { at: [2, 0, -3], normal: [-0, 1, 0] },
  ]);
  expect(vertices.at(-1)!.at).toEqual([2, 0, 3]);
  expect(mesh.indices).toHaveLength(6 * sheetRows);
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

describe("a sampled surface", () => {
  const sampled = {
    positions: [10, 20, 30, 11, 20, 31, 11, 21, 32],
    normals: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    triangles: new Uint32Array([0, 1, 2]),
  };

  test.each([
    [0, [30, 10, 20], [0, 1, 0]],
    [1, [10, 30, 20], [1, 0, 0]],
    [2, [10, 20, 30], [1, 0, 0]],
  ])("its heights along axis %d", (axis, at, normal) => {
    const mesh = surfaceMesh(sampled, [0, 0, 0], axis, style);
    expect(verticesOf(mesh)[0]).toEqual({ at, normal });
    expect(mesh.indices).toEqual(new Uint32Array([0, 1, 2]));
  });

  test("placed from an origin, and how near it comes to it", () => {
    const mesh = surfaceMesh(sampled, [10, 20, 27], 2, style);
    expect(verticesOf(mesh).map(({ at }) => at)).toEqual([
      [0, 0, 3],
      [1, 0, 4],
      [1, 1, 5],
    ]);
    expect(distanceToMesh(mesh)).toBe(3);
  });

  test("nothing of one with no vertices is near", () => {
    const none = { positions: [], normals: [], triangles: new Uint32Array() };
    const mesh = surfaceMesh(none, [0, 0, 0], 2, style);
    expect(distanceToMesh(mesh)).toBe(Infinity);
  });
});

test("a surface left out of a solid is a side facing both ways", () => {
  const triangles = new Uint32Array([0, 1, 2]);
  const { parts } = placedSolid(
    {
      positions: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      normals: [0, 0, 1, 0, 1, 0, 1, 0, 0],
      sides: [],
      ends: new Uint32Array(),
      sheets: [
        { triangles, included: false },
        // One that's part of it is drawn as a surface instead.
        { triangles, included: true },
      ],
    },
    [0, 0, 0],
    colorOf("#ff0000"),
  );
  const open = parts.filter(({ part }) => part === "open");
  expect(open.map(({ indices }) => [...indices])).toEqual([[0, 1, 2, 2, 1, 0]]);
});

test("a solid is placed from an origin, with each of its parts", () => {
  const triangle = new Uint32Array([0, 1, 2]);
  const solid = placedSolid(
    {
      positions: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      normals: [0, 0, 1, 0, 1, 0, 1, 0, 0],
      sides: [
        { triangles: triangle, included: true },
        { triangles: triangle, included: false },
      ],
      ends: triangle,
    },
    [1, 1, 1],
    colorOf("#ff0000"),
  );
  expect([...solid.vertices]).toEqual(
    [
      [0, 1, 2, 0, 0, 1, 0],
      [3, 4, 5, 0, 1, 0, 0],
      [6, 7, 8, 1, 0, 0, 0],
    ].flat(),
  );
  expect(solid.parts.map(({ part }) => part)).toEqual([
    "end",
    "closed",
    "open",
  ]);
});
