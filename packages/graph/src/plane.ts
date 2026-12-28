// Draws an image of the plane: a grid, arrowed axes, and what rows draw.
import type { Place, Plot, Range, Stretch, Window } from "./plot.js";
import {
  arrowhead,
  circle,
  distanceTo,
  element,
  gridColor,
  ink,
  simplified,
  straight,
  through,
  type Box,
  type Pixel,
} from "./svg.js";
import { lettering, line, type Lettering } from "./text.js";
import { thinned, written, type Ticks } from "./ticks.js";

/** A row's plot, and how it's drawn. */
export interface Drawn {
  readonly plot: Plot;
  readonly color: string;
  /** The name written beside it. */
  readonly label?: string;
}

export interface PlaneStyle {
  readonly grid: boolean;
  readonly numbers: boolean;
  /** The names at the ends of the axes, or none. */
  readonly names: readonly [x: string, y: string] | undefined;
}

export const numberSize = 13;
const nameSize = 17;
/** How far an axis goes on past the window, to its arrow's point. */
const overhang = 16;

/** An axis is at 0, or at the window's edge nearest it. */
const nearest = ([from, to]: Range) => Math.min(Math.max(0, from), to);

/** The space around the window, for arrows, names and numbers. */
export function margins(
  window: Pick<Window, "x" | "y">,
  { numbers, names }: PlaneStyle,
  /** The numbers and the size of a unit, once they're known roughly. */
  rough?: { ticks: { x: Ticks; y: Ticks }; scale: Window["scale"] },
): Box {
  const { x, y } = window;
  const name = names ? 16 : 4;
  const least = overhang + 6;
  const room = { left: 8, bottom: 8 };
  if (numbers && rough) {
    const { ticks, scale } = rough;
    const sizes = (axis: Ticks) =>
      axis.lines.map(({ n }) => lettering(written(axis, n), numberSize));
    const wide = Math.max(...sizes(ticks.y).map((it) => it.width), 0);
    const tall = Math.max(
      ...sizes(ticks.x).map((it) => it.above + it.below),
      0,
    );
    // Numbers reach past the window where their axis is at or near its edge.
    room.left = wide + 10 - (nearest(x) - x[0]) * scale[0];
    room.bottom = tall + 8 - (nearest(y) - y[0]) * scale[1];
  }
  return {
    left: Math.max(room.left, x[0] < 0 ? least : 12),
    right: x[1] > 0 ? overhang + name + 4 : least,
    top: y[1] > 0 ? overhang + name + 2 : least,
    bottom: Math.max(room.bottom, y[0] < 0 ? least : 12),
  };
}

/** How far apart two boxes are, or 0 if they overlap. */
const apart = (a: Box, b: Box) =>
  Math.hypot(
    Math.max(a.left - b.right, b.left - a.right, 0),
    Math.max(a.top - b.bottom, b.top - a.bottom, 0),
  );

/** How far a line is from a box, or 0 if it goes through it. */
function lineFrom(a: Pixel, b: Pixel, box: Box): number {
  const bounds = {
    left: Math.min(a[0], b[0]),
    right: Math.max(a[0], b[0]),
    top: Math.min(a[1], b[1]),
    bottom: Math.max(a[1], b[1]),
  };
  const near = apart(bounds, box);
  if (near > 0 || bounds.left === bounds.right || bounds.top === bounds.bottom)
    return near;
  // It goes through the box if any corner is on the other side of it.
  const corners: Pixel[] = [
    [box.left, box.top],
    [box.right, box.top],
    [box.left, box.bottom],
    [box.right, box.bottom],
  ];
  const sides = corners.map(([x, y]) =>
    Math.sign((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])),
  );
  if (new Set(sides).size > 1) return 0;
  return Math.min(...corners.map((corner) => distanceTo(corner, a, b)));
}

/** The parts of a line that aren't along an edge of the window. */
function withoutEdges(points: readonly Place[], { x, y }: Window): Place[][] {
  const parts: Place[][] = [];
  let part: Place[] = [];
  for (const point of [...points, undefined]) {
    if (point && !(y.includes(point[1]) && !x.includes(point[0]))) {
      part.push(point);
      continue;
    }
    if (part.length > 1) parts.push(part);
    part = [];
  }
  return parts;
}

export function drawPlane(
  drawn: readonly Drawn[],
  window: Window,
  ticks: { readonly x: Ticks; readonly y: Ticks },
  style: PlaneStyle,
  size: {
    readonly margin: Box;
    readonly width: number;
    readonly height: number;
  },
): string[] {
  const { margin } = size;
  const edge: Box = {
    left: margin.left,
    top: margin.top,
    right: margin.left + size.width,
    bottom: margin.top + size.height,
  };
  const px = (x: number) => edge.left + (x - window.x[0]) * window.scale[0];
  const py = (y: number) => edge.bottom - (y - window.y[0]) * window.scale[1];
  const pixel = ([x, y]: Place): Pixel => [px(x), py(y)];

  const [axisX, axisY] = [px(nearest(window.x)), py(nearest(window.y))];

  /** What numbers and labels keep clear of. */
  const lines: { from: Pixel; to: Pixel; of: number }[] = [];
  const taken: Box[] = [];
  const asPixels = (stretch: Stretch, of: number) => {
    const points = simplified(stretch.points.map(pixel));
    for (let i = 1; i < points.length; i++) {
      lines.push({ from: points[i - 1]!, to: points[i]!, of });
    }
    return points;
  };
  const stroke = (points: readonly Pixel[], color: string, how: string) =>
    element("path", {
      d: through(points),
      fill: "none",
      stroke: color,
      "stroke-width": how === "dotted" ? 3 : 2.5,
      "stroke-linejoin": "round",
      ...(how === "solid" && { "stroke-linecap": "round" }),
      ...(how === "dashed" && { "stroke-dasharray": "8 6" }),
      ...(how === "dotted" && {
        "stroke-linecap": "round",
        "stroke-dasharray": "0 6",
      }),
    });

  const shading: string[] = [];
  const guides: string[] = [];
  const curves: string[] = [];
  const marks: string[] = [];
  for (const [of, { plot, color }] of drawn.entries()) {
    const { region } = plot;
    if (region && region.loops.length > 0) {
      const d = region.loops
        .map((loop) => through(simplified(loop.map(pixel), 0.02), true))
        .join("");
      shading.push(element("path", { d, fill: color, "fill-opacity": 0.2 }));
    }
    for (const { axis, at } of plot.asymptotes) {
      const ends: [Pixel, Pixel] =
        axis === "x"
          ? [
              [px(at), edge.bottom],
              [px(at), edge.top],
            ]
          : [
              [edge.left, py(at)],
              [edge.right, py(at)],
            ];
      lines.push({ from: ends[0], to: ends[1], of: -1 });
      guides.push(straight(...ends));
    }
    const stretches = [
      ...(region?.sides ?? []),
      ...plot.curves.flatMap((curve) => curve.stretches),
    ];
    for (const stretch of stretches) {
      curves.push(stroke(asPixels(stretch, of), color, stretch.stroke));
    }
    for (const band of [
      ...(region?.bands ?? []),
      ...plot.curves.flatMap((curve) => curve.bands),
    ]) {
      const sides = band.map(
        ([low, high]) => [pixel(low), pixel(high)] as const,
      );
      const around = [
        ...sides.map(([low]) => low),
        ...sides.map(([, high]) => high).reverse(),
      ];
      const d = through(simplified(around), true);
      curves.push(element("path", { d, fill: color }));
      // Half a line's width past what it covers, but not past the window.
      for (const end of [0, 1] as const) {
        const places = band.map((ends) => ends[end]);
        for (const points of withoutEdges(places, window)) {
          curves.push(stroke(simplified(points.map(pixel)), color, "solid"));
        }
      }
      for (let i = 0; i < sides.length; i += 4) {
        lines.push({ from: sides[i]![0], to: sides[i]![1], of });
      }
    }
    const areas = [
      ...(region?.areas ?? []),
      ...plot.curves.flatMap((curve) => curve.areas ?? []),
    ];
    if (areas.length > 0) {
      // Lines go through the middles of their pixels, so they reach this much
      // farther. They all turn one way, so where they overlap is filled too.
      const past = 0.75;
      const boxes = areas.map(([from, to]): Box => ({
        left: Math.max(px(from[0]) - past, edge.left),
        right: Math.min(px(to[0]) + past, edge.right),
        top: Math.max(py(to[1]) - past, edge.top),
        bottom: Math.min(py(from[1]) + past, edge.bottom),
      }));
      const d = boxes.map(({ left, right, top, bottom }) =>
        through(
          [
            [left, top],
            [right, top],
            [right, bottom],
            [left, bottom],
          ],
          true,
        ),
      );
      curves.push(element("path", { d: d.join(""), fill: color }));
      for (const { left, right, top, bottom } of boxes) {
        lines.push({ from: [left, top], to: [right, bottom], of });
      }
    }
    for (const [places, open] of [
      [plot.holes, true],
      [plot.dots, false],
      [plot.points, false],
    ] as const) {
      for (const place of places) {
        const at = pixel(place);
        marks.push(circle(at, color, open));
        taken.push({
          left: at[0] - 5,
          right: at[0] + 5,
          top: at[1] - 5,
          bottom: at[1] + 5,
        });
      }
    }
  }

  const grid = [
    ...ticks.x.lines.map(({ at }) =>
      straight([px(at), edge.bottom], [px(at), edge.top]),
    ),
    ...ticks.y.lines.map(({ at }) =>
      straight([edge.left, py(at)], [edge.right, py(at)]),
    ),
  ].join("");

  // An axis goes on past the window where there's more of it that way: not
  // to the left of a window that starts at 0.
  const ends = {
    left: window.x[0] < 0 ? edge.left - overhang : edge.left,
    right: window.x[1] > 0 ? edge.right + overhang : edge.right,
    top: window.y[1] > 0 ? edge.top - overhang : edge.top,
    bottom: window.y[0] < 0 ? edge.bottom + overhang : edge.bottom,
  };
  // The line stops short of its arrow's point, which it's wider than.
  const short = (end: number, at: number) =>
    end === at ? end : end + Math.sign(at - end) * 5;
  const axes =
    straight(
      [short(ends.left, edge.left), axisY],
      [short(ends.right, edge.right), axisY],
    ) +
    straight(
      [axisX, short(ends.bottom, edge.bottom)],
      [axisX, short(ends.top, edge.top)],
    );
  const heads = [
    ends.left !== edge.left && arrowhead([ends.left, axisY], [-1, 0]),
    ends.right !== edge.right && arrowhead([ends.right, axisY], [1, 0]),
    ends.top !== edge.top && arrowhead([axisX, ends.top], [0, -1]),
    ends.bottom !== edge.bottom && arrowhead([axisX, ends.bottom], [0, 1]),
  ]
    .filter((head) => head !== false)
    .join("");

  /** The room something takes with its left and middle at a place. */
  const boxOf = (it: Lettering, left: number, middle: number): Box => ({
    left,
    right: left + it.width,
    top: middle - it.above,
    bottom: middle + it.below,
  });
  /** Puts it at the first of `places` clear of every curve, or the clearest. */
  const put = (
    it: Lettering,
    places: readonly (readonly [left: number, middle: number])[],
  ): string => {
    let best: { clear: number; at: readonly [number, number] } | undefined;
    for (const at of places) {
      const box = boxOf(it, ...at);
      const inside =
        box.left >= 1 && box.right <= edge.right + margin.right - 1;
      const clear = Math.min(
        inside ? 2.5 : -1,
        ...lines.map(({ from, to }) => lineFrom(from, to, box)),
        ...taken.map((other) => apart(box, other)),
      );
      if (!best || clear > best.clear) best = { clear, at };
      if (clear >= 2.5) break;
    }
    const at = best!.at;
    const box = boxOf(it, ...at);
    // Two numbers side by side need a space between them.
    taken.push({ ...box, left: box.left - 6, right: box.right + 6 });
    return it.at(...at);
  };

  let numbers = "";
  if (style.numbers) {
    const acrossOf = ({ lines: shown }: Ticks, own: Ticks) =>
      Math.max(
        ...shown.map(({ n }) => lettering(written(own, n), numberSize).width),
        0,
      );
    const everyX = thinned(
      ticks.x,
      (acrossOf(ticks.x, ticks.x) + 9) / (ticks.x.step * window.scale[0]),
    );
    const tall = Math.max(
      ...ticks.y.lines.map(({ n }) => {
        const it = lettering(written(ticks.y, n), numberSize);
        return it.above + it.below;
      }),
      0,
    );
    const everyY = thinned(
      ticks.y,
      (tall + 9) / (ticks.y.step * window.scale[1]),
    );
    // Axes to the same scale count alike.
    const alike =
      ticks.x.step === ticks.y.step &&
      Math.abs(window.scale[0] / window.scale[1] - 1) < 0.01;
    const [stepX, stepY] = alike
      ? [Math.max(everyX, everyY), Math.max(everyX, everyY)]
      : [everyX, everyY];

    // 0 is left out where the axes cross at it, unless that's a corner.
    const crossing = axisX === px(0) && axisY === py(0);
    const corner = crossing && window.x[0] >= 0 && window.y[0] >= 0;
    const onEdge = window.y[0] >= 0;
    for (const { at, n } of ticks.x.lines) {
      if (n % stepX !== 0 || (n === 0 && crossing && !corner)) continue;
      const it = lettering(written(ticks.x, n), numberSize);
      const [middle, below] = [px(at) - it.width / 2, axisY + 5 + it.above];
      // A minus sign's width to the left, so the digits are under the line.
      const left = middle - (n < 0 && "text" in written(ticks.x, n) ? 3 : 0);
      // Beside a curve through its place, as near as it can be.
      const besides = [2, 6].flatMap((gap) =>
        [-1, 1].map((way) => way * (it.width / 2 + gap)),
      );
      const above = axisY - 5 - it.below;
      numbers += put(
        it,
        onEdge
          ? [[left, below]]
          : [
              [left, below],
              ...besides.map((by) => [left + by, below] as const),
              [left, above],
              ...besides.map((by) => [left + by, above] as const),
            ],
      );
    }
    for (const { at, n } of ticks.y.lines) {
      if (n % stepY !== 0 || (n === 0 && crossing)) continue;
      const it = lettering(written(ticks.y, n), numberSize);
      const [left, middle] = [axisX - 6 - it.width, py(at)];
      const beside = it.below + 3;
      numbers += put(
        it,
        window.x[0] >= 0
          ? [[left, middle]]
          : [
              [left, middle],
              [axisX + 6, middle],
              [left, middle - beside],
              [left, middle + beside],
            ],
      );
    }
  }

  let names = "";
  if (style.names) {
    const [x, y] = style.names.map((name) => line(name, nameSize)) as [
      Lettering,
      Lettering,
    ];
    names =
      x.at(ends.right + 5, axisY - 1) + y.at(axisX - y.width / 2, ends.top - 9);
  }

  let labels = "";
  for (const [of, { plot, label }] of drawn.entries()) {
    if (!label) continue;
    const it = line(label, nameSize);
    const own = lines.filter((segment) => segment.of === of);
    const candidates = labelPlaces(plot, own, pixel).map(
      ([x, y]) => [x - it.width / 2, y] as const,
    );
    let best: { score: number; at: readonly [number, number] } | undefined;
    for (const at of candidates) {
      const box = boxOf(it, ...at);
      const inside =
        box.left > edge.left + 2 &&
        box.right < edge.right - 2 &&
        box.top > edge.top + 2 &&
        box.bottom < edge.bottom - 2;
      if (!inside) continue;
      const score = Math.min(
        ...own.map(({ from, to }) => 3 * lineFrom(from, to, box)),
        ...lines
          .filter((segment) => segment.of !== of)
          .map(({ from, to }) => lineFrom(from, to, box)),
        ...taken.map((other) => apart(box, other)),
        lineFrom([edge.left, axisY], [edge.right, axisY], box),
        lineFrom([axisX, edge.top], [axisX, edge.bottom], box),
        24,
      );
      if (!best || score > best.score) best = { score, at };
    }
    if (!best) continue;
    taken.push(boxOf(it, ...best.at));
    labels += it.at(...best.at);
  }

  // Numbers and labels have a white edge, under the curves, to be read over
  // the grid.
  const text = numbers + labels;
  const filled = (d: string) => (d ? element("path", { d, fill: ink }) : "");
  return [
    style.grid && grid
      ? element("path", { d: grid, stroke: gridColor, "stroke-width": 0.9 })
      : "",
    ...shading,
    element("path", { d: axes, stroke: ink, "stroke-width": 1.5 }),
    filled(heads),
    text &&
      element("path", {
        d: text,
        stroke: "#ffffff",
        "stroke-width": 4,
        "stroke-linejoin": "round",
      }),
    guides.length > 0
      ? element("path", {
          d: guides.join(""),
          stroke: "#666666",
          "stroke-width": 1.4,
          "stroke-dasharray": "6 5",
        })
      : "",
    ...curves,
    ...marks,
    filled(text + names),
  ];
}

/** Places a row's name could go: beside its curves, points or shading. */
function labelPlaces(
  { points, region }: Plot,
  own: readonly { from: Pixel; to: Pixel }[],
  pixel: (place: Place) => Pixel,
): Pixel[] {
  const found: Pixel[] = [];
  let walked = 0;
  for (const { from, to } of own) {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy) || 1;
    // Every 12 pixels along it, on either side.
    for (let at = (12 - (walked % 12)) % 12; at < length; at += 12) {
      const [x, y] = [
        from[0] + (dx * at) / length,
        from[1] + (dy * at) / length,
      ];
      for (const away of [16, -16]) {
        found.push([x - (dy / length) * away, y + (dx / length) * away]);
      }
    }
    walked += length;
  }
  for (const [x, y] of points.map(pixel)) {
    found.push([x + 13, y - 11], [x - 13, y - 11]);
    found.push([x + 13, y + 12], [x - 13, y + 12]);
  }
  if (found.length === 0 && region) {
    const every = Math.max(Math.floor(region.triangles.length / 200), 1);
    found.push(
      ...region.triangles.filter((_, i) => i % every === 0).map(pixel),
    );
  }
  return found;
}
