// Alt text: what someone looking at an image can read from it, in words. It
// leaves the equation out unless it's asked for, since a test may ask for it,
// and rounds what can only be read roughly.
import type { LineSet } from "./number-line.js";
import type { Area, Band, Key, Place, Plot, Stretch, Window } from "./plot.js";
import { together } from "./plot.js";
import { decimal, inline, written, type Ticks } from "./ticks.js";

/** Writes a value on an axis as precisely as it can be read there. */
export type Reads = (value: number) => string;

/** Values on the grid, and halfway, are read exactly, and others roughly. */
export function reader(ticks: Ticks): Reads {
  const { step } = ticks;
  return (value) => {
    const n = value / step;
    // Nearer to a grid line than anyone could tell.
    const near = 2e-3;
    if (Math.abs(n - Math.round(n)) < near) {
      return inline(written(ticks, Math.round(n)));
    }
    if (Math.abs(2 * n - Math.round(2 * n)) < near && !ticks.exact) {
      return decimal((Math.round(2 * n) * step) / 2);
    }
    const finest = 10 ** Math.floor(Math.log10(step / 5));
    return `about ${decimal(Math.round(value / finest) * finest)}`;
  };
}

/** A list in words: `1, 2 and 3`, at most `most` of it. */
function list(items: readonly string[], most = 8): string {
  if (items.length > most) {
    return `${items.slice(0, most).join(", ")} and ${items.length - most} more`;
  }
  return items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a row is called, and what to say it shows, if that's asked for. */
export interface Subject {
  /** Such as `curve A`, or nothing for the only row. */
  readonly name?: string | undefined;
  /** The row's math as it's read aloud. */
  readonly equation?: string | undefined;
}

interface Reading {
  readonly window: Window;
  readonly x: Reads;
  readonly y: Reads;
  readonly names: readonly [x: string, y: string];
}

/** Where a value is on an axis: `x = 3`, or `about x = 2.8`. */
function on(axis: "x" | "y", value: number, reads: Reading): string {
  const said = reads[axis](value);
  const name = reads.names[axis === "x" ? 0 : 1];
  return said.startsWith("about ")
    ? `about ${name} = ${said.slice("about ".length)}`
    : `${name} = ${said}`;
}

const placeIn = ([x, y]: Place, reads: Reading) =>
  `(${reads.x(x)}, ${reads.y(y)})`;

/** Where a line ends: at an edge of the window, or somewhere in it. */
function endOf(place: Place, reads: Reading): string {
  const { window } = reads;
  const [x, y] = place;
  const near = (a: number, b: number, scale: number) =>
    Math.abs(a - b) * scale < 0.01;
  const [left, right] = window.x.map((at) => near(x, at, window.scale[0]));
  const [bottom, top] = window.y.map((at) => near(y, at, window.scale[1]));
  // A corner is on two edges, so it's said as a place.
  if ((left || right) && (top || bottom)) return placeIn(place, reads);
  if (top) return `the top edge at ${on("x", x, reads)}`;
  if (bottom) return `the bottom edge at ${on("x", x, reads)}`;
  if (left) return `the left edge at ${on("y", y, reads)}`;
  if (right) return `the right edge at ${on("y", y, reads)}`;
  return placeIn(place, reads);
}

/** Whether every point is on the line between the first and last. */
function isStraight(points: readonly Place[], { scale }: Window): boolean {
  const [a, b] = [points[0]!, points.at(-1)!];
  const [dx, dy] = [(b[0] - a[0]) * scale[0], (b[1] - a[1]) * scale[1]];
  const length = Math.hypot(dx, dy);
  return (
    length > 0 &&
    points.every(
      ([x, y]) =>
        Math.abs((x - a[0]) * scale[0] * dy - (y - a[1]) * scale[1] * dx) /
          length <
        0.1,
    )
  );
}

/** Where a line turns back, as `axis`'s other coordinate grows. */
function turnsOf(
  { points }: Stretch,
  along: "x" | "y",
  keys: readonly Key[],
  window: Window,
): Key[] {
  const [t, v] = along === "x" ? [0, 1] : ([1, 0] as const);
  const [from, to] = [points[0]![t], points.at(-1)![t]];
  const [low, high] = [Math.min(from, to), Math.max(from, to)];
  const known = keys.filter(
    ({ at, turn }) =>
      turn &&
      at[t] > low &&
      at[t] < high &&
      // A curve of the same row can pass above or below it.
      points.some((point) => together(point, at, window)),
  );
  if (known.length > 0) return known;
  // Found from the points, for a side of a region.
  const found: Key[] = [];
  let going = 0;
  for (let i = 1; i < points.length; i++) {
    const by = (points[i]![v] - points[i - 1]![v]) * window.scale[v];
    if (Math.abs(by) < 1e-6) continue;
    const way = Math.sign(by);
    if (going !== 0 && way !== going) {
      const at = points[i - 1]!;
      found.push({ at, turn: going > 0 ? "max" : "min", crosses: [] });
    }
    going = way;
  }
  // A line found only by sampling wavers, which isn't turning.
  return found.length > 12 ? [] : found;
}

/** The first and last places of each part of a line that's exactly level. */
function levelsOf(
  points: readonly Place[],
  along: "x" | "y",
  window: Window,
): [Place, Place][] {
  const [t, v] = along === "x" ? [0, 1] : ([1, 0] as const);
  // One that only comes nearer and nearer to level is, once it's rounded.
  const leaves = (at: Place, to: Place | undefined) =>
    !to || Math.abs(to[v] - at[v]) * window.scale[v] > 1e-9;
  const found: [Place, Place][] = [];
  let start = 0;
  for (const [i, point] of points.entries()) {
    if (point[v] !== points[start]![v]) start = i;
    if (points[i + 1]?.[v] === point[v]) continue;
    const first = points[start]!;
    if (
      // Any curve is about level for a little way where it turns.
      Math.abs(point[t] - first[t]) * window.scale[t] > 20 &&
      leaves(first, points[start - 1]) &&
      leaves(point, points[i + 1])
    ) {
      found.push([first, point]);
    }
  }
  return found;
}

/** Describes one unbroken line, in a sentence. */
function describeStretch(
  stretch: Stretch,
  along: "x" | "y",
  keys: readonly Key[],
  reads: Reading,
  /** What to call it. */
  subject = "it",
): string {
  const { points } = stretch;
  const { window } = reads;
  const v = along === "x" ? 1 : 0;
  const [first, last] = [points[0]!, points.at(-1)!];
  const [rises, falls, high, low] =
    along === "x"
      ? ["rises", "falls", "high point", "low point"]
      : [
          "goes up and to the right",
          "goes up and to the left",
          "rightmost point",
          "leftmost point",
        ];
  const way = (from: Place, to: Place) => {
    const by = (to[v] - from[v]) * window.scale[v];
    if (Math.abs(by) < 0.5) return along === "x" ? "runs level" : "goes up";
    return by > 0 ? rises : falls;
  };
  const start = `From ${endOf(first, reads)}, ${subject}`;
  if (isStraight(points, window)) {
    const how = /\bline\b/.test(subject) ? "" : " in a straight line";
    return `${start} ${way(first, last)}${how} to ${endOf(last, reads)}.`;
  }
  const turns = turnsOf(stretch, along, keys, window);
  if (turns.length > 4) {
    const of = (kind: "max" | "min") =>
      turns.filter(({ turn }) => turn === kind).map(({ at }) => at);
    const said = (kind: "max" | "min", name: string) =>
      `${name}s at ${list(of(kind).map((at) => placeIn(at, reads)))}`;
    return `${start} goes back and forth to ${endOf(last, reads)}, with ${said("max", high!)}, and ${said("min", low!)}.`;
  }
  const t = 1 - v;
  const levels = levelsOf(points, along, window);
  const isLevel = (at: Place) =>
    levels.some(([a, b]) => (at[t]! - a[t]!) * (at[t]! - b[t]!) <= 0);
  const stops = [
    ...turns
      .filter(({ at }) => !isLevel(at))
      .map(({ at, turn }) => ({
        at,
        said: `a ${turn === "max" ? high : low} at ${placeIn(at, reads)}`,
      })),
    ...levels
      .flat()
      .filter((at) => at !== first && at !== last)
      .map((at) => ({ at, said: placeIn(at, reads) })),
  ].sort((a, b) => (a.at[t]! - b.at[t]!) * (last[t]! - first[t]!));
  const steps: string[] = [];
  let from = first;
  for (const { at, said } of stops) {
    steps.push(`${way(from, at)} to ${said}`);
    from = at;
  }
  steps.push(`${way(from, last)} to ${endOf(last, reads)}`);
  return `${start} ${steps.join(", then ")}.`;
}

/** Whether a line that goes on past a hole turns back there. */
function turnsAt(before: Stretch, after: Stretch): boolean {
  const [a, b] = [before.points.at(-2)!, before.points.at(-1)!];
  const [c, d] = after.points as [Place, Place];
  return ([0, 1] as const).some((v) => (b[v] - a[v]) * (d[v] - c[v]) < 0);
}

/**
 * A curve's lines, with those that only a hole divides made one, unless it
 * turns at the hole, since the hole isn't a high or low point.
 */
function acrossHoles(stretches: readonly Stretch[], window: Window): Stretch[] {
  const found: Stretch[] = [];
  for (const stretch of stretches) {
    const last = found.at(-1);
    if (
      last?.stroke === stretch.stroke &&
      together(last.points.at(-1)!, stretch.points[0]!, window) &&
      !turnsAt(last, stretch)
    ) {
      const points = [...last.points, ...stretch.points];
      found[found.length - 1] = { ...stretch, points };
    } else found.push(stretch);
  }
  return found;
}

/** Lines joined where their ends meet. */
function joined(lines: readonly Stretch[], window: Window): Place[][] {
  const left = lines.map(({ points }) => [...points]);
  const chains: Place[][] = [];
  for (let chain = left.shift(); chain; chain = left.shift()) {
    for (let i = 0; i < left.length;) {
      const next = left[i]!;
      const [start, end] = [chain[0]!, chain.at(-1)!];
      const [a, b] = [next[0]!, next.at(-1)!];
      if (together(end, a, window)) chain.push(...next);
      else if (together(end, b, window)) chain.push(...next.reverse());
      else if (together(start, b, window)) chain.unshift(...next);
      else if (together(start, a, window)) chain.unshift(...next.reverse());
      else {
        i++;
        continue;
      }
      left.splice(i, 1);
      i = 0;
    }
    chains.push(chain);
  }
  return chains;
}

/** The loop lines make, if they all join into one: a circle, or its extent. */
function loopOf(lines: readonly Stretch[], reads: Reading) {
  const { window } = reads;
  const [chain, ...others] = joined(lines, window);
  if (!chain || others.length > 0 || chain.length < 4) return undefined;
  if (!together(chain[0]!, chain.at(-1)!, window)) return undefined;
  const range = (axis: 0 | 1) => {
    const values = chain.map((place) => place[axis]);
    return [
      values.reduce((a, b) => Math.min(a, b)),
      values.reduce((a, b) => Math.max(a, b)),
    ] as const;
  };
  const [[left, right], [bottom, top]] = [range(0), range(1)];
  const middle: Place = [(left + right) / 2, (bottom + top) / 2];
  const radius = (right - left) / 2;
  const isCircle = chain.every(
    ([x, y]) =>
      Math.abs(Math.hypot(x - middle[0], y - middle[1]) - radius) <
      0.005 * radius,
  );
  const text = isCircle
    ? `circle centered at ${placeIn(middle, reads)} with radius ${reads.x(radius)}`
    : `closed loop from ${on("x", left, reads)} to ${on("x", right, reads)} and from ${on("y", bottom, reads)} to ${on("y", top, reads)}`;
  return { text, middle, chain };
}

/** Where a row's curves cross or touch the axes. */
function crossings(plot: Plot, reads: Reading, subject: string): string {
  const { window } = reads;
  const ends = plot.curves
    .flatMap(({ stretches }) => acrossHoles(stretches, window))
    .flatMap(({ points }) => [points[0]!, points.at(-1)!]);
  const found = plot.curves
    .flatMap(({ along, keys }) => keys.map((key) => ({ ...key, along })))
    // Where it only starts or stops has been said, unless two of its lines
    // meet there, as a circle's halves do.
    .filter(
      ({ at }) => ends.filter((end) => together(end, at, window)).length !== 1,
    )
    .filter(({ at }) => !plot.holes.some((hole) => together(hole, at, window)));
  const said = (axis: "x" | "y") => {
    const at = axis === "x" ? 0 : 1;
    // A curve turns back from an axis only if it's the one it runs along.
    const touches = (key: (typeof found)[number]) =>
      key.touches?.includes(axis) ??
      (key.turn !== undefined && key.along === axis);
    return [false, true].map((touching) => {
      const values = found
        .filter((key) => key.crosses.includes(axis))
        .filter((key) => touches(key) === touching)
        .map((key) => key.at[at])
        .sort((a, b) => a - b);
      return [...new Set(values.map((value) => reads[axis](value)))];
    }) as [crossing: string[], touching: string[]];
  };
  const [x, y] = [said("x"), said("y")];
  const [nameX, nameY] = reads.names;
  const places = (verb: string, [across, up]: [string[], string[]]) => {
    const parts = [
      across.length > 0 && `the ${nameX}-axis at ${list(across)}`,
      up.length > 0 && `the ${nameY}-axis at ${list(up)}`,
    ].filter((part) => part !== false);
    return parts.length > 0
      ? `${subject} ${verb} ${parts.join(", and ")}.`
      : "";
  };
  const isOrigin = x[0].join() === "0" && y[0].join() === "0";
  return [
    isOrigin
      ? `${subject} passes through the origin.`
      : places("crosses", [x[0], y[0]]),
    places("touches", [x[1], y[1]]),
  ]
    .filter(Boolean)
    .join(" ");
}

const dashes = (lines: readonly Stretch[]) =>
  lines.every(({ stroke }) => stroke === "dashed")
    ? "dashed"
    : lines.some(({ stroke }) => stroke === "dashed")
      ? "partly dashed"
      : "solid";

/** Which side of its one boundary a region is on. */
function sideOf(plot: Plot, line: Stretch, window: Window): string | undefined {
  const { triangles } = plot.region!;
  const { points } = line;
  const [first, last] = [points[0]!, points.at(-1)!];
  const upright = Math.abs(last[0] - first[0]) * window.scale[0] < 1;
  let [before, after] = [0, 0];
  for (const [x, y] of triangles) {
    if (upright) {
      if (x < first[0]) before++;
      else after++;
      continue;
    }
    const i = points.findIndex(
      ([px], k) => k > 0 && (px - x) * (points[k - 1]![0] - x) <= 0,
    );
    if (i < 0) continue;
    const [a, b] = [points[i - 1]!, points[i]!];
    const at = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
    if (y < at) before++;
    else after++;
  }
  const total = before + after;
  if (Math.max(before, after) < 0.98 * total || total === 0) return undefined;
  if (upright) return before > after ? "to the left of" : "to the right of";
  return before > after ? "below" : "above";
}

/** Describes where lines go back and forth too closely to see. */
function describeBands(
  bands: readonly Band[],
  reads: Reading,
  subject: string,
): string[] {
  const { window } = reads;
  // The sides of one that's cut off can come apart by less than shows.
  const seen = bands.filter((band) => {
    const [first, last] = [band[0]![0], band.at(-1)![0]];
    return (
      Math.abs(last[0] - first[0]) * window.scale[0] >= 4 ||
      Math.abs(last[1] - first[1]) * window.scale[1] >= 4
    );
  });
  const said = seen.slice(0, mostLines).map((band, i) => {
    const [[start], [end]] = [band[0]!, band.at(-1)!];
    // Its two ends at each place are across from each other.
    const axis = band.every(([a, b]) => a[0] === b[0]) ? "x" : "y";
    const across = axis === "x" ? "y" : "x";
    const [t, v] = axis === "x" ? [0, 1] : ([1, 0] as const);
    const low = band.reduce((least, [a]) => Math.min(least, a[v]), Infinity);
    const high = band.reduce((most, [, b]) => Math.max(most, b[v]), -Infinity);
    const tall = (high - low) * window.scale[v];
    const [least, most] = [on(across, low, reads), on(across, high, reads)];
    // It's as tall all along, but where it only just gets that close.
    const level = band.filter(
      ([a, b]) =>
        Math.max(a[v] - low, high - b[v]) * window.scale[v] < 0.05 * tall,
    );
    const fills =
      level.length > 0.8 * band.length
        ? `filling the space between ${least} and ${most}`
        : `covering at most from ${least} to ${most}`;
    return `From ${on(axis, start[t], reads)} to ${on(axis, end[t], reads)}, ${i > 0 ? "it" : subject} goes back and forth too closely to see, ${fills}.`;
  });
  if (seen.length > mostLines) said.push("There are more such places.");
  return said;
}

/** Describes where lines are too close together to see. */
function describeAreas(
  areas: readonly Area[],
  reads: Reading,
  subject: string,
): string[] {
  if (areas.length === 0) return [];
  const [left, bottom, right, top] = areas.reduce(
    ([a, b, c, d], [from, to]) => [
      Math.min(a, from[0]),
      Math.min(b, from[1]),
      Math.max(c, to[0]),
      Math.max(d, to[1]),
    ],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
  const covered = areas.reduce(
    (sum, [from, to]) => sum + (to[0] - from[0]) * (to[1] - from[1]),
    0,
  );
  const share = covered / ((right - left) * (top - bottom));
  const how = share > 0.98 ? "all" : share > 0.5 ? "most" : "parts";
  return [
    `Lines of ${subject} too close together to see fill ${how} of the space from ${on("x", left, reads)} to ${on("x", right, reads)} and from ${on("y", bottom, reads)} to ${on("y", top, reads)}.`,
  ];
}

/** Whether any of a curve is in the window. */
const isInView = ({ stretches, bands, areas }: Plot["curves"][number]) =>
  stretches.length > 0 || bands.length > 0 || (areas?.length ?? 0) > 0;

/** The most lines of one row that are each described. */
const mostLines = 4;

/** Where a level or upright straight line is, or nothing for any other. */
function levelAt(points: readonly Place[], reads: Reading) {
  const { window } = reads;
  if (!isStraight(points, window)) return undefined;
  const [first, last] = [points[0]!, points.at(-1)!];
  if (Math.abs(last[1] - first[1]) * window.scale[1] < 0.01) {
    return { way: "horizontal", at: on("y", first[1], reads) };
  }
  if (Math.abs(last[0] - first[0]) * window.scale[0] < 0.01) {
    return { way: "vertical", at: on("x", first[0], reads) };
  }
  return undefined;
}

/** Whether a place is inside loops, by counting them to its right. */
const isInside = ([x, y]: Place, loops: readonly (readonly Place[])[]) =>
  loops
    .flatMap((loop) => loop.map((to, i) => [loop.at(i - 1)!, to] as const))
    .filter(
      ([a, b]) =>
        a[1] > y !== b[1] > y &&
        a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) > x,
    ).length %
    2 ===
  1;

/** Describes a region, and the lines around it. */
function describeRegion(
  plot: Plot,
  { name = "the region", equation }: Subject,
  reads: Reading,
): string[] {
  const { sides, triangles } = plot.region!;
  const { window } = reads;
  const what = capital(name);
  const said = equation ? [`${what} shows ${equation}.`] : [];
  const is = equation ? "It is" : `${what} is`;
  const bands = [
    ...describeBands(plot.region!.bands, reads, "its boundary"),
    ...describeAreas(plot.region!.areas, reads, "its boundary"),
  ];
  if (sides.length === 0) {
    const drawn = plot.curves.some(isInView);
    if (triangles.length > 0) {
      const isPart = drawn || bands.length > 0;
      const where = isPart ? "" : " across the whole graph";
      return [...said, `${is} shaded${where}.`, ...bands];
    }
    if (bands.length > 0) return [...said, ...bands];
    return drawn ? said : [...said, `${is} not in view.`];
  }
  const loop = bands.length === 0 ? loopOf(sides, reads) : undefined;
  if (loop) {
    const covers = isInside(loop.middle, plot.region!.loops);
    const where = covers ? "inside" : "outside";
    return [...said, `${is} shaded ${where} a ${dashes(sides)} ${loop.text}.`];
  }
  const [only] = sides as [Stretch];
  const side =
    sides.length === 1 && bands.length === 0
      ? sideOf(plot, only, window)
      : undefined;
  if (side) {
    const level = levelAt(only.points, reads);
    if (level) {
      const line = `${dashes(sides)} ${level.way} line at ${level.at}`;
      return [...said, `${is} shaded ${side} a ${line}.`];
    }
    const kind = isStraight(only.points, window) ? "line" : "curve";
    said.push(`${is} shaded ${side} a ${dashes(sides)} ${kind}.`);
  } else {
    const parts = sides.length > 1 ? ` in ${sides.length} parts` : "";
    said.push(`${is} shaded, with a ${dashes(sides)} boundary${parts}.`);
  }
  if (sides.length > mostLines) return [...said, ...bands];
  for (const each of sides) {
    const [first, last] = [each.points[0]!, each.points.at(-1)!];
    const upright = Math.abs(last[0] - first[0]) * window.scale[0] < 1;
    const along = upright ? "y" : "x";
    const part = sides.length > 1 ? "one part" : "it";
    said.push(describeStretch(each, along, [], reads, part));
  }
  return [...said, ...bands];
}

/** Describes a row's curves. */
function describeCurves(
  plot: Plot,
  { name, equation }: Subject,
  reads: Reading,
): string[] {
  const { window } = reads;
  const all = plot.curves.flatMap(({ along, stretches, keys }) =>
    acrossHoles(stretches, window).map((stretch) => ({ along, stretch, keys })),
  );
  // Where a curve that's only sampled crosses itself, a scrap of it too small
  // to see can be a line of its own.
  const seen = all.filter(
    ({ stretch: { points } }) =>
      !points.every(
        ([x, y]) =>
          Math.abs(x - points[0]![0]) * window.scale[0] < 4 &&
          Math.abs(y - points[0]![1]) * window.scale[1] < 4,
      ),
  );
  const lines = seen.length > 0 ? seen : all;
  const stretches = lines.map(({ stretch }) => stretch);
  const [first] = stretches;
  const allBands = plot.curves.flatMap((curve) => curve.bands);
  const straight =
    stretches.length === 1 &&
    allBands.length === 0 &&
    !plot.curves.some((curve) => curve.areas?.length) &&
    isStraight(first!.points, window);
  const what = name ?? (straight ? "the line" : "the curve");
  const said = equation ? [`${capital(what)} shows ${equation}.`] : [];
  const is = equation ? "It is" : `${capital(what)} is`;
  const bands = [
    ...describeBands(allBands, reads, equation || first ? "it" : what),
    ...describeAreas(
      plot.curves.flatMap((curve) => curve.areas ?? []),
      reads,
      what,
    ),
  ];
  if (!first) {
    if (bands.length > 0) return [...said, ...bands];
    return plot.dots.length > 0 ? said : [...said, `${is} not in view.`];
  }
  const level = straight ? levelAt(first.points, reads) : undefined;
  if (level) return [...said, `${is} ${level.way}, at ${level.at}.`];
  const loop = bands.length === 0 ? loopOf(stretches, reads) : undefined;
  if (loop) {
    said.push(`${is} a ${loop.text}.`);
    return [...said, crossings(plot, reads, "It")];
  }
  if (first.stroke === "dotted") {
    said.push(`${is} dotted, since it has gaps too small to see.`);
  }
  // What's between its parts can be a place where it can't be followed.
  if (lines.length > 1 && bands.length === 0) {
    const it = said.length > 0 ? "It" : capital(what);
    const meet = joined(stretches, window).length === 1;
    const parts = meet ? "parts that meet" : "separate parts";
    said.push(`${it} has ${lines.length} ${parts}.`);
  }
  for (const { stretch, along, keys } of lines.slice(0, mostLines)) {
    const subject =
      lines.length > 1 ? "one part" : said.length > 0 ? "it" : what;
    said.push(describeStretch(stretch, along, keys, reads, subject));
  }
  if (lines.length > mostLines) said.push("The other parts are similar.");
  said.push(...bands);
  const it = lines.length > 1 || bands.length > 0 ? capital(what) : "It";
  return [...said, crossings(plot, reads, it)];
}

/** What one row draws, in sentences. */
function describePlot(plot: Plot, subject: Subject, reads: Reading): string[] {
  const { region, points, holes, dots, asymptotes } = plot;
  const said: string[] = [];
  if (region) said.push(...describeRegion(plot, subject, reads));
  if (plot.curves.length > 0) {
    // A row with both has said its equation, and its curves are its sides.
    const own = region ? { name: "its curve" } : subject;
    const isDrawn = plot.curves.some(isInView);
    if (!region || isDrawn) said.push(...describeCurves(plot, own, reads));
  }

  const at = (places: readonly Place[]) =>
    list([...new Set(places.map((place) => placeIn(place, reads)))]);
  if (points.length > 0) {
    const { name } = subject;
    const what = points.length > 1 ? "points" : "a point";
    const has = points.length > 1 ? "There are" : "There is";
    said.push(
      `${name ? `${capital(name)} has` : has} ${what} at ${at(points)}.`,
    );
  }
  if (holes.length > 0) {
    said.push(
      `There ${holes.length > 1 ? "are open circles" : "is an open circle"} at ${at(holes)}.`,
    );
  }
  if (dots.length > 0) {
    said.push(
      `There ${dots.length > 1 ? "are closed dots" : "is a closed dot"} at ${at(dots)}.`,
    );
  }
  for (const axis of ["x", "y"] as const) {
    const found = asymptotes.filter((asymptote) => asymptote.axis === axis);
    if (found.length === 0) continue;
    const kind = axis === "x" ? "vertical" : "horizontal";
    const places = list(
      found
        .map((each) => each.at)
        .sort((a, b) => a - b)
        .map((place) => on(axis, place, reads)),
    );
    said.push(
      found.length > 1
        ? `Dashed ${kind} lines mark asymptotes at ${places}.`
        : `A dashed ${kind} line marks an asymptote at ${places}.`,
    );
  }
  return said.filter(Boolean);
}

/** The end of an axis, which is known, so never said roughly. */
const endRead = (value: number, read: Reads) => {
  const said = read(value);
  return said.startsWith("about ")
    ? decimal(Number(value.toPrecision(4)))
    : said;
};

/** Describes an image of the plane. */
export function describePlane(
  rows: readonly { readonly plot: Plot; readonly subject: Subject }[],
  window: Window,
  ticks: { readonly x: Ticks; readonly y: Ticks },
  names: readonly [x: string, y: string],
): string {
  const reads = { window, names, x: reader(ticks.x), y: reader(ticks.y) };
  const range = ([from, to]: readonly [number, number], read: Reads) =>
    `from ${endRead(from, read)} to ${endRead(to, read)}`;
  return [
    `Graph on a coordinate plane, with the ${names[0]}-axis ${range(window.x, reads.x)} and the ${names[1]}-axis ${range(window.y, reads.y)}.`,
    ...rows.flatMap(({ plot, subject }) => describePlot(plot, subject, reads)),
  ].join(" ");
}

/** Describes an image of a number line. */
export function describeLine(
  rows: readonly { readonly set: LineSet; readonly subject: Subject }[],
  window: readonly [number, number],
  ticks: Ticks,
): string {
  const read = reader(ticks);
  const said = rows.map(({ set, subject: { name, equation } }) => {
    const parts = set.intervals.map((interval) => {
      const { from, to, fromIncluded, toIncluded } = interval;
      const end = (at: number, included: boolean | undefined) =>
        included === undefined
          ? read(at)
          : `${included ? "a closed dot" : "an open circle"} at ${read(at)}`;
      const [starts, ends] = [from >= window[0], to <= window[1]];
      if (starts && ends) {
        return `shaded from ${end(from, fromIncluded)} to ${end(to, toIncluded)}`;
      }
      if (starts) {
        return `shaded from ${end(from, fromIncluded)} to the right, with an arrow`;
      }
      if (ends) {
        return `shaded from ${end(to, toIncluded)} to the left, with an arrow`;
      }
      return "shaded all the way across, with arrows at both ends";
    });
    if (set.numbers.length > 0) {
      const dots = set.numbers.length > 1 ? "closed dots" : "a closed dot";
      parts.push(`marked with ${dots} at ${list(set.numbers.map(read))}`);
    }
    const across = (from: number, to: number) => {
      const [first, last] = [
        Math.max(from, window[0]),
        Math.min(to, window[1]),
      ];
      return `from ${read(first)} to ${read(last)}`;
    };
    for (const [from, to] of set.crowded) {
      parts.push(
        `marked with dots too close together to tell apart ${across(from, to)}`,
      );
    }
    for (const { from, to } of set.dense) {
      parts.push(
        `lightly shaded ${across(from, to)}, where only some of the numbers are in it`,
      );
    }
    const what = capital(name ?? "it");
    const shows = equation ? `${what} shows ${equation}. ` : "";
    const is = equation ? "It is" : `${what} is`;
    return `${shows}${is} ${parts.length > 0 ? parts.join(", and ") : "not in view"}.`;
  });
  return [
    `Number line from ${endRead(window[0], read)} to ${endRead(window[1], read)}.`,
    ...said,
  ].join(" ");
}
