// Draws the graph with WebGPU. It draws only when asked, and a layer's
// shapes stay on the GPU until they change, so turning the camera sends it
// nothing but the camera.
import type { Camera, Vec3 } from "./camera";
import shaders from "./shaders.wgsl?raw";
import {
  discFloats,
  lineFloats,
  rectangleFloats,
  surfaceFloats,
  vertexFloats,
  type Shapes,
} from "./shapes";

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
/** Uniforms are placed at multiples of this. */
const layerStride = 256;
const mostLayers = 16;
const cameraFloats = 44;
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

/** Shapes kept on the GPU. */
export class Layer {
  readonly lines: Buffer;
  readonly discs: Buffer;
  readonly rectangles: Buffer;
  readonly vertices: Buffer;
  readonly indices: Buffer;
  readonly surfaces: Buffer;
  counts = { lines: 0, discs: 0, rectangles: 0 };
  /** Where each surface is in `vertices` and `indices`. */
  meshes: { indices: number; firstIndex: number; firstVertex: number }[] = [];
  origin: Vec3 = [0, 0, 0];

  constructor(device: GPUDevice) {
    const vertices = () => new Buffer(device, usages.vertex);
    this.lines = vertices();
    this.discs = vertices();
    this.rectangles = vertices();
    this.vertices = vertices();
    this.surfaces = vertices();
    this.indices = new Buffer(device, usages.index);
  }

  /** Replaces what the layer holds. */
  set(shapes: Shapes) {
    this.origin = shapes.origin;
    this.lines.write(shapes.lines.data, shapes.lines.length);
    this.discs.write(shapes.discs.data, shapes.discs.length);
    this.rectangles.write(shapes.rectangles.data, shapes.rectangles.length);
    this.counts = {
      lines: shapes.lines.length / lineFloats,
      discs: shapes.discs.length / discFloats,
      rectangles: shapes.rectangles.length / rectangleFloats,
    };
    const { meshes } = shapes;
    const total = (of: (mesh: (typeof meshes)[number]) => number) =>
      meshes.reduce((sum, mesh) => sum + of(mesh), 0);
    const vertices = new Float32Array(total((m) => m.vertices.length));
    const indices = new Uint32Array(total((m) => m.indices.length));
    const surfaces = new Float32Array(meshes.length * surfaceFloats);
    let [vertexAt, indexAt] = [0, 0];
    this.meshes = meshes.map((mesh, i) => {
      const placed = {
        indices: mesh.indices.length,
        firstIndex: indexAt,
        firstVertex: vertexAt / vertexFloats,
      };
      vertices.set(mesh.vertices, vertexAt);
      indices.set(mesh.indices, indexAt);
      const [r, g, b] = mesh.color;
      surfaces.set(
        [r, g, b, mesh.chart ?? -1, mesh.levels ? 1 : 0],
        i * surfaceFloats,
      );
      vertexAt += mesh.vertices.length;
      indexAt += mesh.indices.length;
      return placed;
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
  /** How far from the middle its surfaces reach, if they end anywhere. */
  readonly reach?: number;
}

const premultiplied: GPUBlendState = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
};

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
    "sky" | "ground" | "line" | "disc" | "rectangle" | "surface",
    GPURenderPipeline
  >;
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
    const layout = device.createPipelineLayout({
      bindGroupLayouts: [cameraLayout, layerLayout],
    });
    /** Flat shapes: one instance each, painted in order over what's there. */
    const flat = (
      name: string,
      sizes: readonly number[],
      depthCompare: GPUCompareFunction = "less-equal",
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
          targets: [{ format, blend: premultiplied }],
        },
        primitive: { topology: "triangle-strip" },
        depthStencil: {
          format: depthFormat,
          depthCompare,
          depthWriteEnabled: false,
        },
        multisample: { count: samples },
      });
    this.#pipelines = {
      sky: flat("sky", [], "always"),
      ground: flat("ground", []),
      line: flat("line", [3, 3, 3, 3, 4, 4]),
      disc: flat("disc", [3, 1, 4, 4, 1]),
      rectangle: flat("rectangle", [4, 4]),
      surface: device.createRenderPipeline({
        layout,
        vertex: {
          module,
          entryPoint: "surfaceVertex",
          buffers: [
            { arrayStride: vertexFloats * 4, attributes: attributes([3, 3]) },
            {
              arrayStride: surfaceFloats * 4,
              stepMode: "instance",
              attributes: attributes([3, 1, 1], 2),
            },
          ],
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
    return this.#targets;
  }

  /**
   * Draws `drawings` seen by `camera`: every surface, then everything flat,
   * in order, where no surface hides it. `step` is the grid's, for the lines
   * across surfaces, with `minors` fainter ones in each, and `ratio` the
   * screen's device pixels per pixel.
   */
  draw(
    camera: Camera,
    drawings: readonly Drawing[],
    step: number,
    minors: number,
    ratio: number,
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
    cameraData.set([...camera.eye, immersion], 32);
    cameraData.set([...camera.fog, camera.focal * ratio, Math.sin(tilt)], 36);
    cameraData.set([-frame.z, minors, ...camera.dissolve], 40);
    this.#device.queue.writeBuffer(this.#camera, 0, cameraData);

    const shown = drawings
      .filter(({ opacity }) => opacity > 0)
      .slice(0, mostLayers);
    const layerData = new Float32Array((layerStride / 4) * mostLayers);
    for (const [i, drawing] of shown.entries()) {
      const { layer, opacity, rise = 1, clipped, reach = 1e30 } = drawing;
      const [x, y, z] = layer.origin;
      layerData.set(
        [
          ...[x - frame.x, y - frame.y, z * rise - frame.z, opacity],
          ...[rise, clipped ? 1 : 0, reach],
        ],
        (i * layerStride) / 4,
      );
    }
    this.#device.queue.writeBuffer(this.#layers, 0, layerData);

    const encoder = this.#device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: color.createView(),
          resolveTarget: this.#context.getCurrentTexture().createView(),
          clearValue: [1, 1, 1, 1],
          loadOp: "clear",
          storeOp: "discard",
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
    pass.setBindGroup(0, this.#cameraGroup);
    pass.setBindGroup(1, this.#layerGroup, [0]);
    if (immersion > 0) {
      pass.setPipeline(this.#pipelines.sky);
      pass.draw(3);
    }
    pass.setPipeline(this.#pipelines.surface);
    for (const [i, { layer }] of shown.entries()) {
      if (!layer.meshes.some((mesh) => mesh.indices > 0)) continue;
      pass.setBindGroup(1, this.#layerGroup, [i * layerStride]);
      pass.setVertexBuffer(0, layer.vertices.buffer);
      pass.setVertexBuffer(1, layer.surfaces.buffer);
      pass.setIndexBuffer(layer.indices.buffer, "uint32");
      for (const [m, mesh] of layer.meshes.entries()) {
        pass.drawIndexed(mesh.indices, 1, mesh.firstIndex, mesh.firstVertex, m);
      }
    }
    if (immersion > 0) {
      pass.setBindGroup(1, this.#layerGroup, [0]);
      pass.setPipeline(this.#pipelines.ground);
      pass.draw(4);
    }
    for (const [i, { layer }] of shown.entries()) {
      pass.setBindGroup(1, this.#layerGroup, [i * layerStride]);
      for (const [pipeline, buffer, count] of [
        ["rectangle", layer.rectangles, layer.counts.rectangles],
        ["line", layer.lines, layer.counts.lines],
        ["disc", layer.discs, layer.counts.discs],
      ] as const) {
        if (count === 0) continue;
        pass.setPipeline(this.#pipelines[pipeline]);
        pass.setVertexBuffer(0, buffer.buffer);
        pass.draw(4, count);
      }
    }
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
