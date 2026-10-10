import type { InputConfig } from "../config.js";
import type { LayoutNode, SlotArrayItem } from "../layout.js";
import { beadType } from "../nav-tree.js";
import {
  slotStrand,
  type PathStep,
  type Position,
  type SlotAddress,
} from "../position.js";
import type { Range } from "../range.js";
import type { Bead, Strand } from "../strand.js";
import { presentSlots } from "../structure-edits.js";
import type {
  Attributes,
  BeadRenderers,
  Child,
  ElementDescription,
  RenderedBead,
  SlotShape,
} from "./renderer.js";

// Draws an input's contents into an element from its bead renderers, keeping
// a view of what it drew so that the next draw only redraws beads whose
// shape changed, and so that positions can be mapped to elements.

/** A strand as drawn: its element, and a view of each of its beads. */
export interface StrandView {
  element: HTMLElement;
  beads: BeadView[];
}

/**
 * A bead as drawn: the bead last drawn into it, what its bead renderer was
 * given, its root element, and a view of each present slot, by slot address
 * key (see `addressKey`).
 */
export interface BeadView {
  bead: Bead;
  rendered: RenderedBead;
  shape: string;
  element: Element;
  slots: Map<string, StrandView>;
}

/** A key for a slot address, the same for addresses that name the same slot. */
export function addressKey(address: SlotAddress): string {
  if (!("array" in address)) return address.slot;
  const at = "item" in address ? address.item : `${address.row},${address.col}`;
  return `${address.array}[${at}].${address.slot}`;
}

/** Sets or removes a data attribute the input owns. */
export function mark(element: Element, name: string, on: boolean): void {
  if (on) element.setAttribute(name, "");
  else element.removeAttribute(name);
}

/** Draws strands into their elements, reusing what it can. */
export class Drawer {
  constructor(
    private config: InputConfig,
    private renderers: BeadRenderers,
  ) {}

  /** Draws `strand` into the strand view, redrawing only what changed. */
  drawStrand(view: StrandView, strand: Strand): void {
    const old = view.beads;
    const used = new Set<BeadView>();
    // Beads that are the same object are drawn as they were.
    const next: (BeadView | undefined)[] = strand.map((bead) => {
      const same = old.find((v) => v.bead === bead && !used.has(v));
      if (same) used.add(same);
      return same;
    });
    // Otherwise, the bead at the same index is kept if only what its slots
    // hold changed, and its slots are drawn again.
    const views = strand.map((bead, index) => {
      const found = next[index];
      if (found) return found;
      const rendered = this.renderedBead(bead);
      const shape = JSON.stringify(rendered.slots);
      const candidate = old[index];
      if (
        candidate &&
        !used.has(candidate) &&
        candidate.bead.type === bead.type &&
        candidate.bead.properties === bead.properties &&
        candidate.shape === shape
      ) {
        used.add(candidate);
        candidate.bead = bead;
        this.drawSlots(candidate);
        return candidate;
      }
      return this.drawBead(bead, rendered, shape);
    });
    for (const view of old) if (!used.has(view)) view.element.remove();
    const element = view.element;
    views.forEach((bead, index) => {
      const at = element.children[index];
      if (at !== bead.element) element.insertBefore(bead.element, at ?? null);
    });
    view.beads = views;
    mark(element, "data-empty", strand.length === 0);
  }

  /** What a bead's renderer is given: never what its slots hold. */
  private renderedBead(bead: Bead): RenderedBead {
    const slots: Record<string, SlotShape> = {};
    const visit = (node: LayoutNode): void => {
      switch (node.kind) {
        case "slot":
          slots[node.name] = node.optional
            ? bead.slots[node.name] !== null
            : true;
          break;
        case "row":
        case "col":
          node.children.forEach(visit);
          break;
        case "rowArray":
        case "colArray":
          slots[node.name] = (bead.slots[node.name] as SlotArrayItem[]).length;
          break;
        case "grid": {
          const rows = bead.slots[node.name] as SlotArrayItem[][];
          slots[node.name] = { rows: rows.length, cols: rows[0]?.length ?? 0 };
          break;
        }
      }
    };
    visit(beadType(bead, this.config).layout);
    return {
      type: bead.type,
      properties: bead.properties as never,
      slots,
    };
  }

  private drawBead(bead: Bead, rendered: RenderedBead, shape: string) {
    const renderer = this.renderers[bead.type];
    if (!renderer) {
      throw new Error(`There's no bead renderer for bead type "${bead.type}".`);
    }
    const description = renderer.render(rendered);
    if (
      typeof description !== "object" ||
      description === null ||
      description.kind !== "element"
    ) {
      throw new Error(
        `The bead renderer for "${bead.type}" must return one element.`,
      );
    }
    const present = new Set(
      presentSlots(bead, this.config).map((s) => addressKey(s.address)),
    );
    const slots = new Map<string, StrandView>();
    const build = (child: Child): Node | undefined => {
      if (typeof child === "string") return document.createTextNode(child);
      if (child.kind === "slot") {
        const key = addressKey(child.address);
        if (slots.has(key)) {
          throw new Error(
            `The bead renderer for "${bead.type}" places the slot "${key}" twice.`,
          );
        }
        if (!present.has(key)) {
          if (slotStrand(bead, child.address) === null) return undefined;
          throw new Error(
            `The bead renderer for "${bead.type}" places a slot "${key}" that its beads don't have.`,
          );
        }
        const element = document.createElement("span");
        setAttributes(element, child.attributes);
        element.setAttribute("data-slot", key);
        slots.set(key, { element, beads: [] });
        return element;
      }
      return buildElement(child, build);
    };
    const element = buildElement(description, build);
    for (const key of present) {
      if (!slots.has(key)) {
        throw new Error(
          `The bead renderer for "${bead.type}" doesn't place the slot "${key}".`,
        );
      }
    }
    element.setAttribute("data-bead", bead.type);
    const view: BeadView = { bead, rendered, shape, element, slots };
    this.drawSlots(view);
    return view;
  }

  /** Draws each present slot's strand into its slot element. */
  private drawSlots(view: BeadView): void {
    for (const slot of presentSlots(view.bead, this.config)) {
      this.drawStrand(view.slots.get(addressKey(slot.address))!, slot.strand);
    }
  }
}

function buildElement(
  description: ElementDescription,
  build: (child: Child) => Node | undefined,
): Element {
  const element = document.createElement(description.tag);
  setAttributes(element, description.attributes);
  for (const child of description.children) {
    const node = build(child);
    if (node) element.append(node);
  }
  return element;
}

function setAttributes(element: Element, attributes: Attributes): void {
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) continue;
    element.setAttribute(name, value === true ? "" : String(value));
  }
}

/** The view of the strand a path leads to. */
export function strandViewAt(
  root: StrandView,
  path: readonly PathStep[],
): StrandView {
  let view = root;
  for (const { bead, ...address } of path) {
    view = view.beads[bead]!.slots.get(addressKey(address))!;
  }
  return view;
}

/**
 * The elements a range covers: each bead of a strand range, or each slot of
 * a slot range. A collapsed range covers none.
 */
export function rangeElements(root: StrandView, range: Range): Element[] {
  const view = strandViewAt(root, range.path);
  if (range.kind === "strand") {
    return view.beads.slice(range.start, range.end).map((b) => b.element);
  }
  const { slots } = view.beads[range.bead]!;
  return range.slots.map((address) => slots.get(addressKey(address))!.element);
}

/** Puts the caret element at a position's gap. */
export function placeCaret(
  root: StrandView,
  caret: Element,
  head: Position,
): void {
  const view = strandViewAt(root, head.path);
  view.element.insertBefore(caret, view.beads[head.gap]?.element ?? null);
}
