<script lang="ts">
  // An infinite canvas of boxes and wires: sources that make strands,
  // structs and text, wired into the packages' conversions, each box showing
  // what it gives.
  import { onMount, untrack } from "svelte";
  import BoxView from "./BoxView.svelte";
  import {
    runCode,
    strandsLanguage,
    structsLanguage,
    type CodeResult,
  } from "./code";
  import {
    evaluate,
    loadGraph,
    newId,
    saveGraph,
    starterGraph,
    wireKey,
    wouldLoop,
    type Box,
    type Graph,
    type Point,
    type View,
    type Wire,
  } from "./graph";
  import {
    kinds,
    palette,
    valueTypeNames,
    type BoxData,
    type KindName,
    type ValueType,
  } from "./kinds";

  const saved: Graph & { view?: View } = loadGraph() ?? starterGraph();
  let boxes = $state.raw<readonly Box[]>(saved.boxes);
  let wires = $state.raw<readonly Wire[]>(saved.wires);
  let positions = $state.raw<Readonly<Record<string, Point>>>(saved.positions);
  let view = $state.raw<View>(saved.view ?? { x: 0, y: 0, zoom: 1 });
  let sizes = $state.raw<Record<string, { width: number; height: number }>>({});
  let codeResults = $state.raw<Readonly<Record<string, CodeResult>>>({});
  let selection = $state.raw<{ box: string } | { wire: string } | undefined>();

  const cache = new Map();
  const outputs = $derived(evaluate(boxes, wires, codeResults, cache));

  let viewport: HTMLDivElement;

  // Code boxes run a moment after their code stops changing.

  const ranCode = new Map<string, string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  $effect(() => {
    for (const box of boxes) {
      const language =
        box.kind === "structCode"
          ? structsLanguage
          : box.kind === "strandCode"
            ? strandsLanguage
            : undefined;
      const code = box.data.code ?? "";
      if (!language || ranCode.get(box.id) === code) continue;
      const first = !ranCode.has(box.id);
      ranCode.set(box.id, code);
      clearTimeout(timers.get(box.id));
      timers.set(
        box.id,
        setTimeout(
          async () => {
            const result = await runCode(language, code);
            if (ranCode.get(box.id) !== code) return;
            codeResults = { ...codeResults, [box.id]: result };
          },
          first ? 0 : 200,
        ),
      );
    }
  });

  // Kept between visits.
  $effect(() => {
    const graph = { boxes, wires, positions, view };
    const timer = setTimeout(() => saveGraph(graph), 300);
    return () => clearTimeout(timer);
  });

  // Editing

  function setData(id: string, data: BoxData) {
    boxes = boxes.map((box) => (box.id === id ? { ...box, data } : box));
  }

  function addBox(kind: KindName, at: Point): string {
    const id = newId();
    boxes = [...boxes, { id, kind, data: kinds[kind].initialData() }];
    positions = { ...positions, [id]: snap(at) };
    selection = { box: id };
    return id;
  }

  function removeBox(id: string) {
    boxes = boxes.filter((box) => box.id !== id);
    wires = wires.filter((wire) => wire.from !== id && wire.to !== id);
    const { [id]: _, ...rest } = positions;
    positions = rest;
    codeResults = Object.fromEntries(
      Object.entries(codeResults).filter(([key]) => key !== id),
    );
    ranCode.delete(id);
    if (selection && "box" in selection && selection.box === id) {
      selection = undefined;
    }
  }

  /** Wires `from`'s output into `to`'s input, replacing any wire there. */
  function connect(from: string, to: string, input: number): boolean {
    if (from === to || wouldLoop(wires, from, to)) return false;
    wires = [
      ...wires.filter((wire) => !(wire.to === to && wire.input === input)),
      { from, to, input },
    ];
    return true;
  }

  function removeSelected() {
    if (!selection) return;
    if ("box" in selection) removeBox(selection.box);
    else {
      const key = selection.wire;
      wires = wires.filter((wire) => wireKey(wire) !== key);
      selection = undefined;
    }
  }

  function reset() {
    if (!confirm("Replace the canvas with the starting example?")) return;
    const graph = starterGraph();
    ranCode.clear();
    codeResults = {};
    boxes = graph.boxes;
    wires = graph.wires;
    positions = graph.positions;
    view = { x: 0, y: 0, zoom: 1 };
    selection = undefined;
  }

  // Geometry

  const snap = (point: Point): Point => ({
    x: Math.round(point.x / 8) * 8,
    y: Math.round(point.y / 8) * 8,
  });

  function toWorld(clientX: number, clientY: number): Point {
    const rect = viewport.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x) / view.zoom,
      y: (clientY - rect.top - view.y) / view.zoom,
    };
  }

  function portPoint(box: string, dir: "in" | "out", index: number): Point {
    const position = positions[box] ?? { x: 0, y: 0 };
    const width = sizes[box]?.width ?? 240;
    return dir === "in"
      ? { x: position.x, y: position.y + 16 + index * 24 }
      : { x: position.x + width, y: position.y + 16 };
  }

  function curve(a: Point, b: Point): string {
    const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
    return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
  }

  function zoomTo(zoom: number, around?: Point) {
    const next = Math.min(2, Math.max(0.25, zoom));
    const rect = viewport.getBoundingClientRect();
    const center = around ?? { x: rect.width / 2, y: rect.height / 2 };
    const scale = next / view.zoom;
    view = {
      zoom: next,
      x: center.x - (center.x - view.x) * scale,
      y: center.y - (center.y - view.y) * scale,
    };
  }

  function fit() {
    if (boxes.length === 0) {
      view = { x: 0, y: 0, zoom: 1 };
      return;
    }
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const box of boxes) {
      const p = positions[box.id] ?? { x: 0, y: 0 };
      const size = sizes[box.id] ?? { width: 240, height: 100 };
      left = Math.min(left, p.x);
      top = Math.min(top, p.y);
      right = Math.max(right, p.x + size.width);
      bottom = Math.max(bottom, p.y + size.height);
    }
    const rect = viewport.getBoundingClientRect();
    const margin = 48;
    // Clear of the palette on the left.
    const inset = 230;
    const zoom = Math.min(
      1,
      Math.max(
        0.25,
        Math.min(
          (rect.width - inset - margin * 2) / (right - left),
          (rect.height - margin * 2) / (bottom - top),
        ),
      ),
    );
    view = {
      zoom,
      x: inset + (rect.width - inset - (right - left) * zoom) / 2 - left * zoom,
      y: (rect.height - (bottom - top) * zoom) / 2 - top * zoom,
    };
  }

  // Pointer: panning the background, dragging boxes by their headers, and
  // drawing wires from ports.

  type Gesture =
    | { kind: "pan"; startX: number; startY: number; view: View }
    | { kind: "drag"; box: string; start: Point; origin: Point }
    | {
        kind: "wire";
        /** The end that's attached: a box's output or input. */
        box: string;
        dir: "in" | "out";
        index: number;
        type: ValueType;
        pointer: Point;
      };

  let gesture = $state.raw<Gesture | undefined>();

  /** A box to add, from a double-click or a wire dropped on the background. */
  let menu = $state.raw<
    | {
        screen: Point;
        world: Point;
        /** The wire to connect it with. */
        wire?: Extract<Gesture, { kind: "wire" }>;
      }
    | undefined
  >();

  function onpointerdown(event: PointerEvent) {
    const target = event.target as HTMLElement;
    if (menu && !target.closest(".menu")) menu = undefined;
    const port = target.closest<HTMLElement>("[data-port]");
    const handle = target.closest<HTMLElement>("[data-drag]");
    const boxElement = target.closest<HTMLElement>("[data-box]");
    if (event.button === 1 || (!boxElement && !target.closest(".chrome"))) {
      if (event.button !== 0 && event.button !== 1) return;
      if (event.button === 0) selection = undefined;
      gesture = {
        kind: "pan",
        startX: event.clientX,
        startY: event.clientY,
        view,
      };
    } else if (port) {
      const box = port.dataset.port!;
      let dir = port.dataset.dir as "in" | "out";
      let index = Number(port.dataset.index);
      let type = port.dataset.type as ValueType;
      let attached = box;
      if (dir === "in") {
        // Picking up a wire that's already in: its other end stays put.
        const existing = wires.find((w) => w.to === box && w.input === index);
        if (existing) {
          wires = wires.filter((w) => w !== existing);
          attached = existing.from;
          dir = "out";
          index = 0;
          type = kinds[boxes.find((b) => b.id === existing.from)!.kind].output;
        }
      }
      gesture = {
        kind: "wire",
        box: attached,
        dir,
        index,
        type,
        pointer: toWorld(event.clientX, event.clientY),
      };
    } else if (handle && !target.closest("button")) {
      const box = handle.dataset.drag!;
      selection = { box };
      gesture = {
        kind: "drag",
        box,
        start: toWorld(event.clientX, event.clientY),
        origin: positions[box] ?? { x: 0, y: 0 },
      };
      // Brought to the front.
      boxes = [
        ...boxes.filter((b) => b.id !== box),
        ...boxes.filter((b) => b.id === box),
      ];
    } else {
      if (boxElement) selection = { box: boxElement.dataset.box! };
      return;
    }
    event.preventDefault();
    viewport.setPointerCapture(event.pointerId);
    viewport.focus({ preventScroll: true });
  }

  function onpointermove(event: PointerEvent) {
    if (!gesture) return;
    if (gesture.kind === "pan") {
      view = {
        ...gesture.view,
        x: gesture.view.x + event.clientX - gesture.startX,
        y: gesture.view.y + event.clientY - gesture.startY,
      };
    } else if (gesture.kind === "drag") {
      const point = toWorld(event.clientX, event.clientY);
      positions = {
        ...positions,
        [gesture.box]: {
          x: gesture.origin.x + point.x - gesture.start.x,
          y: gesture.origin.y + point.y - gesture.start.y,
        },
      };
    } else {
      gesture = {
        ...gesture,
        pointer: toWorld(event.clientX, event.clientY),
      };
    }
  }

  function onpointerup(event: PointerEvent) {
    const done = gesture;
    gesture = undefined;
    if (!done) return;
    if (done.kind === "drag") {
      positions = {
        ...positions,
        [done.box]: snap(positions[done.box] ?? { x: 0, y: 0 }),
      };
    } else if (done.kind === "wire") {
      const target = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-port]");
      if (target) {
        const box = target.dataset.port!;
        const dir = target.dataset.dir;
        const index = Number(target.dataset.index);
        if (dir !== done.dir && target.dataset.type === done.type) {
          if (dir === "in") connect(done.box, box, index);
          else connect(box, done.box, done.index);
        }
      } else if (
        !document
          .elementFromPoint(event.clientX, event.clientY)
          ?.closest("[data-box]")
      ) {
        const rect = viewport.getBoundingClientRect();
        menu = {
          screen: { x: event.clientX - rect.left, y: event.clientY - rect.top },
          world: done.pointer,
          wire: done,
        };
      }
    }
  }

  function ondblclick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (target.closest("[data-box]") || target.closest(".chrome")) return;
    const rect = viewport.getBoundingClientRect();
    menu = {
      screen: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      world: toWorld(event.clientX, event.clientY),
    };
  }

  /** The kinds the menu offers: all, or those that fit the wire. */
  function fits(kind: KindName): boolean {
    const wire = menu?.wire;
    if (!wire) return true;
    return wire.dir === "out"
      ? kinds[kind].inputs.includes(wire.type)
      : kinds[kind].output === wire.type;
  }

  function addFromMenu(kind: KindName) {
    if (!menu) return;
    const { world, wire } = menu;
    menu = undefined;
    // Placed so the port the wire meets is where the wire was dropped.
    const at =
      wire?.dir === "in"
        ? { x: world.x - 300, y: world.y - 16 }
        : wire
          ? { x: world.x, y: world.y - 16 }
          : world;
    const id = addBox(kind, at);
    if (!wire) return;
    if (wire.dir === "out") {
      connect(wire.box, id, kinds[kind].inputs.indexOf(wire.type));
    } else {
      connect(id, wire.box, wire.index);
    }
  }

  function addFromPalette(kind: KindName) {
    const rect = viewport.getBoundingClientRect();
    const center = toWorld(
      rect.left + rect.width / 2 - 120,
      rect.top + rect.height / 3,
    );
    // Staggered, so boxes added one after another don't stack exactly.
    const offset = (boxes.length % 6) * 24;
    addBox(kind, { x: center.x + offset, y: center.y + offset });
  }

  // Wheel: pinch or ⌘/Ctrl to zoom, otherwise pan, unless something under
  // the pointer can scroll that way itself.

  function canScroll(target: EventTarget | null, event: WheelEvent): boolean {
    let element = target instanceof Element ? target : null;
    while (element && element !== viewport) {
      if (element.classList.contains("scrolls")) {
        const el = element as HTMLElement;
        if (
          (event.deltaY > 0 &&
            el.scrollTop + el.clientHeight < el.scrollHeight - 1) ||
          (event.deltaY < 0 && el.scrollTop > 0) ||
          (event.deltaX > 0 &&
            el.scrollLeft + el.clientWidth < el.scrollWidth - 1) ||
          (event.deltaX < 0 && el.scrollLeft > 0)
        ) {
          return true;
        }
      }
      element = element.parentElement;
    }
    return false;
  }

  onMount(() => {
    const onwheel = (event: WheelEvent) => {
      if ((event.target as Element).closest?.(".chrome")) return;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const rect = viewport.getBoundingClientRect();
        zoomTo(view.zoom * Math.exp(-event.deltaY * 0.01), {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
        return;
      }
      if (canScroll(event.target, event)) return;
      event.preventDefault();
      view = { ...view, x: view.x - event.deltaX, y: view.y - event.deltaY };
    };
    viewport.addEventListener("wheel", onwheel, { passive: false });
    // A first visit starts with every box in view, once they're measured.
    if (!saved.view) requestAnimationFrame(() => requestAnimationFrame(fit));
    return () => viewport.removeEventListener("wheel", onwheel);
  });

  function onkeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (
      target.closest(".cm-editor, textarea, input, [contenteditable], .math")
    ) {
      return;
    }
    if (event.key === "Escape") {
      menu = undefined;
      selection = undefined;
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removeSelected();
    }
  }

  // Drawing

  const typeOf = (id: string): ValueType | undefined => {
    const box = boxes.find((b) => b.id === id);
    return box && kinds[box.kind].output;
  };

  const drawnWires = $derived(
    wires.map((wire) => ({
      key: wireKey(wire),
      type: typeOf(wire.from) ?? "text",
      path: curve(
        portPoint(wire.from, "out", 0),
        portPoint(wire.to, "in", wire.input),
      ),
    })),
  );

  const pendingPath = $derived.by(() => {
    if (gesture?.kind !== "wire") return undefined;
    const end = portPoint(gesture.box, gesture.dir, gesture.index);
    return gesture.dir === "out"
      ? curve(end, gesture.pointer)
      : curve(gesture.pointer, end);
  });

  function connectedInputs(box: Box): boolean[] {
    return kinds[box.kind].inputs.map((_, index) =>
      wires.some((wire) => wire.to === box.id && wire.input === index),
    );
  }

  const gridSize = $derived(24 * view.zoom);

  // Sizes start unmeasured; save the first measurements without a loop.
  function setSize(id: string, size: { width: number; height: number }) {
    const old = untrack(() => sizes[id]);
    if (old && old.width === size.width && old.height === size.height) return;
    sizes = { ...untrack(() => sizes), [id]: size };
  }
</script>

<!-- The canvas is a pointer surface; its keys (Delete, Escape) act on what
     the pointer selected. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="viewport"
  class:panning={gesture?.kind === "pan"}
  class:wiring={gesture?.kind === "wire"}
  data-wiring={gesture?.kind === "wire" ? gesture.type : undefined}
  data-wiring-dir={gesture?.kind === "wire" ? gesture.dir : undefined}
  bind:this={viewport}
  tabindex="-1"
  role="application"
  aria-label="Canvas"
  style:background-size="{gridSize}px {gridSize}px"
  style:background-position="{view.x}px {view.y}px"
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  onpointercancel={() => (gesture = undefined)}
  {ondblclick}
  {onkeydown}
>
  <div
    class="world"
    style:transform="translate({view.x}px, {view.y}px) scale({view.zoom})"
  >
    <svg class="wires" aria-hidden="true">
      {#each drawnWires as wire (wire.key)}
        {@const selected =
          selection && "wire" in selection && selection.wire === wire.key}
        <g class="wire {wire.type}" class:selected>
          <!-- A wider, invisible stroke, so a wire is easy to pick. -->
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <path
            class="hit"
            d={wire.path}
            onpointerdown={(event) => {
              event.stopPropagation();
              selection = { wire: wire.key };
              viewport.focus({ preventScroll: true });
            }}
          />
          <path class="line" d={wire.path} />
        </g>
      {/each}
      {#if pendingPath && gesture?.kind === "wire"}
        <path class="pending {gesture.type}" d={pendingPath} />
      {/if}
    </svg>

    {#each boxes as box (box.id)}
      <BoxView
        {box}
        position={positions[box.id] ?? { x: 0, y: 0 }}
        output={outputs[box.id]}
        selected={!!selection && "box" in selection && selection.box === box.id}
        connected={connectedInputs(box)}
        onchange={(data) => setData(box.id, data)}
        onremove={() => removeBox(box.id)}
        onsize={(size) => setSize(box.id, size)}
      />
    {/each}
  </div>

  <nav class="chrome palette" aria-label="Add a box">
    {#each palette as group (group.heading)}
      <h2>{group.heading}</h2>
      {#each group.kinds as name (name)}
        {@const kind = kinds[name]}
        <button onclick={() => addFromPalette(name)}>
          <span class="dot {kind.output}"></span>
          <span class="label">{kind.title}</span>
          <span class="package">{kind.package}</span>
        </button>
      {/each}
    {/each}
    <div class="legend">
      {#each Object.entries(valueTypeNames) as [type, name] (type)}
        <span><span class="dot {type}"></span>{name}</span>
      {/each}
    </div>
  </nav>

  <div class="chrome controls">
    <button onclick={() => zoomTo(view.zoom / 1.2)} aria-label="Zoom out"
      >−</button
    >
    <button class="zoom" onclick={() => zoomTo(1)} title="Reset zoom"
      >{Math.round(view.zoom * 100)}%</button
    >
    <button onclick={() => zoomTo(view.zoom * 1.2)} aria-label="Zoom in"
      >+</button
    >
    <button onclick={fit}>Fit</button>
    <span class="divider"></span>
    <button onclick={reset}>Reset</button>
  </div>

  <p class="chrome hint">
    Drag from a port to wire · Double-click to add · Scroll to pan, pinch or
    ⌘-scroll to zoom
  </p>

  {#if menu}
    <div
      class="chrome menu"
      style:left="{menu.screen.x}px"
      style:top="{menu.screen.y}px"
      role="menu"
    >
      {#each palette as group (group.heading)}
        {@const fitting = group.kinds.filter(fits)}
        {#if fitting.length > 0}
          <h2>{group.heading}</h2>
          {#each fitting as name (name)}
            {@const kind = kinds[name]}
            <button role="menuitem" onclick={() => addFromMenu(name)}>
              <span class="dot {kind.output}"></span>
              <span class="label">{kind.title}</span>
              <span class="package">{kind.package}</span>
            </button>
          {/each}
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .viewport {
    --strand: #8a5cd0;
    --struct: #2d70b3;
    --text: #3a9160;
    position: relative;
    flex: 1;
    overflow: hidden;
    outline: none;
    background-color: #f7f7f8;
    background-image: radial-gradient(
      circle at 1px 1px,
      #d5d8dd 1px,
      transparent 0
    );
    touch-action: none;
    user-select: none;
  }
  .viewport.panning {
    cursor: grabbing;
  }
  .world {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
  }
  .world :global(.box) {
    user-select: text;
  }
  .wires {
    position: absolute;
    top: 0;
    left: 0;
    width: 1px;
    height: 1px;
    overflow: visible;
  }
  .wire .hit {
    fill: none;
    stroke: transparent;
    stroke-width: 14;
    pointer-events: stroke;
    cursor: pointer;
  }
  .wire .line,
  .pending {
    fill: none;
    stroke: var(--type);
    stroke-width: 2;
    pointer-events: none;
  }
  .wire.selected .line {
    stroke-width: 3.5;
  }
  .wire:hover .line {
    stroke-width: 3;
  }
  .pending {
    stroke-dasharray: 5 4;
  }
  .strand {
    --type: var(--strand);
  }
  .struct {
    --type: var(--struct);
  }
  .text {
    --type: var(--text);
  }

  /* While wiring, ports that can't take the wire fade. */
  .wiring :global(.port) {
    opacity: 0.25;
  }
  .wiring[data-wiring="strand"][data-wiring-dir="out"] :global(.port.in.strand),
  .wiring[data-wiring="struct"][data-wiring-dir="out"] :global(.port.in.struct),
  .wiring[data-wiring="text"][data-wiring-dir="out"] :global(.port.in.text),
  .wiring[data-wiring="strand"][data-wiring-dir="in"] :global(.port.out.strand),
  .wiring[data-wiring="struct"][data-wiring-dir="in"] :global(.port.out.struct),
  .wiring[data-wiring="text"][data-wiring-dir="in"] :global(.port.out.text) {
    opacity: 1;
    transform: scale(1.3);
  }

  .chrome {
    position: absolute;
    font-size: 12px;
    user-select: none;
  }
  .palette {
    top: 12px;
    left: 12px;
    display: flex;
    flex-direction: column;
    width: 200px;
    padding: 6px;
    border: 1px solid #e3e3e3;
    border-radius: 10px;
    background: rgb(255 255 255 / 0.92);
    backdrop-filter: blur(6px);
  }
  h2 {
    margin: 6px 8px 4px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #999;
  }
  .palette button,
  .menu button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 8px;
    border: none;
    border-radius: 6px;
    background: none;
    font: inherit;
    text-align: left;
    color: #222;
    cursor: pointer;
  }
  .palette button:hover,
  .menu button:hover,
  .menu button:focus-visible {
    background: #f0f2f4;
  }
  .label {
    flex: 1;
  }
  .package {
    font-size: 10.5px;
    color: #a0a6ad;
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--type);
  }
  .legend {
    display: flex;
    gap: 10px;
    margin: 8px 8px 4px;
    padding-top: 8px;
    border-top: 1px solid #eee;
    font-size: 10.5px;
    color: #888;
  }
  .legend > span {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .controls {
    right: 12px;
    bottom: 12px;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    border: 1px solid #e3e3e3;
    border-radius: 10px;
    background: rgb(255 255 255 / 0.92);
  }
  .controls button {
    min-width: 28px;
    height: 26px;
    padding: 0 8px;
    border: none;
    border-radius: 6px;
    background: none;
    font: inherit;
    color: #333;
    cursor: pointer;
  }
  .controls button:hover {
    background: #f0f2f4;
  }
  .controls .zoom {
    min-width: 52px;
    font-variant-numeric: tabular-nums;
    color: #777;
  }
  .divider {
    width: 1px;
    height: 16px;
    margin: 0 4px;
    background: #e3e3e3;
  }
  .hint {
    left: 12px;
    bottom: 12px;
    margin: 0;
    color: #999;
    font-size: 11px;
    pointer-events: none;
  }
  .menu {
    display: flex;
    flex-direction: column;
    min-width: 220px;
    padding: 6px;
    border: 1px solid #ddd;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 8px 28px rgb(0 0 0 / 0.12);
    z-index: 10;
  }
</style>
