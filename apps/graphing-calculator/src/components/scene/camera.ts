// The camera the graph is seen through. The graph is one scene in three
// dimensions, and 1D, 2D and 3D are three places to see it from: 2D looks
// straight down at the xy-plane, 3D looks at it from the side, and 1D looks
// along it, so that the whole plane is seen edge-on, as the number line.
//
// This and the rest of `scene` know nothing of the page or of Svelte: they're
// plain numbers and WebGPU, to be portable to another language.

export type Dimension = 1 | 2 | 3;

/** A view of the graph, at a size in pixels. */
export interface Frame {
  /** The graph point in the middle. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Pixels per unit, at the middle. */
  readonly scale: number;
  readonly width: number;
  readonly height: number;
}

/** Where the camera is around the middle of the view, and what it shows. */
export interface Pose {
  /** How far the graph is turned about the z-axis, in radians. */
  readonly turn: number;
  /** The camera's angle from straight above, in radians: π/2 is edge-on. */
  readonly tilt: number;
  /** From 0, with no perspective at all, to 1. */
  readonly perspective: number;
  /** How much the number line shows, from 0 to 1. */
  readonly line: number;
  /** How much of the third dimension shows, from 0 to 1. */
  readonly space: number;
  /**
   * From 0, a ball of the graph seen from outside, to 1, the camera in among
   * a graph that goes on until fog hides it.
   */
  readonly immersion: number;
  /**
   * From 0, the plane as far as the edges of the screen, or of the ball, to 1,
   * a plane that goes on until fog hides it, as it does while it turns between
   * 1D and 2D.
   */
  readonly open: number;
  /** The height of the middle of the view. */
  readonly z: number;
}

/** The angles a 3D graph is seen from, which dragging changes. */
export interface Orbit {
  readonly turn: number;
  readonly tilt: number;
}

export const defaultOrbit: Orbit = { turn: -0.5, tilt: 1.15 };

/**
 * Where the camera rests in each dimension, and in 3D when it's `immersed`,
 * with the middle of the view at the height `z`.
 */
export function poseOf(
  dimension: Dimension,
  orbit: Orbit,
  immersed = false,
  z = 0,
): Pose {
  const flat = {
    perspective: 0,
    line: 0,
    space: 0,
    immersion: 0,
    open: 0,
    z: 0,
  };
  switch (dimension) {
    case 1:
      return { ...flat, turn: 0, tilt: Math.PI / 2, line: 1 };
    case 2:
      return { ...flat, turn: 0, tilt: 0 };
    case 3: {
      const space = { ...flat, ...orbit, perspective: 1, space: 1 };
      return immersed ? { ...space, immersion: 1, z } : space;
    }
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** From 0 at `from` to 1 at `to`, eased at both ends. */
export function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

/** The pose a part `t` of the way from `a` to `b`. */
export function between(a: Pose, b: Pose, t: number): Pose {
  return {
    turn: mix(a.turn, b.turn, t),
    tilt: mix(a.tilt, b.tilt, t),
    perspective: mix(a.perspective, b.perspective, t),
    line: mix(a.line, b.line, t),
    space: mix(a.space, b.space, t),
    immersion: mix(a.immersion, b.immersion, t),
    open: mix(a.open, b.open, t),
    z: mix(a.z, b.z, t),
  };
}

/**
 * The radius of the ball a 3D graph is drawn in, in pixels. A ball, not a
 * cube, cuts a plane to the same disc whichever way it faces, and to a smaller
 * and smaller one as it moves away.
 */
export const ballRadius = ({ width, height }: Frame) =>
  0.42 * Math.min(width, height);

/**
 * How far out from the middle of the ball things start to fade, as a part of
 * its radius. Nothing is cut off sharply, since that would look like an edge
 * of its own: only real edges are sharp.
 */
const fadeStart = 0.72;

/**
 * The radius of the ball as the camera sets off into 3D, in pixels: just large
 * enough that none of the screen has started to fade. It shrinks from there.
 */
export const widestRadius = ({ width, height }: Frame) =>
  Math.hypot(width, height) / 2 / fadeStart;

/**
 * How far from the camera the fog hides everything, in pixels at the scale of
 * the middle of the view, and how far it starts.
 */
export const fogEnd = 4800;
const fogStart = 500;

/**
 * How near the camera surfaces are gone, and from how far off they're whole,
 * as parts of its distance from the middle of the view. Between those they
 * dissolve, so the camera goes through an opening rather than a wall. They're
 * gone before they'd be cut off for being too near to draw.
 */
const dissolve = [0.02, 0.06] as const;

/** A point in space, from the middle of the view, in graph units. */
export type Vec3 = readonly [number, number, number];

export interface Camera {
  readonly frame: Frame;
  readonly pose: Pose;
  /**
   * Takes a point from the middle of the view, in graph units, to clip
   * space, as columns.
   */
  readonly matrix: Float32Array<ArrayBuffer>;
  /** How far the graph is drawn each way from the middle, in graph units. */
  readonly half: Vec3;
  /** The radius of the ball the graph fades out in, in graph units. */
  readonly radius: number;
  /** How far from the middle it starts to fade, in graph units. */
  readonly fadeStart: number;
  /**
   * How far the plane's lines are drawn each way before it's all fog: to the
   * edges of the screen, or in space past the ball, so that the ball is the
   * only edge there is to see.
   */
  readonly screen: readonly [number, number];
  /**
   * How much of the grid is the one worked out at each pixel, which goes on
   * until the fog, from 0 to 1. The rest is lines, as far as `screen`.
   */
  readonly ground: number;
  /**
   * How far each way the middle of what's shown goes, where the numbers of an
   * axis that's out of view are kept.
   */
  readonly edge: readonly [number, number];
  /** How far up the x-axis is, or the nearest place to it that's in view. */
  readonly axisY: number;
  /**
   * How far from the x-axis the plane starts to fade, and is gone. Toward 1D,
   * the fog closes in on the axis, so what's near it shows for longest.
   */
  readonly strip: readonly [number, number];
  /** How much is left of the plane, which goes once the fog has closed in. */
  readonly plane: number;
  /** Where the camera is, or far off that way with no perspective. */
  readonly eye: Vec3;
  /** Its distance from the middle of the view, in pixels. */
  readonly focal: number;
  /** How far from the camera the fog starts and ends, in graph units. */
  readonly fog: readonly [number, number];
  /** How far from the camera surfaces are gone, and whole, in graph units. */
  readonly dissolve: readonly [number, number];
  /** How much of what's at a point shows, from 0 to 1. */
  fade(point: Vec3): number;
  /** The direction from the graph to the camera. */
  readonly toCamera: Vec3;
  /** How much clip space's z changes over a pixel toward the camera. */
  readonly depthPerPixel: number;
  /**
   * Where a point from the middle of the view is on screen, as
   * `[x · w, y · w, w]`, which is linear in the point.
   */
  homogeneous(point: Vec3): [number, number, number];
  /** Where a point from the middle of the view is on screen, in pixels. */
  project(point: Vec3): [number, number];
}

/** The directions of the camera's right, its up, and from what it sees to it. */
export function directionsOf({ turn, tilt }: Orbit) {
  const [sinTurn, cosTurn] = [Math.sin(turn), Math.cos(turn)];
  const [sinTilt, cosTilt] = [Math.sin(tilt), Math.cos(tilt)];
  const right: Vec3 = [cosTurn, -sinTurn, 0];
  const up: Vec3 = [sinTurn * cosTilt, cosTurn * cosTilt, sinTilt];
  const toCamera: Vec3 = [-sinTurn * sinTilt, -cosTurn * sinTilt, cosTilt];
  return { right, up, toCamera };
}

/**
 * How far the camera is from the middle of the view, in pixels. It's nearer
 * when immersed, for a wide view: about 70° across the longer side.
 */
export function focalLength(frame: Frame, immersion: number): number {
  const longer = Math.max(frame.width, frame.height);
  const outside = Math.max(4.5 * ballRadius(frame), longer);
  return mix(outside, 0.714 * longer, immersion);
}

/** Where the immersed camera is, given the middle of its view. */
export function eyeOf(frame: Frame, orbit: Orbit): Vec3 {
  const { toCamera } = directionsOf(orbit);
  const away = focalLength(frame, 1) / frame.scale;
  return [
    frame.x + toCamera[0] * away,
    frame.y + toCamera[1] * away,
    frame.z + toCamera[2] * away,
  ];
}

/** The middle of the immersed camera's view, given where it is. */
export function middleFrom(eye: Vec3, frame: Frame, orbit: Orbit) {
  const { toCamera } = directionsOf(orbit);
  const away = focalLength(frame, 1) / frame.scale;
  return {
    x: eye[0] - toCamera[0] * away,
    y: eye[1] - toCamera[1] * away,
    z: eye[2] - toCamera[2] * away,
  };
}

export function cameraOf(frame: Frame, pose: Pose): Camera {
  const { width, height, scale } = frame;
  const { immersion, open, space } = pose;
  const { right, up, toCamera } = directionsOf(pose);

  // With perspective, sizes at the middle of the view stay as they are, and
  // the camera comes nearer from infinitely far away.
  const ball = ballRadius(frame);
  const nearness = pose.perspective / focalLength(frame, immersion);
  const focal = 1 / Math.max(nearness, 1e-6);
  const outside = 3 * Math.max(width, height);
  const far = mix(outside, fogEnd, Math.max(immersion, open));
  const near = Math.min(outside, mix(0.9, 0.99, immersion) * focal);
  const depth = (1 + far * nearness) / (near + far);
  // By a pixel as it looks on screen, however far away that is.
  const depthPerPixel = depth * (1 - near * nearness);

  const matrix = new Float32Array(16);
  for (let i = 0; i < 3; i++) {
    matrix[4 * i] = (right[i]! * scale * 2) / width;
    matrix[4 * i + 1] = (up[i]! * scale * 2) / height;
    matrix[4 * i + 2] = -toCamera[i]! * scale * depth;
    matrix[4 * i + 3] = -toCamera[i]! * scale * nearness;
  }
  matrix[14] = near * depth;
  matrix[15] = 1;

  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const homogeneous = (p: Vec3): [number, number, number] => {
    const w = 1 - dot(toCamera, p) * scale * nearness;
    return [
      dot(right, p) * scale + (width / 2) * w,
      -dot(up, p) * scale + (height / 2) * w,
      w,
    ];
  };
  // Immersed, it grows past the fog, which takes over from it.
  const past = (2 * (fogEnd + focal)) / ball;
  const growth = immersion > 0 ? past ** immersion : 1;
  // Outside 3D the ball is so large that all of the screen is inside it.
  const shrunk = mix(widestRadius(frame), ball, space) / scale;
  // Open, it reaches as far as the fog does, but still starts to fade where it
  // did, so that things fade all the way out as they do in fog.
  const opened = Math.max(fogEnd / scale / shrunk, 1) ** open;
  const radius = shrunk * growth * opened;
  const fadesFrom = fadeStart * shrunk * growth;
  // The lines give way to the endless grid before their ends come into view.
  const turned = smoothstep(0.1, 0.4, Math.abs(pose.tilt));
  const ground = Math.max(immersion, open * turned);
  const eye = toCamera.map((d) => (d * focal) / scale) as [
    number,
    number,
    number,
  ];
  const fog = [fogStart / scale, fogEnd / scale] as const;
  const bounded = space === 0 && open === 0;
  const screen = !bounded
    ? ([shrunk, shrunk] as const)
    : ([width / 2 / scale, height / 2 / scale] as const);
  const edge = [
    (mix(width / 2, ball, pose.space) * growth) / scale,
    (mix(height / 2, ball, pose.space) * growth) / scale,
  ] as const;
  const reach = edge[1] * mix(1, 0.7, space);
  const axisY = Math.min(Math.max(-frame.y, -reach), reach);
  // From far past everything at first, so it does nothing in 2D or 3D.
  const { line } = pose;
  const closing = (1 - line) / Math.min(Math.max(4 * line, 1e-6), 1);
  const strip = [
    Math.max(fadeStart * widestRadius(frame) * closing, 0.5) / scale,
    Math.max(fogEnd * closing, 1) / scale,
  ] as const;
  return {
    frame,
    pose,
    matrix,
    radius,
    fadeStart: fadesFrom,
    ground,
    screen,
    edge,
    axisY,
    strip,
    plane: 1 - smoothstep(0.9, 1, line),
    eye,
    focal,
    fog,
    dissolve: [(dissolve[0] * focal) / scale, (dissolve[1] * focal) / scale],
    fade(p) {
      const inBall =
        (1 - smoothstep(fadesFrom, radius, Math.hypot(...p))) *
        (1 - smoothstep(strip[0], strip[1], Math.abs(p[1] - axisY)));
      if (immersion === 0) return inBall;
      const away = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      return inBall * (1 - immersion * smoothstep(fog[0], fog[1], away));
    },
    half: [
      bounded ? screen[0] : radius,
      bounded ? screen[1] : radius,
      (ball / scale) * growth,
    ],
    toCamera,
    depthPerPixel,
    homogeneous,
    project(p) {
      const [x, y, w] = homogeneous(p);
      return [x / w, y / w];
    },
  };
}
