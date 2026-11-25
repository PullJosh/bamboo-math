import { row, slot } from "@math-libraries/strands";
import { testSerializers } from "@math-libraries/strands/fixtures";
import { page } from "vitest/browser";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { z } from "zod";
import {
  bead,
  beside,
  defaults,
  defineBead,
  definePlugin,
  h,
  mark,
  radical,
  renderSlot,
  stack,
  type Strand,
} from "../index.js";
import { createInput } from "./index.js";

// The shipped STIX Two Math font stylesheet (ADR 0033), measured where it
// draws in real inputs with `data-math-font="stix-two"`. A mark the font
// draws is a mask on its `::before`, which no DOM box shows, so its ink is
// read from screenshots of the page.

const links: HTMLLinkElement[] = [];
function link(href: string): Promise<unknown> {
  const element = document.createElement("link");
  element.rel = "stylesheet";
  element.href = href;
  document.head.append(element);
  links.push(element);
  return new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = reject;
  });
}

beforeAll(async () => {
  await link(new URL("./defaults.css", import.meta.url).href);
  await link(
    new URL("../../fonts/stix-two/stix-two.css", import.meta.url).href,
  );
  await document.fonts.load('32px "stix-two"', "x(");
});

// The font's sizes of the paren, as its MATH table gives their heights, in
// thousandths of an em (read with fontTools).
const parenSizes = [
  933, 1187, 1427, 1667, 1907, 2145, 2385, 2625, 2865, 3101, 3341, 3581, 3821,
];

/** A box of a set height, in em, to stretch the marks beside it. */
const boxBead = defineBead({
  name: "test/box",
  properties: z.object({ height: z.number(), width: z.number() }),
  layout: row(),
  serialize: testSerializers,
  render: ({ properties: { height, width } }) =>
    h("span", {
      class: "test-box",
      style: `display: inline-block; height: ${height}em; width: ${width}em; vertical-align: middle`,
    }),
  read: { name: "box" },
});

/** Its body between two marks, as a bead type author might draw a fence. */
const fenceBead = defineBead({
  name: "test/fence",
  properties: z.object({ open: z.string(), close: z.string() }),
  layout: row(slot("body")),
  serialize: testSerializers,
  render: ({ properties: { open, close } }) =>
    beside([
      mark(open, { class: "test-open" }),
      renderSlot("body"),
      mark(close, { class: "test-close" }),
    ]),
  read: { name: "fence", slots: { body: { name: "body", short: "body" } } },
});

/** Its body under a mark lying across it, such as an overbrace. */
const overBead = defineBead({
  name: "test/over",
  properties: z.object({ char: z.string() }),
  layout: row(slot("body")),
  serialize: testSerializers,
  render: ({ properties: { char: lying } }) =>
    stack([mark(lying, { class: "test-lying" }), renderSlot("body")], {
      baseline: { index: 1, at: "baseline" },
    }),
  read: { name: "over", slots: { body: { name: "body", short: "body" } } },
});

const testBeads = definePlugin("test/beads", () => ({
  beads: [boxBead, fenceBead, overBead],
}));
const plugins = [defaults(), testBeads()];

const fenced = (open: string, close: string, body: Strand) =>
  bead(fenceBead, { open, close }, { body });
const tall = (height: number, width = 0.5) => [
  bead(boxBead, { height, width }),
];

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** The font size every input is drawn at, in px. */
const fontSize = 32;

/**
 * Mounts an input, in black on white at 32px, with the STIX Two Math font
 * unless `font` is false.
 */
function mount(value: Strand, { font = true } = {}) {
  const frame = document.createElement("div");
  frame.style.cssText = `font: ${fontSize}px / 1.5 serif; color: black; background: white; padding: 1em; width: fit-content`;
  const element = document.createElement("span");
  element.style.cssText = "font: inherit; width: fit-content; border: none";
  if (font) element.setAttribute("data-math-font", "stix-two");
  frame.append(element);
  document.body.append(frame);
  const input = createInput(element, { plugins, value });
  cleanups.push(() => {
    input.destroy();
    frame.remove();
  });
  return { frame, element, input };
}

/** Where the page has ink: dark pixels, in CSS px of the viewport. */
interface Ink {
  has(x: number, y: number): boolean;
  /** The bounds of the ink inside a region, or null if it has none. */
  bounds(region: DOMRect): DOMRect | null;
  /**
   * The rows of pixels inside a region, between its first and last rows
   * with ink, that have none, as their distance from the region's top.
   */
  gaps(region: DOMRect): number[];
}

/** Screenshots `frame` and reads its ink. */
async function inkOf(frame: HTMLElement): Promise<Ink> {
  const shot = await page.screenshot({ element: frame, save: false });
  const image = new Image();
  image.src = `data:image/png;base64,${shot}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  const origin = frame.getBoundingClientRect();
  const scale = image.width / origin.width;
  const step = 1 / scale;
  const dark = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= image.width || py >= image.height) {
      return false;
    }
    const i = (py * image.width + px) * 4;
    return data[i]! + data[i + 1]! + data[i + 2]! < 700;
  };
  const pixel = (x: number, y: number) => [
    Math.floor((x - origin.left) * scale),
    Math.floor((y - origin.top) * scale),
  ];
  return {
    has: (x, y) => {
      const [px, py] = pixel(x, y);
      return dark(px!, py!);
    },
    gaps(region) {
      const [left, top] = pixel(region.left, region.top);
      const [right, bottom] = pixel(region.right, region.bottom);
      const inked: number[] = [];
      for (let py = top!; py <= bottom!; py++) {
        for (let px = left!; px <= right!; px++) {
          if (dark(px, py)) {
            inked.push(py);
            break;
          }
        }
      }
      const gaps: number[] = [];
      for (let i = 1; i < inked.length; i++) {
        for (let py = inked[i - 1]! + 1; py < inked[i]!; py++) {
          gaps.push(Math.round(py * step + origin.top - region.top));
        }
      }
      return gaps;
    },
    bounds(region) {
      const [left, top] = pixel(region.left, region.top);
      const [right, bottom] = pixel(region.right, region.bottom);
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let py = top!; py <= bottom!; py++) {
        for (let px = left!; px <= right!; px++) {
          if (dark(px, py)) {
            x0 = Math.min(x0, px);
            y0 = Math.min(y0, py);
            x1 = Math.max(x1, px + 1);
            y1 = Math.max(y1, py + 1);
          }
        }
      }
      if (x0 === Infinity) return null;
      return new DOMRect(
        x0 * step + origin.left,
        y0 * step + origin.top,
        (x1 - x0) * step,
        (y1 - y0) * step,
      );
    },
  };
}

/** A rectangle grown by `x` and `y` px on each side. */
function grown(rect: DOMRect, x: number, y: number): DOMRect {
  return new DOMRect(
    rect.left - x,
    rect.top - y,
    rect.width + 2 * x,
    rect.height + 2 * y,
  );
}

/**
 * Which of `sizes` (heights in thousandths of an em) a mark the font draws
 * shows, as the browser resolved its container queries: one mask layer as
 * tall as a size, or the layers of the assembly.
 */
function drawnSize(element: HTMLElement, sizes: number[]): number | "assembly" {
  const style = getComputedStyle(element, "::before");
  const layers = (style.maskSize || style.webkitMaskSize).split(",");
  if (layers.length > 1) return "assembly";
  const [, height] = layers[0]!.trim().split(/\s+/);
  const units = (parseFloat(height!) / fontSize) * 1000;
  const i = sizes.findIndex((size) => Math.abs(size - units) < 5);
  if (i === -1) throw new Error(`No size is ${units} thousandths of an em`);
  return i;
}

/** TeX's choice: the smallest size at least 90% of the mark's height. */
function texSize(sizes: number[], units: number): number | "assembly" {
  const i = sizes.findIndex((size) => size >= 0.9 * units);
  return i === -1 ? "assembly" : i;
}

describe("STIX Two Math marks", () => {
  /**
   * A fence of parens around a box `height` em tall, with the opening mark
   * and the ink it draws.
   */
  async function paren(height: number) {
    const mounted = mount([fenced("(", ")", tall(height))]);
    const open = mounted.element.querySelector<HTMLElement>(".test-open")!;
    const close = mounted.element.querySelector<HTMLElement>(".test-close")!;
    const ink = await inkOf(mounted.frame);
    const markBox = open.getBoundingClientRect();
    const inkBox = ink.bounds(grown(markBox, 2, markBox.height * 0.1));
    return { ...mounted, open, close, ink, markBox, inkBox: inkBox! };
  }

  test.each(parenSizes.flatMap((size) => [size - 40, size + 40]))(
    "a paren picks its size by TeX's rule, %i thousandths of an em tall over 0.9",
    async (target) => {
      // Mark heights just under and over each size's threshold, size / 0.9.
      const { open } = await paren(target / 0.9 / 1000);
      const height = (open.getBoundingClientRect().height / fontSize) * 1000;
      expect(drawnSize(open, parenSizes)).toBe(texSize(parenSizes, height));
    },
  );

  /** A fence of `open` and `close` around a box, with its marks' ink. */
  async function fence(open: string, close: string, height: number) {
    const mounted = mount([fenced(open, close, tall(height))]);
    const ink = await inkOf(mounted.frame);
    const marks = [".test-open", ".test-close"].map((selector) => {
      const element = mounted.element.querySelector<HTMLElement>(selector)!;
      const markBox = element.getBoundingClientRect();
      const inkBox = ink.bounds(grown(markBox, 1, markBox.height * 0.1));
      return { element, markBox, inkBox: inkBox! };
    });
    return { ...mounted, ink, marks };
  }

  test.each([
    ["(", ")"],
    ["[", "]"],
    ["{", "}"],
    ["⌈", "⌉"],
    ["⌊", "⌋"],
    ["|", "|"],
    ["‖", "‖"],
  ])(
    "%s and %s assembled taller than their sizes reach their whole height, with no gaps",
    async (open, close) => {
      const { ink, marks } = await fence(open, close, 7);
      for (const { element, markBox, inkBox } of marks) {
        expect(drawnSize(element, [])).toBe("assembly");
        expect(Math.abs(inkBox.top - markBox.top)).toBeLessThan(0.1 * fontSize);
        expect(Math.abs(inkBox.bottom - markBox.bottom)).toBeLessThan(
          0.1 * fontSize,
        );
        expect(ink.gaps(inkBox)).toEqual([]);
      }
    },
  );

  test.each([1, 2.5, 7])(
    "a bar %fem tall is drawn centred across its mark",
    async (height) => {
      for (const bar of ["|", "‖"]) {
        const { marks } = await fence(bar, bar, height);
        for (const { markBox, inkBox } of marks) {
          const inkMiddle = (inkBox.left + inkBox.right) / 2;
          const markMiddle = (markBox.left + markBox.right) / 2;
          expect(Math.abs(inkMiddle - markMiddle)).toBeLessThan(1);
        }
      }
    },
  );

  test.each([1, 2.5, 7])(
    "a radical %fem tall is drawn from its mark's top right, where its rule starts",
    async (height) => {
      const { frame, element } = mount([
        bead(radical, {}, { index: null, radicand: tall(height) }),
      ]);
      const sign = element.querySelector<HTMLElement>(".math-mark")!;
      const ink = await inkOf(frame);
      const markBox = sign.getBoundingClientRect();
      const inkBox = ink.bounds(grown(markBox, 0, markBox.height * 0.2))!;
      expect(Math.abs(inkBox.right - markBox.right)).toBeLessThan(1.5);
      expect(Math.abs(inkBox.top - markBox.top)).toBeLessThan(1.5);
    },
  );
});
