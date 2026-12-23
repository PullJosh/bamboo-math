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
  return inBall * (1 - fogAt(point));
}

// The color behind everything in a direction that points up this much, which
// is also the fog's, so that what's in fog vanishes into what's behind it.
fn sky(upward: f32) -> vec3f {
  let horizon = vec3f(0.95);
  let above = vec3f(0.8);
  let color = mix(horizon, above, smoothstep(0, 0.9, upward));
  return mix(vec3f(1), color, camera.immersion);
}

fn onScreen(clip: vec4f) -> vec2f {
  return clip.xy / clip.w * camera.size * 0.5;
}

// Alpha is multiplied in, as the blending expects.
fn painted(color: vec4f, coverage: f32) -> vec4f {
  let alpha = color.a * coverage * layer.opacity;
  return vec4f(color.rgb * alpha, alpha);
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
  out.point = vec3f(camera.eye.xy + sides * camera.fogEnd, camera.ground);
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
  let alpha = lines * shown(in.point) * camera.immersion;
  return vec4f(vec3f(0.2, 0.25, 0.32) * alpha, alpha);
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
  out.color = color;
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
  return painted(in.color, min(coverage, in.halfWidth * 2) * shown(in.point));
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
  return painted(mix(in.stroke, in.fill, inside), coverage * shown(in.center));
}

// Rectangles in the xy-plane, for shaded regions.

struct RectangleOut {
  @builtin(position) position: vec4f,
  @location(0) point: vec3f,
  @location(1) @interpolate(flat) color: vec4f,
}

@vertex
fn rectangleVertex(
  @builtin(vertex_index) corner: u32,
  @location(0) sides: vec4f,
  @location(1) color: vec4f,
) -> RectangleOut {
  var out: RectangleOut;
  let point = vec2f(
    select(sides.x, sides.z, (corner & 1u) == 1u),
    select(sides.y, sides.w, corner >= 2u),
  );
  out.point = place(vec3f(point, 0));
  out.position = camera.matrix * vec4f(out.point, 1);
  out.color = color;
  return out;
}

@fragment
fn rectangleFragment(in: RectangleOut) -> @location(0) vec4f {
  if (outside(in.point)) { discard; }
  return painted(in.color, shown(in.point));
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

@vertex
fn surfaceVertex(
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) chart: f32,
  @location(4) levels: f32,
) -> SurfaceOut {
  var out: SurfaceOut;
  out.point = place(point);
  out.position = camera.matrix * vec4f(out.point, 1);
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

struct SurfacePixel {
  @location(0) color: vec4f,
  @builtin(sample_mask) samples: u32,
}

@fragment
fn surfaceFragment(in: SurfaceOut) -> SurfacePixel {
  let steps = (in.point + camera.grid) / camera.step;
  let perPixel = max(fwidth(steps), vec3f(1e-6));
  if (outside(in.point)) { discard; }
  // Surfaces fade out in the 3D ball even while the camera is on its way
  // there, if they were only worked out over it: by their full heights,
  // though they're still rising, and though lines reach further.
  let full = vec3f(in.point.xy, in.point.z / max(layer.rise, 0.001));
  let inBall = length(full) / min(camera.radius, layer.reach);
  let faded = 1 - smoothstep(camera.fadeStart / camera.radius, 1, inBall);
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
  let facing = select(-normal, normal, dot(normal, toEye) >= 0);
  // The light comes from beside the camera, or once it's in among the graph,
  // from one place in the sky.
  let light = normalize(camera.toCamera + vec3f(0.25, -0.15, 0.9));
  let sun = dot(facing, normalize(vec3f(-0.5, -0.65, 0.8))) * 0.5 + 0.5;
  let lit = 0.62 + 0.42 * mix(max(dot(facing, light), 0), sun, camera.immersion);
  let base = mix(in.color, vec3f(1), 0.25) * lit;

  // Lines where the surface crosses the grid, except along an axis it
  // directly faces, where it would be all line.
  let near = 1 - min(abs(fract(steps - 0.5) - 0.5) / (perPixel * camera.ratio * 0.6), vec3f(1));
  let seen = 1 - smoothstep(vec3f(0.95), vec3f(0.995), abs(normal));
  let apart = 1 - smoothstep(vec3f(0.08), vec3f(0.35), perPixel);
  let lines = near * seen * apart * vec3f(1, 1, in.levels);
  let line = max(lines.x, max(lines.y, lines.z));
  let color = min(mix(base, base * 0.6, line * 0.6), vec3f(1));
  let behind = sky(-toEye.z / length(toEye));
  return SurfacePixel(vec4f(mix(color, behind, fogAt(in.point)), 1), samples);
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
