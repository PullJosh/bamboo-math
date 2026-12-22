import { row, slot } from "@bamboo-math/strands";
import { testSerializers } from "../fixtures/bead-types.js";
import { commands, page, server } from "vitest/browser";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import {
  beside,
  defaults,
  defineBead,
  definePlugin,
  h,
  mark,
  renderSlot,
  stack,
} from "../index.js";
import {
  bead,
  fraction,
  integral,
  char,
  radical,
  sum,
  type Strand,
} from "@bamboo-math/strands";
import { examples } from "../fixtures/index.js";
import { createInput } from "./index.js";

// The shipped STIX Two Math font stylesheet (ADR 0033), measured where it
// draws in real inputs with `font: "stix-two"`. A mark the font
// draws is a mask on its `::before`, which no DOM box shows, so its ink is
// read from screenshots of the page.

// Nearly every test takes a screenshot, which waits for the page to hold
// still. On a busy machine running every package's tests at once, that wait
// alone outran the default 15s in WebKit, so these tests get longer.
vi.setConfig({ testTimeout: 60_000 });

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
  // Room for every frame a test mounts, so taking a screenshot never scrolls
  // the page and moves what was measured before it.
  await page.viewport(1200, 1000);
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
const chars = (text: string) => [...text].map((value) => bead(char, { value }));

/** The baseline of an element's last line of text, as a y coordinate. */
function baselineOf(element: Element): number {
  const probe = document.createElement("span");
  probe.style.cssText = "display: inline-block; width: 0; height: 0";
  element.append(probe);
  const y = probe.getBoundingClientRect().bottom;
  probe.remove();
  return y;
}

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
  // Wide enough for what each test draws: a shrink-to-fit input would be too
  // narrow in Firefox, which sizes a mark by its min-width when it measures
  // the input's contents.
  element.style.cssText = "font: inherit; width: 24em; border: none";
  frame.append(element);
  document.body.append(frame);
  const input = createInput(element, {
    plugins,
    value,
    ...(font && { font: "stix-two" }),
  });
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
  // Firefox decodes a mask image it hasn't drawn before after a frame or
  // two, so the screenshot waits for it.
  await new Promise((resolve) => setTimeout(resolve, 100));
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

  test.each([
    ["|", 1],
    ["|", 2.5],
    ["|", 7],
    ["‖", 1],
    ["‖", 2.5],
    ["‖", 7],
  ])("%s %fem tall is drawn centred across its mark", async (bar, height) => {
    const { marks } = await fence(bar, bar, height);
    for (const { markBox, inkBox } of marks) {
      const inkMiddle = (inkBox.left + inkBox.right) / 2;
      const markMiddle = (markBox.left + markBox.right) / 2;
      expect(Math.abs(inkMiddle - markMiddle)).toBeLessThan(1);
    }
  });

  // Just past each threshold, where the size picked is the furthest past
  // the mark, and all below the largest size, so a size is drawn and not
  // the assembly.
  test.each([
    ["(", 1.2],
    ["(", 1.35],
    ["(", 1.5],
    ["(", 2.1],
    ["(", 2.7],
    ["(", 3.3],
    ["⟨", 1.2],
    ["⟨", 1.35],
    ["⟨", 1.5],
    ["⟨", 2.1],
    ["⟨", 2.7],
    ["⟨", 3.3],
    ["{", 1.2],
    ["{", 1.35],
    ["{", 1.5],
    ["{", 2.1],
    ["{", 2.7],
    ["{", 3.3],
  ])(
    "%s around a box %fem tall is drawn whole at the size it picks, however far that overflows its mark",
    async (drawn, height) => {
      const { frame, element } = mount([fenced(drawn, drawn, tall(height))]);
      // Room in the input, which clips what overflows it.
      element.style.padding = "1em";
      const open = element.querySelector<HTMLElement>(".test-open")!;
      const style = getComputedStyle(open, "::before");
      const layers = (style.maskSize || style.webkitMaskSize).split(",");
      expect(layers).toHaveLength(1);
      const size = parseFloat(layers[0]!.trim().split(/\s+/)[1]!);
      const ink = await inkOf(frame);
      const markBox = open.getBoundingClientRect();
      const inkBox = ink.bounds(grown(markBox, 2, markBox.height))!;
      expect(
        Math.abs(inkBox.height - size),
        `ink ${inkBox.height}px, size ${size}px`,
      ).toBeLessThan(0.08 * fontSize);
    },
  );

  test.each([1, 2.5, 7])(
    "a radical %fem tall is drawn from its mark's top right, where its rule starts",
    async (height) => {
      const { frame, element } = mount([
        bead(radical, {}, { index: null, radicand: tall(height) }),
      ]);
      const sign = element.querySelector<HTMLElement>(".bamboo-mark")!;
      const ink = await inkOf(frame);
      const markBox = sign.getBoundingClientRect();
      const inkBox = ink.bounds(grown(markBox, 0, markBox.height * 0.2))!;
      expect(Math.abs(inkBox.right - markBox.right)).toBeLessThan(1.5);
      expect(Math.abs(inkBox.top - markBox.top)).toBeLessThan(1.5);
    },
  );

  test.each([
    ["x", chars("x"), true],
    [
      "a fraction",
      [bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") })],
      true,
    ],
    ["a box 2em tall", tall(2), true],
    ["a box 5em tall", tall(5), true],
    ["x, without the font", chars("x"), false],
    ["a box 5em tall, without the font", tall(5), false],
  ])(
    "a radical's sign meets its bar with no gap or step, around %s",
    async (_, radicand, font) => {
      const { frame, element } = mount(
        [bead(radical, {}, { index: null, radicand })],
        { font },
      );
      element.style.padding = "1em";
      const ink = await inkOf(frame);
      const sign = element
        .querySelector(".bamboo-mark")!
        .getBoundingClientRect();
      const bar = element
        .querySelector(".bamboo-radical-radicand")!
        .getBoundingClientRect();
      const top = (from: number, to: number) =>
        ink.bounds(new DOMRect(from, sign.top - 8, to - from, 40))!.top;
      // The sign isn't over the radicand.
      expect(Math.abs(sign.right - bar.left)).toBeLessThan(0.5);
      // The sign is no higher than the bar.
      const level = top(bar.left + 4, bar.right - 4);
      expect(top(sign.left, bar.right)).toBeGreaterThan(level - 0.6);
      // The bar's ink is unbroken from where the sign meets it.
      const y = level + 0.5;
      let x = sign.left;
      while (!ink.has(x, y)) x += 0.5;
      expect(x).toBeLessThan(sign.right);
      for (; x < bar.right - 4; x += 0.5) {
        expect(ink.has(x, y), `ink at ${x - sign.right}px`).toBe(true);
      }
    },
  );

  // Mark heights between the radical's sizes (1.19em, 1.85em, 2.37em and
  // 2.89em tall), where a size drawn at its natural height would hang below
  // the radicand.
  test.each([1.2, 1.5, 1.9, 2.4])(
    "a radical %fem tall fills its mark's height exactly, from its rule to its radicand's foot",
    async (height) => {
      const { frame, element } = mount([
        bead(radical, {}, { index: null, radicand: tall(height) }),
      ]);
      // Room in the input, which clips what overflows it.
      element.style.padding = "1em";
      const sign = element.querySelector<HTMLElement>(".bamboo-mark")!;
      const radicand = element.querySelector<HTMLElement>(
        ".bamboo-radical-radicand",
      )!;
      const ink = await inkOf(frame);
      const markBox = sign.getBoundingClientRect();
      // Left of the rule, and far below the mark.
      const inkBox = ink.bounds(
        new DOMRect(
          markBox.left - 2,
          markBox.top - 0.5 * fontSize,
          markBox.width + 1,
          markBox.height + fontSize,
        ),
      )!;
      const at = `${height}em: mark ${markBox.top}–${markBox.bottom}, ink ${inkBox.top}–${inkBox.bottom}`;
      expect(Math.abs(inkBox.top - markBox.top), at).toBeLessThan(1.5);
      expect(Math.abs(inkBox.bottom - markBox.bottom), at).toBeLessThan(1.5);
      expect(inkBox.bottom, at).toBeLessThanOrEqual(
        radicand.getBoundingClientRect().bottom + 1,
      );
    },
  );

  // Around a letter, and boxes from one line to past the largest size, with
  // how much further, in em, the sign may sit. The mark's width is a line,
  // but a size scaled down to a mark just past the size below it is
  // narrower than that size at its full height, by up to 0.14em, and STIX
  // Two's 2.89em size by 0.22em, as it's narrower than its 2.37em size.
  test.each<[string, () => Strand, number]>([
    ["x", () => chars("x"), 0.15],
    ["a box 1.3em tall", () => tall(1.3), 0.15],
    ["a box 1.7em tall", () => tall(1.7), 0.15],
    // A mark 2.41em tall, just past the 2.37em size.
    ["a box 2.2em tall", () => tall(2.2), 0.25],
    ["a box 2.7em tall", () => tall(2.7), 0.05],
  ])(
    "a radical around %s sits no further from what's before it than without the font, its ink inside its mark",
    async (_, radicand, further) => {
      const gap = async (font: boolean) => {
        const { frame, element } = mount(
          [
            // Ink with no side bearings of its own, in either input.
            ...tall(0.6, 0.3),
            bead(radical, {}, { index: null, radicand: radicand() }),
          ],
          { font },
        );
        element.style.padding = "1em";
        const before = element.querySelector<HTMLElement>(".test-box")!;
        before.style.background = "black";
        const sign = element.querySelector<HTMLElement>(".bamboo-mark")!;
        const ink = await inkOf(frame);
        const beforeInk = ink.bounds(before.getBoundingClientRect())!;
        const markBox = sign.getBoundingClientRect();
        // The sign alone: from the end of what's before it to the rule.
        const signInk = ink.bounds(
          new DOMRect(
            beforeInk.right + 1,
            markBox.top - 0.2 * fontSize,
            markBox.right - beforeInk.right - 1,
            markBox.height + 0.4 * fontSize,
          ),
        )!;
        return { gap: signInk.left - beforeInk.right, markBox, signInk };
      };
      const plain = await gap(false);
      const fitted = await gap(true);
      const at = `gap ${fitted.gap}px, without the font ${plain.gap}px`;
      expect(fitted.gap, at).toBeLessThanOrEqual(
        plain.gap + further * fontSize,
      );
      // In Firefox a mark can't follow a height only its layout knows, so the
      // sign reaches out to the left around a tall bead of another's.
      if (server.browser !== "firefox") {
        expect(fitted.signInk.left).toBeGreaterThanOrEqual(
          fitted.markBox.left - 1,
        );
      }
      expect(fitted.signInk.right).toBeLessThanOrEqual(
        fitted.markBox.right + 1,
      );
    },
  );

  test.each([
    ["∛", 1.5],
    ["∛", 2.2],
    ["∜", 1.5],
    ["∜", 2.2],
  ])(
    "%s %fem tall fills its mark's height exactly between its sizes",
    async (drawn, height) => {
      const { frame, element } = mount([fenced(drawn, drawn, tall(height))]);
      element.style.padding = "1em";
      const open = element.querySelector<HTMLElement>(".test-open")!;
      const markBox = open.getBoundingClientRect();
      const inkBox = (await inkOf(frame)).bounds(
        grown(markBox, 0, markBox.height),
      )!;
      const at = `mark ${markBox.top}–${markBox.bottom}, ink ${inkBox.top}–${inkBox.bottom}`;
      expect(Math.abs(inkBox.top - markBox.top), at).toBeLessThan(1.5);
      expect(Math.abs(inkBox.bottom - markBox.bottom), at).toBeLessThan(1.5);
    },
  );

  test("a paren's width follows its height as it changes, holding its ink", async () => {
    const { frame, input, element } = mount([fenced("(", ")", tall(1))]);
    const widths: number[] = [];
    for (const height of [0.6, 1, 1.5, 2, 3, 4, 6, 3, 1]) {
      input.value = [fenced("(", ")", tall(height))];
      const open = element.querySelector<HTMLElement>(".test-open")!;
      const markBox = open.getBoundingClientRect();
      const inkBox = (await inkOf(frame)).bounds(
        grown(markBox, 0.2 * fontSize, markBox.height * 0.1),
      )!;
      widths.push(markBox.width / fontSize);
      // The ink stays inside its mark.
      expect(inkBox.left).toBeGreaterThanOrEqual(markBox.left - 1);
      expect(inkBox.right).toBeLessThanOrEqual(markBox.right + 1);
    }
    // Wider as it grows, and back as it shrinks.
    for (let i = 1; i < 7; i++) {
      expect(widths[i]!).toBeGreaterThanOrEqual(widths[i - 1]! - 0.01);
    }
    expect(widths[6]! - widths[0]!).toBeGreaterThan(0.1);
    expect(widths[7]).toBeCloseTo(widths[4]!, 2);
    expect(widths[8]).toBeCloseTo(widths[1]!, 2);
  });

  test("a paren around contents that wrap is as wide as for any contents that tall", async () => {
    const boxes = Array.from({ length: 12 }, () => tall(0.8, 0.6)).flat();
    const { element } = mount([fenced("(", ")", boxes)]);
    // As an input author might let the contents wrap, in a narrow input.
    element.style.whiteSpace = "normal";
    element.style.width = "5em";
    const open = element.querySelector<HTMLElement>(".test-open")!;
    const wrapped = open.getBoundingClientRect();
    expect(wrapped.height).toBeGreaterThan(1.6 * fontSize);
    const unwrapped = mount([
      fenced("(", ")", tall(wrapped.height / fontSize - 0.02)),
    ]).element.querySelector<HTMLElement>(".test-open")!;
    const same = unwrapped.getBoundingClientRect();
    expect(Math.abs(same.height - wrapped.height)).toBeLessThan(1.5);
    expect(Math.abs(same.width - wrapped.width)).toBeLessThan(0.5);
  });

  test.each([
    ["(", ")", 1],
    ["(", ")", 2.5],
    ["(", ")", 7],
    ["[", "]", 1],
    ["[", "]", 2.5],
    ["[", "]", 7],
    ["{", "}", 1],
    ["{", "}", 2.5],
    ["{", "}", 7],
    ["⟨", "⟩", 1],
    ["⟨", "⟩", 2.5],
    ["⟨", "⟩", 7],
  ])(
    "%s and %s %fem tall are drawn facing each other",
    async (open, close, height) => {
      const { ink, marks } = await fence(open, close, height);
      for (const [i, { markBox, inkBox }] of marks.entries()) {
        // At the middle, an opening mark's ink is at its left, a closing
        // mark's at its right.
        const middle = (markBox.top + markBox.bottom) / 2;
        const band = 0.1 * fontSize;
        const across = new DOMRect(
          inkBox.left,
          middle - band,
          inkBox.width,
          2 * band,
        );
        const at = ink.bounds(across)!;
        const fromLeft = (at.left + at.right) / 2 - inkBox.left;
        if (i === 0) expect(fromLeft).toBeLessThan(inkBox.width / 2);
        else expect(fromLeft).toBeGreaterThan(inkBox.width / 2);
      }
    },
  );

  // The font's horizontal drawings (⏞ ⏟), and upright marks it has no
  // horizontal drawing of, turned as the input's own shapes turn: a start
  // mark opens down onto what follows it.
  test.each([
    ["⏞", 3, "up"],
    ["⏞", 8, "up"],
    ["⏟", 3, "down"],
    ["⏟", 8, "down"],
    ["(", 3, "up"],
    ["(", 8, "up"],
    [")", 3, "down"],
    ["{", 3, "up"],
    ["{", 8, "up"],
    ["}", 3, "down"],
  ])(
    "%s lies across what it's over, %fem wide, its middle reaching %s past its ends",
    async (lying, width, points) => {
      const { frame, element } = mount([
        bead(overBead, { char: lying }, { body: tall(0.6, width) }),
      ]);
      const across = element.querySelector<HTMLElement>(".test-lying")!;
      const drawing = across.querySelector(".bamboo-mark-drawing")!;
      expect(getComputedStyle(drawing).display).toBe("none");
      const markBox = across.getBoundingClientRect();
      const ink = await inkOf(frame);
      const inkBox = ink.bounds(grown(markBox, markBox.width * 0.1, 4))!;
      // At least 90% of the mark's length, by TeX's rule, and not past it.
      expect(inkBox.width).toBeGreaterThan(0.9 * markBox.width - 2);
      expect(inkBox.width).toBeLessThan(markBox.width + 2);
      expect(inkBox.height).toBeLessThan(0.6 * fontSize);
      // The mark's middle reaches past its ends.
      const middle = (markBox.left + markBox.right) / 2;
      const tip = ink.bounds(
        new DOMRect(middle - 1, inkBox.top, 2, inkBox.height),
      )!;
      const end = ink.bounds(
        new DOMRect(inkBox.left + 2, inkBox.top, 2, inkBox.height),
      )!;
      if (points === "up") expect(tip.top).toBeLessThan(end.top - 2);
      else expect(tip.bottom).toBeGreaterThan(end.bottom + 2);
    },
  );

  // Marks the font draws only lying, upright: their lying drawing turned
  // back, so a mark that opens down opens right.
  test.each([
    ["⏞", "left"],
    ["⏟", "right"],
  ])(
    "%s stands upright beside what it fences, its middle reaching %s past its ends",
    async (drawn, points) => {
      const { frame, element } = mount([fenced(drawn, drawn, tall(3))]);
      const open = element.querySelector<HTMLElement>(".test-open")!;
      const drawing = open.querySelector(".bamboo-mark-drawing")!;
      expect(getComputedStyle(drawing).display).toBe("none");
      const markBox = open.getBoundingClientRect();
      const ink = await inkOf(frame);
      const inkBox = ink.bounds(grown(markBox, 4, markBox.height * 0.1))!;
      expect(inkBox.height).toBeGreaterThan(0.9 * markBox.height - 2);
      expect(inkBox.height).toBeLessThan(markBox.height + 2);
      expect(inkBox.width).toBeLessThan(0.6 * fontSize);
      const middle = (markBox.top + markBox.bottom) / 2;
      const tip = ink.bounds(
        new DOMRect(inkBox.left, middle - 1, inkBox.width, 2),
      )!;
      const end = ink.bounds(
        new DOMRect(inkBox.left, inkBox.top + 2, inkBox.width, 2),
      )!;
      if (points === "left") expect(tip.left).toBeLessThan(end.left - 2);
      else expect(tip.right).toBeGreaterThan(end.right + 2);
    },
  );

  test("a custom bead's mark is drawn by the font, though the input has no shape for it", async () => {
    const { frame, element } = mount([fenced("⌈", "⌉", tall(3))]);
    const open = element.querySelector<HTMLElement>(".test-open")!;
    const drawing = open.querySelector(".bamboo-mark-drawing")!;
    expect(getComputedStyle(drawing).display).toBe("none");
    const markBox = open.getBoundingClientRect();
    expect(markBox.height).toBeGreaterThan(2.9 * fontSize);
    const inkBox = (await inkOf(frame)).bounds(
      grown(markBox, 2, markBox.height * 0.1),
    )!;
    expect(inkBox.height).toBeGreaterThan(markBox.height * 0.9);
  });

  test.each([
    // The font's largest sizes: their advance and ink widths, in
    // thousandths of an em.
    ["⟨", 7, 675, 570],
    // A radical's from its ink: as wide as its widest size's ink, 1182.
    ["√", 7, 1182, 1157],
    ["(", 4, 633, 498],
  ])(
    "%s %fem tall is as wide as the font draws it, and its ink is whole",
    async (drawn, height, advance, inkWidth) => {
      const { frame, element } = mount([fenced(drawn, drawn, tall(height))]);
      const open = element.querySelector<HTMLElement>(".test-open")!;
      const markBox = open.getBoundingClientRect();
      const inkBox = (await inkOf(frame)).bounds(
        grown(markBox, 2, markBox.height * 0.1),
      )!;
      expect((markBox.width / fontSize) * 1000).toBeCloseTo(advance, -1);
      expect(
        Math.abs((inkBox.width / fontSize) * 1000 - inkWidth),
      ).toBeLessThan(40);
    },
  );

  test("a character the font has no drawing for falls back to its text", async () => {
    // U+2307 WAVY LINE: no mark the font stretches.
    const { element } = mount([fenced("⌇", "⌇", tall(3))]);
    const open = element.querySelector<HTMLElement>(".test-open")!;
    const drawing = open.querySelector(".bamboo-mark-drawing")!;
    expect(drawing.textContent).toBe("⌇");
    expect(getComputedStyle(drawing).display).not.toBe("none");
    expect(getComputedStyle(open, "::before").content).toMatch(
      /^(none|normal)$/,
    );
    expect(open.getBoundingClientRect().height).toBeLessThan(2 * fontSize);
  });
});

describe("an input with STIX Two Math", () => {
  const frac = (numerator: Strand, denominator: Strand) =>
    bead(fraction, {}, { numerator, denominator });
  const half = () => frac(chars("1"), chars("2"));
  const example = (name: string) => examples.find((e) => e.name === name)!.root;

  // The rows of the playground's fonts page, a custom bead's parens drawn by
  // the test's fence.
  test.each<[string, () => Strand]>([
    ["Quadratic formula", () => example("Quadratic formula")],
    [
      "Radicals",
      () => [
        bead(radical, {}, { index: null, radicand: chars("2") }),
        ...chars("+"),
        bead(radical, {}, { index: chars("3"), radicand: chars("x") }),
        ...chars("+"),
        bead(
          radical,
          {},
          { index: null, radicand: [frac([half()], chars("y"))] },
        ),
      ],
    ],
    ["Parens", () => [fenced("(", ")", chars("x,y"))]],
    [
      "Parens, growing",
      () => [
        fenced("(", ")", chars("x")),
        fenced("(", ")", [half()]),
        fenced("(", ")", [frac([half()], [half()])]),
        fenced("(", ")", [frac([frac([half()], [half()])], [half()])]),
      ],
    ],
    ["Matrix", () => example("Matrix")],
    ["Piecewise", () => example("Piecewise")],
    ["System", () => example("System of equations")],
    ["Sum", () => example("Sum")],
    ["Integral", () => example("Integral")],
    [
      "Integral, tall limits",
      () => [
        bead(integral, {}, { upper: [half()], lower: [...chars("-"), half()] }),
        ...chars("xdx"),
      ],
    ],
    ["Nested", () => example("Nested")],
  ])(
    "%s can't be scrolled any more than without the font",
    async (_, value) => {
      const overflow = (font: boolean) => {
        const { element } = mount(value(), { font });
        // A field's own line height, as the playground's inputs have.
        element.style.lineHeight = "normal";
        return {
          y: element.scrollHeight - element.clientHeight,
          x: element.scrollWidth - element.clientWidth,
        };
      };
      const plain = overflow(false);
      const fitted = overflow(true);
      expect(fitted.y, "vertically").toBeLessThanOrEqual(Math.max(0, plain.y));
      expect(fitted.x, "horizontally").toBeLessThanOrEqual(
        Math.max(0, plain.x),
      );
    },
  );
});

describe("STIX Two Math letters", () => {
  /** An input holding `f`, its text in the font too, unlike other tests'. */
  function mountLetter() {
    const { frame, element } = mount(chars("f"));
    element.style.removeProperty("font-family");
    const f = element.querySelector<HTMLElement>("[data-letter]")!;
    return { frame, f };
  }

  // Its math italic f is 0.584em wide and reaches 0.225em below the baseline,
  // where its upright f is 0.31em wide and stands on it (read with fontTools).
  const ownItalics = CSS.supports("text-transform", "math-auto");

  test("are the font's own italics, where the browser can draw them", async () => {
    const { frame, f } = mountLetter();
    await document.fonts.load('italic 32px "stix-two-italic"', "\u{1D453}");
    const box = f.getBoundingClientRect();
    const ink = (await inkOf(frame)).bounds(grown(box, 8, 0))!;
    const descent = (ink.bottom - baselineOf(f)) / fontSize;
    if (ownItalics) expect(descent).toBeGreaterThan(0.18);
    else expect(descent).toBeLessThan(0.06);
    expect(f.textContent).toBe("f");
  });

  test("are the font's upright ones where a styler sets them upright", async () => {
    const { frame, f } = mountLetter();
    f.closest("[data-bead]")!.setAttribute("data-bamboo-upright", "");
    const box = f.getBoundingClientRect();
    const ink = (await inkOf(frame)).bounds(grown(box, 8, 0))!;
    expect((ink.bottom - baselineOf(f)) / fontSize).toBeLessThan(0.06);
  });
});

describe("STIX Two Math big operators", () => {
  // The display sizes, from the font's MATH table and outlines (read with
  // fontTools), in thousandths of an em: the first size at least
  // displayOperatorMinHeight (1800) tall, or the largest.
  const displaySum = { inkHeight: 1325 };
  const displayIntegral = {
    advance: 1032,
    italicCorrection: 540,
    inkTop: 1429,
    inkBottom: -917,
  };

  /** The ink of a sign alone, and where it sits against the baseline. */
  async function signOf(value: Strand, selector: string) {
    const { frame, element } = mount(value);
    const sign = element.querySelector<HTMLElement>(selector)!;
    const base = baselineOf(frame);
    const box = sign.getBoundingClientRect();
    const ink = (await inkOf(frame)).bounds(
      grown(element.getBoundingClientRect(), 0, 0.8 * fontSize),
    )!;
    return { frame, element, sign, base, box, ink };
  }

  test("a sum's sign is the font's display size, centred on the math axis, its text left to copy", async () => {
    const { sign, base, ink } = await signOf([bead(sum)], ".bamboo-sum-sign");
    expect(sign.textContent).toBe("∑");
    expect((ink.height / fontSize) * 1000).toBeCloseTo(
      displaySum.inkHeight,
      -2,
    );
    // Half an x-height above the baseline (ADR 0025): STIX Two's is 0.473em.
    const middle = (ink.top + ink.bottom) / 2;
    expect((base - middle) / fontSize).toBeCloseTo(0.473 / 2, 1);
  });

  test("an integral's sign is the font's display size", async () => {
    const { ink } = await signOf([bead(integral)], ".bamboo-integral-glyph");
    const height = displayIntegral.inkTop - displayIntegral.inkBottom;
    expect((ink.height / fontSize) * 1000).toBeCloseTo(height, -2);
  });

  test("an integral's limits sit beside its sign, as TeX places scripts on a display integral", async () => {
    // The sign alone, then with limits: the sign doesn't move.
    const alone = await signOf([bead(integral)], ".bamboo-integral-glyph");
    const { frame, element } = mount([
      bead(integral, {}, { upper: chars("1"), lower: chars("0") }),
    ]);
    const signBox = element
      .querySelector(".bamboo-integral-glyph")!
      .getBoundingClientRect();
    const dx = signBox.left - alone.box.left;
    const dy = baselineOf(frame) - alone.base;
    const inkTop = alone.ink.top + dy;
    const inkBottom = alone.ink.bottom + dy;
    const upper = element.querySelector(".bamboo-integral-upper")!;
    const lower = element.querySelector(".bamboo-integral-lower")!;
    const em = (px: number) => px / fontSize;
    const { advance, italicCorrection } = displayIntegral;
    // The superscript at the sign's advance, past its top; the subscript
    // the italic correction left of that, past its foot.
    const upperLeft = upper.getBoundingClientRect().left;
    const lowerLeft = lower.getBoundingClientRect().left;
    expect(em(upperLeft - signBox.left) * 1000).toBeCloseTo(advance, -2);
    expect(em(lowerLeft - signBox.left) * 1000).toBeCloseTo(
      advance - italicCorrection,
      -2,
    );
    // Their baselines: superscriptBaselineDropMax (0.23em) below the
    // sign's top, subscriptBaselineDropMin (0.16em) below its foot.
    const upperDrop = em(baselineOf(upper) - inkTop);
    const lowerDrop = em(baselineOf(lower) - inkBottom);
    // The ink's edge is read to a whole pixel, and platforms round fonts'
    // baselines differently, so this allows a pixel for each.
    const twoPixels = em(2);
    expect(Math.abs(upperDrop - 0.23)).toBeLessThan(twoPixels);
    expect(Math.abs(lowerDrop - 0.16)).toBeLessThan(twoPixels);
    // Neither touches the sign: with the sign clear, the limits' ink is
    // nowhere the sign alone has ink.
    const signInk = await inkOf(alone.frame);
    const glyph = element.querySelector<HTMLElement>(".bamboo-integral-glyph")!;
    glyph.style.color = "transparent";
    const limitsInk = await inkOf(frame);
    const touching: string[] = [];
    for (const limit of [upper, lower]) {
      const box = limit.getBoundingClientRect();
      for (let y = box.top; y < box.bottom; y += 0.5) {
        for (let x = box.left; x < box.right; x += 0.5) {
          if (!limitsInk.has(x, y)) continue;
          for (const [ox, oy] of [
            [0, 0],
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ]) {
            if (signInk.has(x - dx + ox!, y - dy + oy!)) {
              touching.push(`${Math.round(x)},${Math.round(y)}`);
            }
          }
        }
      }
    }
    expect(touching).toEqual([]);
  });
});

// The command vitest.config.ts adds for the contrast media queries.
declare module "vitest/browser" {
  interface BrowserCommands {
    emulateContrast: (media: {
      forcedColors?: "active" | "none" | null;
      contrast?: "more" | "no-preference" | null;
    }) => Promise<void>;
  }
}

// Only Chromium emulates forced colours.
describe.runIf(server.browser === "chromium")("in forced colours", () => {
  /** Emulates forced colours, re-evaluating the stylesheets' media queries. */
  async function forcedColors(forced: "active" | "none") {
    await commands.emulateContrast({ forcedColors: forced });
    for (const element of links) {
      element.sheet!.disabled = true;
      element.sheet!.disabled = false;
    }
  }
  afterEach(() => forcedColors("none"));

  test("the font's marks and signs are drawn in the text colour", async () => {
    await forcedColors("active");
    expect(matchMedia("(forced-colors: active)").matches).toBe(true);
    const { frame, element } = mount([
      fenced("(", ")", tall(3)),
      bead(sum),
      bead(radical, {}, { index: null, radicand: tall(1) }),
    ]);
    const ink = await inkOf(frame);
    for (const selector of [".test-open", ".bamboo-sum-sign", ".bamboo-mark"]) {
      const drawn = element.querySelector(selector)!;
      const box = drawn.getBoundingClientRect();
      const inkBox = ink.bounds(grown(box, 2, box.height * 0.1));
      expect(inkBox, selector).not.toBeNull();
      expect(inkBox!.height).toBeGreaterThan(box.height * 0.8);
    }
  });

  test.each([
    [() => bead(sum), ".bamboo-sum-sign"],
    [() => bead(integral), ".bamboo-integral-glyph"],
  ])(
    "a big operator's sign is drawn once, its text hidden under the font's drawing (%#)",
    async (operator, selector) => {
      await forcedColors("active");
      const { frame, element } = mount([operator()]);
      // With the font's drawing cleared, nothing of the sign is left.
      const clear = document.createElement("style");
      clear.textContent = `${selector}::before { background-color: transparent !important; }`;
      document.head.append(clear);
      cleanups.push(() => clear.remove());
      const ink = await inkOf(frame);
      const sign = element.querySelector(selector)!;
      expect(
        ink.bounds(grown(sign.getBoundingClientRect(), 0, fontSize)),
      ).toBeNull();
    },
  );
});

describe("an input without the font", () => {
  test("draws exactly as it does with no font stylesheet loaded", async () => {
    const value = [
      fenced("(", ")", tall(2)),
      fenced("⌈", "⌉", tall(1)),
      bead(sum, {}, { upper: chars("n"), lower: chars("1") }),
      bead(integral, {}, { upper: chars("1"), lower: chars("0") }),
      bead(radical, {}, { index: null, radicand: chars("x") }),
    ];
    const { frame } = mount(value, { font: false });
    const shot = () => page.screenshot({ element: frame, save: false });
    const withStylesheet = await shot();
    const stylesheet = links.at(-1)!.sheet!;
    stylesheet.disabled = true;
    try {
      expect(await shot()).toBe(withStylesheet);
    } finally {
      stylesheet.disabled = false;
    }
  });
});
