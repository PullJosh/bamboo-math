import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { defaultReaders, defaultRunReaders } from "../index.js";
import {
  bead,
  char,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultShorthands,
  defineInputConfig,
  fraction,
  matrix,
  subsup,
  sum,
  system,
  type PathStep,
  type Position,
  type Strand,
} from "../index.js";
import { createInput, defaultRenderers, type Input } from "./index.js";

// The highlight: as few rectangles as a range's shape allows, measured from
// the drawn page (ADR 0026). Checked by where they're drawn, in every engine.

beforeAll(async () => {
  await Promise.all(
    ["./base.css", "./renderers.css"].map((file) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = new URL(file, import.meta.url).href;
      document.head.append(link);
      return new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = reject;
      });
    }),
  );
});

const config = defineInputConfig({
  beadTypes: defaultBeadTypes,
  keyHandlers: defaultKeyHandlers,
  shorthands: defaultShorthands,
});

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Mounts an input in 20px serif, inside `parent` if given. */
function mount(value: Strand, parent: HTMLElement = document.body) {
  const element = document.createElement("span");
  element.style.font = "20px serif";
  parent.append(element);
  const input = createInput(element, {
    config,
    renderers: defaultRenderers,
    readers: defaultReaders,
    runReaders: defaultRunReaders,
    value,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input };
}

const chars = (text: string) => [...text].map((value) => bead(char, { value }));
const at = (gap: number, path: PathStep[] = []): Position => ({ path, gap });

function select(input: Input, anchor: Position, head: Position) {
  input.act((tx) => tx.select({ anchor, head }));
}

const highlights = (element: Element) =>
  [...element.querySelectorAll("[data-highlight]")].map((box) =>
    box.getBoundingClientRect(),
  );

/** The caret's box at a position, with the selection put back after. */
function caretAt(input: Input, position: Position): DOMRect {
  const selection = input.state.selection;
  select(input, position, position);
  const box = input.element.querySelector("[data-caret]")!;
  const rect = box.getBoundingClientRect();
  input.act((tx) => tx.select(selection));
  return rect;
}

const box = (element: Element) => element.getBoundingClientRect();

/** Expects two boxes' edges to be within half a pixel. */
function expectSameBox(
  actual: DOMRect,
  expected: { left: number; top: number; right: number; bottom: number },
) {
  for (const edge of ["left", "top", "right", "bottom"] as const) {
    expect(Math.abs(actual[edge] - expected[edge]), edge).toBeLessThan(0.5);
  }
}

/** Expects `outer` to contain `inner`, within half a pixel. */
function expectContains(outer: DOMRect, inner: DOMRect) {
  expect(outer.left).toBeLessThan(inner.left + 0.5);
  expect(outer.top).toBeLessThan(inner.top + 0.5);
  expect(outer.right).toBeGreaterThan(inner.right - 0.5);
  expect(outer.bottom).toBeGreaterThan(inner.bottom - 0.5);
}

/** The sum of i² from i = 1 to n equals n(n+1)(2n+1) over 6. */
const sumOfSquares = () => [
  bead(sum, {}, { upper: chars("n"), lower: chars("i=1") }),
  ...chars("i"),
  bead(subsup, {}, { sup: chars("2"), sub: null }),
  ...chars("="),
  bead(
    fraction,
    {},
    { numerator: chars("n(n+1)(2n+1)"), denominator: chars("6") },
  ),
];

describe("a strand range", () => {
  test("over a whole strand is one rectangle around all of it", () => {
    const { element, input } = mount(sumOfSquares());
    select(input, at(0), at(5));
    const drawn = highlights(element);
    expect(drawn).toHaveLength(1);
    for (const beadElement of element.querySelector("[data-root]")!.children) {
      expectContains(drawn[0]!, box(beadElement));
    }
  });

  test("runs from caret to caret, over the caret and its beads' boxes", () => {
    const { element, input } = mount(chars("xyz"));
    const start = caretAt(input, at(1));
    const end = caretAt(input, at(2));
    const glyph = box(element.querySelectorAll("[data-bead]")[1]!);
    select(input, at(1), at(2));
    const [drawn, ...rest] = highlights(element);
    expect(rest).toHaveLength(0);
    expectSameBox(drawn!, {
      left: start.left,
      top: Math.min(start.top, glyph.top),
      right: end.left,
      bottom: Math.max(start.bottom, glyph.bottom),
    });
    // About the caret's height: no taller than a character's own box.
    expect(drawn!.height).toBeLessThan(start.height * 1.1);
  });

  test("is as tall over a short bead beside a tall one as over plain characters, and grows to cover the tall one", () => {
    const { element, input } = mount(sumOfSquares());
    select(input, at(1), at(2));
    const [overI] = highlights(element);
    select(input, at(3), at(4));
    const [overEquals] = highlights(element);
    expect(Math.abs(overEquals!.top - overI!.top)).toBeLessThan(0.5);
    expect(Math.abs(overEquals!.bottom - overI!.bottom)).toBeLessThan(0.5);
    select(input, at(3), at(5));
    const [withFraction] = highlights(element);
    const drawnFraction = element.querySelectorAll("[data-root] > *")[4]!;
    expectContains(withFraction!, box(drawnFraction));
  });

  test("fills the margins around its beads, so neighbouring ranges meet", () => {
    const { element, input } = mount([
      ...chars("x"),
      bead(fraction),
      ...chars("y"),
    ]);
    const drawnFraction = element.querySelector('[data-bead="fraction"]')!;
    select(input, at(1), at(2));
    const [middle] = highlights(element);
    expect(middle!.left).toBeLessThan(box(drawnFraction).left);
    expect(middle!.right).toBeGreaterThan(box(drawnFraction).right);
    select(input, at(0), at(1));
    const [before] = highlights(element);
    select(input, at(2), at(3));
    const [after] = highlights(element);
    expect(Math.abs(before!.right - middle!.left)).toBeLessThan(0.5);
    expect(Math.abs(middle!.right - after!.left)).toBeLessThan(0.5);
  });

  test("in a nested strand, covers only what it covers there", () => {
    const { element, input } = mount(sumOfSquares());
    const numerator = [{ bead: 4, slot: "numerator" }];
    select(input, at(0, numerator), at(12, numerator));
    const drawn = highlights(element);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]!.bottom).toBeLessThan(
      box(element.querySelector('[data-slot="denominator"]')!).top,
    );
  });
});

describe("a slot range", () => {
  test("in a fraction is a rectangle for each slot, with the bar between them left out", () => {
    const { element, input } = mount([
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
    ]);
    select(
      input,
      at(0, [{ bead: 0, slot: "numerator" }]),
      at(1, [{ bead: 0, slot: "denominator" }]),
    );
    const drawn = highlights(element);
    expect(drawn).toHaveLength(2);
    expectSameBox(
      drawn[0]!,
      box(element.querySelector('[data-slot="numerator"]')!),
    );
    expectSameBox(
      drawn[1]!,
      box(element.querySelector('[data-slot="denominator"]')!),
    );
  });

  test("over a block of matrix cells is one rectangle around them", () => {
    const cell = (text: string) => ({ entry: chars(text) });
    const { element, input } = mount([
      bead(
        matrix,
        {},
        {
          cells: [
            [cell("a"), cell("b"), cell("c")],
            [cell("d"), cell("e"), cell("f")],
          ],
        },
      ),
    ]);
    const entry = (row: number, col: number): PathStep[] => [
      { bead: 0, array: "cells", row, col, slot: "entry" },
    ];
    select(input, at(0, entry(0, 0)), at(1, entry(1, 1)));
    const drawn = highlights(element);
    expect(drawn).toHaveLength(1);
    // Cells a, b, d and e, each centred in its column.
    const cells = [...element.querySelectorAll("[data-slot]")].map(box);
    const block = [0, 1, 3, 4].map((index) => cells[index]!);
    expectSameBox(drawn[0]!, {
      left: Math.min(...block.map((cellBox) => cellBox.left)),
      top: Math.min(...block.map((cellBox) => cellBox.top)),
      right: Math.max(...block.map((cellBox) => cellBox.right)),
      bottom: Math.max(...block.map((cellBox) => cellBox.bottom)),
    });
  });

  test("over a run of a system's equations is one rectangle around them", () => {
    const equation = (text: string) => ({ equation: chars(text) });
    const { element, input } = mount([
      bead(
        system,
        {},
        { equations: [equation("x=1"), equation("y=22"), equation("z=3")] },
      ),
    ]);
    const item = (index: number): PathStep[] => [
      { bead: 0, array: "equations", item: index, slot: "equation" },
    ];
    select(input, at(0, item(0)), at(1, item(1)));
    expect(highlights(element)).toHaveLength(1);
  });
});

describe("the caret and the highlight", () => {
  const visibility = (element: Element) =>
    getComputedStyle(element.querySelector("[data-caret]")!).visibility;

  test("just a caret draws no highlight", () => {
    const { element } = mount(chars("xyz"));
    expect(highlights(element)).toHaveLength(0);
  });

  test("the caret is hidden while a highlight is shown, and comes back after", () => {
    const { element, input } = mount(chars("xyz"));
    input.focus();
    expect(visibility(element)).toBe("visible");
    select(input, at(1), at(2));
    expect(visibility(element)).toBe("hidden");
    select(input, at(2), at(2));
    expect(highlights(element)).toHaveLength(0);
    expect(visibility(element)).toBe("visible");
  });
});

describe("measuring again", () => {
  test("follows the contents when they change size without an edit", async () => {
    const { element, input } = mount(chars("xyz"));
    select(input, at(0), at(3));
    const before = highlights(element)[0]!.width;
    element.style.fontSize = "40px";
    await vi.waitFor(() => {
      const root = box(element.querySelector("[data-root]")!);
      const [drawn] = highlights(element);
      expect(drawn!.width).toBeGreaterThan(before * 1.5);
      expect(Math.abs(drawn!.right - root.right)).toBeLessThan(0.5);
    });
  });

  test("stays on the contents while the input is scrolled", () => {
    const parent = document.createElement("div");
    parent.style.width = "100px";
    document.body.append(parent);
    cleanups.push(() => parent.remove());
    const { element, input } = mount(chars("abcdefghij".repeat(4)), parent);
    select(input, at(30), at(31));
    element.scrollLeft = 200;
    const glyph = element.querySelectorAll("[data-bead]")[30]!;
    const [drawn] = highlights(element);
    expect(Math.abs(drawn!.left - box(glyph).left)).toBeLessThan(0.5);
    expect(Math.abs(drawn!.right - box(glyph).right)).toBeLessThan(0.5);
  });
});
