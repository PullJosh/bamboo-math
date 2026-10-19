import { afterEach, beforeAll, describe, expect, test } from "vitest";
import {
  bead,
  char,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultShorthands,
  defineInputConfig,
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
