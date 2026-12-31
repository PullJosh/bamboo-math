import { afterEach, describe, expect, test, vi } from "vitest";
import {
  defaults,
  definePlugin,
  matrices,
  matrixResizing,
  scrubbableDecimals,
  type InputState,
  type Overlay,
  type PluginView,
  type PluginList,
} from "../index.js";
import {
  bead,
  fraction,
  matrix,
  subsup,
  type Bead,
  type SlotArrayItem,
} from "@bamboo-math/strands";
import { chars } from "../fixtures/index.js";
import { caret } from "../fixtures/scenarios.js";
import { charOf } from "../strand-helpers.js";
import { createInput, type EditInfo } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import type { Point } from "./pointer.js";
import "./defaults.css";
import "./matrix-resizing.css";
import "./scrubbable-decimals.css";

// Overlays, pointer targets and held transactions (ADR 0032).

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function mount(
  value: Bead[],
  options: Partial<CreateInputOptions<PluginList>> = {},
) {
  const element = document.createElement("span");
  element.style.fontSize = "32px";
  element.style.width = "600px";
  document.body.append(element);
  const announce = vi.fn();
  const input = createInput(element, { value, announce, ...options });
  const events =
    vi.fn<(type: string, state: InputState, info: EditInfo) => void>();
  input.on("input", (state, info) => events("input", state, info));
  input.on("selectionchange", (state, info) =>
    events("selectionchange", state, info),
  );
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input, announce, events };
}

/** The text of a strand of char beads. */
const text = (strand: readonly Bead[]) => strand.map((b) => charOf(b)).join("");

/** The middle of an element's box. */
function middle(element: Element): Point {
  const box = element.getBoundingClientRect();
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
}

interface PointerOptions {
  shift?: boolean;
  detail?: number;
}

/**
 * Presses at a point as a browser does: a pointerdown, then, unless it was
 * cancelled, a mousedown, on whatever is drawn there.
 */
function press(point: Point, options: PointerOptions = {}) {
  const target = document.elementFromPoint(point.x, point.y)!;
  const init = {
    bubbles: true,
    cancelable: true,
    clientX: point.x,
    clientY: point.y,
    button: 0,
    buttons: 1,
    detail: options.detail ?? 1,
    shiftKey: options.shift,
  };
  const down = new PointerEvent("pointerdown", {
    ...init,
    pointerId: 1,
    isPrimary: true,
    pointerType: "mouse",
  });
  target.dispatchEvent(down);
  if (!down.defaultPrevented) {
    target.dispatchEvent(new MouseEvent("mousedown", init));
  }
}

function moveTo(point: Point, options: PointerOptions = {}) {
  const init = {
    bubbles: true,
    clientX: point.x,
    clientY: point.y,
    buttons: 1,
    shiftKey: options.shift,
  };
  document.dispatchEvent(
    new PointerEvent("pointermove", {
      ...init,
      pointerId: 1,
      isPrimary: true,
      pointerType: "mouse",
    }),
  );
  document.dispatchEvent(new MouseEvent("mousemove", init));
}

function release(point: Point) {
  const init = {
    bubbles: true,
    clientX: point.x,
    clientY: point.y,
    button: 0,
  };
  document.dispatchEvent(
    new PointerEvent("pointerup", {
      ...init,
      pointerId: 1,
      isPrimary: true,
      pointerType: "mouse",
    }),
  );
  document.dispatchEvent(new MouseEvent("mouseup", init));
}

function key(textarea: Element, name: string) {
  textarea.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: name,
      bubbles: true,
      cancelable: true,
    }),
  );
}

const textarea = (element: Element) =>
  element.querySelector("[data-bamboo-focus]")!;

/**
 * A plugin with an overlay over the beads from gap 0 to `end`, a pointer
 * target that drags them to the number of pixels moved, and records each
 * view its overlays are worked out from.
 */
function dragsTheStart(end: number, extra: Partial<Overlay> = {}) {
  const views: PluginView[] = [];
  const plugin = definePlugin("dragsTheStart", () => ({
    overlays: (view) => {
      views.push(view);
      return [
        {
          at: { path: [], start: 0, end },
          key: "start",
          class: "test-zone",
          drag: {
            move(tx, { dx }) {
              tx.replaceRange({ path: [], start: 0, end }, chars(`${dx}`));
            },
          },
          ...extra,
        },
      ];
    },
  }));
  return { plugin, views };
}

describe("hold", () => {
  test("each update runs on the starting state and is reported as held; commit is one undo step, reported once", async () => {
    const { input, events, announce } = mount(chars("a=1"));
    const held = input.hold();
    held.update((tx) =>
      tx.replaceRange({ path: [], start: 2, end: 3 }, chars("12")),
    );
    held.update((tx) => {
      tx.replaceRange({ path: [], start: 2, end: 3 }, chars("13"));
      tx.announce("13");
    });
    expect(text(input.state.root)).toBe("a=13");
    // The first update moved the caret after the longer number, too.
    expect(events.mock.calls.map(([type, , info]) => [type, info])).toEqual([
      ["input", { held: true }],
      ["selectionchange", { held: true }],
      ["input", { held: true }],
    ]);
    held.commit();
    expect(held.active).toBe(false);
    expect(events.mock.calls.slice(3)).toEqual([
      ["input", input.state, { held: false }],
      ["selectionchange", input.state, { held: false }],
    ]);
    await vi.waitFor(() => expect(announce).toHaveBeenLastCalledWith("13"));
    // The caret stayed at the end, after the number.
    expect(input.state.selection).toEqual(caret(4));
    input.act((tx) => tx.undo());
    expect(text(input.state.root)).toBe("a=1");
  });

  test("cancel brings back the starting state, and is reported", () => {
    const { input, events } = mount(chars("a=1"));
    const start = input.state;
    const held = input.hold();
    held.update((tx) =>
      tx.replaceRange({ path: [], start: 2, end: 3 }, chars("9")),
    );
    held.cancel();
    expect(input.state).toBe(start);
    expect(events.mock.calls.at(-1)?.[2]).toEqual({ held: false });
    expect(() => held.update(() => {})).toThrow(/held transaction ended/);
  });

  test("another edit commits it first, and setting the value cancels it", () => {
    const { input } = mount(chars("a=1"));
    const held = input.hold();
    held.update((tx) =>
      tx.replaceRange({ path: [], start: 2, end: 3 }, chars("5")),
    );
    input.act((tx) => tx.insert(chars("x")));
    expect(held.active).toBe(false);
    expect(text(input.state.root)).toBe("a=5x");
    input.act((tx) => tx.undo());
    expect(text(input.state.root)).toBe("a=5");

    const again = input.hold();
    again.update((tx) =>
      tx.replaceRange({ path: [], start: 2, end: 3 }, chars("7")),
    );
    input.value = chars("b");
    expect(again.active).toBe(false);
    expect(text(input.state.root)).toBe("b");
  });
});

describe("overlays", () => {
  test("are drawn as boxes over what they cover, letting the pointer through except on pointer targets", () => {
    const zone = definePlugin("zone", () => ({
      overlays: () => [
        {
          at: { path: [], start: 0, end: 2 },
          class: "test-zone",
          children: [{ class: "test-target", click: () => {} }, "label"],
        },
      ],
    }));
    const { element } = mount(chars("12+3"), {
      plugins: [defaults(), zone()],
    });
    const box = element.querySelector(".test-zone") as HTMLElement;
    const [one, two] = element.querySelectorAll('[data-bead="char"]');
    const drawn = box.getBoundingClientRect();
    expect(drawn.left).toBeCloseTo(one!.getBoundingClientRect().left, 0);
    expect(drawn.right).toBeCloseTo(two!.getBoundingClientRect().right, 0);
    expect(getComputedStyle(box).pointerEvents).toBe("none");
    const target = element.querySelector(".test-target")!;
    expect(target.hasAttribute("data-pointer-target")).toBe(true);
    expect(getComputedStyle(target).pointerEvents).toBe("auto");
    expect(box.textContent).toBe("label");
  });

  test("at a located node, are drawn over that node's beads", () => {
    const zone = definePlugin("zone", () => ({
      overlays: ({ parsed }) =>
        (parsed?.nodes("rational") ?? []).map((n) => ({
          at: n,
          class: "test-zone",
        })),
    }));
    const { element } = mount(chars("12+3"), {
      plugins: [defaults(), zone()],
    });
    const boxes = [...element.querySelectorAll(".test-zone")];
    const beads = [...element.querySelectorAll('[data-bead="char"]')];
    expect(boxes).toHaveLength(2);
    const [first, second] = boxes.map((box) => box.getBoundingClientRect());
    expect(first!.left).toBeCloseTo(beads[0]!.getBoundingClientRect().left, 0);
    expect(first!.right).toBeCloseTo(
      beads[1]!.getBoundingClientRect().right,
      0,
    );
    expect(second!.left).toBeCloseTo(beads[3]!.getBoundingClientRect().left, 0);
    expect(second!.right).toBeCloseTo(
      beads[3]!.getBoundingClientRect().right,
      0,
    );
  });

  test("are marked data-hovered while the pointer is over them", () => {
    const { plugin } = dragsTheStart(2);
    const { element } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const box = element.querySelector(".test-zone")!;
    element.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, ...middleXY(box) }),
    );
    expect(box.hasAttribute("data-hovered")).toBe(true);
    element.dispatchEvent(new PointerEvent("pointerleave"));
    expect(box.hasAttribute("data-hovered")).toBe(false);
  });

  test("draw floating parts above the page, unclipped by the input, even when their box scrolls out of view", async () => {
    const floating = definePlugin("floating", () => ({
      overlays: () => [
        {
          at: { path: [], start: 0, end: 1 },
          class: "test-zone",
          children: [
            {
              class: "test-float",
              float: true,
              attributes: {
                style:
                  "position: absolute; left: 0; top: calc(100% + 40px); width: 10px; height: 10px",
              },
              click: () => {},
            },
          ],
        },
      ],
    }));
    const { element } = mount(chars(`1${"2".repeat(200)}`), {
      plugins: [defaults(), floating()],
    });
    const zone = element.querySelector(".test-zone")!.getBoundingClientRect();
    const float = element.querySelector(".test-float")!;
    expect(float.parentElement!.matches(":popover-open")).toBe(true);
    const drawn = float.getBoundingClientRect();
    expect(drawn.left).toBeCloseTo(zone.left, 0);
    expect(drawn.top).toBeCloseTo(zone.bottom + 40, 0);
    // Below the input, where the input would clip it, it's still drawn and
    // still takes the pointer.
    expect(drawn.top).toBeGreaterThan(element.getBoundingClientRect().bottom);
    expect(document.elementFromPoint(drawn.left + 5, drawn.top + 5)).toBe(
      float,
    );
    element.scrollLeft = element.scrollWidth;
    await vi.waitFor(() =>
      expect(float.getBoundingClientRect().left).toBeLessThan(
        element.getBoundingClientRect().left,
      ),
    );
    expect(float.parentElement!.matches(":popover-open")).toBe(true);
  });

  test("leave out false, null and undefined in the plugin list", () => {
    const { element, input } = mount(chars("1"), {
      plugins: [defaults(), false, null, undefined],
    });
    expect(element.querySelector("[data-overlay]")).toBe(null);
    input.plugins = [defaults(), scrubbableDecimals()];
    expect(element.querySelector(".bamboo-scrubbable-decimal")).not.toBe(null);
  });
});

const middleXY = (element: Element) => {
  const { x, y } = middle(element);
  return { clientX: x, clientY: y };
};

describe("drags", () => {
  test("re-run from the start on every move, and the release is one undo step, announced once", () => {
    const { plugin, views } = dragsTheStart(2);
    const { element, input, events } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const from = middle(element.querySelector(".test-zone")!);
    press(from);
    moveTo({ x: from.x + 10, y: from.y });
    expect(text(input.state.root)).toBe("10+3");
    expect(views.at(-1)?.drag).toMatchObject({
      plugin: "dragsTheStart",
      key: "start",
      dx: 10,
    });
    expect(element.hasAttribute("data-dragging")).toBe(true);
    // From the start again: "10" is never replaced as if it were "12".
    moveTo({ x: from.x + 25, y: from.y });
    expect(text(input.state.root)).toBe("25+3");
    release({ x: from.x + 25, y: from.y });
    expect(element.hasAttribute("data-dragging")).toBe(false);
    expect(events.mock.calls.at(-1)?.[2]).toEqual({ held: false });
    input.act((tx) => tx.undo());
    expect(text(input.state.root)).toBe("12+3");
  });

  test("Escape cancels a drag", () => {
    const { plugin } = dragsTheStart(2);
    const { element, input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const from = middle(element.querySelector(".test-zone")!);
    press(from);
    moveTo({ x: from.x + 10, y: from.y });
    key(textarea(element), "Escape");
    expect(text(input.state.root)).toBe("12+3");
    expect(input.state.history.undo).toEqual([]);
  });

  test("a press released before the threshold is a click on the math beneath", () => {
    const { plugin } = dragsTheStart(2);
    const { element, input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const two = element.querySelectorAll('[data-bead="char"]')[1]!;
    const box = two.getBoundingClientRect();
    const at = { x: box.right - 1, y: (box.top + box.bottom) / 2 };
    press(at);
    moveTo({ x: at.x + 1, y: at.y });
    release({ x: at.x + 1, y: at.y });
    expect(text(input.state.root)).toBe("12+3");
    expect(input.state.selection).toEqual(caret(2));
  });

  test("a click that takes an action takes the press from the math", () => {
    const { plugin } = dragsTheStart(2, {
      click: (tx) => tx.replaceRange({ path: [], start: 0, end: 2 }, []),
    });
    const { element, input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const from = middle(element.querySelector(".test-zone")!);
    press(from);
    release(from);
    expect(text(input.state.root)).toBe("+3");
    expect(input.state.selection).toEqual(caret(2));
  });

  test("survive new plugins, unless their own plugin is gone", () => {
    const { plugin } = dragsTheStart(2);
    const { element, input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const from = middle(element.querySelector(".test-zone")!);
    press(from);
    moveTo({ x: from.x + 10, y: from.y });
    input.plugins = [defaults(), plugin(), matrixResizing()];
    moveTo({ x: from.x + 20, y: from.y });
    expect(text(input.state.root)).toBe("20+3");
    input.plugins = [defaults()];
    expect(text(input.state.root)).toBe("12+3");
    release(from);
    expect(text(input.state.root)).toBe("12+3");
  });
});

describe("in a read-only input (ADR 0037)", () => {
  test("a drag changes nothing, and adds no undo step", () => {
    const { plugin } = dragsTheStart(2);
    const { element, input, events } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
      readOnly: true,
    });
    const from = middle(element.querySelector(".test-zone")!);
    press(from);
    moveTo({ x: from.x + 10, y: from.y });
    expect(text(input.state.root)).toBe("12+3");
    release({ x: from.x + 10, y: from.y });
    expect(text(input.state.root)).toBe("12+3");
    expect(input.state.history.undo).toEqual([]);
    expect(events.mock.calls.map(([type]) => type)).not.toContain("input");
  });

  test("a click that would edit is a click on the math beneath", () => {
    const { plugin } = dragsTheStart(2, {
      click: (tx) => tx.replaceRange({ path: [], start: 0, end: 2 }, []),
    });
    const { element, input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
      readOnly: true,
    });
    const two = element.querySelectorAll('[data-bead="char"]')[1]!;
    const box = two.getBoundingClientRect();
    const at = { x: box.right - 1, y: (box.top + box.bottom) / 2 };
    press(at);
    release(at);
    expect(text(input.state.root)).toBe("12+3");
    expect(input.state.selection).toEqual(caret(2));
  });

  test("overlays are told the input is read-only", () => {
    const { plugin, views } = dragsTheStart(2);
    const { input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    expect(views.at(-1)?.readOnly).toBe(false);
    input.readOnly = true;
    expect(views.at(-1)?.readOnly).toBe(true);
  });

  test("making the input read-only cancels a drag under way", () => {
    const { plugin } = dragsTheStart(2);
    const { element, input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const from = middle(element.querySelector(".test-zone")!);
    press(from);
    moveTo({ x: from.x + 10, y: from.y });
    expect(text(input.state.root)).toBe("10+3");
    input.readOnly = true;
    expect(text(input.state.root)).toBe("12+3");
    moveTo({ x: from.x + 20, y: from.y });
    release({ x: from.x + 20, y: from.y });
    expect(text(input.state.root)).toBe("12+3");
  });

  test.each([
    {
      plugin: "matrixResizing",
      value: [bead(matrix, {}, { cells: [[{ entry: chars("1") }]] })],
      plugins: [defaults(), matrixResizing()],
      target: ".bamboo-matrix-resize",
    },
    {
      plugin: "scrubbableDecimals",
      value: chars("1.5+2"),
      plugins: [defaults(), scrubbableDecimals()],
      target: ".bamboo-scrubbable-decimal",
    },
  ])("$plugin draws nothing to drag", ({ value, plugins, target }) => {
    const { element, input } = mount(value, { plugins });
    expect(element.querySelector(target)).not.toBeNull();
    input.readOnly = true;
    expect(element.querySelector(target)).toBeNull();
  });
});

describe("in a disabled input (#247)", () => {
  test("a press on a pointer target does nothing", () => {
    const { plugin } = dragsTheStart(2, {
      click: (tx) => tx.replaceRange({ path: [], start: 0, end: 2 }, []),
    });
    const { element, input, events } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
      disabled: true,
    });
    const two = element.querySelectorAll('[data-bead="char"]')[1]!;
    const box = two.getBoundingClientRect();
    const at = { x: box.right - 1, y: (box.top + box.bottom) / 2 };
    press(at);
    moveTo({ x: at.x + 10, y: at.y });
    release({ x: at.x + 10, y: at.y });
    expect(text(input.state.root)).toBe("12+3");
    expect(input.state.selection).toEqual(caret(4));
    expect(events).not.toHaveBeenCalled();
  });

  test("overlays are told the input is disabled, and that the user can't edit it", () => {
    const { plugin, views } = dragsTheStart(2);
    const { input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    expect(views.at(-1)).toMatchObject({ disabled: false, readOnly: false });
    input.disabled = true;
    expect(views.at(-1)).toMatchObject({ disabled: true, readOnly: true });
  });

  test("disabling the input cancels a drag under way", () => {
    const { plugin } = dragsTheStart(2);
    const { element, input } = mount(chars("12+3"), {
      plugins: [defaults(), plugin()],
    });
    const from = middle(element.querySelector(".test-zone")!);
    press(from);
    moveTo({ x: from.x + 10, y: from.y });
    expect(text(input.state.root)).toBe("10+3");
    input.disabled = true;
    expect(text(input.state.root)).toBe("12+3");
    moveTo({ x: from.x + 20, y: from.y });
    release({ x: from.x + 20, y: from.y });
    expect(text(input.state.root)).toBe("12+3");
  });

  test.each([
    {
      plugin: "matrixResizing",
      value: [bead(matrix, {}, { cells: [[{ entry: chars("1") }]] })],
      plugins: [defaults(), matrixResizing()],
      target: ".bamboo-matrix-resize",
    },
    {
      plugin: "scrubbableDecimals",
      value: chars("1.5+2"),
      plugins: [defaults(), scrubbableDecimals()],
      target: ".bamboo-scrubbable-decimal",
    },
  ])("$plugin draws nothing to drag", ({ value, plugins, target }) => {
    const { element, input } = mount(value, { plugins });
    expect(element.querySelector(target)).not.toBeNull();
    input.disabled = true;
    expect(element.querySelector(target)).toBeNull();
  });
});

describe("matrixResizing", () => {
  const cellsOf = (state: InputState) =>
    state.root[1]!.slots.cells as SlotArrayItem[][];

  test("the handle drags a matrix to more rows and columns, and back", async () => {
    const { element, input, announce } = mount(
      [
        ...chars("a"),
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: chars("1") }, { entry: chars("2") }],
              [{ entry: chars("3") }, { entry: chars("4") }],
            ],
          },
        ),
      ],
      { plugins: [defaults(), matrixResizing()] },
    );
    const zone = element.querySelector(".bamboo-matrix-resize-zone")!;
    element.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, ...middleXY(zone) }),
    );
    const handle = element.querySelector(".bamboo-matrix-resize")!;
    expect(getComputedStyle(handle).visibility).toBe("visible");
    const box = element
      .querySelector('[data-bead="matrix"]')!
      .getBoundingClientRect();
    const from = middle(handle);
    press(from);
    // A row and a column more.
    moveTo({ x: from.x + box.width / 2, y: from.y + box.height / 2 });
    expect(cellsOf(input.state).map((row) => row.length)).toEqual([3, 3, 3]);
    expect(
      element.querySelector(".bamboo-matrix-resize-size")?.textContent,
    ).toBe("3×3");
    // Then one fewer of each, through cells that hold something.
    moveTo({ x: from.x - box.width / 2, y: from.y - box.height / 2 });
    expect(cellsOf(input.state).map((row) => row.length)).toEqual([1]);
    // And back, with what they held.
    moveTo(from);
    expect(
      cellsOf(input.state).map((row) => row.map((c) => text(c.entry!))),
    ).toEqual([
      ["1", "2"],
      ["3", "4"],
    ]);
    moveTo({ x: from.x + box.width / 2, y: from.y });
    release({ x: from.x + box.width / 2, y: from.y });
    expect(cellsOf(input.state).map((row) => row.length)).toEqual([3, 3]);
    await vi.waitFor(() =>
      expect(announce).toHaveBeenLastCalledWith("2 By 3 Matrix"),
    );
    expect(input.state.history.undo).toHaveLength(1);
  });

  const matrixOf = () => [
    bead(matrix, {}, { cells: [[{ entry: chars("1") }]] }),
  ];

  test("draws the handle its handle option gives", () => {
    const { element } = mount(matrixOf(), {
      plugins: [
        defaults(),
        matrixResizing({
          handle: ({ rows, cols }) => ({
            class: "test-handle",
            children: [`${rows},${cols}`],
          }),
        }),
      ],
    });
    const handle = element.querySelector(".bamboo-matrix-resize")!;
    expect(handle.classList.contains("test-handle")).toBe(true);
    expect(handle.textContent).toBe("1,1");
    expect(handle.hasAttribute("data-pointer-target")).toBe(true);
  });

  test("draws the corner handle when it's given none", () => {
    const { element } = mount(matrixOf(), {
      plugins: [defaults(), matrixResizing()],
    });
    const drawn = element.querySelector(".bamboo-matrix-resize")!;
    expect(drawn.classList.contains("bamboo-matrix-resize-corner")).toBe(true);
  });

  test.each([
    ["corner", "bamboo-matrix-resize-corner", "borderRightColor"],
    ["circle", "bamboo-matrix-resize-circle", "backgroundColor"],
    ["triangle", "bamboo-matrix-resize-triangle", "backgroundColor"],
    ["grip", "bamboo-matrix-resize-grip", "backgroundImage"],
  ] as const)(
    "the %s handle draws with its class, clipped by the input like the math, sized and colored by the custom properties",
    (handle, className, colorProperty) => {
      const { element } = mount(matrixOf(), {
        plugins: [defaults(), matrixResizing({ handle })],
      });
      element.style.setProperty("--bamboo-matrix-resize-size", "20px");
      element.style.setProperty(
        "--bamboo-matrix-resize-color",
        "rgb(255, 0, 0)",
      );
      const drawn = element.querySelector(".bamboo-matrix-resize")!;
      expect(drawn.classList.contains(className)).toBe(true);
      expect(drawn.getAttribute("style") ?? "").not.toContain(
        "--bamboo-matrix",
      );
      expect(drawn.closest("[popover]")).toBe(null);
      const box = drawn.getBoundingClientRect();
      expect([box.width, box.height]).toEqual([20, 20]);
      expect(getComputedStyle(drawn)[colorProperty]).toContain(
        "rgb(255, 0, 0)",
      );
    },
  );

  test.each([
    ["corner", 1],
    ["circle", 1],
    ["triangle", -1],
    ["grip", -1],
  ] as const)(
    "the %s handle sits square to the corner of the right bracket, outside or inside it",
    (handle, side) => {
      const { element } = mount(matrixOf(), {
        plugins: [defaults(), matrixResizing({ handle })],
      });
      // The middle of the right bracket's line: 8 of its 10 units across,
      // mirrored from `bracketShape`, and along its bottom. A path's own box
      // can't be used, since Firefox's takes in a guess at its stroke.
      const svg = [
        ...element.querySelectorAll('[data-bead="matrix"] .bamboo-mark'),
      ]
        .at(-1)!
        .getBoundingClientRect();
      const corner = { x: svg.left + svg.width * 0.8, y: svg.bottom };
      const drawn = element
        .querySelector(".bamboo-matrix-resize")!
        .getBoundingClientRect();
      const across = drawn.right - corner.x;
      const down = drawn.bottom - corner.y;
      expect(Math.sign(across)).toBe(side);
      expect(down).toBeCloseTo(across, 1);
    },
  );

  /**
   * Points at a matrix, so its handle shows, then presses the handle and
   * drags it a little, without letting go.
   */
  const dragHandle = (element: Element) => {
    element.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        ...middleXY(element.querySelector(".bamboo-matrix-resize-zone")!),
      }),
    );
    const from = middle(element.querySelector(".bamboo-matrix-resize")!);
    press(from);
    moveTo({ x: from.x + 2, y: from.y + 2 });
  };

  test.each([
    ["below", "y", 1],
    ["above", "y", -1],
    ["right", "x", 1],
    ["left", "x", -1],
  ] as const)(
    "the size shown while dragging is %s the handle, centered on it",
    (sizeLabel, axis, side) => {
      const { element } = mount(matrixOf(), {
        plugins: [
          defaults(),
          matrixResizing({ handle: "triangle", sizeLabel }),
        ],
      });
      dragHandle(element);
      const handle = middle(element.querySelector(".bamboo-matrix-resize")!);
      const label = element.querySelector(".bamboo-matrix-resize-size")!;
      expect(label.textContent).toBe("1×1");
      const at = middle(label);
      const other = axis === "x" ? "y" : "x";
      expect(Math.sign(at[axis] - handle[axis])).toBe(side);
      expect(at[other]).toBeCloseTo(handle[other], 0);
      release(at);
    },
  );

  test("with sizeLabel false, no size is shown while dragging", () => {
    const { element } = mount(matrixOf(), {
      plugins: [defaults(), matrixResizing({ sizeLabel: false })],
    });
    dragHandle(element);
    expect(element.querySelector("[data-dragging]")).not.toBe(null);
    expect(element.querySelector(".bamboo-matrix-resize-size")).toBe(null);
  });

  test("requires matrices", () => {
    expect(() => mount([], { plugins: [matrixResizing()] as never })).toThrow(
      /requires the plugin "matrices"/,
    );
    expect(() =>
      mount([], { plugins: [matrices(), matrixResizing()] as never }),
    ).not.toThrow();
  });
});

describe("scrubbableDecimals", () => {
  describe("when locking the pointer moves it to the middle of the window, as Chrome does on Windows", () => {
    /** Starts a drag on the 3 of `3+x`, with a stand-in for the pointer lock. */
    function startLockedDrag() {
      const { element, input } = mount(chars("3+x"), {
        plugins: [defaults(), scrubbableDecimals()],
      });
      let locked: Element | null = null;
      element.requestPointerLock = () => Promise.resolve();
      Object.defineProperty(document, "pointerLockElement", {
        configurable: true,
        get: () => locked,
      });
      const exit = vi
        .spyOn(document, "exitPointerLock")
        .mockImplementation(() => (locked = null));
      cleanups.push(() => {
        exit.mockRestore();
        Reflect.deleteProperty(document, "pointerLockElement");
      });
      const from = middle(element.querySelector(".bamboo-scrubbable-decimal")!);
      press(from);
      moveTo({ x: from.x + 4, y: from.y });
      expect(text(input.state.root)).toBe("4+x");
      return {
        input,
        from,
        lock: () => {
          locked = element;
          document.dispatchEvent(new Event("pointerlockchange"));
        },
      };
    }

    /** Moves the locked pointer, whose position stays as it was. */
    function moveBy(movementX: number, movementY = 0) {
      const event = new PointerEvent("pointermove", {
        bubbles: true,
        buttons: 1,
        pointerId: 1,
      });
      Object.defineProperties(event, {
        movementX: { value: movementX },
        movementY: { value: movementY },
      });
      document.dispatchEvent(event);
    }

    test("the number doesn't jump if the move comes after the lock", () => {
      const { input, from, lock } = startLockedDrag();
      lock();
      moveBy(800, 300);
      expect(text(input.state.root)).toBe("4+x");
      moveBy(4);
      expect(text(input.state.root)).toBe("5+x");
      // Only one move is the browser's: a fast one after it is the user's.
      moveBy(400);
      expect(text(input.state.root)).toBe("105+x");
      release(from);
    });

    test("the number doesn't jump if the move comes before the lock", () => {
      const { input, from, lock } = startLockedDrag();
      moveTo({ x: from.x + 804, y: from.y + 300 });
      expect(text(input.state.root)).toBe("4+x");
      lock();
      moveBy(-4);
      expect(text(input.state.root)).toBe("3+x");
      release(from);
    });

    test("a sideways nudge in a mostly vertical move is ignored too", () => {
      const { input, from, lock } = startLockedDrag();
      lock();
      moveBy(40, 300);
      expect(text(input.state.root)).toBe("4+x");
      release(from);
    });
  });

  test("a number that needs brackets to stay itself gets them, and loses them again", () => {
    const { element, input } = mount(
      [...chars("2"), bead(subsup, {}, { sup: chars("x"), sub: null })],
      { plugins: [defaults(), scrubbableDecimals()] },
    );
    const from = middle(element.querySelector(".bamboo-scrubbable-decimal")!);
    press(from);
    moveTo({ x: from.x - 20, y: from.y });
    expect(text(input.state.root.slice(0, -1))).toBe("(−3)");
    moveTo({ x: from.x + 4, y: from.y });
    expect(text(input.state.root.slice(0, -1))).toBe("3");
    release({ x: from.x + 4, y: from.y });
  });

  test("a number in brackets is covered inside them", () => {
    const { element } = mount(
      [...chars("(−3)"), bead(subsup, {}, { sup: chars("x"), sub: null })],
      { plugins: [defaults(), scrubbableDecimals()] },
    );
    const zones = [...element.querySelectorAll(".bamboo-scrubbable-decimal")];
    expect(zones).toHaveLength(1);
    const beads = [...element.querySelectorAll('[data-bead="char"]')];
    const zone = zones[0]!.getBoundingClientRect();
    expect(zone.left).toBeCloseTo(beads[1]!.getBoundingClientRect().left, 0);
    expect(zone.right).toBeCloseTo(beads[2]!.getBoundingClientRect().right, 0);
  });

  test("a subtracted number turns its − into + as it passes zero", () => {
    const { element, input } = mount(chars("2−3"), {
      plugins: [defaults(), scrubbableDecimals()],
    });
    const from = middle(
      element.querySelectorAll(".bamboo-scrubbable-decimal")[1]!,
    );
    press(from);
    moveTo({ x: from.x + 16, y: from.y });
    expect(text(input.state.root)).toBe("2+1");
    moveTo({ x: from.x + 8, y: from.y });
    expect(text(input.state.root)).toBe("2−1");
    release({ x: from.x + 8, y: from.y });
  });

  test("covers each number written in digits, and a drag steps it by its last place", async () => {
    const { element, input, announce } = mount(chars("2x+3.14−5"), {
      plugins: [defaults(), scrubbableDecimals()],
    });
    const zones = [...element.querySelectorAll(".bamboo-scrubbable-decimal")];
    expect(zones).toHaveLength(3);
    const from = middle(zones[1]!);
    press(from);
    moveTo({ x: from.x + 40, y: from.y });
    expect(text(input.state.root)).toBe("2x+3.24−5");
    // Shift steps a tenth as far, writing one more place.
    moveTo({ x: from.x + 40, y: from.y }, { shift: true });
    expect(text(input.state.root)).toBe("2x+3.150−5");
    // In steps as a hand moves, since one leap this early in a drag is taken
    // for the browser's own, from locking the pointer.
    for (let dx = 0; dx >= -1600; dx -= 40) {
      moveTo({ x: from.x + dx, y: from.y });
    }
    release({ x: from.x - 1600, y: from.y });
    // Below zero, its sign folds into the + before it.
    expect(text(input.state.root)).toBe("2x−0.86−5");
    await vi.waitFor(() =>
      expect(announce).toHaveBeenLastCalledWith("minus 0.86"),
    );
  });

  /**
   * The beads written by `source`, where `[n/d]` is a fraction bead with
   * numerator `n` and denominator `d`.
   */
  const written = (source: string): Bead[] =>
    source.split(/(\[[^\]]*\])/).flatMap((part) => {
      const over = /^\[(.*)\/(.*)\]$/.exec(part);
      if (!over) return chars(part);
      const [, numerator = "", denominator = ""] = over;
      return [
        bead(
          fraction,
          {},
          { numerator: chars(numerator), denominator: chars(denominator) },
        ),
      ];
    });

  /** Beads as `written` takes them. */
  const textOf = (strand: readonly Bead[]): string =>
    strand
      .map((b) =>
        b.type === "fraction"
          ? `[${textOf(b.slots.numerator as Bead[])}/${textOf(b.slots.denominator as Bead[])}]`
          : charOf(b),
      )
      .join("");

  test.each<
    [value: string, zone: number, steps: number, after: string, shift?: boolean]
  >([
    ["[1/2]", 0, 2, "[3/2]"],
    ["[1/2]", 0, -3, "[−2/2]"],
    ["[1/2]", 1, 3, "[1/5]"],
    ["[1/2]", 1, -2, "[1/0]"],
    ["[1/2]", 1, 3, "[1/2.3]", true],
    ["[−1/2]", 0, 3, "[2/2]"],
    ["[1/0]", 1, 1, "[1/1]"],
    ["[1/0]", 0, 1, "[2/0]"],
    ["[1.5/2]", 0, 5, "[2.0/2]"],
    ["[x/2]", 0, 1, "[x/3]"],
    ["x−[1/2]", 0, 1, "x−[2/2]"],
    ["(−[1/2])", 1, 1, "(−[1/3])"],
    ["3[1/2]", 0, 1, "4[1/2]"],
    ["3[1/2]", 1, 1, "3[2/2]"],
    ["3[1/2]", 2, 1, "3[1/3]"],
    // It stays a mixed number.
    ["3[1/2]", 1, -5, "3[0/2]"],
    ["3[1/2]", 2, -5, "3[1/1]"],
    ["3[1/2]", 0, 2, "5[1/2]", true],
    ["3[1/2]", 2, 2, "3[1/4]", true],
    ["5−3[1/2]", 1, 4, "5+1[1/2]"],
  ])(
    "in %s, dragging number %i by %i steps gives %s",
    (value, zone, steps, after, shift = false) => {
      const { element, input } = mount(written(value), {
        plugins: [defaults(), scrubbableDecimals()],
      });
      const zones = element.querySelectorAll(".bamboo-scrubbable-decimal");
      const from = middle(zones[zone]!);
      const to = { x: from.x + 4 * steps, y: from.y };
      press(from);
      moveTo(to, { shift });
      expect(textOf(input.state.root)).toBe(after);
      release(to);
      // Every number can still be dragged.
      expect(
        element.querySelectorAll(".bamboo-scrubbable-decimal"),
      ).toHaveLength(zones.length);
    },
  );

  test("each number in a fraction or mixed number is covered on its own", () => {
    const { element } = mount(written("3[12/5]"), {
      plugins: [defaults(), scrubbableDecimals()],
    });
    const zones = [...element.querySelectorAll(".bamboo-scrubbable-decimal")];
    const digits = [...element.querySelectorAll('[data-bead="char"]')];
    expect(zones).toHaveLength(3);
    const covers = [
      [0, 0],
      [1, 2],
      [3, 3],
    ] as const;
    covers.forEach(([first, last], i) => {
      const zone = zones[i]!.getBoundingClientRect();
      const left = digits[first]!.getBoundingClientRect().left;
      const right = digits[last]!.getBoundingClientRect().right;
      expect(zone.left).toBeCloseTo(left, 0);
      expect(zone.right).toBeCloseTo(right, 0);
    });
  });

  test("the hovered number gets data-hovered, for the gray background", () => {
    const { element } = mount(chars("12"), {
      plugins: [defaults(), scrubbableDecimals()],
    });
    const zone = element.querySelector(".bamboo-scrubbable-decimal")!;
    element.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, ...middleXY(zone) }),
    );
    expect(zone.hasAttribute("data-hovered")).toBe(true);
    expect(getComputedStyle(zone).cursor).toBe("ew-resize");
  });

  test("with no grammar, there are no numbers to drag", () => {
    const { element } = mount(chars("12"), {
      plugins: [defaults(), scrubbableDecimals()],
      grammar: null,
    });
    expect(element.querySelector(".bamboo-scrubbable-decimal")).toBe(null);
  });
});
