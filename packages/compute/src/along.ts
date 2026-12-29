import { signChange } from "./surface.js";

// Lines through the plane or space, cut down to where something holds, and
// searched for where something else is 0.

/** A place, by its coordinates. */
export type Place = readonly number[];
type Fields = readonly ((at: Place) => number)[];

const between = (p: Place, q: Place, t: number): number[] =>
  p.map((from, axis) => from + t * (q[axis]! - from));

/** The parts of `line` where `keeps` is true. */
export function clipped<P extends Place>(
  line: readonly P[],
  keeps: (at: P) => boolean,
): P[][] {
  const parts: P[][] = [];
  let part: P[] = [];
  let kept = line.length > 0 && keeps(line[0]!);
  if (kept) part.push(line[0]!);
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1]!, line[i]!];
    const here = keeps(q);
    if (here !== kept) {
      let [from, to] = [0, 1];
      for (let n = 0; n < 40; n++) {
        const middle = (from + to) / 2;
        if (keeps(between(p, q, middle) as unknown as P) === kept) {
          from = middle;
        } else to = middle;
      }
      part.push(between(p, q, kept ? from : to) as unknown as P);
      if (kept) {
        parts.push(part);
        part = [];
      }
    }
    if (here) part.push(q);
    kept = here;
  }
  parts.push(part);
  return parts.filter((each) => each.length > 1);
}

/** Whether a value counts as 0, at a place this far out. */
export const isNought = (value: number, at: Place) =>
  Math.abs(value) <= 1e-9 * Math.max(1, ...at.map(Math.abs));

/**
 * Where `field` is 0 on `line`, which is where all of `others` are: the parts
 * of the line it's 0 all along, and the places it crosses 0 or touches it.
 */
export function zerosAlong(
  line: readonly Place[],
  field: (at: Place) => number,
  others: Fields,
): { lines: Place[][]; points: Place[] } {
  const values = line.map(field);
  const noughts = line.map((at, i) => isNought(values[i]!, at));
  const lines: Place[][] = [];
  const points: Place[] = [];
  const fields = [...others, field];
  const add = (at: Place, within: number) => {
    const found = settledOn(at, fields, within);
    const isNew = !points.some(
      (p) => distance(p, found) <= 1e-6 * Math.max(within, 1e-300),
    );
    if (isNew) points.push(found);
  };
  for (let i = 0; i < line.length; i++) {
    if (noughts[i]) {
      let j = i;
      while (noughts[j + 1]) j++;
      if (j > i + 1) lines.push(line.slice(i, j + 1));
      else {
        for (let k = i; k <= j; k++) {
          add(line[k]!, distance(line[k]!, line[k + 1] ?? line[k - 1]!));
        }
      }
      i = j;
      continue;
    }
    const [value, next] = [values[i]!, values[i + 1] ?? NaN];
    if (value * next < 0 && !noughts[i + 1]) {
      const [p, q] =
        value > 0 ? [line[i]!, line[i + 1]!] : [line[i + 1]!, line[i]!];
      const along = (t: number) => field(between(p, q, t));
      const [t] = signChange(along, 1e-13);
      // At a pole it jumps past 0 without coming near it.
      const most = Math.max(Math.abs(value), Math.abs(next));
      if (Math.abs(along(t)) <= 1e-2 * most) {
        add(between(p, q, t), distance(p, q));
      }
      continue;
    }
    // Where it only comes down to 0 and goes back up.
    const before = values[i - 1] ?? NaN;
    const [least, side] = [Math.abs(value), Math.sign(value)];
    const isLeast =
      before * side > 0 &&
      next * side > 0 &&
      least <= Math.abs(before) &&
      least <= Math.abs(next);
    const most = Math.max(Math.abs(before), Math.abs(next));
    if (!isLeast || least > 0.5 * most) continue;
    const [p, middle, q] = [line[i - 1]!, line[i]!, line[i + 1]!];
    const at = (t: number) =>
      t < 1 ? between(p, middle, t) : between(middle, q, t - 1);
    let [from, to] = [0, 2];
    for (let n = 0; n < 80; n++) {
      const [a, b] = [from + (to - from) / 3, to - (to - from) / 3];
      if (field(at(a)) * side < field(at(b)) * side) to = b;
      else from = a;
    }
    if (Math.abs(field(at(from))) <= 1e-6 * most) {
      add(at(from), distance(p, q));
    }
  }
  return { lines, points };
}

export const distance = (p: Place, q: Place) =>
  Math.hypot(...p.map((t, axis) => t - q[axis]!));

/**
 * The place near `at`, no further than `within`, where all of `fields` are 0.
 * It's `at` if none is found, as it is where they only touch 0.
 */
export function settledOn(at: Place, fields: Fields, within: number): Place {
  const size = (values: readonly number[]) => Math.max(...values.map(Math.abs));
  const valuesAt = (p: Place) => fields.map((field) => field(p));
  let place = at;
  let values = valuesAt(at);
  const by = 1e-5 * within;
  for (let n = 0; n < 12 && size(values) > 0; n++) {
    const slopes = fields.map((field) =>
      place.map((_, axis) => {
        const moved = (way: number) =>
          field(place.map((t, i) => (i === axis ? t + way * by : t)));
        return (moved(1) - moved(-1)) / (2 * by);
      }),
    );
    // The shortest step to where they'd all be 0 if they went on straight.
    const products = slopes.map((a) =>
      slopes.map((b) => a.reduce((sum, t, axis) => sum + t * b[axis]!, 0)),
    );
    const parts = solved(
      products,
      values.map((v) => -v),
    );
    if (!parts) break;
    const next = place.map((t, axis) =>
      parts.reduce((sum, part, i) => sum + part * slopes[i]![axis]!, t),
    );
    const nextValues = valuesAt(next);
    if (!(size(nextValues) < size(values)) || distance(next, at) > within) {
      break;
    }
    [place, values] = [next, nextValues];
  }
  return place;
}

/** What `rows` times it gives `right`, or nothing if that isn't one answer. */
function solved(
  rows: readonly (readonly number[])[],
  right: readonly number[],
): number[] | undefined {
  const all = rows.map((row, i) => [...row, right[i]!]);
  for (let i = 0; i < all.length; i++) {
    const best = all
      .slice(i)
      .reduce((a, b) => (Math.abs(b[i]!) > Math.abs(a[i]!) ? b : a));
    if (!(Math.abs(best[i]!) > 1e-200)) return undefined;
    all.splice(all.indexOf(best), 1);
    all.splice(i, 0, best);
    for (const row of all) {
      if (row === best) continue;
      const part = row[i]! / best[i]!;
      for (let k = i; k < row.length; k++) row[k]! -= part * best[k]!;
    }
  }
  const found = all.map((row, i) => row.at(-1)! / row[i]!);
  return found.every(Number.isFinite) ? found : undefined;
}
