// The part of the plane an image starts out showing.
import { gridStep } from "../components/scene/axes";

type Range = readonly [from: number, to: number];

/** The part of the plane in view. */
export interface PlaneView {
  readonly x: Range;
  readonly y: Range;
}

const multiple = (n: number, step: number) =>
  Number((n * step).toPrecision(12)) || 0;

/**
 * A view with its ends moved to the nearest grid lines, about 20 of them from
 * side to side, as text to edit.
 */
export function tidyView({ x, y }: PlaneView) {
  const span = Math.max(x[1] - x[0], y[1] - y[0]);
  // A hair under, so that a view of just 20 units has a line at each.
  const step = gridStep(20 / span, 1 - 1e-9);
  const tidy = (range: Range) =>
    range.map((end) => String(multiple(Math.round(end / step), step))) as [
      from: string,
      to: string,
    ];
  return { x: tidy(x), y: tidy(y) };
}
