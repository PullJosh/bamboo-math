// A limit read from values near a point, for what the rules can't decide and
// for drawing: three samples taken ever closer, extrapolated.

/**
 * The value three samples approach, taken ever closer to a point at
 * geometric steps: undefined if the nearest has none, ±Infinity if they
 * keep moving away from 0 at least as fast as a logarithm, and otherwise
 * their extrapolation by Aitken's Δ².
 */
export function extrapolated(
  far: number,
  middle: number,
  near: number,
): number | undefined {
  if (Number.isNaN(near)) return undefined;
  if (!Number.isFinite(near)) return near;
  if (Number.isNaN(far) || Number.isNaN(middle)) return near;
  const [outer, inner] = [middle - far, near - middle];
  if (Math.abs(inner) <= 1e-12 * Math.max(1, Math.abs(near))) return near;
  const growing =
    Math.abs(inner) >= 0.5 * Math.abs(outer) &&
    Math.sign(inner) === Math.sign(outer) &&
    Math.sign(inner) === Math.sign(near);
  if (growing) return Math.sign(near) * Infinity;
  return near - (inner * inner) / (inner - outer);
}

/**
 * The limit of `f` at `at` from one side (`side` 1 from above, −1 from
 * below), read from its values 10⁻⁴, 10⁻⁶ and 10⁻⁸ away (relative to `at`
 * past 1), or at 10², 10⁴ and 10⁶ toward ±∞: see `extrapolated`, which is
 * exact for x²/x and for √x at 0.
 */
export function limitNear(
  f: (t: number) => number,
  at: number,
  side: 1 | -1,
): number | undefined {
  const points = Number.isFinite(at)
    ? [1e-4, 1e-6, 1e-8].map((h) => at + side * h * Math.max(1, Math.abs(at)))
    : [1e2, 1e4, 1e6].map((h) => Math.sign(at) * h);
  const [far, middle, near] = points.map(f) as [number, number, number];
  return extrapolated(far, middle, near);
}
