// Everything the graph draws. Places are given in graph units from an origin
// each layer has, and sizes in pixels.

struct Camera {
  // From the middle of the view, in graph units, to clip space.
  matrix: mat4x4f,
  // How far the graph is drawn each way from the middle, in graph units.
  half: vec3f,
  depthPerPixel: f32,
  toCamera: vec3f,
  // Device pixels per pixel.
  ratio: f32,
  // Where the middle is past a grid line on each axis, and the grid's step.
  grid: vec3f,
  step: f32,
  // The canvas's size in device pixels.
  size: vec2f,
  // How far from the middle, in graph units, things start to fade, and are
  // gone.
  fadeStart: f32,
  radius: f32,
  // Where the camera is, from the middle of the view.
  eye: vec3f,
  // How immersed it is, from 0 to 1: how much fog there is.
  immersion: f32,
  // How far from the camera the fog starts, and is all there is.
  fogStart: f32,
  fogEnd: f32,
  // The camera's distance from the middle, in device pixels, and how much its
  // up points up.
  focal: f32,
  upward: f32,
  // The height of the xy-plane, from the middle of the view.
  ground: f32,
  // How many of the grid's fainter steps make one of its steps.
  minors: f32,
  // How far from the camera surfaces are gone, and whole.
  gone: f32,
  whole: f32,
  // How much of the grid is the one that goes on until the fog, from 0 to 1.
  endless: f32,
  // How far up the x-axis is, and how far from it the plane starts to fade, and
  // is gone.
  axisY: f32,
  stripStart: f32,
  stripEnd: f32,
  // The time, for what twinkles.
  seconds: f32,
  // What the graph is drawn on.
  paper: vec3f,
  // The fog's color toward the horizon, and overhead.
  horizon: vec3f,
  overhead: vec3f,
  // The color of the grid that goes on until the fog.
  endlessGrid: vec3f,
}

struct Layer {
  // From the middle of the view to the layer's origin.
  offset: vec3f,
  opacity: f32,
  // What heights are multiplied by, as surfaces rise out of the plane.
  rise: f32,
  // Whether to leave out what's beyond the camera's `half`.
  clipped: f32,
  // How far from the middle its surfaces were worked out to.
  reach: f32,
  // Whether it's part of the plane, which fades toward the x-axis.
  plane: f32,
}

@group(0) @binding(0) var<uniform> camera: Camera;
@group(1) @binding(0) var<uniform> layer: Layer;

fn place(point: vec3f) -> vec3f {
  return vec3f(point.xy, point.z * layer.rise) + layer.offset;
}

fn outside(point: vec3f) -> bool {
  return layer.clipped > 0 && any(abs(point) > camera.half * 1.0001);
}

fn fogAt(point: vec3f) -> f32 {
  let away = distance(point, camera.eye);
  return camera.immersion * smoothstep(camera.fogStart, camera.fogEnd, away);
}

// How much of what's at a point shows: all of it, but near the edge of the
// ball a 3D graph is drawn in, or in fog.
fn shown(point: vec3f) -> f32 {
  let inBall = 1 - smoothstep(camera.fadeStart, camera.radius, length(point));
  let fromAxis = abs(point.y - camera.axisY);
  let inStrip = 1 - layer.plane * smoothstep(camera.stripStart, camera.stripEnd, fromAxis);
  return inBall * inStrip * (1 - fogAt(point));
}

// How much of a surface or a solid's side shows, but for fog. They fade out in
// the 3D ball even while the camera is on its way there, if they were only
// worked out over it: by their full heights, though they're still rising, and
// though lines reach further.
fn shownInSpace(point: vec3f) -> f32 {
  let full = vec3f(point.xy, point.z / max(layer.rise, 0.001));
  let inBall = length(full) / min(camera.radius, layer.reach);
  return 1 - smoothstep(camera.fadeStart / camera.radius, 1, inBall);
}

// The color behind everything in a direction that points up this much, which
// is also the fog's, so that what's in fog vanishes into what's behind it.
fn sky(upward: f32) -> vec3f {
  let color = mix(camera.horizon, camera.overhead, smoothstep(0, 0.9, upward));
  return mix(camera.paper, color, camera.immersion);
}

// How brightly something that twinkles glows now, from 0 to 1. Each has times of
// its own, and is dark for a while between them. Under 0 is for what doesn't.
fn glow(twinkle: f32) -> f32 {
  if (twinkle < 0) { return 1; }
  let own = fract(twinkle * vec2f(0.618034, 0.754878));
  let age = fract(camera.seconds * (0.1 + 0.14 * own.x) + own.y);
  return sin(3.14159265 * min(age / 0.6, 1));
}

fn onScreen(clip: vec4f) -> vec2f {
  return clip.xy / clip.w * camera.size * 0.5;
}

// What solids add up to at each pixel, as far as the surface there and as far
// as the nearest flat shape: their colors, by how much of each there is, and
// then how much there is in all.
@group(2) @binding(2) var tintAll: texture_2d<f32>;
@group(2) @binding(3) var tintInFront: texture_2d<f32>;

// The most a solid tints what's behind it, however much of it there is, so that
// something can always be seen through it.
const mostTint = 0.55;

fn tintOf(sum: vec4f) -> vec4f {
  if (sum.a < 1e-3) { return vec4f(0); }
  let color = clamp(sum.rgb / sum.a, vec3f(0), vec3f(1));
  return vec4f(color, mostTint * (1 - exp(-sum.a)));
}

// Whether only how far away flat shapes are is wanted, and not their colors.
override onlyDepth = false;

// A flat shape's color at a pixel, tinted by the solids in front of it. Alpha is
// multiplied in, as the blending expects.
fn inTint(rgb: vec3f, alpha: f32, position: vec4f) -> vec4f {
  if (onlyDepth && alpha < 0.02) { discard; }
  let tint = tintOf(textureLoad(tintInFront, vec2i(position.xy), 0));
  return vec4f(mix(rgb, tint.rgb, tint.a) * alpha, alpha);
}

fn painted(color: vec4f, coverage: f32, position: vec4f) -> vec4f {
  return inTint(color.rgb, color.a * coverage * layer.opacity, position);
}

// The sky, over all of the screen.

@vertex
fn skyVertex(@builtin(vertex_index) corner: u32) -> @builtin(position) vec4f {
  return vec4f(f32(corner & 1u) * 4 - 1, f32(corner >> 1u) * 4 - 1, 1, 1);
}

@fragment
fn skyFragment(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let across = position.xy - camera.size / 2;
  let up = -across.y * camera.upward - camera.focal * camera.toCamera.z;
  return vec4f(sky(up / length(vec3f(across, camera.focal))), 1);
}

// The grid on the xy-plane as far as the fog, worked out at each pixel, since
// there would be too many lines.

struct GroundOut {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
}

@vertex
fn groundVertex(@builtin(vertex_index) corner: u32) -> GroundOut {
  var out: GroundOut;
  let sides = vec2f(f32(corner & 1u), f32(corner >> 1u)) * 2 - 1;
  // The fog is around the camera, or if there's none, things fade out around
  // the middle.
  let around = select(sides * camera.radius, camera.eye.xy + sides * camera.fogEnd, camera.immersion > 0);
  out.point = vec3f(around, camera.ground);
  out.position = camera.matrix * vec4f(out.point, 1);
  return out;
}

// How much of a pixel lines a pixel wide at whole numbers cover. They fade out
// where they'd be too close together to tell apart.
fn gridLines(at: vec2f) -> f32 {
  let perPixel = max(fwidth(at), vec2f(1e-6));
  let away = abs(fract(at - 0.5) - 0.5) / perPixel;
  let coverage = clamp(camera.ratio * 0.5 + 0.5 - away, vec2f(0), vec2f(1));
  let apart = 1 - smoothstep(vec2f(0.08), vec2f(0.35), perPixel);
  let lines = coverage * apart;
  return max(lines.x, lines.y);
}

@fragment
fn groundFragment(in: GroundOut) -> @location(0) vec4f {
  let at = (in.point.xy + camera.grid.xy) / camera.step;
  let lines = max(gridLines(at) * 0.24, gridLines(at * camera.minors) * 0.1);
  let alpha = lines * shown(in.point) * camera.endless;
  return inTint(camera.endlessGrid, alpha, in.position);
}

// Lines: each segment is a rectangle on screen, mitered to its neighbors.

struct LineOut {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
  @location(1) @interpolate(flat) color: vec4f,
  // Device pixels from the middle of the line, and half its width.
  @location(2) @interpolate(linear) across: f32,
  @location(3) @interpolate(flat) halfWidth: f32,
  @location(4) along: f32,
  @location(5) @interpolate(flat) dash: vec2f,
}

fn directionOf(v: vec2f, otherwise: vec2f) -> vec2f {
  let size = length(v);
  if (size < 1e-4) { return otherwise; }
  return v / size;
}

@vertex
fn lineVertex(
  @builtin(vertex_index) corner: u32,
  @location(0) before: vec3f,
  @location(1) start: vec3f,
  @location(2) end: vec3f,
  @location(3) after: vec3f,
  @location(4) color: vec4f,
  @location(5) style: vec4f,
  @location(6) twinkle: f32,
) -> LineOut {
  var out: LineOut;
  let atEnd = (corner & 1u) == 1u;
  let side = select(-1.0, 1.0, corner >= 2u);
  var clipStart = camera.matrix * vec4f(place(start), 1);
  var clipEnd = camera.matrix * vec4f(place(end), 1);
  let nearest = 0.02;
  if (max(clipStart.w, clipEnd.w) <= nearest) {
    out.position = vec4f(0, 0, 2, 1);
    return out;
  }
  // The part of a line behind the camera is cut off.
  var ends = vec2f(0, 1);
  let cut = (nearest - clipStart.w) / (clipEnd.w - clipStart.w);
  if (clipStart.w < nearest) { ends.x = cut; }
  if (clipEnd.w < nearest) { ends.y = cut; }
  let whole = array(clipStart, clipEnd);
  clipStart = mix(whole[0], whole[1], ends.x);
  clipEnd = mix(whole[0], whole[1], ends.y);
  let direction = directionOf(onScreen(clipEnd) - onScreen(clipStart), vec2f(1, 0));
  let here = select(clipStart, clipEnd, atEnd);
  let beyond = camera.matrix * vec4f(place(select(before, after, atEnd)), 1);
  var neighbor = direction;
  if (beyond.w > 0.02) {
    let away = onScreen(beyond) - onScreen(here);
    neighbor = directionOf(select(-away, away, atEnd), direction);
  }
  let normal = vec2f(-direction.y, direction.x);
  let both = directionOf(normal + vec2f(-neighbor.y, neighbor.x), normal);
  let miter = both / max(dot(both, normal), 0.5);

  let halfWidth = style.x * camera.ratio * 0.5;
  let reach = side * (halfWidth + 1);
  let moved = miter * reach * 2 / camera.size * here.w;
  out.position = here + vec4f(moved, -4 * camera.depthPerPixel, 0);
  out.point = mix(place(start), place(end), select(ends.x, ends.y, atEnd));
  out.color = color * vec4f(1, 1, 1, glow(twinkle));
  out.across = reach;
  out.halfWidth = halfWidth;
  out.along = style.y + select(0.0, distance(onScreen(clipStart), onScreen(clipEnd)) / camera.ratio, atEnd);
  out.dash = style.zw;
  return out;
}

@fragment
fn lineFragment(in: LineOut) -> @location(0) vec4f {
  if (outside(in.point)) { discard; }
  if (in.dash.y > 0 && in.along % in.dash.y > in.dash.x) { discard; }
  // A line thinner than a pixel is a fainter one a pixel wide.
  let coverage = clamp(in.halfWidth + 0.5 - abs(in.across), 0, 1);
  return painted(in.color, min(coverage, in.halfWidth * 2) * shown(in.point), in.position);
}

// Discs, which always face the camera.

struct DiscOut {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(linear) away: vec2f,
  @location(1) @interpolate(flat) radius: f32,
  @location(2) @interpolate(flat) fill: vec4f,
  @location(3) @interpolate(flat) stroke: vec4f,
  @location(4) @interpolate(flat) strokeWidth: f32,
  @location(5) @interpolate(flat) center: vec3f,
}

@vertex
fn discVertex(
  @builtin(vertex_index) corner: u32,
  @location(0) center: vec3f,
  @location(1) radius: f32,
  @location(2) fill: vec4f,
  @location(3) stroke: vec4f,
  @location(4) strokeWidth: f32,
) -> DiscOut {
  var out: DiscOut;
  let clip = camera.matrix * vec4f(place(center), 1);
  if (clip.w < 0.02) {
    out.position = vec4f(0, 0, 2, 1);
    return out;
  }
  // Among the graph, a disc is larger the nearer it is.
  let size = mix(1, clamp(1 / clip.w, 0.4, 5), camera.immersion) * camera.ratio;
  let sides = vec2f(f32(corner & 1u), f32(corner >> 1u)) * 2 - 1;
  out.away = sides * ((radius + strokeWidth / 2) * size + 1);
  // Brought forward, so a disc on a surface isn't half inside it.
  out.position = clip + vec4f(
    out.away * 2 / camera.size * clip.w,
    -(radius * size / camera.ratio + 4) * camera.depthPerPixel,
    0,
  );
  out.radius = radius * size;
  out.fill = fill;
  out.stroke = stroke;
  out.strokeWidth = strokeWidth * size;
  out.center = place(center);
  return out;
}

@fragment
fn discFragment(in: DiscOut) -> @location(0) vec4f {
  if (outside(in.center)) { discard; }
  let away = length(in.away);
  let inside = clamp(in.radius - in.strokeWidth / 2 + 0.5 - away, 0, 1);
  let coverage = clamp(in.radius + in.strokeWidth / 2 + 0.5 - away, 0, 1);
  return painted(mix(in.stroke, in.fill, inside), coverage * shown(in.center), in.position);
}

// Triangles in the xy-plane, for shaded regions.

struct TriangleOut {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
  @location(1) @interpolate(flat) color: vec4f,
}

@vertex
fn triangleVertex(
  @builtin(vertex_index) corner: u32,
  @location(0) a: vec2f,
  @location(1) b: vec2f,
  @location(2) c: vec2f,
  @location(3) color: vec4f,
) -> TriangleOut {
  var out: TriangleOut;
  // Of the strip's four corners, the last two are one.
  let point = select(select(c, b, corner == 1u), a, corner == 0u);
  out.point = place(vec3f(point, 0));
  out.position = camera.matrix * vec4f(out.point, 1);
  out.color = color;
  return out;
}

@fragment
fn triangleFragment(in: TriangleOut) -> @location(0) vec4f {
  if (outside(in.point)) { discard; }
  return painted(in.color, shown(in.point), in.position);
}

// Triangles in the xy-plane covered by waves: lines so close together that they
// leave only slivers between them. Each wave is a line's way out and back, so
// there are two gaps in it. The wider of them shows where it's wider than
// the lines are.

struct WaveOut {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
  @location(1) @interpolate(flat) color: vec4f,
  // How many waves it is to here, and how much of each is in one of its gaps.
  @location(2) phase: f32,
  @location(3) share: f32,
  // How much of a wave its line is wide.
  @location(4) @interpolate(flat) cover: f32,
}

@vertex
fn waveVertex(
  @builtin(vertex_index) corner: u32,
  @location(0) a: vec2f,
  @location(1) b: vec2f,
  @location(2) c: vec2f,
  @location(3) phases: vec3f,
  @location(4) shares: vec3f,
  @location(5) color: vec4f,
  @location(6) cover: f32,
) -> WaveOut {
  var out: WaveOut;
  let i = min(corner, 2u);
  out.point = place(vec3f(array(a, b, c)[i], 0));
  out.position = camera.matrix * vec4f(out.point, 1);
  out.color = color;
  out.phase = phases[i];
  out.share = shares[i];
  out.cover = cover;
  return out;
}

@fragment
fn waveFragment(in: WaveOut) -> @location(0) vec4f {
  let perPixel = max(length(vec2f(dpdx(in.phase), dpdy(in.phase))), 1e-6);
  if (outside(in.point)) { discard; }
  let isFirst = in.share > 0.5;
  let wide = select(1 - in.share, in.share, isFirst) - in.cover;
  // From the middle of the gap.
  let away = abs(fract(in.phase + select(0.0, 0.5, isFirst)) - 0.5);
  // How much of the pixel is in it.
  let gap = clamp((wide / 2 - away) / perPixel + 0.5, 0, 1) * step(0, wide)
    * min(wide / perPixel, 1);
  return painted(in.color, (1 - gap) * shown(in.point), in.position);
}

// Surfaces.

struct SurfaceOut {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) @interpolate(flat) color: vec3f,
  @location(3) @interpolate(flat) chart: f32,
  @location(4) @interpolate(flat) levels: f32,
}

// How far a surface is from being edge-on: 0 where all its normals are across
// the line of sight, up to 1. `vanishing` is as in shapes.ts.
fn turnedFrom(vanishing: vec4f, normal: vec3f, sight: vec3f) -> f32 {
  if (vanishing.w == 0) { return 1; }
  return select(length(cross(vanishing.xyz, sight)), abs(dot(normal, sight)), vanishing.w < 1.5);
}

// Where a surface's vertex is on screen. A surface has no thickness, so seen
// edge-on it would vanish. So where it nearly is, it's bent by a pixel either
// way, in waves that run along the line of sight. A plane can be turned until
// it covers no pixels, but waves can't: whichever way they're turned, their
// crests are over their troughs, so they cover a line two pixels wide. From
// anywhere else the waves are flat. Its depth isn't changed.
//
// It only vanishes from where all its normals are across the line of sight. A
// sphere never does, and waves would dent its outline.
fn bent(point: vec3f, normal: vec3f, vanishing: vec4f) -> vec4f {
  var clip = camera.matrix * vec4f(point, 1);
  let toEye = camera.eye - point;
  let away = length(toEye);
  let facing = turnedFrom(vanishing, normal, toEye / away);
  if (facing > 0.08 || clip.w <= 0.02) { return clip; }
  // Which way on screen it faces.
  let turned = camera.matrix * vec4f(normal, 0);
  let way = directionOf((turned.xy - clip.xy / clip.w * turned.w) * camera.size, vec2f(0));
  // Four waves across the ball. In fog they're longer further off, as the
  // triangles are larger.
  let waves = select(2 * away / min(camera.radius, layer.reach), 3 * log2(away), camera.immersion > 0.5);
  let by = cos(6.2831853 * waves) * camera.ratio * (1 - smoothstep(0.02, 0.08, facing));
  clip += vec4f(way * by * 2 / camera.size * clip.w, 0, 0);
  return clip;
}

@vertex
fn surfaceVertex(
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(3) color: vec3f,
  @location(4) chart: f32,
  @location(5) levels: f32,
  @location(6) vanishing: vec4f,
) -> SurfaceOut {
  var out: SurfaceOut;
  out.point = place(point);
  out.position = bent(out.point, normal, vanishing);
  out.normal = normal;
  out.color = color;
  out.chart = chart;
  out.levels = levels;
  return out;
}

// Evenly spread thresholds, to round a surface's opacity by.
fn threshold(pixel: vec2f) -> f32 {
  return fract(52.9829189 * fract(dot(pixel, vec2f(0.06711056, 0.00583715))));
}

// Thresholds in a regular pattern that repeats every 8 pixels (a Bayer matrix),
// each of 64 from 0 to 1 once.
fn ordered(pixel: vec2f) -> f32 {
  let x = u32(pixel.x);
  let y = u32(pixel.y);
  let either = x ^ y;
  var rank = 0u;
  for (var bit = 0u; bit < 3; bit++) {
    rank = (rank << 2) | (((either >> bit) & 1) << 1) | ((y >> bit) & 1);
  }
  return (f32(rank) + 0.5) / 64;
}

// A surface fades by covering only some of each pixel's four samples. Unlike
// blending, that's right whatever order surfaces are drawn in.
fn samplesFor(opacity: f32, in: SurfaceOut) -> u32 {
  let count = u32(clamp(opacity, 0, 1) * 4 + threshold(in.position.xy) * 0.999);
  // Which samples are covered turns with the pixel and the color, so a surface
  // behind one of another color shows through its gaps.
  let turn = u32(in.position.x) + 2 * u32(in.position.y)
    + u32(dot(in.color, vec3f(5, 11, 23)));
  let first = (1u << count) - 1;
  let by = turn % 4;
  return ((first << by) | (first >> (4 - by))) & 15;
}

// How brightly lit a surface is on the side that faces the camera.
fn lightOn(normal: vec3f, toEye: vec3f) -> f32 {
  let facing = select(-normal, normal, dot(normal, toEye) >= 0);
  // The light comes from beside the camera, or once it's in among the graph,
  // from one place in the sky.
  let light = normalize(camera.toCamera + vec3f(0.25, -0.15, 0.9));
  let sun = dot(facing, normalize(vec3f(-0.5, -0.65, 0.8))) * 0.5 + 0.5;
  return 0.62 + 0.42 * mix(max(dot(facing, light), 0), sun, camera.immersion);
}

// How much of a line there is where a surface crosses the grid, except along an
// axis it directly faces, where it would be all line.
fn gridOn(steps: vec3f, perPixel: vec3f, normal: vec3f, levels: f32) -> f32 {
  let near = 1 - min(abs(fract(steps - 0.5) - 0.5) / (perPixel * camera.ratio * 0.6), vec3f(1));
  let seen = 1 - smoothstep(vec3f(0.95), vec3f(0.995), abs(normal));
  let apart = 1 - smoothstep(vec3f(0.08), vec3f(0.35), perPixel);
  let lines = near * seen * apart * vec3f(1, 1, levels);
  return max(lines.x, max(lines.y, lines.z));
}

struct SurfacePixel {
  @location(0) color: vec4f,
  @builtin(sample_mask) samples: u32,
}

@fragment
fn surfaceFragment(in: SurfaceOut) -> SurfacePixel {
  let steps = (in.point + camera.grid) / camera.step;
  let perPixel = max(fwidth(steps), vec3f(1e-6));
  if (outside(in.point)) { discard; }
  let faded = shownInSpace(in.point);
  // They dissolve as the camera nears them, to go through without a jolt: each
  // pixel is all there or all gone, never partly.
  let away = distance(in.point, camera.eye);
  let whole = smoothstep(camera.gone, camera.whole, away);
  if (whole <= ordered(in.position.xy / camera.ratio)) { discard; }
  let samples = samplesFor(layer.opacity * faded, in);
  if (samples == 0) { discard; }
  let normal = normalize(in.normal);
  // The largest part of a unit normal is at least 0.577, so one of the three
  // charts always shows.
  if (in.chart >= 0 && abs(normal[u32(in.chart)]) < 0.5) { discard; }

  let toEye = camera.eye - in.point;
  let base = mix(in.color, vec3f(1), 0.25) * lightOn(normal, toEye);

  let line = gridOn(steps, perPixel, normal, in.levels);
  let lined = min(mix(base, base * 0.6, line * 0.6), vec3f(1));
  // Two surfaces that face the same way are lit the same, so one in front of
  // the other would run into it. So a surface is nearer the paper's color the
  // farther off it is, and almost that color as it fades out, which outlines it against
  // whatever is behind. In fog, the fog does this.
  let nearness = dot(in.point, camera.toCamera) / min(camera.radius, layer.reach);
  let pale = max(0.3 * (1 - smoothstep(-0.9, 0.7, nearness)), 0.85 * (1 - faded));
  let color = mix(lined, camera.paper, pale * (1 - camera.immersion));
  let behind = sky(-toEye.z / length(toEye));
  return SurfacePixel(vec4f(mix(color, behind, fogAt(in.point)), 1), samples);
}

// Solids. Each triangle around one is a place where lines of sight go into it or
// come out. Each adds how much of anything there would be from the camera to
// there, or takes it away, so all of them together leave what's inside.

struct SolidOut {
  @builtin(position) position: vec4f,
  // Kept inside the triangle, since past the edge of one seen nearly edge-on
  // it would be far off.
  @location(0) @interpolate(perspective, centroid) point: vec3f,
  @location(1) @interpolate(perspective, centroid) normal: vec3f,
  @location(2) @interpolate(flat) color: vec3f,
  // 0 for where the solid is cut off, 1 for a side that isn't part of it, and 2
  // for one that is.
  @location(3) @interpolate(flat) part: f32,
  @location(4) steps: vec3f,
  // How much of the solid there is: less than 1 for one that's only dense.
  @location(5) @interpolate(flat) share: f32,
}

fn solidCorner(point: vec3f, normal: vec3f, color: vec3f, part: f32) -> SolidOut {
  var out: SolidOut;
  out.point = place(point);
  out.position = camera.matrix * vec4f(out.point, 1);
  out.normal = normal;
  out.color = color;
  out.part = part;
  out.steps = (out.point + camera.grid) / camera.step;
  out.share = 1;
  return out;
}

@vertex
fn solidVertex(
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(3) color: vec3f,
  @location(4) part: f32,
  @location(5) share: f32,
) -> SolidOut {
  var out = solidCorner(point, normal, color, part);
  out.share = share;
  // Nothing is too near or too far to count: a triangle left out would leave
  // the solid open.
  out.position.z = out.position.w * 0.5;
  return out;
}

// A line of sight, with places on it measured from where it's nearest the middle
// of the view.
struct Sight {
  direction: vec3f,
  // Where the camera is on it.
  eye: f32,
  // How far it is from the middle, squared, as a part of the ball's radius.
  aside: f32,
  // The radius of the ball solids are drawn in.
  radius: f32,
  // What it is in clip space at the camera, and how that changes along it.
  clipAtEye: vec4f,
  clipAlong: vec4f,
}

// The line of sight to a place.
fn sightTo(point: vec3f) -> Sight {
  var sight: Sight;
  sight.direction = normalize(point - camera.eye);
  sight.eye = dot(camera.eye, sight.direction);
  sight.radius = min(camera.radius, layer.reach);
  sight.clipAtEye = camera.matrix * vec4f(camera.eye, 1);
  sight.clipAlong = camera.matrix * vec4f(sight.direction, 0);
  let aside = point - dot(point, sight.direction) * sight.direction;
  sight.aside = dot(aside, aside) / (sight.radius * sight.radius);
  return sight;
}

// How far along a line of sight something of a depth is.
fn alongAt(sight: Sight, depth: f32) -> f32 {
  if (depth >= 1) { return 1e30; }
  return sight.eye + (sight.clipAtEye.z - depth * sight.clipAtEye.w)
    / (depth * sight.clipAlong.w - sight.clipAlong.z);
}

// How much of a solid that was everywhere there would be up to a place on a line
// of sight, from some place on it that's the same for all. It thins out toward
// the edge of the ball, by the fourth power of the distance, and in fog.
fn upTo(sight: Sight, along: f32) -> f32 {
  let half = sqrt(max(1 - sight.aside, 0));
  let s = clamp(along / sight.radius, -half, half);
  let b = sight.aside;
  let inBall = s - s * (b * b + s * s * (2 * b / 3 + s * s / 5));

  let fog = camera.fogEnd - camera.fogStart;
  let away = max(along - sight.eye, 0);
  let u = clamp((away - camera.fogStart) / fog, 0, 1);
  let clear = min(away, camera.fogStart) + fog * (u - u * u * u * (1 - u / 2));
  let inFog = clear / (0.45 * length(camera.eye));
  return mix(inBall, inFog, camera.immersion);
}

// How much there would be from the camera to a place.
fn fromEye(sight: Sight, along: f32) -> f32 {
  return upTo(sight, max(along, sight.eye)) - upTo(sight, sight.eye);
}

// How many dashes there are along lines across a side that isn't part of its
// solid, up to a place.
fn dashesAt(steps: vec3f) -> f32 {
  return dot(steps, vec3f(4, 4.6, 5.3));
}

// A solid's own side: its color, and how much of it there is, as for the solid.
// It's light, so the solid's shape shows, but darker along the grid's lines,
// which are dashed where the side isn't part of the solid.
fn sideAt(in: SolidOut) -> vec4f {
  let perPixel = max(fwidth(in.steps), vec3f(1e-6));
  if (in.part < 0.5) { return vec4f(0); }
  let toEye = camera.eye - in.point;
  let normal = normalize(in.normal);
  let near = 1 - min(abs(fract(in.steps - 0.5) - 0.5) / (perPixel * camera.ratio * 0.6), vec3f(1));
  let seen = 1 - smoothstep(vec3f(0.95), vec3f(0.995), abs(normal));
  let apart = 1 - smoothstep(vec3f(0.08), vec3f(0.35), perPixel);
  let lines = near * seen * apart;
  let dashed = in.part < 1.5 && fract(dashesAt(in.steps)) > 0.5;
  let line = select(max(lines.x, max(lines.y, lines.z)), 0, dashed);
  // Gone by the time the camera goes through it, as a surface is.
  let whole = smoothstep(camera.gone, camera.whole, length(toEye));
  let lit = mix(in.color, vec3f(1), 0.1) * lightOn(normal, toEye);
  let there = shownInSpace(in.point) * (1 - fogAt(in.point)) * whole;
  return vec4f(mix(lit, lit * 0.5, line), (0.3 + 0.5 * line) * there);
}

struct SolidPixel {
  @location(0) all: vec4f,
  @location(1) inFront: vec4f,
}

@fragment
fn solidFragment(in: SolidOut, @builtin(front_facing) front: bool) -> SolidPixel {
  let sight = sightTo(in.point);
  let along = dot(in.point, sight.direction);

  let side = sideAt(in);
  let way = vec4f(in.color, 1) * select(1.4, -1.4, front) * in.share;
  let at = vec2i(in.position.xy);
  var all = vec4f(0);
  for (var i = 0; i < 4; i++) {
    let surface = alongAt(sight, textureLoad(surfaceDepths, at, i));
    all += way * fromEye(sight, min(along, surface));
  }
  let shape = alongAt(sight, textureLoad(shapeDepths, at, 0));
  let inFront = way * fromEye(sight, min(along, shape))
    + vec4f(side.rgb, 1) * side.a * select(0.0, 1.0, along < shape);
  return SolidPixel(all / 4 * layer.opacity, inFront * layer.opacity);
}

@group(2) @binding(0) var surfaceDepths: texture_depth_multisampled_2d;
@group(2) @binding(1) var shapeDepths: texture_depth_2d;

// A solid's sides, drawn over what they're in front of. From inside, all there is
// of a solid could hide them otherwise.

@vertex
fn sideVertex(
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(3) color: vec3f,
  @location(4) part: f32,
) -> SolidOut {
  var out = solidCorner(point, normal, color, part);
  // A surface right on a side hides it, rather than each showing in places.
  out.position.z += 3 * camera.depthPerPixel;
  return out;
}

@fragment
fn sideFragment(in: SolidOut) -> @location(0) vec4f {
  let side = sideAt(in);
  let alpha = (1 - exp(-side.a)) * layer.opacity;
  return vec4f(side.rgb * alpha, alpha);
}

// Veils: surfaces that everything shows through, for what's only dense with
// points. One is either a whole sheet of a solid, or a branch of a surface.
//
// A branch has points only where its exponent is a fraction with an odd
// denominator and a numerator of the right parity, so on whole curves, which
// are found here at each pixel by the exponent there. There's always another
// between any two, so they're drawn as close together as can be told apart,
// however near the camera is.

struct VeilOut {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) @interpolate(flat) color: vec4f,
  @location(3) exponent: f32,
  // 0 or 1 for the parity of the numerators, or -1 for a sheet.
  @location(4) @interpolate(flat) parity: f32,
  @location(5) @interpolate(flat) levels: f32,
  // The axis it gives the value along, and all that others do, as bits, with 8
  // for one that's dashed.
  @location(6) @interpolate(flat) charts: vec2u,
  @location(7) @interpolate(flat) vanishing: vec4f,
}

@vertex
fn veilVertex(
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) exponent: f32,
  @location(3) color: vec3f,
  @location(4) opacity: f32,
  @location(5) twinkle: f32,
  @location(6) vanishing: vec4f,
  @location(7) kind: vec4f,
) -> VeilOut {
  var out: VeilOut;
  out.point = place(point);
  out.position = bent(out.point, normal, vanishing);
  out.normal = normal;
  out.color = vec4f(color, opacity * glow(twinkle));
  out.exponent = exponent;
  out.parity = kind.x;
  out.levels = kind.y;
  out.charts = vec2u(kind.zw);
  out.vanishing = vanishing;
  return out;
}

// Three numbers from 0 to 1 that look random, the same for the same place.
fn scattered(at: vec3i) -> vec3f {
  var v = bitcast<vec3u>(at) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> vec3u(16);
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3f(v >> vec3u(8)) / 16777216;
}

// How much of a pixel the curves on a branch cover, where the exponent changes
// by `slope` from each pixel to the next.
//
// The number line is cut into cells a power of 3 wide, and each has one curve at
// a time, at a fraction over a higher power of 3. When it has faded, the cell
// gives another. The cells are the smallest whose curves can be told apart, and
// two sizes above those, so that a curve isn't lost as the camera nears it.
//
// If it's `open`, each curve has `dashes` along it, not in line with the others'.
fn curvesOver(exponent: f32, parity: i32, slope: f32, open: bool, dashes: f32) -> f32 {
  let closest = mix(1.7, 3, camera.immersion) * camera.ratio;
  // Finer than this, the exponent isn't precise enough.
  let finest = max(slope * closest, abs(exponent) * 4e-6);
  if (!(finest > 0 && finest < 1e6)) { return 0; }
  let power = ceil(log(finest) / log(3.0));
  var covered = 0.0;
  for (var size = 0; size < 3; size++) {
    let width = pow(3, power + f32(size));
    let strength = smoothstep(1, 2, width / finest);
    let within = exponent / width;
    let cell = i32(floor(within));
    // The curve may be the next cell's, if this is by the edge between them.
    let beside = cell + select(-1, 1, fract(within) > 0.5);
    for (var i = 0; i < 2; i++) {
      let k = select(cell, beside, i == 1);
      let level = 2 * (i32(power) + size) + parity;
      let own = scattered(vec3i(k, level, 0));
      let time = camera.seconds * (0.1 + 0.14 * own.x) + own.y * 64;
      var part = i32(scattered(vec3i(k, level, 1 + i32(time))).x * 243);
      // The numerator is 243k + part.
      if (((k + part) & 1) != parity) { part += select(-1, 1, part < 242); }
      let away = abs(within - f32(k) - f32(part) / 243) * width / slope;
      let coverage = clamp(0.55 * camera.ratio + 0.5 - away, 0, 1);
      let lit = sin(3.14159265 * min(fract(time) / 0.75, 1));
      let there = !open || fract(dashes + own.z) < 0.7;
      if (there) { covered = max(covered, coverage * lit * strength); }
    }
  }
  return covered;
}

// One color over another, each already multiplied by its opacity.
fn over(top: vec4f, bottom: vec4f) -> vec4f {
  return top + bottom * (1 - top.a);
}

// How far away the nearest branch is at each pixel.
@group(2) @binding(4) var veilDepths: texture_depth_2d;

@fragment
fn nearestVeilFragment(in: VeilOut) {
  let whole = smoothstep(camera.gone, camera.whole, distance(camera.eye, in.point));
  let there = shownInSpace(in.point) * whole;
  if (in.parity < 0 || outside(in.point) || there < 0.3) { discard; }
}

// How much a branch shows for what's in front of it: less behind another part,
// so that the lines of the two can be told apart.
fn unhidden(in: VeilOut) -> f32 {
  let sight = sightTo(in.point);
  let nearest = alongAt(sight, textureLoad(veilDepths, vec2i(in.position.xy), 0));
  let behind = dot(in.point, sight.direction) - nearest;
  let size = mix(sight.radius, distance(in.point, camera.eye), camera.immersion);
  return mix(1, 0.4, smoothstep(0.02, 0.15, behind / size));
}

@fragment
fn veilFragment(in: VeilOut) -> @location(0) vec4f {
  let steps = (in.point + camera.grid) / camera.step;
  let perPixel = max(fwidth(steps), vec3f(1e-6));
  let slope = length(vec2f(dpdx(in.exponent), dpdy(in.exponent)));
  if (outside(in.point)) { discard; }
  let toEye = camera.eye - in.point;
  let away = length(toEye);
  let whole = smoothstep(camera.gone, camera.whole, away);
  let there = layer.opacity * shownInSpace(in.point) * (1 - fogAt(in.point)) * whole;
  let normal = normalize(in.normal);
  let base = in.color.rgb * lightOn(normal, toEye);
  if (in.parity < 0) {
    // Turned a little, it has as much color as edge-on, spread over more pixels.
    let turned = turnedFrom(in.vanishing, normal, toEye / away);
    let edgeOn = 0.04 / max(turned, 0.04) * (1 - smoothstep(0.1, 0.3, turned));
    return vec4f(base, 1) * in.color.a * edgeOn * there;
  }

  // Where another axis's surface is drawn too, one fades into the other, as
  // their triangles don't quite meet.
  var share = 1.0;
  let own = max(abs(normal[in.charts.x]), 1e-4);
  for (var axis = 0u; axis < 3; axis++) {
    if (axis == in.charts.x || ((in.charts.y >> axis) & 1) == 0) { continue; }
    share *= smoothstep(-0.4, 0.4, log(own / max(abs(normal[axis]), 1e-4)));
  }
  if (share == 0) { discard; }

  // It's like a thin film: the more it's turned away, the more of it there is
  // to see through, which shows how it curves.
  let facing = max(abs(dot(normal, toEye)) / away, mix(0.12, 0.5, camera.immersion));
  // Among the graph there's more behind it, for it to be fainter over.
  let film = 1 - pow(1 - in.color.a * (1 - 0.5 * camera.immersion), 1 / facing);
  var color = vec4f(base, 1) * film;
  let open = (in.charts.y & 8) != 0;
  let dashes = dashesAt(steps);
  let dashed = open && fract(dashes) > 0.5;
  let line = select(gridOn(steps, perPixel, normal, in.levels), 0, dashed);
  color = over(vec4f(base * 0.5, 1) * line * 0.5, color);
  let curves = curvesOver(in.exponent, i32(in.parity), slope, open, dashes);
  // What's further off is fainter, so that the near side stands out.
  let nearness = dot(in.point, camera.toCamera) / min(camera.radius, layer.reach);
  let near = max(mix(0.5, 1, smoothstep(-0.9, 0.7, nearness)), camera.immersion);
  color = over(vec4f(base, 1) * curves * 0.85, color);
  return color * near * there * share * unhidden(in);
}

// Tints the whole picture.

@vertex
fn tintVertex(@builtin(vertex_index) corner: u32) -> @builtin(position) vec4f {
  return vec4f(f32(corner & 1u) * 4 - 1, f32(corner >> 1u) * 4 - 1, 0, 1);
}

@fragment
fn tintFragment(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let tint = tintOf(textureLoad(tintAll, vec2i(position.xy), 0));
  return vec4f(tint.rgb * tint.a, tint.a);
}

// How much of what's around each of some places no surface is in front of,
// from 0 to 1, by the depths of the surfaces last drawn.

@group(1) @binding(1) var depths: texture_depth_multisampled_2d;
// Places from the middle of the view, each with 1 after it.
@group(1) @binding(2) var<storage, read> places: array<vec4f>;
@group(1) @binding(3) var<storage, read_write> visible: array<f32>;

@compute @workgroup_size(16)
fn findVisible(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&places)) { return; }
  let clip = camera.matrix * places[id.x];
  // Brought forward a little, so a place on a surface isn't hidden by it.
  let depth = (clip.z - 8 * camera.depthPerPixel) / clip.w;
  let middle = (clip.xy / clip.w * vec2f(0.5, -0.5) + 0.5) * camera.size;
  var clear = 0.0;
  for (var i = 0; i < 9; i++) {
    let away = vec2f(f32(i % 3 - 1), f32(i / 3 - 1)) * 3 * camera.ratio;
    let pixel = vec2i(floor(middle + away));
    if (any(pixel < vec2i(0)) || any(pixel >= vec2i(camera.size))) {
      clear += 4;
      continue;
    }
    for (var s = 0; s < 4; s++) {
      if (depth <= textureLoad(depths, pixel, s)) { clear += 1; }
    }
  }
  visible[id.x] = clear / 36;
}
