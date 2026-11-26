import type { InputConfig } from "../config.js";
import type { Box, Overlay, OverlayPart } from "../overlay.js";
import { rangeOfRun, type BeadRun, type PluginView } from "../view.js";
import { drawnStrandAt, mark, type DrawnStrand } from "./draw.js";
import { strandRangeBox } from "./highlight.js";
import type { Point } from "./pointer.js";

// Draws the plugins' overlays over the math (ADR 0032): a box over each
// overlay's bead or strand range, measured from the drawn page as the
// highlight is (ADR 0026), holding the overlay's parts. Only pointer targets
// take the pointer; the boxes and other parts let it through to the math.
// Floating parts go in a popover in the box, which the browser draws in the
// top layer, above the page, placed over the box's place on the screen.

/** An overlay as drawn, with what it was drawn from. */
export interface DrawnOverlay {
  /** Its plugin's name and its key, or its index among the plugin's. */
  id: string;
  plugin: string;
  overlay: Overlay;
  /** What it was drawn from, without its handlers, to tell when to redraw. */
  signature: string;
  element: HTMLElement;
  /** Each part's element, by where the part is (see `DrawnTarget`). */
  parts: Map<string, Element>;
  /** The popover holding the floating parts, if there are any. */
  floats: HTMLElement | undefined;
}

/** A pointer target as drawn: its part, and the overlay it's in. */
export interface DrawnTarget {
  part: OverlayPart;
  overlay: DrawnOverlay;
  /** Where the part is in its overlay, as child indexes from the box. */
  partPath: string;
}

/** The plugins' overlays in an input, drawn into one layer. */
export class OverlayLayer {
  /** The layer, after the contents, so the boxes are drawn above them. */
  readonly element = document.createElement("span");
  private drawn: DrawnOverlay[] = [];
  private targets = new WeakMap<Element, DrawnTarget>();

  constructor() {
    this.element.setAttribute("aria-hidden", "true");
    this.element.setAttribute("data-overlays", "");
  }

  /** The overlays as last drawn, bottom first. */
  get overlays(): readonly DrawnOverlay[] {
    return this.drawn;
  }

  /**
   * Works out every plugin's overlays for the view and draws them, keeping
   * the elements of an overlay drawn the same as before. A plugin whose
   * `overlays` throws draws none, and its error is reported, as an event
   * listener's is, so it can't stop the input drawing.
   */
  draw(config: InputConfig, view: PluginView): void {
    const previous = new Map(this.drawn.map((d) => [d.id, d]));
    const next: DrawnOverlay[] = [];
    for (const source of config.overlays ?? []) {
      let overlays: readonly Overlay[];
      try {
        overlays = source.overlays(view);
      } catch (error) {
        reportError(error);
        continue;
      }
      overlays.forEach((overlay, index) => {
        const id = `${source.plugin}:${overlay.key ?? `#${index}`}`;
        const signature = signatureOf(overlay);
        const old = previous.get(id);
        previous.delete(id);
        const drawn: DrawnOverlay =
          old && old.signature === signature
            ? { ...old, overlay }
            : {
                id,
                plugin: source.plugin,
                overlay,
                signature,
                element: document.createElement("span"),
                parts: new Map(),
                floats: undefined,
              };
        if (drawn.element !== old?.element) {
          old?.element.remove();
          this.build(drawn);
        } else {
          this.register(drawn, overlay, "");
        }
        next.push(drawn);
      });
    }
    for (const stale of previous.values()) stale.element.remove();
    next.forEach((drawn, index) => {
      const at = this.element.children[index];
      if (at !== drawn.element) {
        this.element.insertBefore(drawn.element, at ?? null);
      }
    });
    this.drawn = next;
  }

  /**
   * Places each overlay's box over what it covers, measured from the drawn
   * contents, relative to the input's padding box, and its floating parts'
   * popover over the same place on the screen, even where the box is
   * scrolled out of the input's view. An overlay whose anchor isn't in the
   * contents is hidden.
   */
  place(element: HTMLElement, root: DrawnStrand): void {
    const outer = element.getBoundingClientRect();
    const view: Box = {
      left: outer.left + element.clientLeft,
      top: outer.top + element.clientTop,
      right: outer.left + element.clientLeft + element.clientWidth,
      bottom: outer.top + element.clientTop + element.clientHeight,
    };
    for (const drawn of this.drawn) {
      const box = anchorBox(root, drawn.overlay.at);
      if (!box) {
        drawn.element.style.display = "none";
        if (drawn.floats) showPopover(drawn.floats, false);
        continue;
      }
      Object.assign(drawn.element.style, {
        display: "",
        left: `${box.left - view.left + element.scrollLeft}px`,
        top: `${box.top - view.top + element.scrollTop}px`,
        width: `${box.right - box.left}px`,
        height: `${box.bottom - box.top}px`,
      });
      if (!drawn.floats) continue;
      Object.assign(drawn.floats.style, {
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.right - box.left}px`,
        height: `${box.bottom - box.top}px`,
      });
      showPopover(drawn.floats, true);
    }
  }

  /** Whether any overlay has floating parts, which page scrolling moves. */
  get floating(): boolean {
    return this.drawn.some((drawn) => drawn.floats);
  }

  /** The pointer target an element is in, if any. */
  targetOf(element: Element): DrawnTarget | undefined {
    const found = element.closest("[data-pointer-target]");
    return found && this.element.contains(found)
      ? this.targets.get(found)
      : undefined;
  }

  /**
   * The pointer target element drawn for a part of an overlay, found by the
   * overlay's id and where the part is in it, after the overlay is drawn
   * again.
   */
  targetElement(id: string, partPath: string): Element | undefined {
    return this.drawn.find((d) => d.id === id)?.parts.get(partPath);
  }

  /**
   * Marks with `data-hovered` each overlay whose box, or one of whose pointer
   * targets, the point is in. With no point, none is.
   */
  hover(point: Point | undefined): void {
    for (const drawn of this.drawn) {
      const hovered =
        point !== undefined &&
        drawn.element.style.display !== "none" &&
        [
          drawn.element,
          ...drawn.element.querySelectorAll("[data-pointer-target]"),
        ].some((part) => inside(part.getBoundingClientRect(), point));
      mark(drawn.element, "data-hovered", hovered);
    }
  }

  /** Removes every overlay. */
  clear(): void {
    for (const drawn of this.drawn) drawn.element.remove();
    this.drawn = [];
  }

  /** Builds an overlay's box and parts into its element. */
  private build(drawn: DrawnOverlay): void {
    const { element, overlay } = drawn;
    element.setAttribute("data-overlay", drawn.plugin);
    Object.assign(element.style, {
      position: "absolute",
      boxSizing: "border-box",
      pointerEvents: "none",
    });
    drawn.parts = new Map();
    drawn.floats = undefined;
    fill(drawn, element, overlay, "");
    this.register(drawn, overlay, "");
  }

  /**
   * Records which parts of an overlay are pointer targets, and gives them
   * the pointer, walking its parts as they were built.
   */
  private register(
    drawn: DrawnOverlay,
    part: OverlayPart,
    partPath: string,
  ): void {
    const element = drawn.parts.get(partPath);
    if (element && (part.click || part.drag)) {
      element.setAttribute("data-pointer-target", "");
      Object.assign((element as HTMLElement).style, {
        pointerEvents: "auto",
        touchAction: "none",
      });
      this.targets.set(element, { part, overlay: drawn, partPath });
    }
    part.children?.forEach((child, index) => {
      if (typeof child === "string") return;
      this.register(drawn, child, `${partPath}.${index}`);
    });
  }
}

/**
 * Sets a part's attributes on an element and builds its children in it, or
 * a floating child in the overlay's popover, recording each part's element.
 */
function fill(
  drawn: DrawnOverlay,
  element: Element,
  part: OverlayPart,
  partPath: string,
): void {
  drawn.parts.set(partPath, element);
  for (const [name, value] of Object.entries(part.attributes ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    element.setAttribute(name, value === true ? "" : String(value));
  }
  if (part.class) {
    element.setAttribute(
      "class",
      [element.getAttribute("class"), part.class].filter(Boolean).join(" "),
    );
  }
  part.children?.forEach((child, index) => {
    if (typeof child === "string") {
      element.append(document.createTextNode(child));
      return;
    }
    const childElement = document.createElement(child.tag ?? "span");
    fill(drawn, childElement, child, `${partPath}.${index}`);
    (child.float ? floatsOf(drawn) : element).append(childElement);
  });
}

/**
 * The popover an overlay's floating parts go in, made the first time it's
 * needed. It's in the overlay's box, so the parts are still in the input for
 * events, CSS and `contains`, but drawn in the top layer. Placed with fixed
 * coordinates over the box, it's the box its floating parts are placed
 * against. Inline styles undo the browser's for popovers.
 */
function floatsOf(drawn: DrawnOverlay): HTMLElement {
  if (drawn.floats) return drawn.floats;
  const floats = document.createElement("span");
  floats.setAttribute("popover", "manual");
  floats.setAttribute("data-overlay-floats", "");
  Object.assign(floats.style, {
    position: "fixed",
    inset: "auto",
    margin: "0",
    padding: "0",
    border: "none",
    boxSizing: "border-box",
    overflow: "visible",
    color: "inherit",
    background: "none",
    pointerEvents: "none",
  });
  drawn.element.append(floats);
  drawn.floats = floats;
  return floats;
}

/** Shows or hides a popover, if it isn't already. */
function showPopover(popover: HTMLElement, show: boolean): void {
  if (!popover.isConnected || popover.matches(":popover-open") === show) {
    return;
  }
  if (show) popover.showPopover();
  else popover.hidePopover();
}

/** An overlay as data, without its handlers, but marking where they are. */
function signatureOf(overlay: Overlay): string {
  // A located node is signed by its beads, not by the whole parse it's in.
  const signed = { ...overlay, at: rangeOfRun(overlay.at) };
  return JSON.stringify(signed, (key, value) =>
    typeof value === "function" ? true : key === "key" ? undefined : value,
  );
}

/**
 * The box an anchor covers on the drawn page: a bead's border box, or a
 * strand range's box, measured as its highlight is. `undefined` if it isn't
 * in the drawn contents.
 */
export function anchorBox(root: DrawnStrand, run: BeadRun): Box | undefined {
  const at = "node" in run ? rangeOfRun(run) : run;
  try {
    if ("index" in at) {
      const bead = drawnStrandAt(root, at.path).beads[at.index];
      if (!bead) return undefined;
      const { left, top, right, bottom } = bead.element.getBoundingClientRect();
      return { left, top, right, bottom };
    }
    const drawn = drawnStrandAt(root, at.path);
    if (at.start < 0 || at.end > drawn.beads.length || at.start > at.end) {
      return undefined;
    }
    return strandRangeBox(drawn, at.start, at.end);
  } catch {
    return undefined;
  }
}

function inside(box: Box, { x, y }: Point): boolean {
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}
