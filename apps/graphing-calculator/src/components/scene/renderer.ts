// Draws the graph with WebGPU. It draws only when asked, and a layer's
// shapes stay on the GPU until they change, so turning the camera sends it
// nothing but the camera.
//
// Surfaces are opaque, and solids are filled: what's seen through one is tinted
// by how far the line of sight runs inside it. That's how far away each place
// it comes out is, less each place it goes in, so it's found by adding up the
// triangles around the solids, in any order. From inside, the way in is
// missing and the sum starts at the camera, so a solid is never hollow. It's
// added up twice for each pixel: as far as the surface there, to tint the
// whole picture, and as far as the nearest flat shape, to tint those as
// they're drawn on top.
import type { Camera, Vec3 } from "./camera";
import shaders from "./shaders.wgsl?raw";
import {
  colorOf,
  discFloats,
  lineFloats,
  triangleFloats,
  waveFloats,
  surfaceFloats,
  vanishing,
  vertexFloats,
  type Shapes,
  type SolidPart,
} from "./shapes";
import { light, type Theme } from "./theme";

// WebGPU's flags, which TypeScript's DOM types leave out.
const usages = {
  read: 0x1,
  copyFrom: 0x4,
  copyTo: 0x8,
  index: 0x10,
  vertex: 0x20,
  uniform: 0x40,
  storage: 0x80,
};
const vertexStage = 0x1;
const fragmentStage = 0x2;
const computeStage = 0x4;
const attachment = 0x10;
const textureBinding = 0x4;

const samples = 4;
const depthFormat = "depth24plus";
/** What tints are added up in, which has to hold sums under 0 on the way. */
const tintFormat = "rgba16float";
const partNumbers: Record<SolidPart, number> = { end: 0, open: 1, closed: 2 };
/** Uniforms are placed at multiples of this. */
const layerStride = 256;
const mostLayers = 16;
const cameraFloats = 68;
/** Marks a veil as open, among the bits for its axes. */
const openBit = 8;
/** The most places looked for at once. */
const mostPlaces = 512;

/** A buffer on the GPU, made again when it has to be larger. */
class Buffer {
  #buffer: GPUBuffer | undefined;

  constructor(
    readonly device: GPUDevice,
    readonly usage: number,
  ) {}

  get buffer(): GPUBuffer {
    return this.#buffer!;
  }

  write(data: Float32Array | Uint32Array, length = data.length) {
    const bytes = length * 4;
    if (bytes === 0) return;
    if (!this.#buffer || this.#buffer.size < bytes) {
      this.#buffer?.destroy();
      this.#buffer = this.device.createBuffer({
        size: Math.ceil((bytes * 1.5) / 4) * 4,
        usage: this.usage | usages.copyTo,
      });
    }
    this.device.queue.writeBuffer(
      this.#buffer,
      0,
      data.buffer as ArrayBuffer,
      data.byteOffset,
      bytes,
    );
  }

  destroy() {
    this.#buffer?.destroy();
    this.#buffer = undefined;
  }
}

/** Where triangles are in a layer's `vertices` and `indices`. */
interface Placed {
  readonly indices: number;
  readonly firstIndex: number;
  readonly firstVertex: number;
  /** Which of the layer's `surfaces` says how they look. */
  readonly look: number;
}

/** Shapes kept on the GPU. */
export class Layer {
  readonly lines: Buffer;
  readonly discs: Buffer;
  readonly triangles: Buffer;
  readonly waves: Buffer;
  readonly vertices: Buffer;
  readonly indices: Buffer;
  readonly surfaces: Buffer;
  counts = { lines: 0, discs: 0, triangles: 0, waves: 0 };
  meshes: Placed[] = [];
  /** The parts of every solid. */
  solids: Placed[] = [];
  veils: Placed[] = [];
  origin: Vec3 = [0, 0, 0];

  constructor(device: GPUDevice) {
    const vertices = () => new Buffer(device, usages.vertex);
    this.lines = vertices();
    this.discs = vertices();
    this.triangles = vertices();
    this.waves = vertices();
    this.vertices = vertices();
    this.indices = new Buffer(device, usages.index);
    this.surfaces = vertices();
  }

  /** Replaces what the layer holds. */
  set(shapes: Shapes) {
    this.origin = shapes.origin;
    this.lines.write(shapes.lines.data, shapes.lines.length);
    this.discs.write(shapes.discs.data, shapes.discs.length);
    this.triangles.write(shapes.triangles.data, shapes.triangles.length);
    this.waves.write(shapes.waves.data, shapes.waves.length);
    this.counts = {
      lines: shapes.lines.length / lineFloats,
      discs: shapes.discs.length / discFloats,
      triangles: shapes.triangles.length / triangleFloats,
      waves: shapes.waves.length / waveFloats,
    };
    const { meshes, solids, veils } = shapes;
    const parts = solids.flatMap((solid) => solid.parts);
    const total = (of: readonly { length: number }[]) =>
      of.reduce((sum, { length }) => sum + length, 0);
    const vertices = new Float32Array(
      total([...meshes, ...solids, ...veils].map((each) => each.vertices)),
    );
    const indices = new Uint32Array(
      total([...meshes, ...parts, ...veils].map((each) => each.indices)),
    );
    const surfaces = new Float32Array(
      (meshes.length + parts.length + veils.length) * surfaceFloats,
    );
    let [vertexAt, indexAt, looks] = [0, 0, 0];
    /** Adds vertices, giving the number of the first. */
    const addVertices = (added: Float32Array) => {
      vertices.set(added, vertexAt);
      vertexAt += added.length;
      return (vertexAt - added.length) / vertexFloats;
    };
    const place = (
      added: Uint32Array,
      firstVertex: number,
      look: readonly number[],
    ): Placed => {
      indices.set(added, indexAt);
      surfaces.set(look, looks * surfaceFloats);
      indexAt += added.length;
      return {
        indices: added.length,
        firstIndex: indexAt - added.length,
        firstVertex,
        look: looks++,
      };
    };
    this.meshes = meshes.map((mesh) => {
      const [r, g, b] = mesh.color;
      const look = [
        r,
        g,
        b,
        mesh.chart ?? -1,
        mesh.levels ? 1 : 0,
        ...vanishing(mesh.vertices),
      ];
      return place(mesh.indices, addVertices(mesh.vertices), look);
    });
    this.solids = solids.flatMap((solid) => {
      const [r, g, b] = solid.color;
      const first = addVertices(solid.vertices);
      return solid.parts.map(({ part, indices: added }) =>
        place(added, first, [r, g, b, partNumbers[part], solid.share ?? 1]),
      );
    });
    this.veils = veils.map((veil) => {
      const look = [
        ...veil.color,
        veil.twinkle ?? -1,
        ...vanishing(veil.vertices),
        veil.numerator ? ["even", "odd"].indexOf(veil.numerator) : -1,
        veil.levels ? 1 : 0,
        veil.charts?.own ?? 0,
        (veil.charts?.all ?? []).reduce(
          (bits, axis) => bits | (1 << axis),
          veil.open ? openBit : 0,
        ),
      ];
      return place(veil.indices, addVertices(veil.vertices), look);
    });
    this.vertices.write(vertices);
    this.indices.write(indices);
    this.surfaces.write(surfaces);
  }
}

/** A layer as it's drawn once. */
export interface Drawing {
  readonly layer: Layer;
  readonly opacity: number;
  /** What heights are multiplied by. 1 unless given. */
  readonly rise?: number;
  /** Whether to leave out what's beyond the camera's `half`. */
  readonly clipped?: boolean;
  /** Whether it's part of the plane, which fades toward 1D. */
  readonly plane?: boolean;
  /** How far from the middle its surfaces reach, if they end anywhere. */
  readonly reach?: number;
}

const premultiplied: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
};

/** Adds to what's there. */
const summed: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one" },
  alpha: { srcFactor: "one", dstFactor: "one" },
};

type FlatShape = "ground" | "line" | "disc" | "triangle" | "wave";

/** What solids need, made once there's one to draw. */
interface TintTargets {
  /** How far away the nearest flat shape is. */
  readonly nearest: GPUTexture;
  /** The sums up to the surface at each pixel, and to the nearest flat shape. */
  readonly sums: readonly [GPUTexture, GPUTexture];
  readonly resolved: readonly [GPUTexture, GPUTexture];
  /** The depths to add up to. */
  readonly depths: GPUBindGroup;
  readonly tints: GPUBindGroup;
}

/** Attributes of these many floats each, one after another. */
function attributes(sizes: readonly number[], firstLocation = 0) {
  let offset = 0;
  return sizes.map((size, i): GPUVertexAttribute => {
    const format = size === 1 ? "float32" : (`float32x${size}` as const);
    const attribute = {
      shaderLocation: firstLocation + i,
      offset,
      format: format as GPUVertexFormat,
    };
    offset += size * 4;
    return attribute;
  });
}

export class Renderer {
  readonly #device: GPUDevice;
  readonly #canvas: HTMLCanvasElement;
  readonly #context: GPUCanvasContext;
  readonly #pipelines: Record<
    | "sky"
    | "surface"
    | "veil"
    | "solid"
    | "tint"
    | "farSide"
    | "nearSide"
    | FlatShape,
    GPURenderPipeline
  >;
  /** Pipelines that note only how far away flat shapes are. */
  readonly #nearest: Record<FlatShape, GPURenderPipeline>;
  readonly #depthsLayout: GPUBindGroupLayout;
  readonly #tintsLayout: GPUBindGroupLayout;
  /** The tints when there are no solids: none. */
  readonly #untinted: GPUBindGroup;
  #tintTargets: TintTargets | undefined;
  readonly #veilLayout: GPUBindGroupLayout;
  readonly #nearestVeil: GPURenderPipeline;
  /** How far away the nearest veil is, made once there's one to draw. */
  #veilTarget: { depth: GPUTexture; group: GPUBindGroup } | undefined;
  readonly #camera: GPUBuffer;
  readonly #layers: GPUBuffer;
  readonly #cameraGroup: GPUBindGroup;
  readonly #layerGroup: GPUBindGroup;
  #targets: { color: GPUTexture; depth: GPUTexture } | undefined;
  readonly #visible: {
    layout: GPUBindGroupLayout;
    pipeline: GPUComputePipeline;
    places: GPUBuffer;
    found: GPUBuffer;
    read: GPUBuffer;
  };

  /**
   * A renderer for `canvas`, or nothing where there's no WebGPU. `onlost`
   * is called if the GPU stops working later.
   */
  static async create(
    canvas: HTMLCanvasElement,
    onlost: () => void,
  ): Promise<Renderer | undefined> {
    const adapter = await navigator.gpu?.requestAdapter();
    const device = await adapter?.requestDevice();
    const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
    if (!device || !context) return undefined;
    void device.lost.then(({ reason }) => {
      if (reason !== "destroyed") onlost();
    });
    return new Renderer(device, canvas, context);
  }

  private constructor(
    device: GPUDevice,
    canvas: HTMLCanvasElement,
    context: GPUCanvasContext,
  ) {
    this.#device = device;
    this.#canvas = canvas;
    this.#context = context;
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });

    const module = device.createShaderModule({ code: shaders });
    const stages = vertexStage | fragmentStage;
    const cameraLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: stages | computeStage, buffer: {} }],
    });
    const layerLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: stages,
          buffer: { hasDynamicOffset: true },
        },
      ],
    });
    const texture = (
      binding: number,
      sampleType: GPUTextureSampleType,
      multisampled = false,
    ) => ({
      binding,
      visibility: fragmentStage,
      texture: { sampleType, multisampled },
    });
    this.#depthsLayout = device.createBindGroupLayout({
      entries: [texture(0, "depth", true), texture(1, "depth")],
    });
    this.#tintsLayout = device.createBindGroupLayout({
      entries: [
        texture(2, "unfilterable-float"),
        texture(3, "unfilterable-float"),
      ],
    });
    this.#veilLayout = device.createBindGroupLayout({
      entries: [texture(4, "depth")],
    });
    const none = device
      .createTexture({
        size: [1, 1],
        format: tintFormat,
        usage: textureBinding,
      })
      .createView();
    this.#untinted = device.createBindGroup({
      layout: this.#tintsLayout,
      entries: [2, 3].map((binding) => ({ binding, resource: none })),
    });
    const layout = device.createPipelineLayout({
      bindGroupLayouts: [cameraLayout, layerLayout, this.#tintsLayout],
    });
    /** Flat shapes: one instance each, painted in order over what's there. */
    const flat = (
      name: string,
      sizes: readonly number[],
      depthCompare: GPUCompareFunction = "less-equal",
      nearest = false,
    ) =>
      device.createRenderPipeline({
        layout,
        vertex: {
          module,
          entryPoint: `${name}Vertex`,
          buffers:
            sizes.length === 0
              ? []
              : [
                  {
                    arrayStride: sizes.reduce((a, b) => a + b) * 4,
                    stepMode: "instance",
                    attributes: attributes(sizes),
                  },
                ],
        },
        fragment: {
          module,
          entryPoint: `${name}Fragment`,
          targets: nearest ? [] : [{ format, blend: premultiplied }],
          constants: { onlyDepth: nearest ? 1 : 0 },
        },
        primitive: { topology: "triangle-strip" },
        depthStencil: {
          format: depthFormat,
          depthCompare,
          depthWriteEnabled: nearest,
        },
        multisample: { count: nearest ? 1 : samples },
      });
    const surfaceBuffers = [
      { arrayStride: vertexFloats * 4, attributes: attributes([3, 3, 1]) },
      {
        arrayStride: surfaceFloats * 4,
        stepMode: "instance" as const,
        attributes: attributes([3, 1, 1, 4, 4], 3),
      },
    ];
    const flatSizes: Record<FlatShape, number[]> = {
      ground: [],
      line: [3, 3, 3, 3, 4, 4, 1],
      disc: [3, 1, 4, 4, 1],
      triangle: [2, 2, 2, 4],
      wave: [2, 2, 2, 3, 3, 4, 1],
    };
    const flats = (nearest: boolean) => {
      const of = (name: FlatShape) =>
        flat(name, flatSizes[name], "less-equal", nearest);
      return {
        ground: of("ground"),
        line: of("line"),
        disc: of("disc"),
        triangle: of("triangle"),
        wave: of("wave"),
      };
    };
    this.#nearest = flats(true);
    this.#nearestVeil = device.createRenderPipeline({
      layout,
      vertex: { module, entryPoint: "veilVertex", buffers: surfaceBuffers },
      fragment: { module, entryPoint: "nearestVeilFragment", targets: [] },
      primitive: { topology: "triangle-list" },
      depthStencil: {
        format: depthFormat,
        depthCompare: "less",
        depthWriteEnabled: true,
      },
    });
    /** The sides of solids, but for those that face one way. */
    const sides = (cullMode: GPUCullMode) =>
      device.createRenderPipeline({
        layout,
        vertex: { module, entryPoint: "sideVertex", buffers: surfaceBuffers },
        fragment: {
          module,
          entryPoint: "sideFragment",
          targets: [{ format, blend: premultiplied }],
        },
        primitive: { topology: "triangle-list", cullMode },
        depthStencil: {
          format: depthFormat,
          depthCompare: "less",
          depthWriteEnabled: false,
        },
        multisample: { count: samples },
      });
    this.#pipelines = {
      sky: flat("sky", [], "always"),
      tint: flat("tint", [], "always"),
      ...flats(false),
      farSide: sides("front"),
      nearSide: sides("back"),
      solid: device.createRenderPipeline({
        layout: device.createPipelineLayout({
          bindGroupLayouts: [cameraLayout, layerLayout, this.#depthsLayout],
        }),
        vertex: {
          module,
          entryPoint: "solidVertex",
          buffers: surfaceBuffers,
        },
        fragment: {
          module,
          entryPoint: "solidFragment",
          targets: [
            { format: tintFormat, blend: summed },
            { format: tintFormat, blend: summed },
          ],
        },
        primitive: { topology: "triangle-list" },
        multisample: { count: samples },
      }),
      surface: device.createRenderPipeline({
        layout,
        vertex: {
          module,
          entryPoint: "surfaceVertex",
          buffers: surfaceBuffers,
        },
        fragment: {
          module,
          entryPoint: "surfaceFragment",
          targets: [{ format }],
        },
        primitive: { topology: "triangle-list" },
        depthStencil: {
          format: depthFormat,
          depthCompare: "less",
          depthWriteEnabled: true,
        },
        multisample: { count: samples },
      }),
      veil: device.createRenderPipeline({
        layout: device.createPipelineLayout({
          bindGroupLayouts: [cameraLayout, layerLayout, this.#veilLayout],
        }),
        vertex: { module, entryPoint: "veilVertex", buffers: surfaceBuffers },
        fragment: {
          module,
          entryPoint: "veilFragment",
          targets: [{ format, blend: premultiplied }],
        },
        primitive: { topology: "triangle-list" },
        depthStencil: {
          format: depthFormat,
          depthCompare: "less",
          depthWriteEnabled: false,
        },
        multisample: { count: samples },
      }),
    };

    const visibleLayout = device.createBindGroupLayout({
      entries: [
        {
          binding: 1,
          visibility: computeStage,
          texture: { sampleType: "depth", multisampled: true },
        },
        {
          binding: 2,
          visibility: computeStage,
          buffer: { type: "read-only-storage" },
        },
        { binding: 3, visibility: computeStage, buffer: { type: "storage" } },
      ],
    });
    const buffer = (size: number, usage: number) =>
      device.createBuffer({ size, usage });
    this.#visible = {
      layout: visibleLayout,
      pipeline: device.createComputePipeline({
        layout: device.createPipelineLayout({
          bindGroupLayouts: [cameraLayout, visibleLayout],
        }),
        compute: { module, entryPoint: "findVisible" },
      }),
      places: buffer(mostPlaces * 16, usages.storage | usages.copyTo),
      found: buffer(mostPlaces * 4, usages.storage | usages.copyFrom),
      read: buffer(mostPlaces * 4, usages.read | usages.copyTo),
    };

    this.#camera = device.createBuffer({
      size: cameraFloats * 4,
      usage: usages.uniform | usages.copyTo,
    });
    this.#layers = device.createBuffer({
      size: layerStride * mostLayers,
      usage: usages.uniform | usages.copyTo,
    });
    this.#cameraGroup = device.createBindGroup({
      layout: cameraLayout,
      entries: [{ binding: 0, resource: { buffer: this.#camera } }],
    });
    this.#layerGroup = device.createBindGroup({
      layout: layerLayout,
      entries: [{ binding: 0, resource: { buffer: this.#layers, size: 32 } }],
    });
  }

  layer(): Layer {
    return new Layer(this.#device);
  }

  /** Sizes the canvas and what's drawn to before it, when that changes. */
  #sized(width: number, height: number) {
    const canvas = this.#canvas;
    if (this.#targets && canvas.width === width && canvas.height === height) {
      return this.#targets;
    }
    canvas.width = width;
    canvas.height = height;
    this.#targets?.color.destroy();
    this.#targets?.depth.destroy();
    const texture = (format: GPUTextureFormat, usage = attachment) =>
      this.#device.createTexture({
        size: [width, height],
        sampleCount: samples,
        format,
        usage,
      });
    this.#targets = {
      color: texture(navigator.gpu.getPreferredCanvasFormat()),
      depth: texture(depthFormat, attachment | textureBinding),
    };
    const old = this.#tintTargets;
    for (const each of old ? [old.nearest, ...old.sums, ...old.resolved] : []) {
      each.destroy();
    }
    this.#tintTargets = undefined;
    this.#veilTarget?.depth.destroy();
    this.#veilTarget = undefined;
    return this.#targets;
  }

  /** What veils need, the size of the canvas. */
  #veilSized(width: number, height: number) {
    if (this.#veilTarget) return this.#veilTarget;
    const depth = this.#device.createTexture({
      size: [width, height],
      format: depthFormat,
      usage: attachment | textureBinding,
    });
    const group = this.#device.createBindGroup({
      layout: this.#veilLayout,
      entries: [{ binding: 4, resource: depth.createView() }],
    });
    return (this.#veilTarget = { depth, group });
  }

  /** What solids need, the size of the canvas. */
  #tintSized(width: number, height: number, depth: GPUTexture): TintTargets {
    if (this.#tintTargets) return this.#tintTargets;
    const device = this.#device;
    const texture = (format: GPUTextureFormat, sampleCount: number) =>
      device.createTexture({
        size: [width, height],
        sampleCount,
        format,
        usage: attachment | (sampleCount === 1 ? textureBinding : 0),
      });
    const pair = (count: number) =>
      [texture(tintFormat, count), texture(tintFormat, count)] as const;
    const [nearest, sums, resolved] = [
      texture(depthFormat, 1),
      pair(samples),
      pair(1),
    ];
    this.#tintTargets = {
      nearest,
      sums,
      resolved,
      depths: device.createBindGroup({
        layout: this.#depthsLayout,
        entries: [
          { binding: 0, resource: depth.createView() },
          { binding: 1, resource: nearest.createView() },
        ],
      }),
      tints: device.createBindGroup({
        layout: this.#tintsLayout,
        entries: resolved.map((each, i) => ({
          binding: 2 + i,
          resource: each.createView(),
        })),
      }),
    };
    return this.#tintTargets;
  }

  /**
   * Draws `drawings` seen by `camera`: every surface, then every solid, then
   * everything flat, in order, where no surface hides it. `step` is the grid's, for the lines
   * across surfaces, with `minors` fainter ones in each, and `ratio` the
   * screen's device pixels per pixel. What twinkles is as it is after
   * `seconds`.
   */
  draw(
    camera: Camera,
    drawings: readonly Drawing[],
    step: number,
    minors: number,
    ratio: number,
    seconds = 0,
    theme: Theme = light,
  ) {
    const { frame } = camera;
    const most = this.#device.limits.maxTextureDimension2D;
    const width = Math.min(Math.max(Math.round(frame.width * ratio), 1), most);
    const height = Math.min(
      Math.max(Math.round(frame.height * ratio), 1),
      most,
    );
    const { color, depth } = this.#sized(width, height);

    const past = (value: number) => value - Math.floor(value / step) * step;
    const cameraData = new Float32Array(cameraFloats);
    cameraData.set(camera.matrix);
    cameraData.set([...camera.half, camera.depthPerPixel], 16);
    cameraData.set([...camera.toCamera, ratio], 20);
    cameraData.set([past(frame.x), past(frame.y), past(frame.z), step], 24);
    cameraData.set([width, height, camera.fadeStart, camera.radius], 28);
    const { immersion, tilt } = camera.pose;
    // The endless grid goes as the rest of the plane does.
    const ground = camera.ground * camera.plane;
    cameraData.set([...camera.eye, immersion], 32);
    cameraData.set([...camera.fog, camera.focal * ratio, Math.sin(tilt)], 36);
    cameraData.set([-frame.z, minors, ...camera.dissolve], 40);
    cameraData.set([ground, camera.axisY, ...camera.strip], 44);
    cameraData[48] = seconds;
    const paper = colorOf(theme.paper);
    cameraData.set(paper, 52);
    cameraData.set(theme.horizon, 56);
    cameraData.set(theme.overhead, 60);
    cameraData.set(theme.endlessGrid, 64);
    this.#device.queue.writeBuffer(this.#camera, 0, cameraData);

    const shown = drawings
      .filter(({ opacity }) => opacity > 0)
      .slice(0, mostLayers);
    const layerData = new Float32Array((layerStride / 4) * mostLayers);
    for (const [i, drawing] of shown.entries()) {
      const {
        layer,
        opacity,
        rise = 1,
        clipped,
        plane,
        reach = 1e30,
      } = drawing;
      const [x, y, z] = layer.origin;
      layerData.set(
        [
          ...[x - frame.x, y - frame.y, z * rise - frame.z, opacity],
          ...[rise, clipped ? 1 : 0, reach, plane ? 1 : 0],
        ],
        (i * layerStride) / 4,
      );
    }
    this.#device.queue.writeBuffer(this.#layers, 0, layerData);

    const solid = shown.some(({ layer }) => layer.solids.length > 0);
    const onCanvas = {
      view: color.createView(),
      resolveTarget: this.#context.getCurrentTexture().createView(),
      storeOp: "discard",
    } as const;
    const encoder = this.#device.createCommandEncoder();
    let pass: GPURenderPassEncoder;
    /** Draws the triangles of each layer's surfaces, or of its solids. */
    const drawTriangles = (of: "meshes" | "solids" | "veils") => {
      for (const [i, { layer }] of shown.entries()) {
        if (!layer[of].some(({ indices }) => indices > 0)) continue;
        pass.setBindGroup(1, this.#layerGroup, [i * layerStride]);
        pass.setVertexBuffer(0, layer.vertices.buffer);
        pass.setVertexBuffer(1, layer.surfaces.buffer);
        pass.setIndexBuffer(layer.indices.buffer, "uint32");
        for (const { indices, firstIndex, firstVertex, look } of layer[of]) {
          if (indices === 0) continue;
          pass.drawIndexed(indices, 1, firstIndex, firstVertex, look);
        }
      }
    };
    /** Draws everything flat. */
    const drawFlat = (pipelines: Record<FlatShape, GPURenderPipeline>) => {
      if (ground > 0) {
        pass.setBindGroup(1, this.#layerGroup, [0]);
        pass.setPipeline(pipelines.ground);
        pass.draw(4);
      }
      for (const [i, { layer }] of shown.entries()) {
        pass.setBindGroup(1, this.#layerGroup, [i * layerStride]);
        for (const [shape, buffer, count] of [
          ["triangle", layer.triangles, layer.counts.triangles],
          ["wave", layer.waves, layer.counts.waves],
          ["line", layer.lines, layer.counts.lines],
          ["disc", layer.discs, layer.counts.discs],
        ] as const) {
          if (count === 0) continue;
          pass.setPipeline(pipelines[shape]);
          pass.setVertexBuffer(0, buffer.buffer);
          pass.draw(4, count);
        }
      }
    };
    /** Sets what every shader reads. */
    const begin = (last: GPUBindGroup) => {
      pass.setBindGroup(0, this.#cameraGroup);
      pass.setBindGroup(1, this.#layerGroup, [0]);
      pass.setBindGroup(2, last);
    };

    const veil = shown.some(({ layer }) => layer.veils.length > 0)
      ? this.#veilSized(width, height)
      : undefined;
    if (veil) {
      pass = encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: veil.depth.createView(),
          depthClearValue: 1,
          depthLoadOp: "clear",
          depthStoreOp: "store",
        },
      });
      begin(this.#untinted);
      pass.setPipeline(this.#nearestVeil);
      drawTriangles("veils");
      pass.end();
    }

    pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          ...(solid ? { view: onCanvas.view, storeOp: "store" } : onCanvas),
          clearValue: [...paper],
          loadOp: "clear",
        },
      ],
      depthStencilAttachment: {
        view: depth.createView(),
        depthClearValue: 1,
        depthLoadOp: "clear",
        // Kept for `visible`.
        depthStoreOp: "store",
      },
    });
    let flatTints = this.#untinted;
    begin(flatTints);
    if (immersion > 0) {
      pass.setPipeline(this.#pipelines.sky);
      pass.draw(3);
    }
    pass.setPipeline(this.#pipelines.surface);
    drawTriangles("meshes");
    if (solid) {
      pass.end();
      const tint = this.#tintSized(width, height, depth);

      pass = encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: tint.nearest.createView(),
          depthClearValue: 1,
          depthLoadOp: "clear",
          depthStoreOp: "store",
        },
      });
      begin(this.#untinted);
      drawFlat(this.#nearest);
      pass.end();

      pass = encoder.beginRenderPass({
        colorAttachments: tint.sums.map((sum, i) => ({
          view: sum.createView(),
          resolveTarget: tint.resolved[i]!.createView(),
          clearValue: [0, 0, 0, 0],
          loadOp: "clear",
          storeOp: "discard",
        })),
      });
      begin(tint.depths);
      pass.setPipeline(this.#pipelines.solid);
      drawTriangles("solids");
      pass.end();

      pass = encoder.beginRenderPass({
        colorAttachments: [{ ...onCanvas, loadOp: "load" }],
        depthStencilAttachment: {
          view: depth.createView(),
          depthReadOnly: true,
        },
      });
      flatTints = tint.tints;
      begin(flatTints);
      pass.setPipeline(this.#pipelines.tint);
      pass.draw(3);
      // The far sides of a solid are behind its near ones.
      for (const side of ["farSide", "nearSide"] as const) {
        pass.setPipeline(this.#pipelines[side]);
        drawTriangles("solids");
      }
    }
    if (veil) {
      pass.setBindGroup(2, veil.group);
      pass.setPipeline(this.#pipelines.veil);
      drawTriangles("veils");
      pass.setBindGroup(2, flatTints);
    }
    drawFlat(this.#pipelines);
    pass.end();
    this.#device.queue.submit([encoder.finish()]);
  }

  /**
   * How much of what's around each of `places` (from the middle of the view)
   * no surface is in front of, from 0 to 1, as last drawn, or nothing if the
   * GPU stops working. Ask again only once it has answered.
   */
  async visible(places: readonly Vec3[]): Promise<Float32Array | undefined> {
    const count = Math.min(places.length, mostPlaces);
    if (!this.#targets || count === 0) return undefined;
    const device = this.#device;
    const { layout, pipeline, places: given, found, read } = this.#visible;
    try {
      const data = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) data.set([...places[i]!, 1], i * 4);
      device.queue.writeBuffer(given, 0, data);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, this.#cameraGroup);
      pass.setBindGroup(
        1,
        device.createBindGroup({
          layout,
          entries: [
            { binding: 1, resource: this.#targets.depth.createView() },
            { binding: 2, resource: { buffer: given, size: count * 16 } },
            { binding: 3, resource: { buffer: found } },
          ],
        }),
      );
      pass.dispatchWorkgroups(Math.ceil(count / 16));
      pass.end();
      encoder.copyBufferToBuffer(found, 0, read, 0, count * 4);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(usages.read, 0, count * 4);
      const answer = new Float32Array(
        read.getMappedRange(0, count * 4),
      ).slice();
      read.unmap();
      return answer;
    } catch {
      return undefined;
    }
  }

  /** Lets the GPU forget everything, layers included. */
  destroy() {
    this.#device.destroy();
  }
}
