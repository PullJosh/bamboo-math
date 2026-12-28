// Space cut into tetrahedra, and those cut into more, for sampling solids and
// surfaces.

export type Four = readonly [number, number, number, number];
export type Three = readonly [number, number, number];

/**
 * The six tetrahedra a box is cut into, which meet those of the boxes beside
 * it face to face. Each corner is a number whose bits are its place on each
 * axis. Corners are in the order that makes the volume positive, as they are
 * in every tetrahedron here.
 */
export const boxTetrahedra: readonly Four[] = [
  [0, 1, 3, 7],
  [0, 5, 1, 7],
  [0, 3, 2, 7],
  [0, 2, 6, 7],
  [0, 4, 5, 7],
  [0, 6, 4, 7],
];

/** One number for the edge between two points, whichever is first. */
export const edgeKey = (p: number, q: number) =>
  Math.min(p, q) * 2 ** 26 + Math.max(p, q);

/**
 * Three tetrahedra that fill a prism between the triangles `u` and `w`. Each
 * of its flat sides is cut from its lowest corner, so prisms that share a side
 * cut it the same way.
 */
export function prismTetrahedra(u: Three, w: Three): Four[] {
  let [low, high] = [u, w];
  if (Math.min(...w) < Math.min(...u)) {
    [low, high] = [
      [w[0], w[2], w[1]],
      [u[0], u[2], u[1]],
    ];
  }
  const first = low.indexOf(Math.min(...low));
  const [u0, u1, u2] = [0, 1, 2].map((i) => low[(first + i) % 3]!) as [
    number,
    number,
    number,
  ];
  const [w0, w1, w2] = [0, 1, 2].map((i) => high[(first + i) % 3]!) as [
    number,
    number,
    number,
  ];
  return Math.min(u1, w2) < Math.min(u2, w1)
    ? [
        [u0, u1, u2, w2],
        [u0, u1, w2, w1],
        [u0, w1, w2, w0],
      ]
    : [
        [u0, u1, u2, w1],
        [u0, w1, u2, w2],
        [u0, w1, w2, w0],
      ];
}

export const dot = (a: Three, b: Three) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** `v` with a length of 1, or nothing if it has no direction. */
export function unit(v: Three): Three | undefined {
  const length = Math.hypot(...v);
  if (!(length > 0) || !Number.isFinite(length)) return undefined;
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** The direction a triangle faces, or nothing if it has no area. */
export function faceNormal(
  points: readonly number[],
  [a, b, c]: readonly number[],
): Three | undefined {
  const from = (p: number, axis: number) =>
    points[3 * p + axis]! - points[3 * a! + axis]!;
  const [ux, uy, uz] = [from(b!, 0), from(b!, 1), from(b!, 2)];
  const [vx, vy, vz] = [from(c!, 0), from(c!, 1), from(c!, 2)];
  return unit([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
}
