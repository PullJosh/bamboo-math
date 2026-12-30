<script lang="ts">
  // The graph: a grid and axes, regions filled with triangles from compute's
  // `compileRegion`, which also traces equations that can't be solved, each
  // curve sampled twice per
  // pixel with compute's `compileCurve` (which also finds its holes, ends and
  // asymptotes), and points. Drag to pan, scroll to zoom. Curves that are
  // dense with points, as (−2)^x is on 2^x and −2^x, shimmer on a canvas of
  // their own above the graph. Each curve's key points (where it crosses an
  // axis or turns) are gray dots, which show their coordinates when clicked.
  //
  // It's one scene in space, drawn with WebGPU by `scene`, and 1D, 2D and 3D
  // are places to see it from, which the camera moves between. In 3D, an
  // equation in x and y is the surface its curve sweeps out along z, and
  // the curve itself isn't shown. Other surfaces are sampled with compute's
  // `compileSurface`, which also finds where they stop and break, and dragging
  // turns the graph. An inequality is the solid where it holds, sampled with
  // compute's `compileSolid` and filled. An equation that can't be solved is
  // sampled so too, for its surface. That's from outside, as a snow globe;
  // the camera can also be immersed in the graph, where everything goes on into
  // fog. That captures the mouse, to look around by moving it and fly with keys. Esc lets go of
  // it, and then the camera stays still until the graph is clicked.
  // In 1D, each row's set of numbers is on the number line, as compute's
  // `compileSet` lists it. Its numbers and ends show what they are when clicked.
  //
  // The math runs in web workers, through compute's client: each curve and
  // region is compiled there once, and each view asks the compiled
  // functions for what it needs, a batch at a time, then draws. One view is
  // drawn at a time, with the latest asked for next, so the page never waits
  // on the math, and math that runs on too long is stopped: what it was for
  // isn't drawn. When an expression changes, what was drawn of it stays until
  // the new drawing is ready, so a graph moves smoothly with a slider.
  import type {
    CurveSample,
    Scope,
    SetSample,
    RegionSample,
    SolidSample,
    SurfaceSample,
  } from "@bamboo-math/compute";
  import type { ComputeClient } from "@bamboo-math/compute/client";
  import {
    symbolKey,
    type Node,
    type Relation,
    type SymbolNode,
  } from "@bamboo-math/structs";
  import { onDestroy, untrack } from "svelte";
  import {
    fitCanvas,
    shimmer,
    type ShimmerLine,
    type RayEnd,
    type ShimmerRay,
    type ShimmerRegion,
  } from "./shimmer";
  import { graphCompute } from "./compute";
  import type { PlaneView } from "../image/window";
  import type {
    Axis,
    Curve,
    Point,
    Region,
    Solid,
    SpacePoint,
    Surface,
  } from "@bamboo-math/graph";
  import { appearance } from "./appearance.svelte";
  import KeyPointLabel from "./KeyPointLabel.svelte";
  import { axes, majorStep, minorsIn, type Label } from "./scene/axes";
  import {
    between,
    cameraOf,
    ballRadius,
    defaultOrbit,
    directionsOf,
    eyeOf,
    fogEnd,
    middleFrom,
    poseOf,
    smoothstep,
    widestRadius,
    type Camera,
    type Dimension,
    type Frame,
    type Orbit,
    type Pose,
    type Vec3,
  } from "./scene/camera";
  import { Renderer, type Layer } from "./scene/renderer";
  import * as themes from "./scene/theme";
  import {
    acrossAxes,
    clipLine,
    colorOf,
    distanceTo,
    distanceToMesh,
    isAround,
    tintOf,
    placedLine,
    placedSolid,
    Shapes,
    sheet,
    surfaceMesh,
    waveIn,
    type CurvePoint,
    type DiscStyle,
    type LineStyle,
  } from "./scene/shapes";

  interface Props {
    regions: readonly { region: Region; color: string; row: number }[];
    /**
     * Curves to draw, with the row each is from: where two curves from one
     * row meet end to end, as the halves of a circle do, neither end gets
     * a dot.
     */
    curves: readonly { curve: Curve; color: string; row: number }[];
    points: readonly { point: Point; color: string; row: number }[];
    /** Sets of numbers to draw on the number line, in 1D. */
    lines: readonly { set: Node; color: string; row: number }[];
    /** Surfaces to draw in 3D, besides those the curves sweep out. */
    surfaces: readonly { surface: Surface; color: string; row: number }[];
    /** Solids to fill in 3D. */
    solids: readonly { solid: Solid; color: string; row: number }[];
    spacePoints: readonly { point: SpacePoint; color: string; row: number }[];
    scope: Scope;
    /** How many dimensions to show. */
    dimension: Dimension;
    /** The rows with something to draw, but none of it in view. */
    outOfView?: readonly number[];
    /** Asks for an image of the graph, given the part of the plane in view. */
    onimage: (view: PlaneView) => void;
  }

  let {
    regions,
    curves,
    points,
    lines,
    surfaces,
    solids,
    spacePoints,
    scope,
    dimension = $bindable(),
    outOfView = $bindable([]),
    onimage,
  }: Props = $props();

  /** What a compute function compiled in a worker is. */
  type CompiledBy<K extends keyof ComputeClient> = Awaited<
    ReturnType<ComputeClient[K]>
  >;
  type Sampler = CompiledBy<"compileCurve">;
  type KeyPoints = CompiledBy<"compileKeyPoints">;
  type EquationKeyPoints = CompiledBy<"compileEquationKeyPoints">;
  type Test = CompiledBy<"compileHolds">;
  type Line = CompiledBy<"compileFloat">;
  type Share = CompiledBy<"compileDenseShare">;
  type SurfaceSampler = CompiledBy<"compileSurface">;
  type DenseSurface = NonNullable<CompiledBy<"compileDenseSurface">>;
  type DenseSolid = NonNullable<CompiledBy<"compileDenseSolid">>;
  type SolidSampler = CompiledBy<"compileSolid">;
  type RegionSampler = CompiledBy<"compileRegion">;
  type SetSampler = CompiledBy<"compileSet">;
  /** Something kept in a worker until it's disposed of. */
  type Kept = { dispose(): void };

  /**
   * One thing to draw, from a row. Its key is all that what's drawn of it
   * depends on, besides the view and its color.
   */
  interface Item<T> {
    readonly key: string;
    /** Which thing of its row's it is, whatever it is now. */
    readonly slot: string;
    readonly row: number;
    readonly color: string;
    readonly part: T;
    /** A plain copy of `part`, which can be sent to a worker. */
    readonly sent: T;
    /** The definitions it uses. */
    readonly scope: Scope;
  }

  /** Where a solid, or a branch of its dense part, holds. */
  interface Filling {
    readonly relation: Node;
    /** How much of it there is, for the branch of one that's only dense. */
    readonly share?: number;
    /** Whether it's an equation, with only a surface. */
    readonly surface?: boolean;
  }

  /** All the graph should show. */
  interface Wanted {
    readonly curves: readonly Item<Curve>[];
    readonly regions: readonly Item<Region>[];
    readonly surfaces: readonly Item<Surface>[];
    readonly fillings: readonly Item<Filling>[];
    /** The solids with a dense part, whose sheets are drawn. */
    readonly sheets: readonly Item<Solid>[];
    /** The sets of numbers on the number line. */
    readonly sets: readonly Item<Node>[];
  }

  /**
   * A curve compiled in a worker, with the branches it's dense on. A curve
   * dense everywhere, as (−2)^x is, has no solid part to draw.
   */
  interface CompiledCurve {
    /** A boundary's key points aren't marked, nor a dense curve's. */
    keyPoints?: KeyPoints;
    sample?: Sampler;
    dense: Sampler[];
    /** Whether the relation the curve is a boundary of holds at a point. */
    boundary?: Test;
  }

  /**
   * A region compiled in a worker, and its dense part's share of solutions,
   * boundaries and branches.
   */
  interface CompiledRegion {
    sample: RegionSampler;
    /** For an equation's curve. */
    keyPoints?: EquationKeyPoints;
    /** As a solid's, for one whose boundaries take too long to find. */
    coarser: number;
    dense?: {
      along: "x" | "y";
      share: Share;
      boundaries: Line[];
      branches: Test[];
      branchBoundaries: Line[][];
      where: Test[];
    };
  }

  /** A surface compiled in a worker. */
  interface CompiledSurface {
    /** The part that isn't only dense, unless something else draws it. */
    sample?: SurfaceSampler;
    dense?: DenseSurface;
  }

  /** A solid compiled in a worker. */
  interface CompiledSolid {
    sample: SolidSampler;
    holdsAt: Test;
    /**
     * How many times larger its cells are than usual, for one with so many
     * sides that sampling it as finely takes too long.
     */
    coarser: number;
  }

  const theme = $derived(appearance.dark ? themes.dark : themes.light);

  /** The color of each row with something to draw. */
  const rowColors = $derived(
    new Map(
      [...curves, ...regions, ...surfaces, ...solids, ...lines].map((from) => [
        from.row,
        from.color,
      ]),
    ),
  );

  const axisNames = ["x", "y", "z"] as const;

  /**
   * The definitions that `part` uses, and those they use, so that changing
   * another leaves it as it is.
   */
  function scopeOf(part: unknown, scope: Scope): Scope {
    const used: Record<string, number | Node> = {};
    const collect = (value: unknown) => {
      if (typeof value !== "object" || value === null) return;
      if ((value as { kind?: unknown }).kind === "symbol") {
        const name = symbolKey(value as SymbolNode);
        if (Object.hasOwn(scope, name) && !Object.hasOwn(used, name)) {
          used[name] = scope[name]!;
          collect(used[name]);
        }
      }
      Object.values(value).forEach(collect);
    };
    collect(part);
    return used;
  }

  /** The items for `parts`, each from its row. */
  function itemsOf<T>(
    kind: keyof Wanted,
    parts: readonly { part: T; color: string; row: number }[],
    scope: Scope,
  ): Item<T>[] {
    return parts.map(({ part, color, row }, i) => {
      const sent = $state.snapshot(part) as T;
      const used = scopeOf(sent, scope);
      const key = JSON.stringify([kind, row, sent, used]);
      const before = parts.slice(0, i).filter((other) => other.row === row);
      const slot = [kind, row, before.length].join();
      return { key, slot, row, color, part, sent, scope: used };
    });
  }

  let wanted: Wanted = {
    curves: [],
    regions: [],
    surfaces: [],
    fillings: [],
    sheets: [],
    sets: [],
  };
  let wantedKeys: ReadonlySet<string> = new Set();

  $effect(() => {
    const defined = $state.snapshot(scope) as Scope;
    const next: Wanted = {
      // The ones from before stay while the camera leaves 3D, which alone has
      // any surfaces and solids.
      ...wanted,
      curves: itemsOf(
        "curves",
        curves.map(({ curve, ...from }) => ({ ...from, part: curve })),
        defined,
      ),
      regions: itemsOf(
        "regions",
        regions.map(({ region, ...from }) => ({ ...from, part: region })),
        defined,
      ),
      sets: itemsOf(
        "sets",
        lines.map(({ set, ...from }) => ({ ...from, part: set })),
        defined,
      ),
      ...(dimension === 3 && {
        surfaces: itemsOf(
          "surfaces",
          surfaces.map(({ surface, ...from }) => ({ ...from, part: surface })),
          defined,
        ),
        fillings: itemsOf(
          "fillings",
          solids.flatMap(
            ({
              solid,
              ...from
            }): { part: Filling; color: string; row: number }[] => [
              {
                ...from,
                part: { relation: solid.relation, surface: solid.surface },
              },
              ...(solid.dense ?? []).map(({ holds, share }) => ({
                ...from,
                part: { relation: holds, share },
              })),
            ],
          ),
          defined,
        ),
        sheets: itemsOf(
          "sheets",
          solids
            .filter(({ solid }) => solid.dense)
            .map(({ solid, ...from }) => ({ ...from, part: solid })),
          defined,
        ),
      }),
    };
    const keys = new Set(
      Object.values(next).flatMap((items: readonly Item<unknown>[]) =>
        items.map(({ key }) => key),
      ),
    );
    const same = [...keys].join() === [...wantedKeys].join();
    if (!same) {
      wanted = next;
      wantedKeys = keys;
      changedQuickly();
      queueMicrotask(redraw);
    }
    const rows = rowColors;
    untrack(() => {
      // A row that no longer has anything to draw goes at once.
      keepShown(({ row }) => rows.has(row));
      watchForStale();
    });
  });

  // While what's graphed changes many times a second, as when dragging a
  // slider, what's slow to work out is drawn more roughly, to keep up.
  let hurried = false;
  let changedAt = -Infinity;
  let pointerHeld = false;
  let calming: ReturnType<typeof setTimeout> | undefined;

  function changedQuickly() {
    const now = performance.now();
    if (pointerHeld || now - changedAt < 200) hurried = true;
    changedAt = now;
    calmSoon();
  }

  /** Draws finely again once the changes stop and the pointer is let go. */
  function calmSoon() {
    clearTimeout(calming);
    calming = setTimeout(() => {
      if (pointerHeld || !hurried) return;
      hurried = false;
      redraw();
    }, 80);
  }

  function pointerLetGo() {
    pointerHeld = false;
    calmSoon();
  }

  /** How long each slot last took to sample finely, in ms. */
  const fineTimes = new Map<string, number>();

  /** How many times larger than usual an item's cells should be for now. */
  function roughnessOf({ slot }: Item<unknown>): number {
    const time = hurried ? (fineTimes.get(slot) ?? 0) : 0;
    return time > 200 ? 4 : time > 15 ? 2 : 1;
  }

  /** What an item has in the workers, and what was last worked out of it. */
  interface Entry {
    readonly compiled: Promise<unknown>;
    /** What to let go of in the workers once it's no longer wanted. */
    readonly kept: Kept[];
    /** The view, and all else besides the item, `sampled` is for. */
    view?: string;
    sampled?: Promise<unknown>;
  }
  const entries = new Map<string, Entry>();

  /**
   * What `sample` gives for an item compiled by `compile`, each only run if
   * it hasn't been for this item, `view` and roughness.
   */
  function workedOut<T, C, R>(
    item: Item<T>,
    compile: (item: Item<T>, kept: Kept[]) => Promise<C>,
    view: unknown,
    rough: number,
    sample: (compiled: C) => Promise<R>,
  ): Promise<R> {
    let entry = entries.get(item.key);
    if (!entry) {
      const kept: Kept[] = [];
      entry = { compiled: compile(item, kept), kept };
      entries.set(item.key, entry);
    }
    const key = JSON.stringify([view, rough]);
    if (entry.view !== key) {
      entry.view = key;
      entry.sampled = entry.compiled.then(async (compiled) => {
        const since = performance.now();
        try {
          return await sample(compiled as C);
        } finally {
          if (rough === 1) fineTimes.set(item.slot, performance.now() - since);
        }
      });
    }
    return entry.sampled as Promise<R>;
  }

  /** Lets go of what the workers keep for items that are no longer wanted. */
  function forgetUnwanted() {
    for (const [key, { kept }] of entries) {
      if (wantedKeys.has(key) && !destroyed) continue;
      for (const k of kept) k.dispose();
      entries.delete(key);
    }
  }

  /** `found`, noted in `kept` to dispose of later. */
  async function keep<T extends Kept>(found: Promise<T>, kept: Kept[]) {
    const value = await found;
    kept.push(value);
    return value;
  }

  async function compileCurve(
    { sent, scope }: Item<Curve>,
    kept: Kept[],
  ): Promise<CompiledCurve> {
    const compute = graphCompute();
    const found = await compute.denseBranches(sent.node, scope, sent.along);
    const dense = found && "branches" in found ? found : undefined;
    const solid = !dense || dense.where.length > 0;
    const [keyPoints, sample, denseSamples, boundary] = await Promise.all([
      !dense && !sent.boundary
        ? keep(compute.compileKeyPoints(sent.node, scope, sent.along), kept)
        : undefined,
      solid
        ? keep(compute.compileCurve(sent.node, scope, sent.along), kept)
        : undefined,
      Promise.all(
        (dense?.branches ?? []).map((branch) =>
          keep(
            compute.compileCurve(branch.node, scope, sent.along, {
              where: dense!.where,
            }),
            kept,
          ),
        ),
      ),
      sent.boundary
        ? keep(compute.compileHolds(sent.boundary, scope, ["x", "y"]), kept)
        : undefined,
    ]);
    return { keyPoints, sample, dense: denseSamples, boundary };
  }

  async function compileRegion(
    { sent, scope }: Item<Region>,
    kept: Kept[],
  ): Promise<CompiledRegion> {
    const compute = graphCompute();
    const xy = ["x", "y"];
    const test = (node: Node) =>
      keep(compute.compileHolds(node, scope, xy), kept);
    const dense = sent.dense;
    const line = (node: Node) =>
      keep(compute.compileFloat(node, scope, dense!.along), kept);
    const [sample, keyPoints, denseCompiled] = await Promise.all([
      keep(compute.compileRegion(sent.relation, scope, ["x", "y"]), kept),
      sent.curve
        ? keep(
            compute.compileEquationKeyPoints(sent.relation as Relation, scope, [
              "x",
              "y",
            ]),
            kept,
          )
        : undefined,
      dense &&
        Promise.all([
          keep(compute.compileDenseShare(sent.relation, scope, xy), kept),
          Promise.all(dense.boundaries.map(line)),
          Promise.all(dense.branches.map(test)),
          Promise.all(
            dense.branchBoundaries.map((own) => Promise.all(own.map(line))),
          ),
          Promise.all(dense.where.map(test)),
        ]),
    ]);
    return {
      sample,
      keyPoints,
      coarser: 1,
      dense: denseCompiled && {
        along: dense!.along,
        share: denseCompiled[0],
        boundaries: denseCompiled[1],
        branches: denseCompiled[2],
        branchBoundaries: denseCompiled[3],
        where: denseCompiled[4],
      },
    };
  }

  async function compileSurface(
    { sent, scope }: Item<Surface>,
    kept: Kept[],
  ): Promise<CompiledSurface> {
    const compute = graphCompute();
    const across = acrossAxes(axisNames.indexOf(sent.axis));
    const [u, v] = across.map((axis) => axisNames[axis]!) as [Axis, Axis];
    const [sample, dense] = await Promise.all([
      sent.dense === "only"
        ? undefined
        : keep(
            compute.compileSurface(sent.node, scope, [u, v], {
              where: sent.where,
            }),
            kept,
          ),
      sent.dense === "never"
        ? undefined
        : compute.compileDenseSurface(sent.node, scope, [u, v]),
    ]);
    if (dense) kept.push(dense);
    return { sample, dense };
  }

  async function compileFilling(
    { sent, scope }: Item<Filling>,
    kept: Kept[],
  ): Promise<CompiledSolid> {
    const compute = graphCompute();
    const [sample, holdsAt] = await Promise.all([
      keep(compute.compileSolid(sent.relation, scope, axisNames), kept),
      keep(compute.compileHolds(sent.relation, scope, axisNames), kept),
    ]);
    return { sample, holdsAt, coarser: 1 };
  }

  async function compileSheets(
    { sent, scope }: Item<Solid>,
    kept: Kept[],
  ): Promise<DenseSolid | undefined> {
    const sample = await graphCompute().compileDenseSolid(
      sent.relation,
      scope,
      axisNames,
    );
    if (sample) kept.push(sample);
    return sample;
  }

  const compileSet = (
    { sent, scope }: Item<Node>,
    kept: Kept[],
  ): Promise<SetSampler> => keep(graphCompute().compileSet(sent, scope), kept);

  // What was last worked out for the number line, the plane and space, which is
  // what their layers show.
  let lineShown: LineDrawing | undefined;
  let planeShown: PlaneDrawing | undefined;
  let spaceShown: SpaceDrawing | undefined;

  /** What was worked out, in its rows' colors now. */
  function recolored<T extends { item: Item<unknown> }>(
    drawn: readonly T[],
  ): T[] {
    return drawn.map((d) => {
      const color = rowColors.get(d.item.row) ?? d.item.color;
      return { ...d, item: { ...d.item, color } };
    });
  }

  function showPlane() {
    if (!layers || !planeShown) return;
    const live = frame;
    const { f, near, curves, regions } = planeShown;
    draw(f, recolored(curves), recolored(regions), near);
    frame = live;
    compose();
  }

  function showSpace() {
    if (!layers || !spaceShown) return;
    const live = frame;
    const { f, wide, curves, regions, surfaces, fillings, sheets } = spaceShown;
    frame = f;
    drawSpace(
      f,
      recolored(curves),
      recolored(regions),
      recolored(surfaces),
      recolored(fillings),
      recolored(sheets),
      wide,
    );
    frame = live;
    compose();
  }

  // A new color needs nothing worked out again.
  $effect(() => {
    (void rowColors, theme);
    untrack(() => {
      compose();
      showPlane();
      showSpace();
    });
  });

  /** Everything in a drawing. */
  const itemsIn = (drawing: Drawing | undefined) =>
    Object.values(drawing ?? {}).flatMap((part: unknown) =>
      Array.isArray(part) ? (part as { item: Item<unknown> }[]) : [],
    );

  /** Takes what `keeps` is false for off the graph. */
  function keepShown(keeps: (item: Item<unknown>) => boolean) {
    const kept = <D extends Drawing>(drawing: D): D =>
      Object.fromEntries(
        Object.entries(drawing).map(([name, part]) => [
          name,
          Array.isArray(part)
            ? (part as { item: Item<unknown> }[]).filter((d) => keeps(d.item))
            : (part as unknown),
        ]),
      ) as unknown as D;
    const drops = (drawing: Drawing | undefined) =>
      itemsIn(drawing).some(({ item }) => !keeps(item));
    if (lineShown && drops(lineShown)) {
      lineShown = kept(lineShown);
      compose();
    }
    if (planeShown && drops(planeShown)) {
      planeShown = kept(planeShown);
      showPlane();
    }
    // While the camera leaves 3D, what's in space stays.
    if (dimension === 3 && spaceShown && drops(spaceShown)) {
      spaceShown = kept(spaceShown);
      showSpace();
    }
  }

  let staleTimer: ReturnType<typeof setTimeout> | undefined;
  /** How long the last drawing took to work out, in ms. */
  let lastTook = 0;

  /**
   * What's drawn of an expression from before it changed is only shown for so
   * long, in case the new one is very slow. One that's slow but keeps coming,
   * as when dragging a slider, gets long enough not to blink.
   */
  function watchForStale() {
    if (staleTimer !== undefined) return;
    const isWanted = ({ key }: Item<unknown>) => wantedKeys.has(key);
    const all = [
      ...(dimension === 1 ? itemsIn(lineShown) : []),
      ...itemsIn(planeShown),
      ...(dimension === 3 ? itemsIn(spaceShown) : []),
    ];
    if (all.every(({ item }) => isWanted(item))) return;
    staleTimer = setTimeout(
      () => {
        staleTimer = undefined;
        keepShown(isWanted);
      },
      Math.max(500, 2 * lastTook),
    );
  }

  onDestroy(() => {
    destroyed = true;
    clearTimeout(calming);
    clearTimeout(staleTimer);
    // A drawing still under way lets go of what it used when it's done.
    if (!rendering) forgetUnwanted();
    cancelAnimationFrame(composing);
    renderer?.destroy();
  });

  const noSample: CurveSample = {
    pieces: [],
    bands: [],
    holes: [],
    dots: [],
    asymptotes: [],
  };

  let canvas: HTMLCanvasElement | undefined = $state();
  let shimmerCanvas: HTMLCanvasElement | undefined = $state();
  let labelCanvas: HTMLCanvasElement | undefined = $state();
  let width = $state(0);
  let height = $state(0);
  /** The graph point at the middle of the canvas, and pixels per unit. */
  let view = $state({ x: 0, y: 0, z: 0, scale: 50 });

  /** The angles 3D is seen from. */
  let orbit: Orbit = $state({ ...defaultOrbit });
  /** Whether 3D is seen from in among the graph. */
  let immersive = $state(false);
  /** Whether the mouse is captured. Immersed, only then can the camera move. */
  let captured = $state(false);

  let renderer: Renderer | undefined;
  /**
   * What's kept on the GPU: the grid and axes, the regions and what else
   * stays on the plane, the curves that are surfaces in 3D, the number line's
   * sets, the surfaces, and the points over them all.
   */
  let layers:
    | Record<"axes" | "plane" | "curves" | "line" | "space" | "marks", Layer>
    | undefined;
  /** Whether there's no WebGPU to draw with. */
  let unsupported = $state(false);
  let destroyed = false;

  $effect(() => {
    if (!canvas) return;
    void Renderer.create(canvas, () => (unsupported = true))
      .catch(() => undefined)
      .then((created) => {
        if (destroyed) return created?.destroy();
        if (!created) {
          unsupported = true;
          return;
        }
        renderer = created;
        layers = {
          axes: created.layer(),
          plane: created.layer(),
          curves: created.layer(),
          line: created.layer(),
          space: created.layer(),
          marks: created.layer(),
        };
        compose();
        redraw();
      });
  });

  /**
   * The view being drawn: the worker's drawing's own while that's drawn,
   * and the live view while the canvas is put together from it.
   */
  let frame: Frame = { x: 0, y: 0, z: 0, scale: 50, width: 0, height: 0 };

  const screenX = (f: Frame, x: number) => f.width / 2 + (x - f.x) * f.scale;
  const screenY = (f: Frame, y: number) => f.height / 2 - (y - f.y) * f.scale;
  const graphX = (f: Frame, px: number) => f.x + (px - f.width / 2) / f.scale;
  const graphY = (f: Frame, py: number) => f.y - (py - f.height / 2) / f.scale;

  // Where things are on the canvas as it's drawn.
  const toScreenX = (x: number) => screenX(frame, x);
  const toScreenY = (y: number) => screenY(frame, y);
  const toGraphX = (px: number) => graphX(frame, px);
  const toGraphY = (py: number) => graphY(frame, py);

  /** A point marked on a curve. */
  type CurveDot = CurveSample["dots"][number];

  /** How a piece of a curve is drawn. */
  type Stroke = "solid" | "dashed" | "none";

  /**
   * How a boundary is drawn at each point of its sample, from testing its
   * relation there and a pixel and a half to either side, across the
   * curve: solid where the relation holds on the curve, dashed where it
   * holds only beside it, and not at all where it holds on neither side.
   */
  async function boundaryStrokes(
    holdsAt: Test,
    { pieces, bands }: CurveSample,
    along: "x" | "y",
    f: Frame,
  ): Promise<Map<object, Stroke>> {
    const step = 1.5 / f.scale;
    const points = pieces.flat().filter(({ v }) => Number.isFinite(v));
    const at = (t: number, v: number): [number, number] =>
      along === "x" ? [t, v] : [v, t];
    const tests = points.flatMap(({ t, v }) => [
      at(t, v),
      at(t, v - step),
      at(t, v + step),
    ]);
    // A band is drawn where the relation holds at either end or beside it.
    const ends = bands.flat();
    const endTests = ends.flatMap(({ t, low, high }) =>
      [low - step, low + step, high - step, high + step].map((v) => at(t, v)),
    );
    const [held, heldAtEnds] = await Promise.all([
      holdsAt.each(tests),
      holdsAt.each(endTests),
    ]);
    return new Map<object, Stroke>([
      ...ends.map((point, i): [object, Stroke] => [
        point,
        [0, 1, 2, 3].some((k) => heldAtEnds[4 * i + k]) ? "solid" : "none",
      ]),
      ...points.map((point, i): [object, Stroke] => [
        point,
        held[3 * i]
          ? "solid"
          : held[3 * i + 1] || held[3 * i + 2]
            ? "dashed"
            : "none",
      ]),
    ]);
  }

  /** The screen coordinate across a curve for value `v`, kept near the canvas. */
  function across(v: number, along: "x" | "y") {
    const q = along === "x" ? toScreenY(v) : toScreenX(v);
    return Math.min(Math.max(q, -1e4), 1e4);
  }

  /**
   * The parts of a curve through `points` near the frame, each point from the
   * middle of the frame. An end at a pole runs off the frame.
   */
  function nearFrame(
    points: readonly { t: number; v: number }[],
    along: "x" | "y",
  ): (readonly [number, number])[][] {
    const { x, y, width, height, scale } = frame;
    const [t0, v0] = along === "x" ? [x, y] : [y, x];
    const reach = (along === "x" ? height : width) / scale;
    const far = 1e4 / scale;
    const placed = points
      .filter(({ v }) => !Number.isNaN(v))
      .map(({ t, v }): CurvePoint => {
        const from = v - v0;
        return [t - t0, Number.isFinite(from) ? from : Math.sign(from) * far];
      });
    return clipLine(placed, -reach, reach).map((part) =>
      part.map(([t, v]) => (along === "x" ? [t, v] : [v, t])),
    );
  }

  /** Where a curve along `along` runs across the frame. */
  function onScreenRange(f: Frame, along: "x" | "y"): [number, number] {
    return along === "x"
      ? [graphX(f, 0), graphX(f, f.width)]
      : [graphY(f, f.height), graphY(f, 0)];
  }

  /** A light dashed line across the graph at each asymptote. */
  function drawAsymptotes(
    shapes: Shapes,
    asymptotes: readonly number[],
    along: "x" | "y",
  ) {
    const style: LineStyle = {
      color: colorOf(theme.asymptote),
      width: 1.5,
      dash: [6, 6],
    };
    const { x, y, width, height, scale } = frame;
    const reach = (along === "x" ? height : width) / scale / 2;
    for (const t of asymptotes) {
      const ends = [reach, -reach].map(
        (v) =>
          (along === "x" ? [t - x, v, 0] : [v, t - y, 0]) as [
            number,
            number,
            number,
          ],
      );
      shapes.line(ends, style);
    }
  }

  function drawCurve(
    shapes: Shapes,
    curve: Curve,
    { pieces, bands }: CurveSample,
    color: string,
    strokes: Map<object, Stroke> | undefined,
  ) {
    for (const band of bands) {
      const shown = band.filter((p) => strokes?.get(p) !== "none");
      drawBand(
        shapes,
        shown.map(({ t, low, high }) => [
          { t, v: low },
          { t, v: high },
        ]),
        curve.along,
        color,
      );
    }
    for (const piece of pieces) {
      // A piece is drawn in runs of one stroke, each its own line.
      let stroke: Stroke = "none";
      let run: { t: number; v: number }[] = [];
      const finish = () => {
        if (stroke === "none") return;
        for (const part of nearFrame(run, curve.along)) {
          shapes.line(
            part.map(([x, y]) => [x, y, 0]),
            {
              color: colorOf(color),
              width: curveWidth,
              ...(stroke === "dashed" && { dash: [8, 6] }),
            },
          );
        }
      };
      const strokeOf = piece.map((point): Stroke | undefined =>
        !Number.isFinite(point.v)
          ? undefined
          : strokes
            ? strokes.get(point)
            : "solid",
      );
      for (const [i, point] of piece.entries()) {
        // An end at a pole has no point to test, so takes the stroke of the
        // point beside it: the next one at the start of a piece.
        const here: Stroke =
          strokeOf[i] ?? strokeOf[i === 0 ? 1 : i - 1] ?? "solid";
        run.push(point);
        if (i === 0) stroke = here;
        else if (here !== stroke) {
          // The run ends at this point, so runs meet without a gap.
          finish();
          stroke = here;
          run = [point];
        }
      }
      finish();
    }
  }

  /** How wide curves are, in pixels. */
  const curveWidth = 2.5;
  /**
   * How long a wave can be seen to be, in pixels. Curves with shorter ones are
   * drawn as if theirs were this long, which leaves only slivers near the ends
   * of each wave uncovered. It's whole on the screen, so that all look the same.
   */
  const waveLength = () => {
    const ratio = window.devicePixelRatio || 1;
    return Math.round(3.5 * ratio) / ratio;
  };
  /**
   * The pixels between a curve's samples. A curve that turns about once every
   * two is a band, so a wave's are just as long before it as in it.
   */
  const curveStep = 0.75;

  /**
   * Draws where a curve goes back and forth too often to see, as a wave that
   * goes as far each way.
   */
  function drawBand(
    shapes: Shapes,
    band: readonly (readonly [CurveDot, CurveDot])[],
    along: "x" | "y",
    color: string,
  ) {
    const { x, y, width, height, scale } = frame;
    const [t0, v0] = along === "x" ? [x, y] : [y, x];
    const reach = (along === "x" ? height : width) / scale;
    const place = ({ t, v }: CurveDot): CurvePoint => [
      t,
      Math.min(Math.max(v - v0, -reach), reach),
    ];
    const wave = waveIn(
      band.map(([low, high]) => [place(low), place(high)]),
      waveLength() / scale,
    );
    shapes.line(
      wave.map(([t, v]) => (along === "x" ? [t - t0, v, 0] : [v, t - t0, 0])),
      { color: colorOf(color), width: curveWidth },
    );
  }

  /**
   * What a curve covers in its bands as one line, going from end to end so
   * closely that it fills them.
   */
  const threaded = ({ bands }: Pick<CurveSample, "bands">): CurveDot[][] =>
    bands.map((band) =>
      band.flatMap(({ t, low, high }, i) =>
        (i % 2 === 0 ? [low, high] : [high, low]).map((v) => ({ t, v })),
      ),
    );

  /** A rectangle as one line, going up and down it every `step`. */
  function threadedArea(
    [[left, bottom], [right, top]]: RegionSample["areas"][number],
    step: number,
  ): [number, number][] {
    const count = Math.max(Math.ceil((right - left) / step), 1);
    return Array.from({ length: count + 1 }, (_, i) => {
      const x = left + ((right - left) * i) / count;
      const ends: [number, number][] = [
        [x, bottom],
        [x, top],
      ];
      return i % 2 === 0 ? ends : ends.reverse();
    }).flat();
  }

  /** A curve's point `(t, v)` on screen. */
  function onScreen(
    { t, v }: { t: number; v: number },
    along: "x" | "y",
  ): [number, number] {
    const [x, y] = along === "x" ? [t, v] : [v, t];
    return [toScreenX(x), toScreenY(y)];
  }

  /** An open circle, or a dot where `fill` is `color`. */
  function drawMark(
    shapes: Shapes,
    x: number,
    y: number,
    fill: string,
    color: string,
  ) {
    shapes.disc([x - frame.x, y - frame.y, 0], {
      radius: 4,
      fill: colorOf(fill),
      stroke: { color: colorOf(color), width: 2 },
    });
  }

  /**
   * Whether a dot of a curve is all there is of it there, and not an end of
   * one of its pieces.
   */
  const isLone = ({ pieces }: CurveSample, { t }: CurveDot) =>
    !pieces.some(
      (piece) =>
        piece.length > 1 && (piece[0]!.t === t || piece.at(-1)!.t === t),
    );

  /**
   * Open circles where a curve has holes, and dots at its ends, leaving out
   * the ones in `joined`, where another curve from its row covers it.
   */
  function drawMarks(
    shapes: Shapes,
    { holes, dots }: CurveSample,
    along: "x" | "y",
    color: string,
    joined: (dot: CurveDot) => boolean,
  ) {
    for (const [marks, fill] of [
      [holes, theme.paper],
      [dots, color],
    ] as const) {
      for (const point of marks) {
        if (marks === dots && joined(point)) continue;
        const [x, y] = along === "x" ? [point.t, point.v] : [point.v, point.t];
        drawMark(shapes, x, y, fill, color);
      }
    }
  }

  /**
   * The graph value along each line of pixels across the frame (a column
   * for a region along x, a row along y), at the line's middle, as the
   * argument lists of a compiled function of it.
   */
  function linesOf(f: Frame, along: "x" | "y"): [number][] {
    const length = along === "x" ? f.width : f.height;
    return Array.from({ length }, (_, p) => [
      along === "x" ? graphX(f, p + 0.5) : graphY(f, p + 0.5),
    ]);
  }

  /** What a frame shows, and a little past its edges. */
  function rangesOf(f: Frame) {
    const past = 8;
    return {
      x: [graphX(f, -past), graphX(f, f.width + past)] as const,
      y: [graphY(f, f.height + past), graphY(f, -past)] as const,
    };
  }

  /**
   * A region as sampled in the large frame `f`, for while the camera moves:
   * more roughly the larger it is, and if that's still too much to work out,
   * only `near`, which is what's on screen.
   */
  function regionAround(
    region: CompiledRegion,
    f: Frame,
    near: Frame,
    rough: number,
  ): Promise<RegionSample> {
    const larger = Math.min(Math.max(f.width / near.width, 2), 5);
    return region
      .sample(rangesOf(f), (2 * Math.max(larger, rough)) / f.scale)
      .catch(() => regionIn(region, near, rough));
  }

  /** A region as sampled in the frame, and a little past its edges. */
  async function regionIn(
    region: CompiledRegion,
    f: Frame,
    rough: number,
  ): Promise<RegionSample> {
    const sampled = () =>
      region.sample(
        rangesOf(f),
        (2 * Math.max(region.coarser, rough)) / f.scale,
        // Lines are half a width past the middles of the pixels they're in.
        {
          long: waveLength() / f.scale,
          past: (curveWidth / 2 - 0.5) / f.scale,
        },
      );
    return sampled().catch((error: unknown) => {
      if (region.coarser > 1) throw error;
      region.coarser = 3;
      return sampled();
    });
  }

  /** Shades a region, and draws its sides unless its row's curves do. */
  function drawRegion(
    shapes: Shapes,
    { part: region, color }: Item<Region>,
    sample: RegionSample,
  ) {
    const { positions, triangles } = sample;
    const shade = colorOf(color, 0.25);
    const at = (x: number, y: number) =>
      [x - frame.x, y - frame.y] as [number, number];
    const corner = (i: number) => {
      const p = 2 * triangles[i]!;
      return at(positions[p]!, positions[p + 1]!);
    };
    for (let i = 0; i < triangles.length; i += 3) {
      shapes.triangle(corner(i), corner(i + 1), corner(i + 2), shade);
    }
    if (region.flat) return;
    for (const { variable, at: place } of sample.asymptotes) {
      drawAsymptotes(shapes, [place], variable as "x" | "y");
    }
    for (const { line, included } of sample.sides) {
      shapes.line(
        line.map(([x, y]) => [...at(x, y), 0]),
        {
          color: colorOf(color),
          width: curveWidth,
          ...(!included && { dash: [8, 6] }),
        },
      );
    }
    if (sample.grain) {
      const { positions, phases, shares, triangles } = sample.grain;
      const cover = curveWidth / waveLength();
      const fill = colorOf(color);
      const corner = (p: number) =>
        at(positions[2 * p]!, positions[2 * p + 1]!);
      for (let i = 0; i < triangles.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => triangles[i + k]!) as [
          number,
          number,
          number,
        ];
        shapes.wave(
          [corner(a), corner(b), corner(c)],
          [phases[a]!, phases[b]!, phases[c]!],
          [shares[a]!, shares[b]!, shares[c]!],
          fill,
          cover,
        );
      }
    }
    for (const band of sample.bands) {
      const upright = band[0]![0][0] === band[0]![1][0];
      const ends = band.map((pair) => {
        const [low, high] = pair.map(([x, y]) =>
          upright ? { t: x, v: y } : { t: y, v: x },
        );
        return [low!, high!] as const;
      });
      drawBand(shapes, ends, upright ? "x" : "y", color);
    }
    for (const [x, y] of sample.holes) {
      drawMark(shapes, x, y, theme.paper, color);
    }
    for (const [x, y] of sample.dots) drawMark(shapes, x, y, color, color);
  }

  /**
   * A region's dense part on screen. Which branch a point is on depends only
   * on where it is along the region, so each solution is a whole ray across
   * the graph: every point of its line of pixels where its branch holds,
   * starting at a point of the branch's boundary curve, whose specks grow
   * these rays. Its share of solutions at each pixel tints it.
   */
  async function denseRegion(
    { dense }: CompiledRegion,
    f: Frame,
  ): Promise<Omit<ShimmerRegion, "color"> | undefined> {
    if (!dense) return undefined;
    const { along } = dense;
    const length = along === "x" ? f.width : f.height;
    const acrossLength = along === "x" ? f.height : f.width;
    const toScreen = (v: number) =>
      along === "x" ? screenY(f, v) : screenX(f, v);
    const fromScreen = (q: number) =>
      along === "x" ? graphY(f, q) : graphX(f, q);
    /** A point of the graph, given where it is along and across. */
    const point = (t: number, v: number) =>
      (along === "x" ? [t, v] : [v, t]) as [number, number];
    const lines = linesOf(f, along);
    const [boundaryValues, branchBoundaryValues] = await Promise.all([
      Promise.all(dense.boundaries.map((b) => b.each(lines))),
      Promise.all(
        dense.branchBoundaries.map((own) =>
          Promise.all(own.map((b) => b.each(lines))),
        ),
      ),
    ]);
    /** An end of a stretch, with the boundary value there (none at an edge). */
    type Edge = { q: number; v: number | undefined };
    /** Each line's stretches, with where each one's middle is in `middles`. */
    const lineStretches: { start: Edge; end: Edge; m: number }[][] = [];
    const middles: [number, number][] = [];
    for (let p = 0; p < length; p++) {
      const t = lines[p]![0];
      // Each stretch between the boundaries, from one side to the other,
      // with the boundary value at each end (undefined at a screen edge).
      const cuts = boundaryValues
        .map((vs) => vs[p]!)
        .filter((v) => Number.isFinite(v))
        .map((v) => ({ v: v as number | undefined, q: toScreen(v) }))
        .filter(({ q }) => q > 0 && q < acrossLength)
        .sort((a, b) => a.q - b.q)
        // Branches can share a boundary, as both of (ˣ√x)²'s do: one cut,
        // not a stretch of no length between two, whose middle would be on
        // the boundary itself.
        .filter((cut, i, all) => i === 0 || cut.q - all[i - 1]!.q > 1e-6);
      const edges: Edge[] = [
        { q: 0, v: undefined },
        ...cuts,
        { q: acrossLength, v: undefined },
      ];
      lineStretches.push(
        edges.slice(1).map((end, i) => {
          const start = edges[i]!;
          middles.push(point(t, fromScreen((start.q + end.q) / 2)));
          return { start, end, m: middles.length - 1 };
        }),
      );
    }
    const [shares, branchHeld, whereHeld] = await Promise.all([
      dense.share.each(middles),
      Promise.all(dense.branches.map((test) => test.each(middles))),
      Promise.all(dense.where.map((test) => test.each(middles))),
    ]);
    const where = (m: number) => whereHeld.every((held) => held[m] === true);
    const runs: [number, number, number][][] = [];
    const rays = dense.branches.map((): ShimmerRay[][] => []);
    let any = false;
    for (let p = 0; p < length; p++) {
      const stretches = lineStretches[p]!;
      for (const { start, end, m } of stretches) {
        if (end.q <= start.q) continue;
        const share = shares[m]!;
        if (share > 0) {
          (runs[p] ??= []).push([start.q, end.q, share]);
          any = true;
        }
      }
      dense.branches.forEach((_, b) => {
        const holds = (m: number) => branchHeld[b]![m] === true;
        const on = stretches.map(
          ({ start, end, m }) => end.q > start.q && holds(m) && where(m),
        );
        // Where this branch's own boundaries are across the line, even off
        // the screen, or at ±∞ for a boundary too large for a float.
        const own = branchBoundaryValues[b]!.map((vs) =>
          toScreen(vs[p]!),
        ).filter((q) => !Number.isNaN(q));
        /**
         * How a ray ends: on its boundary, at an edge of the screen with its
         * boundary beyond it, or neither (where the branch stops applying,
         * or at an edge with nothing beyond).
         */
        const endAt = (i: number, side: -1 | 1): RayEnd | undefined => {
          const edge = side < 0 ? stretches[i]!.start : stretches[i]!.end;
          const beside = stretches[i + side];
          if (edge.v === undefined) {
            const beyond =
              side < 0
                ? own.some((q) => q <= 0)
                : own.some((q) => q >= acrossLength);
            return beyond ? "beyond" : undefined;
          }
          if (!beside || holds(beside.m)) return undefined;
          return where(beside.m) ? "boundary" : undefined;
        };
        for (let i = 0; i < stretches.length; i++) {
          if (!on[i]) continue;
          let k = i;
          while (k + 1 < stretches.length && on[k + 1]) k++;
          (rays[b]![p] ??= []).push({
            from: stretches[i]!.start.q,
            to: stretches[k]!.end.q,
            fromEnd: endAt(i, -1),
            toEnd: endAt(k, 1),
          });
          any = true;
          i = k;
        }
      });
    }
    if (!any) return undefined;
    return {
      along,
      lines: length,
      rays,
      shares: runs,
    };
  }

  /**
   * A key point, in graph coordinates, with each coordinate exactly where
   * compute knows it, and the row its curve is from.
   */
  interface Marked {
    row: number;
    x: number;
    y: number;
    exactX?: Node;
    exactY?: Node;
  }

  /** A key point whose coordinates are shown, by where it was last found. */
  interface Pin {
    id: number;
    row: number;
    x: number;
    y: number;
  }

  /**
   * This many key points in a row in fewer pixels than this are crowded: their
   * dots, 9 pixels wide, would run together.
   */
  const crowd = { points: 6, pixels: 40 };

  /**
   * A curve's key points without those too crowded to tell apart, as where
   * its waves come ever closer together. A few close together, as where a
   * parabola just crosses the axis, are marked.
   */
  function spacedOut<T extends { t: number }>(
    keyPoints: readonly T[],
    { bands }: CurveSample,
  ): T[] {
    const inOrder = keyPoints
      .filter(
        ({ t }) =>
          !bands.some((band) => band[0]!.t <= t && t <= band.at(-1)!.t),
      )
      .sort((a, b) => a.t - b.t);
    const crowded = new Set<T>();
    for (let i = 0; i + crowd.points <= inOrder.length; i++) {
      const group = inOrder.slice(i, i + crowd.points);
      if ((group.at(-1)!.t - group[0]!.t) * frame.scale < crowd.pixels) {
        for (const point of group) crowded.add(point);
      }
    }
    return inOrder.filter((point) => !crowded.has(point));
  }

  /** A curve with more key points than this on screen marks none. */
  const mostKeyPoints = 60;

  /** A curve as worked out for one frame. */
  interface Drawn {
    item: Item<Curve>;
    sample: CurveSample;
    dense: CurveSample[];
    keyPoints: Awaited<ReturnType<KeyPoints>> | undefined;
    strokes: Map<object, Stroke> | undefined;
  }

  /** What was worked out for the plane, to draw. */
  interface PlaneDrawing {
    /** The frame it's for, and the one what shimmers is for. */
    readonly f: Frame;
    readonly near: Frame;
    readonly curves: readonly Drawn[];
    readonly regions: readonly {
      item: Item<Region>;
      sample: RegionSample;
      dense: Omit<ShimmerRegion, "color"> | undefined;
      keyPoints: Awaited<ReturnType<EquationKeyPoints>> | undefined;
    }[];
  }

  /** What was worked out for the number line, to draw. */
  interface LineDrawing {
    /** How far along the line it was looked for. */
    readonly range: { readonly from: number; readonly to: number };
    readonly sets: readonly { item: Item<Node>; sample: SetSample }[];
  }

  const noLine: LineDrawing = { range: { from: 0, to: 0 }, sets: [] };

  type Drawing = LineDrawing | PlaneDrawing | SpaceDrawing;

  /** What was worked out for space, to draw. */
  interface SpaceDrawing {
    readonly f: Frame;
    /** Whether it goes on past the fog, for an immersed camera. */
    readonly wide: boolean;
    readonly curves: readonly Drawn[];
    /** Those that are only a curve, for the surfaces they sweep out. */
    readonly regions: PlaneDrawing["regions"];
    readonly surfaces: readonly {
      item: Item<Surface>;
      samples: readonly SurfaceSample[];
      dense: Awaited<ReturnType<DenseSurface>>;
    }[];
    readonly fillings: readonly {
      item: Item<Filling>;
      sample: SolidSample;
      atMiddle: boolean;
    }[];
    readonly sheets: readonly {
      item: Item<Solid>;
      sheets: Awaited<ReturnType<DenseSolid>>;
    }[];
  }

  /**
   * Each curve's key points on screen, once each per row: the halves of a
   * circle share their ends.
   */
  function keyPointsOnScreen(
    drawn: readonly Drawn[],
    regionsDrawn: PlaneDrawing["regions"],
  ): Marked[] {
    const marked: Marked[] = [];
    const mark = (found: Marked) => {
      const { row, x, y } = found;
      if (Math.abs(toScreenY(y)) > 1e4 || Math.abs(toScreenX(x)) > 1e4) return;
      if (marked.some((m) => m.row === row && near(m, x, y, 1))) return;
      marked.push(found);
    };
    for (const { item, sample, keyPoints } of drawn) {
      const seen = keyPoints && spacedOut(keyPoints, sample);
      if (!seen || seen.length > mostKeyPoints) continue;
      const { part: curve, row } = item;
      for (const { t, v, exactT, exactV } of seen) {
        const [x, y] = curve.along === "x" ? [t, v] : [v, t];
        const [exactX, exactY] =
          curve.along === "x" ? [exactT, exactV] : [exactV, exactT];
        mark({ row, x, y, exactX, exactY });
      }
    }
    for (const { item, keyPoints } of regionsDrawn) {
      if (!keyPoints || keyPoints.length > mostKeyPoints) continue;
      for (const { at, exact } of keyPoints) {
        const [[x, y], [exactX, exactY]] = [at, exact];
        mark({ row: item.row, x, y, exactX, exactY });
      }
    }
    return marked;
  }

  /** Whether `m` is within `pixels` of (x, y) on screen. */
  const near = (m: Marked | Pin, x: number, y: number, pixels: number) =>
    Math.hypot(toScreenX(m.x) - toScreenX(x), toScreenY(m.y) - toScreenY(y)) <
    pixels;

  /** The key points drawn last, for clicking. */
  let marked: Marked[] = [];

  /** A number marked on the number line, and how many lanes up it is. */
  interface LineMark {
    row: number;
    x: number;
    exact?: Node;
    lane: number;
  }
  /** Those drawn last, and those whose values are shown. */
  let lineMarked: LineMark[] = [];
  let linePinned: { id: number; row: number; x: number }[] = $state.raw([]);

  /**
   * The key points whose coordinates are shown, where each was last found.
   * Each is found again by its row and place as the view moves, and moved
   * to where it's found, so it follows a slider. One that isn't found, as
   * when it's off screen, stays, to show again when it's found.
   */
  let pinned: Pin[] = $state.raw([]);
  let nextPin = 0;

  /** The shown key points, with where each is on screen. */
  let labels: (Omit<Marked, "y"> & {
    /** Nothing on the number line. */
    y?: number;
    id: number;
    left: number;
    top: number;
  })[] = $state.raw([]);

  /** A key point: a soft gray dot, stronger when its coordinates show. */
  function drawKeyPoint(shapes: Shapes, { x, y }: Marked, shown: boolean) {
    shapes.disc([x - frame.x, y - frame.y, 0], {
      radius: shown ? 5 : 4.5,
      fill: shown
        ? colorOf(theme.keyPointShown, 0.6)
        : colorOf(theme.keyPoint, theme.keyPointOpacity),
    });
  }

  const pointStyle = (color: string): DiscStyle => ({
    radius: 5,
    fill: colorOf(color),
    stroke: { color: colorOf(theme.paper), width: 1.5 },
  });

  /** A dot at a point, with a ring of the paper's color so it shows over curves. */
  function drawPoint(
    shapes: Shapes,
    { x, y, z = 0 }: Point & { z?: number },
    color: string,
  ) {
    const [ox, oy] = shapes.origin;
    shapes.disc([x - ox, y - oy, z], pointStyle(color));
  }

  /** How many cells across the ball a surface is sampled at. */
  const surfaceCells = 120;

  /** The ranges a surface or solid is sampled over, along each axis. */
  const ballAround = (f: Frame) => {
    const half = ballRadius(f) / f.scale;
    const around = (middle: number): [number, number] => [
      middle - half,
      middle + half,
    ];
    return { x: around(f.x), y: around(f.y), z: around(0) };
  };

  /** A surface over the ball, from the box around it. */
  function surfaceInBall(
    sample: SurfaceSampler,
    axis: Axis,
    f: Frame,
    rough: number,
  ): Promise<SurfaceSample> {
    const ranges = ballAround(f);
    const step = ((2 * ballRadius(f)) / f.scale / surfaceCells) * rough;
    return sample(ranges, step, ranges[axis]);
  }

  /** A dense surface's branches, in the ball, or around the middle of `f`. */
  function denseSurfaceIn(
    sample: DenseSurface,
    axis: Axis,
    f: Frame,
    wide: boolean,
  ) {
    if (!wide) {
      const ranges = ballAround(f);
      const step = (2 * ballRadius(f)) / f.scale / surfaceCells;
      return sample(ranges, step, ranges[axis]);
    }
    const { ranges, places } = boxAround(f, 2);
    return sample(ranges, places, ranges[axis]);
  }

  /** How many cells across the ball a dense solid's sheets are sampled at. */
  const sheetCells = 40;

  /** A dense solid's sheets, in the ball, or around the middle of `f`. */
  function sheetsIn(sample: DenseSolid, f: Frame, wide: boolean) {
    if (!wide) {
      return sample(
        ballAround(f),
        (2 * ballRadius(f)) / f.scale / sheetCells,
        110,
      );
    }
    const { ranges, places } = boxAround(f, 3);
    return sample(ranges, places, 60);
  }

  /**
   * The box around a wide frame, and where to look in it for dense graphs: at
   * one in `every` few of the places a surface is sampled at.
   */
  function boxAround(f: Frame, every: number) {
    const byAxis = <T,>(of: (at: number) => T) => ({
      x: of(f.x),
      y: of(f.y),
      z: of(f.z),
    });
    const half = f.width / 2 / f.scale;
    return {
      ranges: byAxis((at): [number, number] => [at - half, at + half]),
      places: byAxis((at) =>
        placesAround(at).filter((_, i) => i % every === 0),
      ),
    };
  }

  // Immersed, a graph is worked out to beyond the fog around the camera: its
  // curves and regions in a wider, coarser frame, and its surfaces on a grid
  // with cells that double in size again and again on the way out. All are at
  // fixed places on the graph, so nothing moves as the camera does.

  /** How many sizes of cell it takes to reach past the fog. */
  const cellSizes = 5;
  /** How many of the smallest cells there are each way from the camera. */
  const smallestCells = 64;
  /** How many tiles across a surface is worked out in, each a short request. */
  const tiles = 4;
  /** The size of the smallest cells, about 5 to 10 pixels. */
  const smallestCell = (scale: number) => 2 ** Math.ceil(Math.log2(5 / scale));

  /** The frame to work an immersed graph out for, around the camera. */
  function wideFrame(): Frame {
    const step = 32 * smallestCell(view.scale);
    const [x, y, z] = eyeOf({ ...view, width, height }, orbit).map(
      (at) => Math.round(at / step) * step,
    ) as [number, number, number];
    const coarser = 4;
    const size = Math.ceil((2 * (fogEnd + 320)) / coarser);
    const scale = view.scale / coarser;
    return { x, y, z, scale, width: size, height: size };
  }

  /** The places to sample a surface at along one axis, out from `middle`. */
  function placesAround(middle: number): number[] {
    const cell = smallestCell(view.scale);
    const out: number[] = [];
    for (let k = 1; k <= smallestCells; k++) out.push(k * cell);
    for (let size = 1; size < cellSizes; size++) {
      for (let k = smallestCells / 2 + 1; k <= smallestCells; k++) {
        out.push(k * cell * 2 ** size);
      }
    }
    return [
      ...out.map((away) => middle - away).reverse(),
      middle,
      ...out.map((away) => middle + away),
    ];
  }

  /** A surface around the middle of `f`, a wide frame, in tiles. */
  async function surfaceAround(
    sample: SurfaceSampler,
    axisName: Axis,
    f: Frame,
  ): Promise<SurfaceSample[]> {
    const middle = [f.x, f.y, f.z];
    const axis = axisNames.indexOf(axisName);
    const [u, v] = acrossAxes(axis);
    const [us, vs] = [placesAround(middle[u]!), placesAround(middle[v]!)];
    /** The ranges of `places` that hold the same number of cells. */
    const ranges = (places: number[]) =>
      Array.from({ length: tiles }, (_, i): [number, number] => {
        const at = (part: number) =>
          places[Math.round((part / tiles) * (places.length - 1))]!;
        return [at(i), at(i + 1)];
      });
    const half = f.width / 2 / f.scale;
    const [nameU, nameV] = [axisNames[u]!, axisNames[v]!];
    return Promise.all(
      ranges(us).flatMap((rangeU) =>
        ranges(vs).map((rangeV) =>
          sample(
            { [nameU]: rangeU, [nameV]: rangeV },
            { [nameU]: us, [nameV]: vs },
            [middle[axis]! - half, middle[axis]! + half],
          ),
        ),
      ),
    );
  }

  /** How many cells across the ball a solid is sampled at. */
  const solidCells = 80;

  /** The places to sample a solid at along one axis, out from `middle`. */
  function solidPlacesAround(middle: number, coarser: number): number[] {
    // Larger cells than a surface's, since they fill space and not a plane.
    const cell = 4 * coarser * smallestCell(view.scale);
    const [smallest, each] = [24 / coarser, 8 / coarser];
    const out: number[] = [];
    for (let k = 1; k <= smallest; k++) out.push(k * cell);
    // Past the fog, as a wide frame is.
    const reach = (fogEnd + 640) / view.scale;
    for (let size = 2; out.at(-1)! < reach; size *= 2) {
      for (let k = 0; k < each; k++) out.push(out.at(-1)! + size * cell);
    }
    return [
      ...out.map((away) => middle - away).reverse(),
      middle,
      ...out.map((away) => middle + away),
    ];
  }

  /**
   * A solid as sampled in the ball, or if `wide` around the middle of `f`, and
   * whether any of it is in the ball.
   */
  async function solidIn(
    solid: CompiledSolid,
    f: Frame,
    wide: boolean,
    rough: number,
  ): Promise<{ sample: SolidSample; atMiddle: boolean }> {
    const middle = [f.x, f.y, f.z];
    const half = ballRadius(f) / f.scale;
    const sampled = () => {
      const coarser = Math.max(solid.coarser, rough);
      const byAxis = <T,>(of: (at: number) => T) =>
        Object.fromEntries(
          axisNames.map((name, i) => [name, of(middle[i]!)]),
        ) as Record<Axis, T>;
      if (!wide) {
        return solid.sample(
          byAxis((at): [number, number] => [at - half, at + half]),
          ((2 * half) / solidCells) * coarser,
        );
      }
      const places = byAxis((at) => solidPlacesAround(at, coarser));
      const ranges = Object.fromEntries(
        axisNames.map((name) => [
          name,
          [places[name][0]!, places[name].at(-1)!] as [number, number],
        ]),
      );
      return solid.sample(ranges, places);
    };
    const [sample, atMiddle] = await Promise.all([
      sampled().catch((error: unknown) => {
        if (solid.coarser > 1) throw error;
        solid.coarser = 2;
        return sampled();
      }),
      solid.holdsAt(f.x, f.y, f.z),
    ]);
    return { sample, atMiddle: atMiddle === true };
  }

  /**
   * How far from the middle of the view the surfaces drawn reach, or
   * undefined when that's past the fog.
   */
  let surfacesReach: "ball" | undefined = "ball";

  /** Whether each row with surfaces drawn has any of them in view. */
  let surfacesInView = new Map<number, boolean>();
  /** The same for what each row draws in the plane. */
  let planeInView = new Map<number, boolean>();

  /** Finds the rows with none of what they draw in view. */
  function findOutOfView() {
    const found = new Map<number, boolean>();
    const note = (row: number, isInView: boolean) =>
      found.set(row, isInView || found.get(row) === true);
    if (shownDimension === 1) {
      const [left, right] = onScreenRange(frame, "x");
      for (const { item, sample } of lineShown?.sets ?? []) {
        const { intervals, numbers, crowded, dense } = sample;
        const parts = [
          ...[...intervals, ...dense].map(
            ({ from, to }) => [from, to] as const,
          ),
          ...numbers.map(({ at }) => [at, at] as const),
          ...crowded,
        ];
        note(
          item.row,
          parts.some(([from, to]) => from <= right && to >= left),
        );
      }
    } else if (shownDimension === 2) {
      for (const [row, isInView] of planeInView) note(row, isInView);
      for (const { point, row } of points) {
        const [x, y] = [toScreenX(point.x), toScreenY(point.y)];
        note(row, x >= 0 && x <= frame.width && y >= 0 && y <= frame.height);
      }
    } else {
      for (const [row, isInView] of surfacesInView) note(row, isInView);
      const radius = ballRadius(frame) / frame.scale;
      for (const { point, row } of [
        ...spacePoints,
        ...points.map((from) => ({ ...from, point: { ...from.point, z: 0 } })),
      ]) {
        const [x, y] = [point.x - frame.x, point.y - frame.y];
        note(row, Math.hypot(x, y, point.z) < radius);
      }
    }
    const rows = [...found].flatMap(([row, inView]) => (inView ? [] : [row]));
    // Immersed, what's out of view is a turn or a flight away.
    const shown = immersive ? [] : rows;
    if (shown.join() !== outOfView.join()) outOfView = shown;
  }

  /** Whether any of a line through `places` in the plane is on screen in `f`. */
  function isOnScreen(
    places: readonly (readonly [number, number])[],
    f: Frame,
  ) {
    const [left, right] = onScreenRange(f, "x");
    const [low, high] = onScreenRange(f, "y");
    return places.some(([x, y], i) => {
      // As far as the box around each part, which is near enough for short ones.
      const [px, py] = places[i - 1] ?? [x, y];
      return (
        Math.max(x, px) >= left &&
        Math.min(x, px) <= right &&
        Math.max(y, py) >= low &&
        Math.min(y, py) <= high
      );
    });
  }

  /** Whether each row has any of what it draws in the plane on screen in `f`. */
  function findPlaneInView(
    drawn: readonly Drawn[],
    regionsDrawn: PlaneDrawing["regions"],
    f: Frame,
  ) {
    planeInView = new Map();
    const note = (row: number, isInView: () => boolean) =>
      planeInView.set(row, planeInView.get(row) === true || isInView());
    for (const { item, sample, dense } of drawn) {
      const { along } = item.part;
      const place = (t: number, v: number): [number, number] =>
        along === "x" ? [t, v] : [v, t];
      note(item.row, () =>
        [sample, ...dense].some(
          ({ pieces, bands, dots }) =>
            [...pieces, ...threaded({ bands })]
              .map((piece) => piece.filter(({ v }) => !Number.isNaN(v)))
              .some((piece) =>
                isOnScreen(
                  piece.map(({ t, v }) => place(t, v)),
                  f,
                ),
              ) || dots.some(({ t, v }) => isOnScreen([place(t, v)], f)),
        ),
      );
    }
    for (const { item, sample, dense } of regionsDrawn) {
      note(item.row, () => {
        if (dense) return true;
        const { positions, triangles, sides, areas, bands, dots } = sample;
        const at = (p: number): [number, number] => [
          positions[2 * p]!,
          positions[2 * p + 1]!,
        ];
        for (let i = 0; i < triangles.length; i += 3) {
          const corners = [0, 1, 2].map((k) => at(triangles[i + k]!));
          if (isOnScreen([...corners, corners[0]!], f)) return true;
        }
        return (
          sides.some(({ line }) => isOnScreen(line, f)) ||
          areas.some((area) => isOnScreen(area, f)) ||
          bands.some((band) => isOnScreen(band.flat(), f)) ||
          dots.some((dot) => isOnScreen([dot], f))
        );
      });
    }
  }

  /** Whether a curve is drawn in 3D as the surface it sweeps out. */
  const sweeps = ({ flat }: Curve) => !flat;

  /** The surfaces of a 3D graph, for frame `f`. */
  function drawSpace(
    f: Frame,
    drawn: readonly Drawn[],
    regionsDrawn: SpaceDrawing["regions"],
    surfacesDrawn: SpaceDrawing["surfaces"],
    solidsDrawn: SpaceDrawing["fillings"],
    sheetsDrawn: SpaceDrawing["sheets"],
    wide: boolean,
  ) {
    const shapes = new Shapes([f.x, f.y, f.z], f.scale);
    const half = (wide ? f.width / 2 : ballRadius(f)) / f.scale;
    const inView = new Map<number, boolean>();
    const note = (row: number, isInView: boolean) =>
      inView.set(row, isInView || inView.get(row) === true);
    /** The line a lone point sweeps out. */
    const upright = (x: number, y: number, c: Item<unknown>) => {
      const [px, py] = [x - f.x, y - f.y];
      const line: Vec3[] = [
        [px, py, -half],
        [px, py, half],
      ];
      shapes.line(line, { color: colorOf(c.color), width: curveWidth });
      note(c.row, Math.hypot(px, py) < half);
    };
    for (const { item: c, sample, dense } of drawn) {
      // What's drawn in the plane or as a shimmer isn't looked for, so its row
      // counts as in view.
      note(c.row, !sweeps(c.part) || dense.length > 0);
      if (!sweeps(c.part)) continue;
      for (const piece of [...sample.pieces, ...threaded(sample)]) {
        for (const part of nearFrame(piece, c.part.along)) {
          shapes.meshes.push(sheet(part, half, colorOf(c.color)));
          note(c.row, distanceTo(part) < half);
        }
      }
      for (const dot of sample.dots.filter((d) => isLone(sample, d))) {
        const [x, y] = c.part.along === "x" ? [dot.t, dot.v] : [dot.v, dot.t];
        upright(x, y, c);
      }
    }
    for (const { item: c, sample } of regionsDrawn) {
      note(c.row, false);
      const lines = [
        ...sample.sides.map(({ line }) => line),
        ...sample.areas.map((area) => threadedArea(area, 2 / f.scale)),
        ...sample.bands.map((band) =>
          band.flatMap(([low, high], i) => (i % 2 ? [high, low] : [low, high])),
        ),
      ];
      for (const line of lines) {
        const part = line.map(([x, y]) => [x - f.x, y - f.y] as const);
        shapes.meshes.push(sheet(part, half, colorOf(c.color)));
        note(c.row, distanceTo(part) < half);
      }
      for (const [x, y] of sample.dots) upright(x, y, c);
    }
    for (const { item: c, samples, dense } of surfacesDrawn) {
      const axis = axisNames.indexOf(c.part.axis);
      const style = {
        color: colorOf(c.color),
        chart: c.part.shared ? axis : undefined,
        levels: axis !== 2 || c.part.shared,
      };
      for (const sample of samples) {
        const mesh = surfaceMesh(sample, shapes.origin, axis, style);
        shapes.meshes.push(mesh);
        note(c.row, distanceToMesh(mesh) < half);
        if (sample.filled) {
          const filled = surfaceMesh(sample.filled, shapes.origin, axis, style);
          shapes.meshes.push(filled);
          shapes.solids.push(tintOf(filled));
          note(c.row, isAround(filled) || distanceToMesh(filled) < half);
        }
        // What there is of it with no area.
        const placed = (points: SurfaceSample["points"]) =>
          placedLine(
            points.flatMap(({ at, v }) => [...at, v]),
            shapes.origin,
            axis,
          );
        for (const place of placed(sample.points)) {
          shapes.disc(place, pointStyle(c.color));
          note(c.row, Math.hypot(...place) < half);
        }
        for (const line of sample.lines.map(placed)) {
          shapes.line(line, { color: colorOf(c.color), width: curveWidth });
          note(
            c.row,
            line.some((place) => Math.hypot(...place) < half),
          );
        }
      }
      // What's only dense is a faint film, with some of the curves it's made of
      // drawn on it by the shader.
      for (const { surface, exponents, numerator } of dense) {
        const veil = surfaceMesh(
          surface,
          shapes.origin,
          axis,
          {
            levels: axis !== 2 || c.part.denseAxes !== undefined,
            // A solid's side has the solid's tint behind it as well.
            color: colorOf(c.color, c.part.side ? 0.07 : 0.16),
          },
          exponents,
        );
        const all = c.part.denseAxes?.map((a) => axisNames.indexOf(a));
        const charts = all && { own: axis, all };
        const open = c.part.side === "open";
        shapes.veils.push({ ...veil, numerator, charts, open });
        note(c.row, distanceToMesh(veil) < half);
      }
    }
    for (const { item: c, sample, atMiddle } of solidsDrawn) {
      const solid = placedSolid(
        sample,
        shapes.origin,
        colorOf(c.color),
        c.part.share,
      );
      const { vertices, color } = solid;
      // What there is of it with no volume. What ≠ leaves out is one of its
      // sides, and what's part of it is as an equation's surface.
      for (const { triangles, included } of sample.sheets) {
        if (included) {
          const mesh = { vertices, indices: triangles, color, levels: true };
          shapes.meshes.push(mesh);
        }
      }
      for (const at of sample.lines) {
        const line = placedLine([...at], shapes.origin, 2);
        shapes.line(line, { color: colorOf(c.color), width: curveWidth });
        note(
          c.row,
          line.some((place) => Math.hypot(...place) < half),
        );
      }
      for (const place of placedLine([...sample.points], shapes.origin, 2)) {
        shapes.disc(place, pointStyle(c.color));
        note(c.row, Math.hypot(...place) < half);
      }
      if (c.part.surface) {
        for (const { triangles } of sample.sides) {
          shapes.meshes.push({
            vertices,
            indices: triangles,
            color,
            levels: true,
          });
        }
        note(c.row, distanceToMesh(solid) < half);
        if (sample.filled) {
          const filled = surfaceMesh(sample.filled, shapes.origin, 2, {
            color: colorOf(c.color),
            levels: true,
          });
          shapes.meshes.push(filled);
          shapes.solids.push(tintOf(filled));
          note(c.row, isAround(filled) || distanceToMesh(filled) < half);
        }
        continue;
      }
      shapes.solids.push(solid);
      // Either it's all around the middle, or it has a side in view.
      note(c.row, atMiddle || distanceToMesh(solid) < half);
    }
    // Sheets only show nearly edge-on, as the rays in the plane do. Facing the
    // camera, all of them together are the solid's even tint.
    for (const { item, sheets } of sheetsDrawn) {
      const { color, part } = item;
      for (const { exponent, variable, surface } of sheets) {
        const axis = axisNames.indexOf(variable as Axis);
        const twinkle = twinkleOf(exponent);
        const mesh = surfaceMesh(surface, shapes.origin, axis, {
          color: colorOf(color, 0.35),
          levels: false,
        });
        shapes.veils.push({ ...mesh, twinkle });
        for (const rim of part.sided ? [] : surface.rims) {
          const points = rim.flatMap(({ at, v }) => [...at, v]);
          shapes.line(placedLine(points, shapes.origin, axis), {
            color: colorOf(color, 0.75),
            width: 1.2,
            twinkle,
          });
        }
      }
    }
    layers!.space.set(shapes);
    surfacesReach = wide ? undefined : "ball";
    surfacesInView = inView;
    twinkling = shapes.veils.length > 0;
  }

  /** Whether anything in space twinkles, and so has to be drawn again. */
  let twinkling = false;
  /** When what an exponent gives twinkles: as if at random, over 0. */
  const twinkleOf = (exponent: number) =>
    Math.abs(Math.sin(exponent * 127.1) * 4375.85) % 1000;

  /** The pixels between the rows stacked on the number line. */
  const laneHeight = 18;

  /** The lines of a number line's arrowhead at its end, as offsets. */
  const arrow = [
    [-9, 6],
    [0, 0],
    [-9, -6],
  ] as const;

  /** Each row's set of numbers on the number line, for frame `f`. */
  function drawLine(f: Frame) {
    const shapes = new Shapes([f.x, 0, 0], f.scale);
    const half = f.width / 2 / f.scale;
    const place = (x: number, lane: number, px = 0, py = 0) =>
      [x - f.x + px / f.scale, 0, (lane * laneHeight + py) / f.scale] as [
        number,
        number,
        number,
      ];
    // Rows with intervals are stacked up from the line, so none hides
    // another. Rows of only points are on the line itself.
    let lanes = 0;
    lineMarked = [];
    const { range, sets } = lineShown ?? noLine;
    for (const { item, sample } of recolored(sets)) {
      const { intervals, numbers, crowded, dense } = sample;
      const isLong = intervals.length + crowded.length + dense.length > 0;
      const lane = isLong ? lanes++ : 0;
      const { color, row } = item;
      const style = { color: colorOf(color), width: 5 };
      const [left, right] = [f.x - half, f.x + half];
      const draw = (from: number, to: number, style: LineStyle) => {
        if (to < left || from > right) return;
        const ends = [Math.max(from, left), Math.min(to, right)] as const;
        shapes.line([place(ends[0], lane), place(ends[1], lane)], style);
      };
      // What there's only some of, or too much of to tell apart, is lighter.
      for (const [from, to] of [
        ...crowded,
        ...dense.map((part) => [part.from, part.to] as const),
      ]) {
        draw(from, to, { ...style, color: colorOf(color, 0.45) });
      }
      const dot = (x: number, included: boolean, exact: Node | undefined) => {
        shapes.disc(place(x, lane), {
          radius: 6,
          fill: colorOf(included ? color : theme.paper),
          stroke: { color: colorOf(color), width: curveWidth },
        });
        lineMarked.push({ row, x, exact, lane });
      };
      for (const { from, to } of intervals) {
        draw(from, to, style);
        // One that was still going where the looking stopped goes on too.
        for (const [goesOn, edge, way] of [
          [from <= range.from, left, -1],
          [to >= range.to, right, 1],
        ] as const) {
          if (!goesOn) continue;
          shapes.line(
            arrow.map(([px, py]) => place(edge, lane, way * (px - 3), py)),
            { ...style, width: 3 },
          );
        }
      }
      for (const { from, to, ...ends } of intervals) {
        const { fromIncluded, toIncluded, exactFrom, exactTo } = ends;
        if (Number.isFinite(from) && fromIncluded !== undefined) {
          dot(from, fromIncluded, exactFrom);
        }
        if (Number.isFinite(to) && toIncluded !== undefined) {
          dot(to, toIncluded, exactTo);
        }
      }
      for (const { at, exact } of numbers) dot(at, true, exact);
    }
    layers!.line.set(shapes);
  }

  /** What dense curves and regions shimmer with, as last worked out. */
  let shimmering: {
    frame: Frame;
    lines: ShimmerLine[];
    regions: ShimmerRegion[];
  } = $state.raw({ frame, lines: [], regions: [] });
  /** Whether the plane it's on is seen at all, which it isn't in 1D or 3D. */
  let shimmerSeen = $state(true);

  /** What fulfilled of `work`, leaving out what failed. */
  async function settled<T>(work: Promise<T>[]): Promise<T[]> {
    return (await Promise.allSettled(work)).flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
  }

  /**
   * What the graph was last drawn from past the screen, when immersed or as
   * the camera moves, to tell a change.
   */
  let farDrawn: unknown[] | undefined;

  /** Works out the sets on the number line, in the workers. */
  async function workOutLine() {
    // As far again past each side of the screen, to drag into view.
    const { x, scale } = view;
    const range = { from: x - width / scale, to: x + width / scale };
    const sets = await settled(
      wanted.sets.map(async (item) => {
        const rough = roughnessOf(item);
        const sample = await workedOut(item, compileSet, range, rough, (s) =>
          s([range.from, range.to], rough / scale),
        );
        return { item, sample };
      }),
    );
    if (destroyed) return;
    lineShown = {
      range,
      sets: sets.filter(({ item }) => rowColors.has(item.row)),
    };
    compose();
  }

  /** Works out all the graph shows, in the workers, then draws it. */
  async function render() {
    if (!layers || width === 0 || destroyed) return;
    if (dimension === 1) {
      await workOutLine();
      // No curves show once the camera is there.
      if (!move || destroyed) {
        forgetUnwanted();
        clearTimeout(staleTimer);
        staleTimer = undefined;
        watchForStale();
        return;
      }
    }
    const inSpace = dimension === 3;
    const wide = inSpace && immersive;
    // What's drawn far off stays until the camera is out of the fog.
    if (!wide && surfacesReach === undefined && pose.immersion > 0) return;
    const near = { ...view, z: 0, width, height };
    const f = wide ? wideFrame() : (movingFrame() ?? near);
    // Flying needs nothing new until it's far enough for a new wide frame.
    const items = wanted;
    const now = [items, dimension, JSON.stringify(f)];
    const far = f !== near;
    if (far && now.every((part, i) => part === farDrawn?.[i])) return;
    const since = performance.now();
    const seen = [f, near, wide];
    const [
      curvesDrawn,
      regionsDrawn,
      surfacesDrawn,
      fillingsDrawn,
      sheetsDrawn,
    ] = await Promise.all([
      settled(
        items.curves.map(async (item): Promise<Drawn> => {
          const { along } = item.part;
          const [from, to] = onScreenRange(f, along);
          // What's dense shimmers only in a frame the size of the screen.
          const [nearFrom, nearTo] = onScreenRange(near, along);
          const found = await workedOut(
            item,
            compileCurve,
            seen,
            1,
            async (c) => {
              const [sample, dense, keyPoints] = await Promise.all([
                c.sample
                  ? c
                      .sample({ [along]: [from, to] }, curveStep / f.scale)
                      .catch((error: unknown) => {
                        // Too much to work out so far: what's on screen will do.
                        if (wide || !far) throw error;
                        return c.sample!(
                          { [along]: [nearFrom, nearTo] },
                          curveStep / near.scale,
                        );
                      })
                  : noSample,
                Promise.all(
                  c.dense.map((s) =>
                    s({ [along]: [nearFrom, nearTo] }, 0.5 / near.scale),
                  ),
                ),
                wide
                  ? undefined
                  : c.keyPoints?.(
                      { [along]: [nearFrom, nearTo] },
                      1 / near.scale,
                    ),
              ]);
              const strokes =
                c.boundary &&
                (await boundaryStrokes(c.boundary, sample, along, f));
              return { sample, dense, keyPoints, strokes };
            },
          );
          return { item, ...found };
        }),
      ),
      settled(
        items.regions.map(async (item) => {
          const rough = roughnessOf(item);
          const found = await workedOut(
            item,
            compileRegion,
            seen,
            rough,
            async (r) => {
              const [sample, dense, keyPoints] = await Promise.all([
                wide || !far
                  ? regionIn(r, f, rough)
                  : regionAround(r, f, near, rough),
                denseRegion(r, near),
                wide
                  ? undefined
                  : r.keyPoints?.(rangesOf(near), (4 * rough) / near.scale),
              ]);
              return { sample, dense, keyPoints };
            },
          );
          return { item, ...found };
        }),
      ),
      settled(
        (inSpace ? items.surfaces : []).map(async (item) => {
          const rough = roughnessOf(item);
          const found = await workedOut(
            item,
            compileSurface,
            seen,
            rough,
            async (s) => {
              const { axis } = item.part;
              return {
                samples: !s.sample
                  ? []
                  : wide
                    ? await surfaceAround(s.sample, axis, f)
                    : [await surfaceInBall(s.sample, axis, near, rough)],
                dense: s.dense
                  ? await denseSurfaceIn(s.dense, axis, wide ? f : near, wide)
                  : [],
              };
            },
          );
          return { item, ...found };
        }),
      ),
      settled(
        (inSpace ? items.fillings : []).map(async (item) => {
          const rough = roughnessOf(item);
          const found = await workedOut(
            item,
            compileFilling,
            seen,
            rough,
            (s) => solidIn(s, wide ? f : near, wide, rough),
          );
          return { item, ...found };
        }),
      ),
      settled(
        (inSpace ? items.sheets : []).map(async (item) => ({
          item,
          sheets: await workedOut(
            item,
            compileSheets,
            seen,
            1,
            async (sample) =>
              sample ? sheetsIn(sample, wide ? f : near, wide) : [],
          ),
        })),
      ),
    ]);
    forgetUnwanted();
    if (destroyed) return;
    // Not wanted if the camera has set off out of the fog, or into it.
    if (wide !== (dimension === 3 && immersive)) return;
    // If an expression has changed meanwhile, this is still newer than what's
    // drawn, and another is coming. But a row with nothing to draw now stays
    // empty.
    const remaining = <T extends { item: Item<unknown> }>(found: T[]) =>
      found.filter(({ item }) => rowColors.has(item.row));
    const curves = remaining(curvesDrawn);
    planeShown = { f, near, curves, regions: remaining(regionsDrawn) };
    showPlane();
    if (inSpace) {
      const spaceLeft = dimension === 3;
      spaceShown = {
        f: wide ? f : near,
        wide,
        curves,
        regions: remaining(regionsDrawn).filter(({ item }) => item.part.curve),
        surfaces: spaceLeft ? remaining(surfacesDrawn) : surfacesDrawn,
        fillings: spaceLeft ? remaining(fillingsDrawn) : fillingsDrawn,
        sheets: spaceLeft ? remaining(sheetsDrawn) : sheetsDrawn,
      };
      showSpace();
    }
    farDrawn = far ? now : undefined;
    lastTook = performance.now() - since;
    clearTimeout(staleTimer);
    staleTimer = undefined;
    watchForStale();
  }

  /** The view the shimmer was last drawn for. */
  let shimmerFrame: Frame | undefined;
  /** The key points whose coordinates show, as last found. */
  let shownMarks: (Marked & { id: number })[] = [];

  /**
   * Draws the regions and curves worked out for `f`. As the view moves they
   * stay where they are on the graph, until the drawing of the new view is
   * ready.
   */
  function draw(
    f: Frame,
    drawn: readonly Drawn[],
    regionsDrawn: PlaneDrawing["regions"],
    denseFrame: Frame,
  ) {
    frame = f;
    const shapes = new Shapes([f.x, f.y, 0], f.scale);
    const swept = new Shapes([f.x, f.y, 0], f.scale);
    const shapesOf = (c: Item<Curve>) =>
      sweeps(c.part) || c.part.boundary ? swept : shapes;
    for (const { item: region, sample } of regionsDrawn) {
      const stays = region.part.flat && !region.part.dense;
      drawRegion(stays ? shapes : swept, region, sample);
    }
    for (const { item: c, sample, dense } of drawn) {
      drawAsymptotes(shapesOf(c), sample.asymptotes, c.part.along);
      for (const d of dense) {
        drawAsymptotes(shapes, d.asymptotes, c.part.along);
      }
    }
    for (const { item: c, sample, strokes } of drawn) {
      drawCurve(shapesOf(c), c.part, sample, c.color, strokes);
    }
    for (const [i, { item: c, sample }] of drawn.entries()) {
      // Two ends that meet need no dot. A lone point needs one, but only one:
      // both halves of x² + y² = 0 have it.
      const joined = (dot: CurveDot) => {
        const [px, py] = onScreen(dot, c.part.along);
        const lone = isLone(sample, dot);
        return drawn.some(
          (other, k) =>
            k !== i &&
            other.item.row === c.row &&
            other.sample.dots.some((d) => {
              const [qx, qy] = onScreen(d, other.item.part.along);
              if (Math.hypot(px - qx, py - qy) >= 1) return false;
              return !isLone(other.sample, d) || (lone && k < i);
            }),
        );
      };
      drawMarks(shapesOf(c), sample, c.part.along, c.color, joined);
    }
    layers!.plane.set(shapes);
    layers!.curves.set(swept);
    marked = keyPointsOnScreen(drawn, regionsDrawn);
    findPlaneInView(drawn, regionsDrawn, denseFrame);
    shownMarks = pinned.flatMap((pin) => {
      const found = marked
        .filter((m) => m.row === pin.row && near(m, pin.x, pin.y, 6))
        .sort(
          (a, b) =>
            Math.hypot(a.x - pin.x, a.y - pin.y) -
            Math.hypot(b.x - pin.x, b.y - pin.y),
        )[0];
      if (!found) return [];
      // Mutated in place, not reassigned, so this doesn't draw again.
      pin.x = found.x;
      pin.y = found.y;
      return [{ ...found, id: pin.id }];
    });
    const denseRegions = regionsDrawn.flatMap(({ item: r, dense }) =>
      dense
        ? [{ relation: r.part.relation, drawn: { ...dense, color: r.color } }]
        : [],
    );
    frame = shimmerFrame = denseFrame;
    shimmering = {
      frame: denseFrame,
      lines: denseLines(drawn, denseRegions),
      regions: denseRegions.map((r) => r.drawn),
    };
  }

  /** Where the camera is now. */
  let pose: Pose = poseOf(2, defaultOrbit);
  /** The camera's move under way: where it set out from, and when. */
  let move: { from: Pose; since: number; swing: number } | undefined;
  let shownDimension: Dimension = 2;
  let shownImmersive = false;

  /** How long the camera takes to move between dimensions, in ms. */
  const moveTime = 1100;

  // A new dimension sets the camera moving from wherever it is, as going in
  // among a 3D graph or out again does.
  $effect(() => {
    const to = dimension;
    const immersed = to === 3 && immersive;
    untrack(() => {
      if (to === shownDimension && immersed === shownImmersive) return;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Between 1D and 2D, neither with perspective, some on the way shows
      // the plane turning rather than shrinking.
      const swing = to !== 3 && shownDimension !== 3 ? 0.9 : 0;
      move = still
        ? undefined
        : { from: pose, since: performance.now(), swing };
      shownDimension = to;
      shownImmersive = immersed;
      if (!immersed) {
        immersive = false;
        release();
        view.z = 0;
      }
      compose();
      queueMicrotask(redraw);
    });
  });

  /** Whether the camera is on its way into 3D or out of it. */
  const crossing = () =>
    move !== undefined && (shownDimension === 3 || move.from.space > 0);

  /**
   * The frame to work the plane out for while the camera moves, if it does. As
   * the plane tilts, more of it comes into view than was on screen, as far as
   * the ball reaches, or between 1D and 2D, as far as the fog does.
   */
  function movingFrame(): Frame | undefined {
    if (!move) return undefined;
    const toFog = move.swing > 0 || move.from.open > 0;
    const reach = toFog ? fogEnd : widestRadius({ ...view, width, height });
    const size = Math.ceil(2 * reach);
    return { ...view, z: 0, width: size, height: size };
  }

  /** Moves the camera to where it is now. */
  function moveCamera() {
    const to = poseOf(shownDimension, orbit, shownImmersive, view.z);
    const t = move ? (performance.now() - move.since) / moveTime : 1;
    if (!move || t >= 1) {
      // What was drawn past the edges, or far off in the fog, can be let go of.
      const outOfFog = pose.immersion > 0 && to.immersion === 0;
      const letGo = crossing() || move?.swing || outOfFog;
      move = undefined;
      pose = to;
      if (letGo) queueMicrotask(redraw);
      return;
    }
    const part = between(move.from, to, smoothstep(0, 1, t));
    const swing = move.swing * Math.sin(Math.PI * Math.max(t, 0)) ** 2;
    pose = {
      ...part,
      perspective: Math.min(part.perspective + swing, 1),
      // Turning, the plane goes on into the fog.
      ...(move.swing > 0 && { open: 1 }),
    };
  }

  let composing = 0;

  /** Whether whoever is looking prefers that nothing moves on its own. */
  const holdsStill = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Shows the live view in the next frame. */
  function compose() {
    if (composing || destroyed) return;
    composing = requestAnimationFrame((now) => {
      composing = 0;
      const flying = fly(now);
      const zoomed = zoomOn();
      moveCamera();
      show();
      const twinkles = twinkling && pose.space > 0 && !holdsStill();
      if (move || flying || zoomed || twinkles) compose();
    });
  }

  /**
   * The canvas for the live view, at once: the grid and axes, what was last
   * drawn, where it is from the camera now, and on top the key points,
   * points and labels, which need no math to place.
   */
  function show() {
    if (!renderer || !layers || width === 0) return;
    frame = { ...view, z: pose.z, width, height };
    const ratio = window.devicePixelRatio || 1;
    const camera = cameraOf(frame, pose);
    const { line, space } = pose;
    const grid = axes(camera, ratio, theme);
    layers.axes.set(grid.shapes);

    const marks = new Shapes([frame.x, frame.y, 0], frame.scale);
    // Key points are for the plane alone.
    if (line === 0 && space === 0) {
      for (const m of marked) {
        const isShown = shownMarks.some((s) => s.x === m.x && s.y === m.y);
        drawKeyPoint(marks, m, isShown);
      }
    }
    for (const { point, color } of points) drawPoint(marks, point, color);
    if (shownDimension === 3) {
      for (const { point, color } of spacePoints) {
        // A line down to the plane shows where in space the point is.
        const [x, y] = [point.x - frame.x, point.y - frame.y];
        marks.line(
          [
            [x, y, 0],
            [x, y, point.z],
          ],
          { color: colorOf(color, 0.6), width: 1.5, dash: [4, 4] },
        );
        drawPoint(marks, point, color);
      }
    }
    layers.marks.set(marks);
    findOutOfView();
    if (shownDimension === 1) drawLine(frame);

    const { plane } = camera;
    const flat = { opacity: plane, clipped: true, plane: true };
    // Gone by the time the surfaces it sweeps out are all there.
    const leaving = 1 - smoothstep(0.05, 0.8, space);
    renderer.draw(
      camera,
      [
        { layer: layers.axes, opacity: 1, plane: true },
        { layer: layers.plane, ...flat },
        { layer: layers.curves, ...flat, opacity: plane * leaving },
        { layer: layers.marks, ...flat, rise: space },
        {
          layer: layers.space,
          opacity: smoothstep(0.05, 0.8, space),
          rise: space,
          clipped: true,
          ...(surfacesReach && { reach: ballRadius(frame) / frame.scale }),
        },
        { layer: layers.line, opacity: smoothstep(0.55, 1, line) },
      ],
      majorStep(frame.scale),
      minorsIn(majorStep(frame.scale)),
      ratio,
      holdsStill() ? 0 : (performance.now() / 1000) % 10_000,
      theme,
    );
    if (fadeCovered(grid.labels)) compose();
    if (changeSides(grid.labels)) compose();
    writeLabels(grid.labels, ratio);
    void findCovered(grid.labels);
    placeShimmer(camera, plane * leaving);
    labels =
      line === 0 && space === 0
        ? shownMarks.map((m) => ({
            ...m,
            left: toScreenX(m.x),
            top: toScreenY(m.y),
          }))
        : line === 1 && shownDimension === 1
          ? lineLabels()
          : [];
  }

  /** Where a number marked on the number line is on screen. */
  const lineMarkAt = ({ x, lane }: LineMark): [number, number] => [
    toScreenX(x),
    height / 2 - lane * laneHeight,
  ];

  /** The numbers on the number line whose values are shown. */
  function lineLabels(): typeof labels {
    return linePinned.flatMap((pin) => {
      const away = (m: LineMark) => Math.abs(toScreenX(m.x) - toScreenX(pin.x));
      const found = lineMarked
        .filter((m) => m.row === pin.row && away(m) < 6)
        .sort((a, b) => away(a) - away(b))[0];
      if (!found) return [];
      // Mutated in place, as a key point's is, so it follows a slider.
      pin.x = found.x;
      const [left, top] = lineMarkAt(found);
      const { row, x, exact } = found;
      return [{ id: pin.id, row, x, exactX: exact, left, top }];
    });
  }

  /**
   * How much each of the axes' labels shows for the surfaces in front of it,
   * by what it labels, and how much it should, which it fades to.
   */
  let uncovered = new Map<string, { shown: number; to: number }>();
  let fadedAt = 0;
  /** Whether the view has changed since the labels were last looked for. */
  let lookAgain = false;
  let looking = false;

  /** Fades the labels surfaces hide. Whether any is still fading. */
  function fadeCovered(labels: readonly Label[]): boolean {
    const now = performance.now();
    const eased = 1 - Math.exp(-Math.min(now - fadedAt, 50) / 70);
    fadedAt = now;
    let fading = false;
    const next: typeof uncovered = new Map();
    for (const { of } of labels) {
      // The plane's labels are all in view, and a new one in space isn't
      // shown until it's known to be.
      const flat = pose.space === 0;
      const label = uncovered.get(of) ?? { shown: 0, to: 0 };
      if (flat) label.shown = label.to = 1;
      const left = label.to - label.shown;
      label.shown =
        Math.abs(left) < 0.02 ? label.to : label.shown + left * eased;
      if (label.shown !== label.to) fading = true;
      next.set(of, label);
    }
    uncovered = next;
    return fading;
  }

  /** Which side of its axis each label is on, from -1 to 1 as it changes. */
  let sides = new Map<string, number>();
  let sidesAt = 0;
  /** How long a label takes to change sides, in ms. */
  const sideTime = 140;

  /** Moves labels to the sides they should be on. Whether any still is. */
  function changeSides(labels: readonly Label[]): boolean {
    const now = performance.now();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const most = still ? 2 : (2 * Math.min(now - sidesAt, 50)) / sideTime;
    sidesAt = now;
    let changing = false;
    const next: typeof sides = new Map();
    for (const { of, side } of labels) {
      const was = sides.get(of) ?? side;
      const left = side - was;
      const is = was + Math.sign(left) * Math.min(Math.abs(left), most);
      if (is !== side) changing = true;
      next.set(of, is);
    }
    sides = next;
    return changing;
  }

  /** Finds which labels surfaces hide in the view just drawn. */
  async function findCovered(labels: readonly Label[]) {
    if (!renderer || pose.space === 0) return;
    if (looking) {
      lookAgain = true;
      return;
    }
    looking = true;
    lookAgain = false;
    const found = await renderer.visible(labels.map(({ at }) => at));
    looking = false;
    if (!found) return;
    let changed = false;
    for (const [i, { of }] of labels.entries()) {
      const label = uncovered.get(of);
      if (!label || found[i] === undefined) continue;
      const to = smoothstep(0.3, 0.7, found[i]);
      if (to !== label.to) changed = true;
      label.to = to;
    }
    if (changed || lookAgain) compose();
  }

  /** Writes the axes' numbers and names over the graph. */
  function writeLabels(labels: readonly Label[], ratio: number) {
    if (!labelCanvas) return;
    const ctx = fitCanvas(labelCanvas, width, height, ratio);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const {
      text,
      side,
      across,
      opacity: most,
      axis,
      of,
      ...on
    } of labels) {
      const opacity = most * (uncovered.get(of)?.shown ?? 1);
      if (opacity < 0.01) continue;
      // Partway from one side of its axis to the other, eased at both ends.
      const now = sides.get(of) ?? side;
      const moved = 2 * smoothstep(-1, 1, now) - 1 - side;
      const [x, y] = [on.x + across[0] * moved, on.y + across[1] * moved];
      ctx.globalAlpha = opacity;
      ctx.fillStyle = axis ? theme.names : theme.numbers;
      ctx.font = axis
        ? "italic 600 16px 'STIX Two Text', Georgia, serif"
        : "12px system-ui, sans-serif";
      // Surfaces can be behind a number in space, so it has an
      // outline of the paper's color.
      if (pose.space > 0) {
        ctx.globalAlpha = 0.8 * opacity * pose.space;
        ctx.strokeStyle = theme.paper;
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.strokeText(text, x, y);
        ctx.globalAlpha = opacity;
      }
      ctx.fillText(text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Lays the shimmer's canvas on the plane as the camera sees it, kept to
   * what's drawn of the plane.
   */
  function placeShimmer(camera: Camera, opacity: number) {
    if (!shimmerCanvas || !shimmerFrame) return;
    const f = shimmerFrame;
    const at = (px: number, py: number) =>
      camera.homogeneous([
        graphX(f, px) - camera.frame.x,
        graphY(f, py) - camera.frame.y,
        -camera.frame.z,
      ]);
    // Linear in the canvas's own pixels, as a CSS matrix is.
    const corner = at(0, 0);
    const [right, down] = [at(1, 0), at(0, 1)].map((p) =>
      p.map((value, i) => value - corner[i]!),
    ) as [number[], number[]];
    const { style } = shimmerCanvas;
    shimmerSeen = opacity > 0;
    style.visibility = shimmerSeen ? "visible" : "hidden";
    style.opacity = String(opacity);
    style.transformOrigin = "0 0";
    style.transform = `matrix3d(${[
      ...[right[0], right[1], 0, right[2]],
      ...[down[0], down[1], 0, down[2]],
      ...[0, 0, 1, 0],
      ...[corner[0], corner[1], 0, corner[2]],
    ].join()})`;
    // It fades as the plane does, in a circle where the ball meets it. It
    // goes no further than the screen when the camera is immersed.
    const { x, y } = camera.frame;
    const most = Math.min(f.width, f.height) / 2 / camera.radius / f.scale;
    const part = camera.pose.immersion > 0 ? Math.min(most, 1) : 1;
    const [from, to] = [camera.fadeStart, camera.radius].map(
      (radius) => `${radius * part * f.scale}px`,
    );
    // Toward 1D it fades from the x-axis outward too.
    const axis = screenY(f, y + camera.axisY);
    const [shows, gone] = camera.strip.map((away) => away * f.scale);
    const masks = [
      camera.pose.space > 0 &&
        `radial-gradient(circle at ${screenX(f, x)}px ${screenY(f, y)}px, #000 ${from}, transparent ${to})`,
      camera.pose.line > 0 &&
        `linear-gradient(transparent ${axis - gone!}px, #000 ${axis - shows!}px, #000 ${axis + shows!}px, transparent ${axis + gone!}px)`,
    ].filter((mask) => mask !== false);
    style.maskImage = masks.join();
    style.maskComposite = "intersect";
  }

  /** Whether a drawing is under way, and whether another is wanted after. */
  let rendering = false;
  let again = false;

  /** Draws the latest view, after the drawing under way if there is one. */
  function redraw() {
    if (rendering) {
      again = true;
      return;
    }
    rendering = true;
    void (async () => {
      try {
        do {
          again = false;
          await render();
        } while (again);
      } finally {
        rendering = false;
      }
    })();
  }

  // A pan or zoom shows at once, from the last drawing, and asks the workers
  // for a drawing of the new view.
  $effect(() => {
    (void view.x,
      view.y,
      view.z,
      view.scale,
      width,
      height,
      canvas,
      shimmerCanvas);
    (void points, spacePoints, lines, labelCanvas);
    compose();
    // After this effect, so what the drawing sets isn't read by it.
    queueMicrotask(redraw);
  });

  // Turning a 3D graph needs nothing new worked out.
  $effect(() => {
    (void orbit.turn, orbit.tilt);
    compose();
  });

  /** What each key does while the mouse is captured: right, forward and up. */
  const flights: Record<string, Vec3> = {
    KeyW: [0, 1, 0],
    ArrowUp: [0, 1, 0],
    KeyS: [0, -1, 0],
    ArrowDown: [0, -1, 0],
    KeyA: [-1, 0, 0],
    ArrowLeft: [-1, 0, 0],
    KeyD: [1, 0, 0],
    ArrowRight: [1, 0, 0],
    KeyE: [0, 0, 1],
    Space: [0, 0, 1],
    KeyQ: [0, 0, -1],
    ShiftLeft: [0, 0, -1],
    ShiftRight: [0, 0, -1],
  };
  /** How fast the camera flies, in pixels at the middle's scale a second. */
  const flightSpeed = 450;
  /** The flying keys held down, by their place on the keyboard, since when. */
  const keysDown = new Map<string, number>();
  /** How long a press counts for at least, so a tap moves a little, in ms. */
  const shortestPress = 100;
  /** The keys it's going faster for, from a double tap until let go. */
  const fastKeys = new Set<string>();
  /** The longest from one tap to the next in a double tap, in ms. */
  const doubleTap = 300;
  /** The last direction tapped, and when. */
  let tapped = { way: "", at: -Infinity };
  /** In pixels a second along each axis. */
  let velocity: [number, number, number] = [0, 0, 0];
  let flownAt = 0;

  /** Flies on for the time since the last frame. Whether it's still going. */
  function fly(now: number): boolean {
    const passed = Math.min((now - flownAt) / 1000, 0.05);
    flownAt = now;
    if (!shownImmersive) return false;
    const { right, toCamera } = directionsOf(orbit);
    const wanted = [0, 0, 0];
    let speed = flightSpeed;
    for (const key of keysDown.keys()) {
      // A fast key's direction is most of the way it goes, beside another's.
      const times = fastKeys.has(key) ? 4 : 1;
      speed = Math.max(speed, flightSpeed * times);
      const [across, forward, up] = flights[key]!.map((v) => v * times) as [
        number,
        number,
        number,
      ];
      for (let i = 0; i < 3; i++) {
        wanted[i]! += across * right[i]! - forward * toCamera[i]!;
      }
      wanted[2]! += up;
    }
    const size = Math.hypot(...wanted);
    const rate = size > 0 ? speed / size : 0;
    // It speeds up and slows down over about a fifth of a second.
    const eased = 1 - Math.exp(-passed * 12);
    velocity = velocity.map(
      (v, i) => v + (wanted[i]! * rate - v) * eased,
    ) as typeof velocity;
    if (keysDown.size === 0 && Math.hypot(...velocity) < 3) {
      velocity = [0, 0, 0];
      return false;
    }
    view.x += (velocity[0] * passed) / view.scale;
    view.y += (velocity[1] * passed) / view.scale;
    view.z += (velocity[2] * passed) / view.scale;
    return true;
  }

  function keydown(event: KeyboardEvent) {
    if (!captured || !(event.code in flights)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTyping(event.target as HTMLElement)) return;
    event.preventDefault();
    if (!event.repeat) {
      const now = performance.now();
      const way = flights[event.code]!.join();
      if (way === tapped.way && now - tapped.at < doubleTap) {
        fastKeys.add(event.code);
      } else fastKeys.delete(event.code);
      tapped = { way, at: now };
    }
    if (keysDown.size === 0) flownAt = performance.now();
    if (!event.repeat) keysDown.set(event.code, performance.now());
    compose();
  }
  function keyup(event: KeyboardEvent) {
    fastKeys.delete(event.code);
    const since = keysDown.get(event.code);
    if (since !== undefined) {
      const left = shortestPress - (performance.now() - since);
      // Unless it's been pressed again by then.
      const release = () => {
        if (keysDown.get(event.code) === since) keysDown.delete(event.code);
      };
      if (left > 0) setTimeout(release, left);
      else release();
    }
    // A Mac doesn't tell of keys let go while Command is held.
    if (event.key === "Meta") keysDown.clear();
  }
  const isTyping = (target: HTMLElement) =>
    target.isContentEditable || target.matches("input, textarea, select");

  // A key point shown or hidden draws again.
  $effect(() => {
    (void pinned, linePinned);
    compose();
    queueMicrotask(redraw);
  });

  /**
   * Each dense curve's pieces on screen, as polylines, each that bounds one
   * of `regions` (by its relation) linked to it and the branch it bounds.
   */
  function denseLines(
    drawn: readonly Drawn[],
    regions: readonly { relation: Node }[],
  ): ShimmerLine[] {
    const lines: ShimmerLine[] = [];
    for (const { item, dense } of drawn) {
      const { part: curve, color } = item;
      const region = regions.findIndex((r) => r.relation === curve.boundary);
      for (const [branch, sample] of dense.entries()) {
        for (const piece of [...sample.pieces, ...threaded(sample)]) {
          const points: [number, number][] = [];
          for (const { t, v } of piece) {
            if (Number.isNaN(v)) continue;
            const p = curve.along === "x" ? toScreenX(t) : toScreenY(t);
            const q = across(v, curve.along);
            points.push(curve.along === "x" ? [p, q] : [q, p]);
          }
          lines.push({
            points,
            color,
            open: curve.open,
            ...(region >= 0 && { bounds: { region, branch } }),
          });
        }
      }
    }
    return lines;
  }

  // Dense curves shimmer on a canvas of their own, redrawn as the view
  // moves.
  $effect(() => {
    if (!shimmerCanvas || !shimmerSeen) return;
    if (shimmering.frame.width === 0) return;
    const { frame: f, lines, regions } = shimmering;
    return shimmer(shimmerCanvas, f.width, f.height, lines, regions);
  });

  let dragFrom:
    | {
        px: number;
        py: number;
        x: number;
        y: number;
        turn: number;
        tilt: number;
        /** Whether it turns the graph or moves it. */
        does: "turn" | "move";
      }
    | undefined;
  /** Whether the pointer has moved far enough since it went down to drag. */
  let dragged = false;

  /** The key point drawn nearest the pointer, within reach of a click. */
  function keyPointAt(event: PointerEvent): Marked | undefined {
    if (dimension !== 2) return undefined;
    const rect = canvas!.getBoundingClientRect();
    const [x, y] = [
      toGraphX(event.clientX - rect.left),
      toGraphY(event.clientY - rect.top),
    ];
    return marked
      .filter((m) => near(m, x, y, 10))
      .sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0];
  }

  /** The number marked on the number line nearest the pointer, in the same way. */
  function lineMarkNear(event: PointerEvent): LineMark | undefined {
    if (dimension !== 1) return undefined;
    const rect = canvas!.getBoundingClientRect();
    const away = (m: LineMark) => {
      const [x, y] = lineMarkAt(m);
      return Math.hypot(
        x - (event.clientX - rect.left),
        y - (event.clientY - rect.top),
      );
    };
    return lineMarked
      .filter((m) => away(m) < 10)
      .sort((a, b) => away(a) - away(b))[0];
  }

  /** How far moving the mouse a pixel turns the camera, in radians. */
  const lookPerPixel = 0.0025;

  /** Whether the browser just wouldn't let the mouse be captured. */
  let refused = $state(false);
  /** How long to say so for, in ms. */
  const refusedTime = 6000;

  $effect(() => {
    const changed = () => {
      captured = !!canvas && document.pointerLockElement === canvas;
      if (!captured) {
        // The camera stops at once.
        keysDown.clear();
        fastKeys.clear();
        velocity = [0, 0, 0];
        return;
      }
      refused = false;
      // So that keys fly, rather than going to what was clicked or typed in.
      canvas!.focus({ preventScroll: true });
    };
    // As when it's too soon after Esc, or the page isn't allowed to.
    const failed = () => (refused = true);
    document.addEventListener("pointerlockchange", changed);
    document.addEventListener("pointerlockerror", failed);
    return () => {
      document.removeEventListener("pointerlockchange", changed);
      document.removeEventListener("pointerlockerror", failed);
    };
  });
  $effect(() => {
    if (!refused) return;
    const timer = setTimeout(() => (refused = false), refusedTime);
    return () => clearTimeout(timer);
  });

  /** Captures the mouse, if the browser lets it be. */
  function capture() {
    if (!canvas!.requestPointerLock) {
      refused = true;
      return;
    }
    // Some browsers return a promise too, but all send the events.
    Promise.resolve(canvas!.requestPointerLock()).catch(() => undefined);
  }
  function release() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  /** Turns the graph to these angles, or the camera when immersed. */
  function turnTo(turn: number, tilt: number) {
    const turned = {
      turn: turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI)),
      tilt: Math.min(Math.max(tilt, 0), Math.PI),
    };
    if (immersive) {
      // The camera stays where it is, and the middle of its view moves.
      const now = { ...view, width, height };
      Object.assign(view, middleFrom(eyeOf(now, orbit), now, turned));
    }
    orbit = turned;
  }

  function pointerdown(event: PointerEvent) {
    if (immersive) return;
    canvas!.setPointerCapture(event.pointerId);
    dragFrom = {
      px: event.clientX,
      py: event.clientY,
      x: view.x,
      y: view.y,
      turn: orbit.turn,
      tilt: orbit.tilt,
      does: dimension !== 3 || event.shiftKey ? "move" : "turn",
    };
    dragged = false;
  }
  function pointermove(event: PointerEvent) {
    if (immersive) {
      canvas!.style.cursor = "pointer";
      if (!captured) return;
      turnTo(
        orbit.turn + event.movementX * lookPerPixel,
        orbit.tilt - event.movementY * lookPerPixel,
      );
      return;
    }
    if (!dragFrom) {
      const over = keyPointAt(event) ?? lineMarkNear(event);
      canvas!.style.cursor = over ? "pointer" : "";
      return;
    }
    const moved = Math.hypot(
      event.clientX - dragFrom.px,
      event.clientY - dragFrom.py,
    );
    if (moved > 3) dragged = true;
    if (!dragged) return;
    const [dx, dy] = [event.clientX - dragFrom.px, event.clientY - dragFrom.py];
    if (dragFrom.does === "turn") {
      turnTo(dragFrom.turn + dx * 0.008, dragFrom.tilt - dy * 0.008);
      return;
    }
    if (dimension === 1) {
      view.x = dragFrom.x - dx / view.scale;
      return;
    }
    // In 3D the plane moves the way it lies on screen.
    const turn = dimension === 3 ? orbit.turn : 0;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    view.x = dragFrom.x - (dx * cos - dy * sin) / view.scale;
    view.y = dragFrom.y + (dx * sin + dy * cos) / view.scale;
  }
  /** Ends a drag, or shows or hides a clicked key point's coordinates. */
  function pointerup(event: PointerEvent) {
    const clicked = dragFrom && !dragged;
    dragFrom = undefined;
    if (!clicked) return;
    const number = lineMarkNear(event);
    if (number) {
      const { row, x } = number;
      const isIt = (p: { row: number; x: number }) =>
        p.row === row && Math.abs(toScreenX(p.x) - toScreenX(x)) < 1;
      linePinned = linePinned.some(isIt)
        ? linePinned.filter((p) => !isIt(p))
        : [...linePinned, { id: nextPin++, row, x }];
      return;
    }
    const hit = keyPointAt(event);
    if (!hit) return;
    const pin = pinned.find(
      (p) => p.row === hit.row && near(p, hit.x, hit.y, 1),
    );
    pinned = pin
      ? pinned.filter((p) => p !== pin)
      : [...pinned, { id: nextPin++, row: hit.row, x: hit.x, y: hit.y }];
  }
  function pointercancel() {
    dragFrom = undefined;
  }

  const clampScale = (scale: number) => Math.min(Math.max(scale, 1e-3), 1e6);

  /**
   * Zooms by `factor`, keeping the graph point under (px, py) in place, or in
   * 3D the middle of the ball.
   */
  function zoom(factor: number, px = width / 2, py = height / 2) {
    if (dimension === 3) px = width / 2;
    if (dimension !== 2) py = height / 2;
    const now = { ...view, width, height };
    const [x, y] = [graphX(now, px), graphY(now, py)];
    const scale = clampScale(view.scale * factor);
    view = {
      ...view,
      scale,
      x: x - (px - width / 2) / scale,
      y: y + (py - height / 2) / scale,
    };
  }

  /** A zoom under way, from one scale to another. */
  let zooming: { from: number; to: number; since: number } | undefined;
  /** How long a button's zoom takes, in ms. */
  const zoomTime = 180;

  /** Zooms about the middle by `factor`, over a moment. */
  function zoomSmoothly(factor: number) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return zoom(factor);
    }
    // Pressed again on the way, it goes on from there to further.
    const to = clampScale((zooming?.to ?? view.scale) * factor);
    zooming = { from: view.scale, to, since: performance.now() };
    compose();
  }

  /** Zooms on for the time that has passed. Whether it's still going. */
  function zoomOn(): boolean {
    if (!zooming) return false;
    const { from, to, since } = zooming;
    const t = Math.min((performance.now() - since) / zoomTime, 1);
    // Fast at first, so that it answers at once.
    const eased = 1 - (1 - t) ** 3;
    view.scale = t === 1 ? to : from * (to / from) ** eased;
    if (t === 1) zooming = undefined;
    return zooming !== undefined;
  }

  function reset() {
    zooming = undefined;
    view = { x: 0, y: 0, z: 0, scale: 50 };
    orbit = { ...defaultOrbit };
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    if (immersive && !captured) return;
    const rect = canvas!.getBoundingClientRect();
    zooming = undefined;
    zoom(
      Math.exp(-event.deltaY * 0.002),
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  }
</script>

<svelte:window
  onpointerdowncapture={() => (pointerHeld = true)}
  onpointerupcapture={pointerLetGo}
  onpointercancelcapture={pointerLetGo}
  onkeydown={keydown}
  onkeyup={keyup}
  onblur={() => keysDown.clear()}
/>

<div class="graph" bind:clientWidth={width} bind:clientHeight={height}>
  <canvas
    bind:this={canvas}
    tabindex="-1"
    style:width="{width}px"
    style:height="{height}px"
    onpointerdown={pointerdown}
    onpointermove={pointermove}
    onpointerup={pointerup}
    onpointercancel={pointercancel}
    onclick={() => {
      if (immersive && !captured) capture();
    }}
    onwheel={wheel}
  ></canvas>
  <canvas
    class="over"
    bind:this={shimmerCanvas}
    style:width="{width}px"
    style:height="{height}px"
    aria-hidden="true"
  ></canvas>
  <canvas
    class="over"
    bind:this={labelCanvas}
    style:width="{width}px"
    style:height="{height}px"
    aria-hidden="true"
  ></canvas>
  {#if unsupported}
    <p class="unsupported">
      This graph is drawn with WebGPU, which isn't available here. It needs a
      browser with WebGPU, and a page served over HTTPS or from localhost.
    </p>
  {/if}
  {#each labels as label (label.id)}
    <KeyPointLabel
      x={label.x}
      y={label.y}
      exactX={label.exactX}
      exactY={label.exactY}
      left={label.left}
      top={label.top}
    />
  {/each}
  {#if dimension === 3 && immersive}
    {#if captured}<div class="aim"></div>{/if}
    <p class="hint" role="status">
      {#if captured}
        Move the mouse to look around. <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd>
        <kbd>D</kbd> or arrow keys to fly, <kbd>Space</kbd> up,
        <kbd>Shift</kbd> down. Double-tap any of them to go faster, scroll to
        zoom. <kbd>Esc</kbd> to release the mouse.
      {:else if refused}
        The browser didn't let the mouse be captured. If you just pressed
        <kbd>Esc</kbd>, wait a moment and click the graph again.
      {:else}
        Click the graph to look around and fly.
      {/if}
    </p>
  {/if}
  <div class="controls">
    <fieldset class="dimensions">
      <legend>Dimensions</legend>
      {#each [1, 2, 3] as const as choice (choice)}
        <label>
          <input type="radio" value={choice} bind:group={dimension} />
          {choice}D
        </label>
      {/each}
    </fieldset>
    {#if dimension === 3}
      <fieldset class="dimensions">
        <legend>View from</legend>
        {#each [[false, "Snow globe"], [true, "Immersive"]] as const as [value, name] (name)}
          <label>
            <input
              type="radio"
              name="view-from"
              {value}
              bind:group={immersive}
              onchange={() => {
                if (value) capture();
              }}
            />
            {name}
          </label>
        {/each}
      </fieldset>
    {/if}
    <div class="buttons">
      <button
        aria-label="Zoom in"
        title="Zoom in"
        disabled={immersive}
        onclick={() => zoomSmoothly(1.5)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 3v10M3 8h10" />
        </svg>
      </button>
      <button
        aria-label="Zoom out"
        title="Zoom out"
        disabled={immersive}
        onclick={() => zoomSmoothly(1 / 1.5)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
      </button>
    </div>
    <div class="buttons">
      <button
        aria-label="Reset view"
        title="Reset view"
        disabled={immersive}
        onclick={reset}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M2 7.75 8 2.5l6 5.25M3.75 6.5v7h8.5v-7M6.75 13.5V10h2.5v3.5"
          />
        </svg>
      </button>
    </div>
    <div class="buttons">
      <button
        aria-label="Make an image"
        aria-haspopup="dialog"
        title={dimension === 3
          ? "Images can't show 3D graphs yet"
          : "Make an image"}
        disabled={dimension === 3}
        onclick={() => {
          const [across, up] = [
            width / view.scale / 2,
            height / view.scale / 2,
          ];
          onimage({
            x: [view.x - across, view.x + across],
            y: [view.y - up, view.y + up],
          });
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M1.75 5.5a1 1 0 0 1 1-1h2.1l1.1-1.75h4.1l1.1 1.75h2.1a1 1 0 0 1 1 1v6.75a1 1 0 0 1-1 1H2.75a1 1 0 0 1-1-1z"
          />
          <circle cx="8" cy="8.6" r="2.4" />
        </svg>
      </button>
    </div>
  </div>
</div>

<style>
  .graph {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }
  canvas {
    display: block;
    outline: none;
    touch-action: none;
    cursor: grab;
  }
  canvas:active {
    cursor: grabbing;
  }
  .over {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .controls {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.5rem;
  }
  .dimensions {
    display: flex;
    margin: 0;
    padding: 0.125rem;
    border: 1px solid light-dark(#ccc, #757575);
    border-radius: 0.5rem;
    background: light-dark(#f1f1f1, #2e2e2e);
  }
  .dimensions legend,
  .dimensions input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .dimensions label {
    position: relative;
    padding: 0.3rem 0.75rem;
    border-radius: 0.375rem;
    font-size: 0.85rem;
    color: light-dark(#555, #d4d4d4);
    cursor: pointer;
  }
  .dimensions label:hover {
    background: light-dark(rgba(0, 0, 0, 0.06), rgba(255, 255, 255, 0.14));
    color: light-dark(#111, #f5f5f5);
  }
  .dimensions label:active {
    background: light-dark(rgba(0, 0, 0, 0.12), rgba(255, 255, 255, 0.24));
  }
  .dimensions label:has(:checked) {
    background: light-dark(#fff, #626262);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    color: light-dark(#111, #f5f5f5);
  }
  .dimensions label:has(:focus-visible) {
    outline: 2px solid light-dark(#2d70b3, #5a9fe0);
    outline-offset: 1px;
  }
  .unsupported {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    margin: 0;
    padding: 2rem;
    background: light-dark(#fff, #121212);
    text-align: center;
    color: light-dark(#555, #d4d4d4);
  }
  /* Where the camera is headed, while there's no pointer. */
  .aim {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 6px;
    height: 6px;
    border: 1.5px solid #fff;
    border-radius: 50%;
    background: #333;
    translate: -50% -50%;
    pointer-events: none;
  }
  .hint {
    position: absolute;
    bottom: 0.75rem;
    left: 0.75rem;
    margin: 0;
    padding: 0.4rem 0.6rem;
    border-radius: 0.375rem;
    background: light-dark(rgba(255, 255, 255, 0.75), rgba(46, 46, 46, 0.92));
    font-size: 0.8rem;
    color: light-dark(#444, #e4e4e4);
    pointer-events: none;
  }
  .hint kbd {
    padding: 0 0.25rem;
    border: 1px solid light-dark(#bbb, #7a7a7a);
    border-radius: 0.2rem;
    background: light-dark(#fff, #2e2e2e);
    font: inherit;
  }
  /* Buttons joined in a column, as one shape. */
  .buttons {
    display: flex;
    flex-direction: column;
    border: 1px solid light-dark(#ccc, #757575);
    border-radius: 0.5rem;
    background: light-dark(#fff, #2e2e2e);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
  }
  .buttons button {
    display: grid;
    place-content: center;
    width: 2.125rem;
    height: 2.125rem;
    padding: 0;
    border: none;
    border-radius: calc(0.5rem - 1px);
    background: none;
    color: light-dark(#444, #e4e4e4);
    cursor: pointer;
  }
  .buttons button:not(:last-child) {
    border-bottom: 1px solid light-dark(#e3e3e3, #505050);
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }
  .buttons button:not(:first-child) {
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }
  .buttons svg {
    width: 1rem;
    height: 1rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .buttons button:hover:enabled {
    background: light-dark(#f1f1f1, #424242);
    color: light-dark(#111, #f5f5f5);
  }
  .buttons button:active:enabled {
    background: light-dark(#e2e2e2, #525252);
  }
  .buttons button:focus-visible {
    outline: 2px solid light-dark(#2d70b3, #5a9fe0);
    outline-offset: 1px;
  }
  .buttons button:disabled {
    color: light-dark(#bbb, #858585);
    cursor: default;
  }
</style>
