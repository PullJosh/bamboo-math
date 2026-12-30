// The grid, the axes and their numbers. In 2D the numbers run along the axes;
// they stay beside them as the camera tilts into 3D, where everything fades out
// with distance from the middle.
import { smoothstep, type Camera, type Vec3 } from "./camera";
import { colorOf, Shapes } from "./shapes";
import { light, type Theme } from "./theme";

/** Text to write on the graph, centered on a place in pixels. */
export interface Label {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly opacity: number;
  /** What it labels, such as `x2`, the same from one view to the next. */
  readonly of: string;
  /**
   * Which side of its axis it's on, as the way the axis runs on screen, and
   * how far it would move to be on the side 1 from the axis itself. In 1D and
   * 2D it doesn't change sides.
   */
  readonly side: 1 | -1;
  readonly across: readonly [number, number];
  /** The place on the axis it labels, from the middle of the view. */
  readonly at: Vec3;
  /** Whether it names an axis. */
  readonly axis?: boolean;
}

/** A grid step of 1, 2 or 5 times a power of ten, at least `min` pixels. */
export function gridStep(scale: number, min: number): number {
  const raw = min / scale;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
}

/** The major grid step at a scale. */
export const majorStep = (scale: number) => gridStep(scale, 80);

/** How many minor grid steps are in each major one. */
export const minorsIn = (major: number) =>
  String(major).includes("2") ? 4 : 5;

/** A grid label, without floating-point noise. */
const written = (value: number) =>
  String(Number(value.toPrecision(12))).replace("-", "−");

/** About how wide a label is, in pixels. */
const widthOf = (text: string) => 6.8 * text.length;

/** The multiples of `step` within `half` of `center`. */
function multiples(step: number, center: number, half: number): number[] {
  const found: number[] = [];
  const last = Math.floor((center + half) / step);
  for (let n = Math.ceil((center - half) / step); n <= last; n++) {
    found.push(n * step);
  }
  return found;
}

const clamp = (value: number, limit: number) =>
  Math.min(Math.max(value, -limit), limit);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function axes(
  camera: Camera,
  ratio: number,
  theme: Theme = light,
): { shapes: Shapes; labels: Label[] } {
  const { frame, pose, half, homogeneous } = camera;
  const { scale } = frame;
  const { line, space, immersion, open } = pose;
  const [hx, hy, hz] = half;
  const shapes = new Shapes([frame.x, frame.y, 0], scale);
  const labels: Label[] = [];
  const { plane } = camera;
  const onLine = smoothstep(0.55, 1, line);

  /**
   * A distance from the middle of a side `size` pixels long, moved to the
   * middle of a device pixel, so that thin lines are sharp.
   */
  const crisp = (value: number, size: number) =>
    (Math.floor((value * scale + size / 2) * ratio) + 0.5) / ratio / scale -
    size / 2 / scale;
  const atX = (x: number) => crisp(x - frame.x, frame.width);
  const atY = (y: number) => -crisp(frame.y - y, frame.height);

  const major = majorStep(scale);
  const minor = major / minorsIn(major);
  // The grid is drawn further from the paper's color and fainter in space, which
  // looks the same on the paper but doesn't glare over a surface below it.
  const solid = mix(1, 0.3, space);
  const [paper] = colorOf(theme.paper);
  // Where it goes on further, the shaders draw the grid instead.
  const [gridX, gridY] = camera.screen;
  const shownGrid = plane * (1 - camera.ground);
  for (const [step, shade] of [
    [minor, theme.minorGrid],
    [major, theme.majorGrid],
  ] as const) {
    const gray = paper + shade / solid;
    const color = [gray, gray, gray, solid * shownGrid] as const;
    const style = { color, width: 1 };
    if (shownGrid === 0) break;
    for (const x of multiples(step, frame.x, gridX)) {
      shapes.line(
        [
          [atX(x), -gridY, 0],
          [atX(x), gridY, 0],
        ],
        style,
      );
    }
    for (const y of multiples(step, frame.y, gridY)) {
      shapes.line(
        [
          [-gridX, atY(y), 0],
          [gridX, atY(y), 0],
        ],
        style,
      );
    }
  }
  // Axes. When one is out of view its numbers stay, at the edge of what's
  // shown. So does its line, except in space, where it would be a line through
  // somewhere else.
  const reach = mix(1, 0.7, space);
  const ax = clamp(-frame.x, camera.edge[0] * reach);
  const ay = camera.axisY;
  const xInView = ax === -frame.x ? 1 : 1 - space;
  const yInView = ay === -frame.y ? 1 : 1 - space;
  // The number line's ticks stand up from it, toward the top of the screen.
  if (onLine > 0) {
    for (const [step, size] of [
      [minor, 4],
      [major, 8],
    ] as const) {
      for (const x of multiples(step, frame.x, hx)) {
        shapes.line(
          [
            [atX(x), ay, -size / scale],
            [atX(x), ay, size / scale],
          ],
          { color: colorOf(theme.ink, onLine), width: 1 },
        );
      }
    }
  }

  const axis = (from: Vec3, to: Vec3, opacity: number) => {
    if (opacity === 0) return;
    const color = colorOf(theme.ink, opacity);
    shapes.line([from, to], { color, width: 1.5 });
  };
  axis([-hx, ay, 0], [hx, ay, 0], yInView);
  axis([ax, -hy, 0], [ax, hy, 0], plane * xInView);
  axis(
    [ax, ay, frame.z - hz * space],
    [ax, ay, frame.z + hz * space],
    space * xInView * yInView,
  );
  /** Where a place on an axis is on screen, and how near: 1 at the middle. */
  const seen = ([x, y, z]: Vec3) => {
    const [across, down, w] = homogeneous([x, y, z - frame.z]);
    return [across / w, down / w, w] as const;
  };

  /**
   * Adds the number at `at` on an axis: at `flat` on screen in 1D and 2D, and
   * in space beside the axis however it lies, unless the axis is so near
   * end-on that its numbers would run together.
   */
  const add = (
    value: number,
    at: Vec3,
    along: Vec3,
    flat: readonly [number, number] | undefined,
    opacity: number,
  ) => {
    const text = written(value);
    const name = along[0] ? "x" : along[1] ? "y" : "z";
    const [x, y, w] = seen(at);
    // Behind the camera, or almost at it.
    if (w < 0.05) return;
    const stepped = (by: number) =>
      seen([
        at[0] + along[0] * by,
        at[1] + along[1] * by,
        at[2] + along[2] * by,
      ]);
    // From the next number, or the one before if that's behind the camera.
    const next = stepped(major);
    let [nx, ny] = next;
    if (next[2] < 0.05) {
      const [bx, by] = stepped(-major);
      [nx, ny] = [2 * x - bx, 2 * y - by];
    }
    const apart = Math.hypot(nx - x, ny - y);
    const legible = mix(1, smoothstep(16, 34, apart), Math.max(space, open));
    const shown =
      opacity * legible * camera.fade([at[0], at[1], at[2] - frame.z]);
    if (shown <= 0.01) return;
    // Below an axis that lies across the screen, left of one that goes up it.
    let [dx, dy] = [(ny - y) / (apart || 1), -(nx - x) / (apart || 1)];
    const side = dy - 0.6 * dx < 0 ? -1 : 1;
    [dx, dy] = [dx * side, dy * side];
    const by = 11 + (widthOf(text) / 2 - 4) * Math.abs(dx);
    const beside = [x + dx * by, y + dy * by] as const;
    const from = flat ?? beside;
    labels.push({
      text,
      x: mix(from[0], beside[0], space),
      y: mix(from[1], beside[1], space),
      opacity: shown,
      side,
      across: [dx * side * by * space, dy * side * by * space],
      of: name + text,
      at: [at[0], at[1], at[2] - frame.z],
    });
  };
  const isZero = (value: number) => Math.abs(value) < major / 2;
  for (const x of multiples(major, frame.x, hx)) {
    const at: Vec3 = [x - frame.x, ay, 0];
    const [px, py] = seen(at);
    const flat = [
      px,
      Math.min(py + 11 + 8 * onLine, frame.height - 9),
    ] as const;
    add(x, at, [1, 0, 0], flat, isZero(x) ? onLine : 1);
  }
  for (const y of multiples(major, frame.y, hy)) {
    const at: Vec3 = [ax, y - frame.y, 0];
    const [px, py] = seen(at);
    const width = widthOf(written(y));
    const flat = [Math.max(px - 4 - width / 2, 28 - width / 2), py] as const;
    add(y, at, [0, 1, 0], flat, isZero(y) ? 0 : plane);
  }
  if (space > 0) {
    for (const z of multiples(major, frame.z, hz)) {
      const at: Vec3 = [ax, ay, z * space];
      add(z, at, [0, 0, 1], undefined, isZero(z) ? 0 : space);
    }
    // Each axis's name is just past where it has faded away, or if it goes on
    // out of sight, between two numbers near 0.
    const named = 4.5 * major;
    const past = (end: number, zero: number) =>
      mix(end, zero + named, immersion);
    for (const [text, end, opacity] of [
      ["x", [past(camera.screen[0], -frame.x), ay, 0], yInView],
      ["y", [ax, past(camera.screen[1], -frame.y), 0], xInView],
      ["z", [ax, ay, past(camera.edge[0], 0) * space], xInView * yInView],
    ] as const) {
      const [x, y, w] = seen(end);
      const at: Vec3 = [end[0], end[1], end[2] - frame.z];
      const near = camera.fade(at);
      const shown = space * opacity * mix(1, near, immersion);
      if (shown > 0.01 && w > 0.05) {
        labels.push({
          ...{ text, x, y, opacity: shown, of: text, at, axis: true },
          ...{ side: 1, across: [0, 0] },
        });
      }
    }
  }
  return { shapes, labels };
}
