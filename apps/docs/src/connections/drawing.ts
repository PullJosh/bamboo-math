// Draws the web on a canvas, and lays it out: connected exports pull each
// other together, all of them push each other apart, and each is pulled
// towards its package's place. Dragging, panning and zooming are D3's.

import { drag } from "d3-drag";
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
} from "d3-force";
import { select } from "d3-selection";
// Gives selections the `transition` that zooming by button uses.
import "d3-transition";
import { zoom, zoomIdentity, type ZoomTransform } from "d3-zoom";

import {
  type Arrow,
  type Dot,
  isType,
  type Showing,
  styleOf,
  type Web,
} from "./web.ts";

const textFont = "ui-sans-serif, system-ui, sans-serif";
const codeFont = "ui-monospace, Menlo, Consolas, monospace";

interface Options {
  /** How much of the canvas's right and bottom something else covers. */
  covered: () => { bottom: number; right: number };
  onSelect: (dot: Dot | undefined) => void;
}

type Box = [left: number, top: number, right: number, bottom: number];

export class Drawing {
  private readonly canvas: HTMLCanvasElement;
  private readonly cleanups: (() => void)[] = [];
  private colors = { ink: "", packages: new Map<string, string>(), page: "" };
  private readonly context: CanvasRenderingContext2D;
  /** Whether the view follows the web as it settles, until someone moves it. */
  private following = true;
  private frame = 0;
  private height = 0;
  private hovered: Dot | undefined;
  private readonly options: Options;
  private shown: Showing;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  private view: ZoomTransform = zoomIdentity;
  private readonly web: Web;
  private width = 0;
  private readonly zooming = zoom<HTMLCanvasElement, unknown>()
    .scaleExtent([0.12, 6])
    .filter(
      (event: MouseEvent | TouchEvent) =>
        event.type === "wheel" ||
        (!("button" in event && event.button) && !this.dotAt(event)),
    )
    .on("zoom", ({ sourceEvent, transform }) => {
      this.view = transform;
      if (sourceEvent) this.following = false;
      this.draw();
    });

  constructor(
    canvas: HTMLCanvasElement,
    web: Web,
    shown: Showing,
    options: Options,
  ) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d")!;
    this.options = options;
    this.shown = shown;
    this.web = web;

    const simulation = this.layOut();
    this.readColors();
    this.resize();
    this.fit(false);
    this.listen(simulation);
  }

  destroy() {
    for (const cleanup of this.cleanups) cleanup();
  }

  show(shown: Showing) {
    this.shown = shown;
    this.hovered = undefined;
    this.draw();
  }

  /** Lights up a dot's connections, as pointing at it does. */
  hover(dot: Dot | undefined) {
    if (dot === this.hovered) return;
    this.hovered = dot;
    this.draw();
  }

  zoomBy(factor: number) {
    this.following = false;
    select(this.canvas)
      .transition()
      .duration(this.still ? 0 : 200)
      .call(this.zooming.scaleBy, factor);
  }

  /** Shows everything there is to show. */
  fit(animated = true) {
    const { dots } = this.shown;
    if (dots.length === 0) return;
    const [width, height] = this.clear();
    const xs = dots.map(({ x }) => x);
    const ys = dots.map(({ y }) => y);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    const scale = Math.min(
      2.2,
      (width - 50) / (right - left + 40),
      (height - 90) / (bottom - top + 40),
    );
    this.center((left + right) / 2, (top + bottom) / 2, scale, animated);
    this.following = true;
  }

  /** Moves to a dot if it's out of sight, or too far away to read. */
  reveal(dot: Dot) {
    const [width, height] = this.clear();
    const [x, y] = this.view.apply([dot.x, dot.y]);
    this.following = false;
    if (
      x < 40 ||
      y < 40 ||
      x > width - 40 ||
      y > height - 40 ||
      this.view.k < 0.5
    ) {
      this.center(dot.x, dot.y, Math.max(this.view.k, 0.9), true);
    }
  }

  private center(x: number, y: number, scale: number, animated: boolean) {
    const [width, height] = this.clear();
    const view = zoomIdentity
      .translate(width / 2 - scale * x, height / 2 - scale * y)
      .scale(scale);
    const canvas = select(this.canvas);
    if (animated && !this.still) {
      canvas.transition().duration(450).call(this.zooming.transform, view);
    } else canvas.call(this.zooming.transform, view);
  }

  /** The size of the part of the canvas that nothing covers. */
  private clear(): [width: number, height: number] {
    const { bottom, right } = this.options.covered();
    return [this.width - right, this.height - bottom];
  }

  private layOut() {
    // Only direct connections shape the web, so showing the others doesn't
    // move anything.
    const direct = this.web.arrows.filter(({ kind }) => kind !== "private");
    const within = ({ source, target }: Arrow) =>
      source.package === target.package;
    const simulation = forceSimulation(this.web.dots)
      .force(
        "link",
        // A copy of each, since D3 writes on them.
        forceLink<Dot, Arrow>(direct.map((arrow) => ({ ...arrow })))
          .distance((arrow) => (within(arrow) ? 46 : 150))
          .strength(
            (arrow) =>
              (within(arrow) ? 0.5 : 0.05) /
              Math.sqrt(Math.min(arrow.source.degree, arrow.target.degree)),
          ),
      )
      .force(
        "push",
        forceManyBody<Dot>()
          .strength(({ radius }) => -55 - radius * 6)
          .distanceMax(420),
      )
      .force("x", forceX<Dot>((dot) => styleOf(dot.package).x).strength(0.11))
      .force("y", forceY<Dot>((dot) => styleOf(dot.package).y).strength(0.11))
      .force(
        "apart",
        forceCollide<Dot>(({ radius }) => radius + 4),
      )
      .stop();
    // It's mostly in place when it's first seen, and settles from there.
    simulation.tick(this.still ? 300 : 60);
    simulation.on("tick", () => {
      if (this.following && !this.shown.selected) this.fit(false);
      else this.draw();
    });
    if (!this.still) simulation.restart();
    this.cleanups.push(() => simulation.stop());
    return simulation;
  }

  private listen(simulation: ReturnType<Drawing["layOut"]>) {
    const canvas = select(this.canvas);
    let moved = false;
    canvas
      .call(
        drag<HTMLCanvasElement, unknown, { dot: Dot; x: number; y: number }>()
          // D3 drags only where there's a subject, though its types don't
          // say it may be missing.
          .subject(({ sourceEvent }) => {
            const dot = this.dotAt(sourceEvent);
            if (!dot) return undefined!;
            const [x, y] = this.view.apply([dot.x, dot.y]);
            return { dot, x, y };
          })
          .on("start", () => {
            moved = false;
          })
          .on("drag", ({ subject, x, y }) => {
            if (!moved) simulation.alphaTarget(0.15).restart();
            moved = true;
            this.following = false;
            [subject.dot.fx, subject.dot.fy] = this.view.invert([x, y]);
          })
          .on("end", ({ subject }) => {
            if (!moved) return;
            simulation.alphaTarget(0);
            subject.dot.fx = subject.dot.fy = null;
          }),
      )
      .call(this.zooming)
      .on("dblclick.zoom", null)
      .on("click", (event: MouseEvent) => {
        const dot = this.dotAt(event);
        if (dot || this.shown.selected) this.options.onSelect(dot);
      })
      .on("pointermove", (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        const dot = this.dotAt(event);
        this.canvas.toggleAttribute("data-on-dot", dot !== undefined);
        this.hover(dot);
      })
      .on("pointerleave", () => this.hover(undefined));

    const resizes = new ResizeObserver(() => {
      this.resize();
      if (this.following && !this.shown.selected) this.fit(false);
    });
    resizes.observe(this.canvas);
    // The site's theme is set on the root element, or follows the system's.
    const recolor = () => {
      this.readColors();
      this.draw();
    };
    const themes = new MutationObserver(recolor);
    themes.observe(document.documentElement, { attributes: true });
    const system = matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", recolor);
    this.cleanups.push(() => {
      canvas.interrupt().on(".zoom .drag click pointermove pointerleave", null);
      resizes.disconnect();
      themes.disconnect();
      system.removeEventListener("change", recolor);
      cancelAnimationFrame(this.frame);
    });
  }

  private dotAt(event: MouseEvent | TouchEvent): Dot | undefined {
    const touch = "touches" in event ? event.touches[0] : undefined;
    const point = touch ?? (event as MouseEvent);
    const box = this.canvas.getBoundingClientRect();
    const [x, y] = this.view.invert([
      point.clientX - box.left,
      point.clientY - box.top,
    ]);
    let nearest: Dot | undefined;
    // A dot is easier to hit than it looks, more so with a finger.
    let least = (touch ? 14 : 7) / this.view.k;
    for (const dot of this.shown.dots) {
      const distance = Math.hypot(dot.x - x, dot.y - y) - dot.radius;
      if (distance < least) {
        least = distance;
        nearest = dot;
      }
    }
    return nearest;
  }

  private resize() {
    const ratio = devicePixelRatio;
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = this.width * ratio;
    this.canvas.height = this.height * ratio;
    // Resizing a canvas clears it, so it's drawn again before the next paint.
    this.paint();
  }

  /** A canvas takes only plain colors, so the theme's are worked out here. */
  private readColors() {
    const probe = document.createElement("span");
    this.canvas.after(probe);
    const resolve = (color: string) => {
      probe.style.color = color;
      return getComputedStyle(probe).color;
    };
    this.colors = {
      ink: resolve("var(--vocs-text-color-heading)"),
      packages: new Map(
        this.web.packages.map((name) => {
          const { dark, light } = styleOf(name);
          return [name, resolve(`light-dark(${light}, ${dark})`)];
        }),
      ),
      page: resolve("var(--vocs-background-color-surface)"),
    };
    probe.remove();
  }

  private draw() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.paint());
  }

  private paint() {
    const { context } = this;
    const { arrows, dots, selected } = this.shown;
    const { k, x, y } = this.view;
    const ratio = devicePixelRatio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, this.width, this.height);
    context.setTransform(ratio * k, 0, 0, ratio * k, ratio * x, ratio * y);

    // The export in focus and its connections stand out from the rest.
    const focus = this.hovered ?? selected;
    const lit: Arrow[] = [];
    const near = new Set([focus]);
    const faint = focus ? 0.05 : arrows.length > 3000 ? 0.13 : 0.3;
    for (const arrow of arrows) {
      if (arrow.source === focus || arrow.target === focus) {
        lit.push(arrow);
        near.add(arrow.source).add(arrow.target);
      } else this.paintArrow(arrow, faint, 0.8, !focus && k > 0.75);
    }
    for (const arrow of lit) this.paintArrow(arrow, 0.85, 1.4, true);
    for (const dot of dots) this.paintDot(dot, !focus || near.has(dot));
    this.paintLabels(focus, near);
    context.globalAlpha = 1;
  }

  private paintArrow(
    { source, target }: Arrow,
    opacity: number,
    weight: number,
    head: boolean,
  ) {
    const { context } = this;
    const { k } = this.view;
    const [dx, dy] = [target.x - source.x, target.y - source.y];
    const distance = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / distance, dy / distance];
    const room = distance - source.radius - target.radius - 1;
    if (room <= 0) return;
    const length = head
      ? Math.min((weight * 3 + 4) / k, target.radius * 1.6 + 3, room)
      : 0;
    const tipX = target.x - ux * (target.radius + 1);
    const tipY = target.y - uy * (target.radius + 1);
    const [baseX, baseY] = [tipX - ux * length, tipY - uy * length];
    const color = this.colors.packages.get(source.package)!;
    context.globalAlpha = opacity;
    context.strokeStyle = context.fillStyle = color;
    context.lineWidth = weight / k;
    context.beginPath();
    context.moveTo(
      source.x + ux * source.radius,
      source.y + uy * source.radius,
    );
    context.lineTo(baseX, baseY);
    context.stroke();
    if (!head) return;
    const half = length / 2;
    context.beginPath();
    context.moveTo(tipX, tipY);
    context.lineTo(baseX - uy * half, baseY + ux * half);
    context.lineTo(baseX + uy * half, baseY - ux * half);
    context.fill();
  }

  private paintDot(dot: Dot, bright: boolean) {
    const { context } = this;
    const color = this.colors.packages.get(dot.package)!;
    const circle = (radius: number) => {
      context.beginPath();
      context.arc(dot.x, dot.y, radius, 0, 2 * Math.PI);
    };
    context.globalAlpha = bright ? 1 : 0.16;
    circle(dot.radius);
    context.fillStyle = isType(dot) ? this.colors.page : color;
    context.fill();
    if (isType(dot)) {
      const line = Math.max(1.5, dot.radius * 0.34);
      circle(dot.radius - line / 2);
      context.lineWidth = line;
      context.strokeStyle = color;
      context.stroke();
    }
    if (dot === this.shown.selected) {
      circle(dot.radius + 4 / this.view.k);
      context.lineWidth = 2 / this.view.k;
      context.strokeStyle = this.colors.ink;
      context.stroke();
    }
  }

  /**
   * Names the packages, and then the exports with room for a name, the most
   * connected first. Text stays one size however far in the view is.
   */
  private paintLabels(
    focus: Dot | undefined,
    near: ReadonlySet<Dot | undefined>,
  ) {
    const { context, view } = this;
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    context.textAlign = "center";
    context.lineJoin = "round";
    const taken: Box[] = [];
    const nameDot = (dot: Dot, opacity: number, always = false) => {
      const [x, y] = view.apply([dot.x, dot.y + dot.radius]);
      const weight = dot === focus ? 600 : 400;
      const font = `${weight} 12px ${codeFont}`;
      this.paintLabel(dot.name, x, y + 15, font, opacity, taken, always);
    };

    if (focus) nameDot(focus, 1, true);
    else if (view.k < 1.6) {
      const size = this.width < 600 ? 13 : 16;
      for (const [name, dots] of byPackage(this.shown.dots)) {
        const xs = dots.map(({ x }) => x).sort((a, b) => a - b);
        const ys = dots.map(({ y }) => y).sort((a, b) => a - b);
        // Just above the package's dots, but for a few that stray.
        const top = dots.length > 20 ? Math.floor(dots.length * 0.06) : 0;
        const [x, y] = view.apply([xs[xs.length >> 1]!, ys[top]!]);
        const font = `600 ${size}px ${textFont}`;
        this.paintLabel(name, x, y - 10, font, 1, taken, true);
      }
    }
    const byDegree = [...this.shown.dots].sort((a, b) => b.degree - a.degree);
    for (const dot of byDegree) {
      if (dot === focus) continue;
      const size = dot.radius * view.k;
      if (focus) {
        if (near.has(dot)) nameDot(dot, 0.95);
      } else if (size > 7.5) nameDot(dot, Math.min(1, (size - 7.5) / 3 + 0.45));
    }
  }

  private paintLabel(
    text: string,
    x: number,
    y: number,
    font: string,
    opacity: number,
    taken: Box[],
    always: boolean,
  ) {
    const { context } = this;
    if (x < -80 || x > this.width + 80 || y < -20 || y > this.height + 20) {
      return;
    }
    context.font = font;
    const half = context.measureText(text).width / 2 + 4;
    const box: Box = [x - half, y - 15, x + half, y + 4];
    const overlaps = ([left, top, right, bottom]: Box) =>
      box[0] < right && box[2] > left && box[1] < bottom && box[3] > top;
    if (!always && taken.some(overlaps)) return;
    taken.push(box);
    context.globalAlpha = opacity;
    context.lineWidth = 4;
    context.strokeStyle = this.colors.page;
    context.strokeText(text, x, y);
    context.fillStyle = this.colors.ink;
    context.fillText(text, x, y);
  }
}

function byPackage(dots: Dot[]): Map<string, Dot[]> {
  const groups = new Map<string, Dot[]>();
  for (const dot of dots) {
    const group = groups.get(dot.package);
    if (group) group.push(dot);
    else groups.set(dot.package, [dot]);
  }
  return groups;
}
