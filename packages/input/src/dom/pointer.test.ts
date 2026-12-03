import { afterEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  bead,
  fraction,
  matrix,
  piecewise,
  subsup,
  type Bead,
} from "@math-libraries/strands";
import { chars } from "../fixtures/index.js";
import { at, caret, inSlot, select } from "../fixtures/scenarios.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import type { Point } from "./pointer.js";
import "./defaults.css";

// Pointer gestures (ADR 0024), pressed at points on the drawn contents.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function mount(value: Bead[], options: Partial<CreateInputOptions> = {}) {
  const before = document.createElement("input");
  const element = document.createElement("span");
  element.style.fontSize = "32px";
  document.body.append(before, element);
  const announce = vi.fn();
  const input = createInput(element, {
    value,
    announce,
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    before.remove();
    element.remove();
  });
  return { before, element, input, announce };
}

const frac = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );
const num = (index: number) => inSlot(index, "numerator");

/** The middle of an element's box, moved by `dx` and `dy`. */
function middle(element: Element, dx = 0, dy = 0): Point {
  const box = element.getBoundingClientRect();
  return {
    x: (box.left + box.right) / 2 + dx,
    y: (box.top + box.bottom) / 2 + dy,
  };
}

/** The drawn element of the char bead showing `text`, the `nth` one. */
function glyph(element: HTMLElement, text: string, nth = 0): Element {
  const found = [...element.querySelectorAll('[data-bead="char"]')].filter(
    (c) => c.textContent === text,
  );
  return found[nth]!;
}

interface PressOptions {
  detail?: number;
  shift?: boolean;
  ctrl?: boolean;
  button?: number;
}

/** Presses at a point, on whatever is drawn there, as a browser would. */
function press(point: Point, options: PressOptions = {}) {
  const target = document.elementFromPoint(point.x, point.y)!;
  const event = new MouseEvent("mousedown", {
    bubbles: true,
    cancelable: true,
    clientX: point.x,
    clientY: point.y,
    detail: options.detail ?? 1,
    shiftKey: options.shift,
    ctrlKey: options.ctrl,
    button: options.button ?? 0,
  });
  target.dispatchEvent(event);
  return event;
}

/** Moves the pointer with the primary button held. */
function moveTo(point: Point) {
  document.dispatchEvent(
    new MouseEvent("mousemove", {
      bubbles: true,
      buttons: 1,
      clientX: point.x,
      clientY: point.y,
    }),
  );
}

function release(point: Point, button = 0) {
  document.dispatchEvent(
    new MouseEvent("mouseup", {
      bubbles: true,
      button,
      clientX: point.x,
      clientY: point.y,
    }),
  );
}

/** A click, or a double- or triple-click when `detail` is 2 or 3. */
function click(point: Point, options: PressOptions = {}) {
  const event = press(point, options);
  release(point, options.button);
  return event;
}

function drag(from: Point, to: Point, options: PressOptions = {}) {
  press(from, options);
  moveTo(to);
  release(to);
}

describe("click", () => {
  test("in x², at the height of the 2 the caret goes into the exponent, at the baseline after it", () => {
    const { element, input } = mount([
      ...chars("x"),
      bead(subsup, {}, { sup: chars("2"), sub: null }),
    ]);
    const two = glyph(element, "2").getBoundingClientRect();
    const x = glyph(element, "x").getBoundingClientRect();
    click({ x: two.right + 1, y: (two.top + two.bottom) / 2 });
    expect(input.state.selection).toEqual(caret(1, { bead: 1, slot: "sup" }));
    // Near the x's baseline, a quarter of its box above the bottom.
    click({ x: two.right + 1, y: x.bottom - x.height / 4 });
    expect(input.state.selection).toEqual(caret(2));
  });

  test("in the empty space right of a piecewise bead that ends the input, the caret goes to the end", () => {
    const { element, input } = mount([
      ...chars("f="),
      bead(
        piecewise,
        { separator: "if" },
        {
          cases: [
            { value: chars("1"), condition: chars("x>0") },
            { value: chars("2"), condition: chars("x<0") },
          ],
        },
      ),
    ]);
    element.style.width = "600px";
    const cases = element
      .querySelector('[data-bead="piecewise"]')!
      .getBoundingClientRect();
    const zero = glyph(element, "0").getBoundingClientRect();
    // At the height of the first condition, past its end.
    for (const dx of [20, 100]) {
      click({ x: cases.right + dx, y: (zero.top + zero.bottom) / 2 });
      expect(input.state.selection).toEqual(caret(3));
    }
    // Just beside the condition's last character, the caret goes into it.
    click({ x: zero.right + 1, y: (zero.top + zero.bottom) / 2 });
    expect(input.state.selection.head.path).not.toEqual([]);
  });

  test("just left of a fraction the caret goes before it", () => {
    const { element, input } = mount([...chars("a"), frac("1", "2")]);
    const bar = element
      .querySelector('[data-bead="fraction"]')!
      .getBoundingClientRect();
    click({ x: bar.left - 1, y: (bar.top + bar.bottom) / 2 });
    expect(input.state.selection).toEqual(caret(1));
  });

  test("near the middle of a wide fraction's bar, it goes to the nearer slot", () => {
    const { element, input } = mount([frac("1", "2345")]);
    const numerator = element.querySelector('[data-slot="numerator"]')!;
    const box = numerator.getBoundingClientRect();
    // Just above the bar, to the left of the narrow numerator.
    click({ x: box.left + 2, y: box.bottom - 2 });
    expect(input.state.selection.head.path).toEqual([num(0)]);
  });

  test("in an empty slot, the caret goes into that slot", () => {
    const { element, input } = mount([...chars("a"), bead(fraction)]);
    click(middle(element.querySelector('[data-slot="denominator"]')!));
    expect(input.state.selection).toEqual(
      caret(0, { bead: 1, slot: "denominator" }),
    );
  });

  test("in the input's padding or below everything, at the nearest gap", () => {
    const { element, input } = mount(chars("abc"));
    element.style.padding = "20px";
    element.style.width = "fit-content";
    const box = element.getBoundingClientRect();
    // Clear of the rounded corners, which clip a scrolling input.
    click({ x: box.left + 2, y: box.top + 12 });
    expect(input.state.selection).toEqual(caret(0));
    click({ x: box.right - 2, y: box.bottom - 12 });
    expect(input.state.selection).toEqual(caret(3));
  });

  test("a click focuses the input with the caret where it was clicked", async () => {
    const { before, element, input } = mount(chars("abc"));
    before.focus();
    const b = glyph(element, "b").getBoundingClientRect();
    await userEvent.click(element.querySelector("[data-root]")!, {
      position: {
        x:
          b.right -
          element.querySelector("[data-root]")!.getBoundingClientRect().left -
          1,
        y: b.height / 2,
      },
    });
    expect(element.contains(document.activeElement)).toBe(true);
    expect(input.state.selection).toEqual(caret(2));
  });

  test("Tab focus keeps the earlier selection", async () => {
    const { before, element, input } = mount(chars("abc"));
    click(middle(glyph(element, "a"), 5));
    before.focus();
    await userEvent.keyboard("{Tab}");
    expect(input.state.selection).toEqual(caret(1));
  });

  test("a click inside a range puts just a caret there", () => {
    const { element, input } = mount(chars("abc"));
    input.act((tx) => tx.select(select(at(0), at(3))));
    click(middle(glyph(element, "b"), 5));
    expect(input.state.selection).toEqual(caret(2));
  });
});

describe("drag", () => {
  test("into a fraction off the anchor's path selects through it, and Shift+Left then changes the range", async () => {
    const { element, input } = mount([...chars("x+"), frac("1", "2")]);
    drag(middle(glyph(element, "+"), 6), middle(glyph(element, "1")));
    expect(input.state.selection).toEqual(select(at(2), at(3)));
    await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    expect(input.state.selection).toEqual(caret(2));
  });

  test("right from before x², at the exponent's height, stops after the x before taking in the power", () => {
    const { element, input } = mount([
      ...chars("x"),
      bead(subsup, {}, { sup: chars("2"), sub: null }),
      ...chars("+3"),
    ]);
    const x = glyph(element, "x").getBoundingClientRect();
    const two = glyph(element, "2").getBoundingClientRect();
    // The 2's middle height, as a drag from the middle of a tall integral
    // sign before x² goes.
    const y = (two.top + two.bottom) / 2;
    press({ x: x.left - 1, y });
    // Past the x's middle, where the gap after it and the exponent's first
    // gap are drawn at the same x.
    moveTo({ x: x.right - 1, y });
    release({ x: x.right - 1, y });
    expect(input.state.selection).toEqual(select(at(0), at(1)));
    drag({ x: x.left - 1, y }, { x: two.right + 1, y });
    expect(input.state.selection).toEqual(select(at(0), at(2)));
  });

  test("from one matrix cell to another gives a slot range", () => {
    const cell = (text: string) => ({ entry: chars(text) });
    const { element, input } = mount([
      bead(
        matrix,
        {},
        {
          cells: [
            [cell("a"), cell("b")],
            [cell("c"), cell("d")],
          ],
        },
      ),
    ]);
    drag(middle(glyph(element, "a")), middle(glyph(element, "d")));
    const { anchor, head } = input.state.selection;
    expect(anchor.path).toEqual([
      { bead: 0, array: "cells", row: 0, col: 0, slot: "entry" },
    ]);
    expect(head.path).toEqual([
      { bead: 0, array: "cells", row: 1, col: 1, slot: "entry" },
    ]);
    expect(element.querySelectorAll("[data-in-range]")).toHaveLength(4);
  });

  test("the selection is drawn as it goes, and announced once on release", async () => {
    const { element, input, announce } = mount(chars("abcd"));
    announce.mockClear();
    press(middle(glyph(element, "a"), -5));
    moveTo(middle(glyph(element, "b"), 5));
    expect(element.querySelectorAll("[data-in-range]")).toHaveLength(2);
    moveTo(middle(glyph(element, "c"), 5));
    expect(element.querySelectorAll("[data-in-range]")).toHaveLength(3);
    expect(input.state.selection).toEqual(caret(4));
    release(middle(glyph(element, "c"), 5));
    expect(input.state.selection).toEqual(select(at(0), at(3)));
    // Only the release announces, with what the keyboard would say for the
    // same selection.
    await vi.waitFor(() => expect(announce).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(announce.mock.calls).toEqual([
      [expect.stringContaining("selected")],
    ]);
  });

  test("outside the input it keeps following, and an overflowing input scrolls", async () => {
    const { element, input } = mount(chars("abcdefghijklmnopqrstuvwxyz"));
    element.style.width = "100px";
    const box = element.getBoundingClientRect();
    press(middle(glyph(element, "a"), -5));
    moveTo({ x: box.right + 40, y: (box.top + box.bottom) / 2 });
    await vi.waitFor(() => expect(element.scrollLeft).toBeGreaterThan(0));
    release({ x: box.right + 40, y: (box.top + box.bottom) / 2 });
    expect(input.state.selection.head.gap).toBeGreaterThan(3);
  });
});

describe("Shift+click", () => {
  test("extends from the current anchor, snapping past a bead off its path", () => {
    const { element, input } = mount([...chars("x+"), frac("1", "2")]);
    input.act((tx) => tx.select(caret(1)));
    click(middle(glyph(element, "2")), { shift: true });
    expect(input.state.selection).toEqual(select(at(1), at(3)));
  });
});

describe("Shift+click while unfocused", () => {
  test("extends from the selection the input kept", () => {
    const { before, element, input } = mount(chars("abcd"));
    input.act((tx) => tx.select(caret(1)));
    before.focus();
    click(middle(glyph(element, "c"), 5), { shift: true });
    expect(element.contains(document.activeElement)).toBe(true);
    expect(input.state.selection).toEqual(select(at(1), at(3)));
  });
});

describe("during a drag", () => {
  test("pressing Shift, or releasing another button, keeps the drag going", () => {
    const { element, input } = mount(chars("abcd"));
    const textarea = element.querySelector("textarea")!;
    press(middle(glyph(element, "a"), -5));
    moveTo(middle(glyph(element, "b"), 5));
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Shift", bubbles: true }),
    );
    release(middle(glyph(element, "b"), 5), 2);
    moveTo(middle(glyph(element, "c"), 5));
    release(middle(glyph(element, "c"), 5));
    expect(input.state.selection).toEqual(select(at(0), at(3)));
  });

  test("another key selects what the drag drew, then acts on it", () => {
    const { element, input } = mount(chars("abcd"));
    const textarea = element.querySelector("textarea")!;
    press(middle(glyph(element, "a"), -5));
    moveTo(middle(glyph(element, "b"), 5));
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Backspace",
        code: "Backspace",
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(input.value).toEqual(chars("cd"));
    moveTo(middle(glyph(element, "d"), 5));
    expect(input.state.selection).toEqual(caret(0));
  });

  test("an edit from code ends the drag", () => {
    const { element, input } = mount(chars("abcd"));
    press(middle(glyph(element, "c"), 5));
    moveTo(middle(glyph(element, "d"), 5));
    input.act((tx) => {
      tx.select(select(at(0), at(4)));
      tx.delete();
    });
    moveTo(middle(element.querySelector("[data-root]")!));
    release(middle(element.querySelector("[data-root]")!));
    expect(input.state.selection).toEqual(caret(0));
  });
});

describe("double-click and triple-click", () => {
  test("a double-click on a function name selects the whole name", () => {
    const { element, input } = mount(chars("2sinx"));
    click(middle(glyph(element, "i")), { detail: 2 });
    expect(input.state.selection).toEqual(select(at(1), at(4)));
  });

  test("a drag after a triple-click keeps the strand and grows past its bead", () => {
    const { element, input } = mount([frac("12", "3"), ...chars("+x")]);
    press(middle(glyph(element, "1")), { detail: 3 });
    moveTo(middle(glyph(element, "+"), 3));
    release(middle(glyph(element, "+"), 3));
    expect(input.state.selection).toEqual(select(at(0, num(0)), at(2)));
  });

  test("a double-click selects a chunk, such as a whole number", () => {
    const { element, input } = mount(chars("x+120"));
    click(middle(glyph(element, "2")), { detail: 2 });
    expect(input.state.selection).toEqual(select(at(2), at(5)));
  });

  test("a double-click on a fraction's bar selects the fraction", () => {
    const { element, input } = mount([...chars("a"), frac("1", "2")]);
    // The bar is drawn just above the denominator.
    const denominator = element
      .querySelector('[data-slot="denominator"]')!
      .getBoundingClientRect();
    click(
      {
        x: (denominator.left + denominator.right) / 2,
        y: denominator.top - 0.5,
      },
      { detail: 2 },
    );
    expect(input.state.selection).toEqual(select(at(1), at(2)));
  });

  test("a double-click in an empty slot leaves just a caret", () => {
    const { element, input } = mount([bead(fraction)]);
    click(middle(element.querySelector('[data-slot="numerator"]')!), {
      detail: 2,
    });
    expect(input.state.selection).toEqual(caret(0, num(0)));
  });

  test("a triple-click selects the strand", () => {
    const { element, input } = mount([frac("12", "3"), ...chars("+x")]);
    click(middle(glyph(element, "1")), { detail: 3 });
    expect(input.state.selection).toEqual(select(at(0, num(0)), at(2, num(0))));
  });

  test("a drag after a double-click grows by whole chunks", () => {
    const { element, input } = mount(chars("x+120"));
    press(middle(glyph(element, "x")), { detail: 2 });
    moveTo(middle(glyph(element, "1"), 3));
    release(middle(glyph(element, "1"), 3));
    expect(input.state.selection).toEqual(select(at(0), at(5)));
  });
});

describe("other buttons", () => {
  test("right-click, middle-click and Ctrl+click on a Mac leave the selection alone", () => {
    const { element, input } = mount(chars("abc"), { platform: "mac" });
    const b = middle(glyph(element, "b"), 5);
    click(b, { button: 2 });
    click(b, { button: 1 });
    click(b, { ctrl: true });
    expect(input.state.selection).toEqual(caret(3));
    expect(element.contains(document.activeElement)).toBe(true);
  });

  test("Ctrl+click elsewhere places the caret as a plain click", () => {
    const { element, input } = mount(chars("abc"), { platform: "windows" });
    click(middle(glyph(element, "b"), 5), { ctrl: true });
    expect(input.state.selection).toEqual(caret(2));
  });
});
