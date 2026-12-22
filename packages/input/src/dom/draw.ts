import type { InputConfig } from "../config.js";
import {
  type PathStep,
  type Position,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import {
  addressKey,
  checkSlotsPlaced,
  describeBead,
  placeSlot,
  renderedBeadOf,
} from "../bead-drawing.js";
import type { BracketGroup } from "../bracket-groups.js";
import { mark as drawnMark } from "../drawing.js";
import type { Range } from "../range.js";
import { charOf } from "../strand-helpers.js";
import { presentSlots } from "../structure-edits.js";
import type {
  Attributes,
  Child,
  ElementDescription,
  RenderedBead,
} from "../renderer.js";

// Draws an input's contents into an element with its bead types' `render`
// (ADR 0029), keeping
// a record of what it drew so that the next draw only redraws beads whose
// shape changed, and so that positions can be mapped to elements.

/**
 * A strand as drawn: its element, each of its beads as drawn, and, in a
 * slot, the slot's address in its bead.
 */
export interface DrawnStrand {
  element: HTMLElement;
  beads: DrawnBead[];
  address?: SlotAddress;
}

/**
 * A bead as drawn: the bead last drawn into it, what its bead renderer was
 * given, its root element, and each present slot as drawn, by slot address
 * key (see `addressKey`).
 */
export interface DrawnBead {
  bead: Bead;
  rendered: RenderedBead;
  shape: string;
  element: Element;
  slots: Map<string, DrawnStrand>;
  /** The bracket group the bead opens or closes, if it's a grown bracket. */
  group?: DrawnGroup;
}

/**
 * A bracket group as drawn (ADR 0041): the element around the brackets and
 * what's between them, the element around what's between them, and what each
 * bracket's element held before it was drawn grown.
 */
export interface DrawnGroup {
  element: HTMLElement;
  body: HTMLElement;
  open: DrawnBead;
  close: DrawnBead;
  text: [Node[], Node[]];
}

export { addressKey };

/** Sets or removes a data attribute the input owns. */
export function mark(element: Element, name: string, on: boolean): void {
  if (on) element.setAttribute(name, "");
  else element.removeAttribute(name);
}

/** Draws strands into their elements, reusing what it can. */
export class Drawer {
  constructor(private config: InputConfig) {}

  /** Draws `strand` over the drawn strand, redrawing only what changed. */
  drawStrand(drawn: DrawnStrand, strand: Strand): void {
    const old = drawn.beads;
    const used = new Set<DrawnBead>();
    // Beads that are the same object are drawn as they were.
    const next: (DrawnBead | undefined)[] = strand.map((bead) => {
      const same = old.find((v) => v.bead === bead && !used.has(v));
      if (same) used.add(same);
      return same;
    });
    // Otherwise, the bead at the same index is kept if only what its slots
    // hold changed, and its slots are drawn again.
    const beads = strand.map((bead, index) => {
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
    for (const bead of old) if (!used.has(bead)) bead.element.remove();
    const element = drawn.element;
    beads.forEach((bead, index) => {
      const at = element.children[index];
      if (at !== bead.element) element.insertBefore(bead.element, at ?? null);
    });
    drawn.beads = beads;
    mark(element, "data-empty", strand.length === 0);
  }

  /** The bracket groups drawn, innermost first. */
  private groups: DrawnGroup[] = [];

  /**
   * Draws brackets grown: each pair, with what's between them, in one element,
   * and each bracket as a mark, which CSS stretches to it. The groups are
   * given innermost first, and must have been taken out (`ungroup`) before
   * the strands were drawn.
   */
  group(root: DrawnStrand, groups: readonly BracketGroup[]): void {
    for (const { path, open: from, close: to } of groups) {
      const { beads } = drawnStrandAt(root, path);
      const open = beads[from]!;
      const close = beads[to]!;
      // Pairs that cross can't both be groups: the inner one is.
      if (open.element.parentNode !== close.element.parentNode) continue;
      const element = document.createElement("span");
      element.className = "bamboo-beside bamboo-brackets";
      const body = document.createElement("span");
      body.className = "bamboo-brackets-body";
      open.element.before(element);
      while (open.element.nextSibling !== close.element) {
        body.append(open.element.nextSibling!);
      }
      element.append(open.element, body, close.element);
      const text: DrawnGroup["text"] = [
        [...open.element.childNodes],
        [...close.element.childNodes],
      ];
      for (const bracket of [open, close]) {
        bracket.element.replaceChildren(
          buildElement(drawnMark(charOf(bracket.bead)!), () => undefined),
        );
      }
      const group: DrawnGroup = { element, body, open, close, text };
      open.group = close.group = group;
      this.groups.push(group);
    }
  }

  /** Takes every bracket group out, leaving each strand's beads flat. */
  ungroup(): void {
    for (const { element, body, open, close, text } of this.groups.reverse()) {
      open.element.replaceChildren(...text[0]);
      close.element.replaceChildren(...text[1]);
      delete open.group;
      delete close.group;
      element.replaceWith(open.element, ...body.childNodes, close.element);
    }
    this.groups = [];
  }

  /** What a bead's renderer is given: never what its slots hold. */
  private renderedBead(bead: Bead): RenderedBead {
    return renderedBeadOf(bead, this.config);
  }

  private drawBead(bead: Bead, rendered: RenderedBead, shape: string) {
    const drawing = describeBead(bead, rendered, this.config);
    const slots = new Map<string, DrawnStrand>();
    const build = (child: Child): Node | undefined => {
      if (typeof child === "string") return document.createTextNode(child);
      if (child.kind === "slot") {
        const key = placeSlot(drawing, child);
        if (key === undefined) return undefined;
        const element = document.createElement("span");
        setAttributes(element, child.attributes);
        element.setAttribute("data-slot", key);
        slots.set(key, { element, beads: [], address: child.address });
        return element;
      }
      return buildElement(child, build);
    };
    const element = buildElement(drawing.description, build);
    checkSlotsPlaced(drawing);
    element.setAttribute("data-bead", bead.type);
    const drawn: DrawnBead = { bead, rendered, shape, element, slots };
    this.drawSlots(drawn);
    return drawn;
  }

  /** Draws each present slot's strand into its slot element. */
  private drawSlots(drawn: DrawnBead): void {
    for (const slot of presentSlots(drawn.bead, this.config)) {
      this.drawStrand(drawn.slots.get(addressKey(slot.address))!, slot.strand);
    }
  }
}

const svgNamespace = "http://www.w3.org/2000/svg";

/**
 * Builds an element and its children. An `svg` element and everything in it
 * are made in the SVG namespace, so a bead renderer can draw marks with them.
 */
function buildElement(
  description: ElementDescription,
  build: (child: Child) => Node | undefined,
  inSvg = false,
): Element {
  const svg = inSvg || description.tag === "svg";
  const element = svg
    ? document.createElementNS(svgNamespace, description.tag)
    : document.createElement(description.tag);
  setAttributes(element, description.attributes);
  for (const child of description.children) {
    const node =
      typeof child !== "string" && child.kind === "element"
        ? buildElement(child, build, svg)
        : build(child);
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

/** The drawn strand a path leads to. */
export function drawnStrandAt(
  root: DrawnStrand,
  path: readonly PathStep[],
): DrawnStrand {
  let drawn = root;
  for (const { bead, ...address } of path) {
    drawn = drawn.beads[bead]!.slots.get(addressKey(address))!;
  }
  return drawn;
}

/**
 * The elements a range covers: each bead of a strand range, or each slot of
 * a slot range. A collapsed range covers none.
 */
export function rangeElements(root: DrawnStrand, range: Range): Element[] {
  const drawn = drawnStrandAt(root, range.path);
  if (range.kind === "strand") {
    return drawn.beads.slice(range.start, range.end).map((b) => b.element);
  }
  const { slots } = drawn.beads[range.bead]!;
  return range.slots.map((address) => slots.get(addressKey(address))!.element);
}

/** Puts the caret element at a position's gap. */
export function placeCaret(
  root: DrawnStrand,
  caret: Element,
  head: Position,
): void {
  insertAtGap(drawnStrandAt(root, head.path), caret, head.gap);
}

/**
 * Puts an element at a gap of a drawn strand, where the next bead would go: in
 * a bracket group, between its brackets, or beside the group, never between a
 * bracket and the edge of its group.
 */
export function insertAtGap(
  drawn: DrawnStrand,
  element: Element,
  gap: number,
): void {
  const next = drawn.beads[gap];
  if (!next) drawn.element.append(element);
  else if (next.group?.open === next) next.group.element.before(element);
  else if (next.group) next.group.body.append(element);
  else next.element.before(element);
}
