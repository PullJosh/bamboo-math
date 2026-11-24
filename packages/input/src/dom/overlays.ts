import type { InputConfig } from "../config.js";
import type {
  Box,
  Overlay,
  OverlayAnchor,
  OverlayPart,
  OverlayView,
} from "../overlay.js";
import { drawnStrandAt, mark, type DrawnStrand } from "./draw.js";
import { strandRangeBox } from "./highlight.js";
import type { Point } from "./pointer.js";

// Draws the plugins' overlays over the math (ADR 0032): a box over each
// overlay's bead or strand range, measured from the drawn page as the
// highlight is (ADR 0026), holding the overlay's parts. Only pointer targets
// take the pointer; the boxes and other parts let it through to the math.

/** An overlay as drawn, with what it was drawn from. */
export interface DrawnOverlay {
  /** Its plugin's name and its key, or its index among the plugin's. */
  id: string;
  plugin: string;
  overlay: Overlay;
  /** What it was drawn from, without its handlers, to tell when to redraw. */
  signature: string;
  element: HTMLElement;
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
  draw(config: InputConfig, view: OverlayView): void {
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
              };
        if (drawn.element !== old?.element) {
          old?.element.remove();
          this.build(drawn);
        } else {
          this.register(drawn, drawn.element, overlay, "");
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
   * contents, relative to the input's padding box. An overlay whose anchor
   * isn't in the contents is hidden.
   */
  place(element: HTMLElement, root: DrawnStrand): void {
    const outer = element.getBoundingClientRect();
    for (const drawn of this.drawn) {
      const box = anchorBox(root, drawn.overlay.at);
      if (!box) {
        drawn.element.style.display = "none";
        continue;
      }
      Object.assign(drawn.element.style, {
        display: "",
        left: `${box.left - (outer.left + element.clientLeft) + element.scrollLeft}px`,
        top: `${box.top - (outer.top + element.clientTop) + element.scrollTop}px`,
        width: `${box.right - box.left}px`,
        height: `${box.bottom - box.top}px`,
      });
    }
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
    const drawn = this.drawn.find((d) => d.id === id);
    if (!drawn) return undefined;
    let element: Element = drawn.element;
    for (const index of partPath.split(".").filter(Boolean)) {
      const child = element.children[Number(index)];
      if (!child) return undefined;
      element = child;
    }
    return element;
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
    fill(element, overlay);
    this.register(drawn, element, overlay, "");
  }

  /**
   * Records which parts of an overlay are pointer targets, and gives them
   * the pointer, walking its elements as they were built.
   */
  private register(
    drawn: DrawnOverlay,
    element: Element,
    part: OverlayPart,
    partPath: string,
  ): void {
    if (part.click || part.drag) {
      element.setAttribute("data-pointer-target", "");
      Object.assign((element as HTMLElement).style, {
        pointerEvents: "auto",
        touchAction: "none",
      });
      this.targets.set(element, { part, overlay: drawn, partPath });
    }
    let index = 0;
    for (const child of part.children ?? []) {
      if (typeof child === "string") continue;
      const childElement = element.children[index];
      if (childElement) {
        this.register(drawn, childElement, child, `${partPath}.${index}`);
      }
      index++;
    }
  }
}

/** Sets a part's attributes on an element and builds its children in it. */
function fill(element: Element, part: OverlayPart): void {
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
  for (const child of part.children ?? []) {
    if (typeof child === "string") {
      element.append(document.createTextNode(child));
      continue;
    }
    const childElement = document.createElement(child.tag ?? "span");
    fill(childElement, child);
    element.append(childElement);
  }
}

/** An overlay as data, without its handlers, but marking where they are. */
function signatureOf(overlay: Overlay): string {
  return JSON.stringify(overlay, (key, value) =>
    typeof value === "function" ? true : key === "key" ? undefined : value,
  );
}

/**
 * The box an anchor covers on the drawn page: a bead's border box, or a
 * strand range's box, measured as its highlight is. `undefined` if it isn't
 * in the drawn contents.
 */
export function anchorBox(
  root: DrawnStrand,
  at: OverlayAnchor,
): Box | undefined {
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
