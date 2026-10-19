import { afterEach, beforeAll, describe, expect, test } from "vitest";
import {
  bead,
  char,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultShorthands,
  defineInputConfig,
  fraction,
  matrix,
  type Strand,
} from "../index.js";
import { createInput, defaultRenderers } from "./index.js";

// What base.css and renderers.css draw: the caret, the range, empty slots and
// the outline, and the custom properties authors theme them through.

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

/** Mounts an input with the default config, inside `parent` if given. */
function mount(value: Strand = [], parent: HTMLElement = document.body) {
  const element = document.createElement("span");
  parent.append(element);
  const input = createInput(element, {
    config,
    renderers: defaultRenderers,
    value,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input, caret: element.querySelector("[data-caret]")! };
}

const chars = (text: string) => [...text].map((value) => bead(char, { value }));

describe("the caret", () => {
  test("takes no width", () => {
    const { input, caret } = mount(chars("xy"));
    input.focus();
    expect(caret.getBoundingClientRect().width).toBe(0);
    const style = getComputedStyle(caret);
    expect(style.borderLeftWidth).toBe("0px");
    expect(style.marginLeft).toBe("0px");
    expect(style.marginRight).toBe("0px");
  });

  // A 1px border with a −1px margin wrapped the matrix under Windows display
  // scaling. Neither `zoom` nor Playwright's deviceScaleFactor reproduces
  // that in these browsers, so "takes no width" above is what catches the
  // old caret; this guards the matrix at a few zooms all the same.
  test.each([1, 1.25, 1.5, 1.75])(
    "at the end of a matrix, doesn't wrap it to the next line (zoom %s)",
    (zoom) => {
      const parent = document.createElement("div");
      parent.style.zoom = String(zoom);
      document.body.append(parent);
      cleanups.push(() => parent.remove());
      const { element, input, caret } = mount(
        [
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
        parent,
      );
      input.focus();
      const grid = element
        .querySelector("[data-bead]")!
        .getBoundingClientRect();
      const line = caret.getBoundingClientRect();
      // The caret sits on the matrix's line, at its right edge.
      expect(line.top).toBeGreaterThanOrEqual(grid.top - 1);
      expect(line.bottom).toBeLessThanOrEqual(grid.bottom + 1);
      expect(Math.abs(line.left - grid.right)).toBeLessThan(1);
    },
  );
});

describe("custom properties", () => {
  /** An input with a range over its second bead, then an empty fraction. */
  function themed(property: string, value: string) {
    const mounted = mount([...chars("xy"), bead(fraction)]);
    mounted.element.style.setProperty(property, value);
    mounted.element
      .querySelectorAll("[data-bead]")[1]!
      .setAttribute("data-in-range", "");
    return mounted;
  }
  const inRange = (element: Element) =>
    getComputedStyle(element.querySelector("[data-in-range]")!);
  const caretLine = (element: Element) =>
    getComputedStyle(element.querySelector("[data-caret]")!, "::after");
  const red = "rgb(255, 0, 0)";

  test.each([
    {
      property: "--math-input-outline-color",
      focused: false,
      drawn: (element: Element) => getComputedStyle(element).outlineColor,
    },
    {
      property: "--math-input-focus-color",
      focused: true,
      drawn: (element: Element) => getComputedStyle(element).outlineColor,
    },
    {
      property: "--math-input-caret-color",
      focused: true,
      drawn: (element: Element) => caretLine(element).borderLeftColor,
    },
    {
      property: "--math-input-range-color",
      focused: true,
      drawn: (element: Element) => inRange(element).backgroundColor,
    },
    {
      property: "--math-input-range-text-color",
      focused: true,
      drawn: (element: Element) => inRange(element).color,
    },
    {
      property: "--math-input-blurred-range-color",
      focused: false,
      drawn: (element: Element) => inRange(element).backgroundColor,
    },
    {
      property: "--math-input-blurred-range-text-color",
      focused: false,
      drawn: (element: Element) => inRange(element).color,
    },
    {
      property: "--math-input-placeholder-color",
      focused: false,
      drawn: (element: Element) =>
        getComputedStyle(element.querySelector("[data-slot][data-empty]")!)
          .outlineColor,
    },
  ])("$property sets what it draws", ({ property, focused, drawn }) => {
    const { element, input } = themed(property, red);
    if (focused) input.focus();
    expect(drawn(element)).toBe(red);
  });

  test("--math-input-caret-width sets the caret's line", () => {
    const { element, input } = themed("--math-input-caret-width", "3px");
    input.focus();
    expect(caretLine(element).borderLeftWidth).toBe("3px");
  });
});
