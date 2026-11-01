import { afterEach, beforeAll, describe, expect, test } from "vitest";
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
  type Strand,
} from "../index.js";
import { createInput, defaultRenderers, type Input } from "./index.js";
import { commands } from "vitest/browser";

// The command vitest.config.ts adds for the contrast media queries.
declare module "vitest/browser" {
  interface BrowserCommands {
    emulateContrast: (media: {
      forcedColors?: "active" | "none" | null;
      contrast?: "more" | "no-preference" | null;
    }) => Promise<void>;
  }
}

// What base.css and renderers.css draw: the caret, the highlight, empty slots
// and the outline, and the custom properties authors theme them through.

const links: HTMLLinkElement[] = [];
beforeAll(async () => {
  await Promise.all(
    ["./base.css", "./renderers.css"].map((file) => {
      const link = document.createElement("link");
      links.push(link);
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
    readers: defaultReaders,
    runReaders: defaultRunReaders,
    value,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input, caret: element.querySelector("[data-caret]")! };
}

const chars = (text: string) => [...text].map((value) => bead(char, { value }));

/** Selects the second bead of the root strand. */
function selectSecond(input: Input) {
  input.act((tx) =>
    tx.select({ anchor: { path: [], gap: 1 }, head: { path: [], gap: 2 } }),
  );
}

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
      const matrixElement = element.querySelector("[data-bead]")!;
      const grid = matrixElement.getBoundingClientRect();
      const line = caret.getBoundingClientRect();
      // The caret sits on the matrix's line, just after its right margin
      // (zoomed, as the boxes are).
      const margin =
        parseFloat(getComputedStyle(matrixElement).marginRight) * zoom;
      expect(line.top).toBeGreaterThanOrEqual(grid.top - 1);
      expect(line.bottom).toBeLessThanOrEqual(grid.bottom + 1);
      expect(line.left).toBeGreaterThan(grid.right - 1);
      expect(line.left).toBeLessThan(grid.right + margin + 1);
    },
  );
});

describe("one line", () => {
  /** A paragraph `width` wide with text, then an input, then more text. */
  function inParagraph(value: Strand, width = "") {
    const paragraph = document.createElement("p");
    Object.assign(paragraph.style, { width, fontSize: "20px" });
    const text = document.createElement("span");
    text.textContent = "x";
    paragraph.append(text);
    document.body.append(paragraph);
    cleanups.push(() => paragraph.remove());
    return { text, ...mount(value, paragraph) };
  }

  test("an input wider than its container never wraps, and scrolls instead", () => {
    const { element } = inParagraph(chars("abcdefghij".repeat(10)), "100px");
    const tops = new Set(
      [...element.querySelectorAll("[data-bead]")].map(
        (glyph) => glyph.getBoundingClientRect().top,
      ),
    );
    expect(tops.size).toBe(1);
    expect(element.getBoundingClientRect().width).toBeLessThanOrEqual(100);
    expect(element.scrollWidth).toBeGreaterThan(element.clientWidth);
  });

  test.each([false, true])(
    "lines up with the text around it (with a fraction: %s)",
    (withFraction) => {
      const half = bead(
        fraction,
        {},
        { numerator: chars("1"), denominator: chars("2") },
      );
      const { element, text } = inParagraph([
        ...chars("x"),
        ...(withFraction ? [half] : []),
      ]);
      const glyph = element.querySelector("[data-bead]")!;
      expect(glyph.getBoundingClientRect().bottom).toBeCloseTo(
        text.getBoundingClientRect().bottom,
        0,
      );
    },
  );
});

describe("custom properties", () => {
  /** An input with a range over its second bead, then an empty fraction. */
  function themed(property: string, value: string) {
    const mounted = mount([...chars("xy"), bead(fraction)]);
    mounted.element.style.setProperty(property, value);
    selectSecond(mounted.input);
    return mounted;
  }
  /** An input with the caret after its first bead, then an empty fraction. */
  function themedCaret(property: string, value: string) {
    const mounted = mount([...chars("xy"), bead(fraction)]);
    mounted.element.style.setProperty(property, value);
    return mounted;
  }
  const inRange = (element: Element) =>
    getComputedStyle(element.querySelector("[data-in-range]")!);
  const highlight = (element: Element) =>
    getComputedStyle(element.querySelector("[data-highlight]")!);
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
      caret: true,
    },
    {
      property: "--math-input-range-color",
      focused: true,
      drawn: (element: Element) => highlight(element).backgroundColor,
    },
    {
      property: "--math-input-range-text-color",
      focused: true,
      drawn: (element: Element) => inRange(element).color,
    },
    {
      property: "--math-input-blurred-range-color",
      focused: false,
      drawn: (element: Element) => highlight(element).backgroundColor,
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
  ])("$property sets what it draws", ({ property, focused, drawn, caret }) => {
    const { element, input } = (caret ? themedCaret : themed)(property, red);
    if (focused) input.focus();
    expect(drawn(element)).toBe(red);
  });

  test("--math-input-caret-width sets the caret's line", () => {
    const { element, input } = themedCaret("--math-input-caret-width", "3px");
    input.focus();
    expect(caretLine(element).borderLeftWidth).toBe("3px");
  });

  test("--math-input-help-backdrop sets the help screen's backdrop", () => {
    const { element, input } = themed("--math-input-help-backdrop", red);
    expect(helpBackdrop(element, input)).toBe(red);
  });
});

/** Opens the default help screen, and gives its backdrop's color. */
function helpBackdrop(element: HTMLElement, input: Input): string {
  input.act((tx) => tx.showHelp());
  const dialog = element.querySelector("dialog")!;
  return getComputedStyle(dialog, "::backdrop").backgroundColor;
}

describe("contrast modes", () => {
  /**
   * Emulates the contrast media queries. Firefox doesn't apply an emulated
   * `prefers-contrast` to stylesheets already loaded, so they are switched
   * off and on again to make it evaluate their media queries afresh.
   */
  async function emulateContrast(
    media: Parameters<typeof commands.emulateContrast>[0],
  ) {
    await commands.emulateContrast(media);
    for (const { sheet } of links) {
      sheet!.disabled = true;
      sheet!.disabled = false;
    }
  }

  afterEach(async () => {
    await emulateContrast({
      forcedColors: "none",
      contrast: "no-preference",
    });
  });

  /** A system color, as the browser resolves it right now. */
  function systemColor(name: string) {
    const probe = document.createElement("span");
    probe.style.color = name;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }

  /** An input, focused, with a range over its second bead. */
  function withRange() {
    const mounted = mount(chars("xyz"));
    selectSecond(mounted.input);
    mounted.input.focus();
    return mounted;
  }
  const range = (element: Element) =>
    getComputedStyle(element.querySelector("[data-in-range]")!);
  const highlight = (element: Element) =>
    getComputedStyle(element.querySelector("[data-highlight]")!);
  const caretLine = (element: Element) =>
    getComputedStyle(element.querySelector("[data-caret]")!, "::after");

  test("in forced colors, the range is a solid Highlight fill with HighlightText", async () => {
    await emulateContrast({ forcedColors: "active" });
    expect(matchMedia("(forced-colors: active)").matches).toBe(true);
    const { element } = withRange();
    expect(highlight(element).backgroundColor).toBe(systemColor("Highlight"));
    expect(range(element).color).toBe(systemColor("HighlightText"));
    // Opting out of forced colors keeps the fill, and text backplates off it.
    // WebKit has no forced-colors mode of its own, nor `forced-color-adjust`.
    if (CSS.supports("forced-color-adjust", "none")) {
      for (const style of [highlight(element), range(element)]) {
        expect(style.getPropertyValue("forced-color-adjust")).toBe("none");
      }
    }
  });

  test("in forced colors, the caret and outline are CanvasText", async () => {
    await emulateContrast({ forcedColors: "active" });
    const { element, input } = mount(chars("x"));
    expect(getComputedStyle(element).outlineColor).toBe(
      systemColor("CanvasText"),
    );
    input.focus();
    expect(caretLine(element).borderLeftColor).toBe(systemColor("CanvasText"));
    expect(caretLine(element).borderLeftWidth).toBe("2px");
  });

  test("with prefers-contrast: more, the range is solid and keeps its text color", async () => {
    await emulateContrast({ contrast: "more" });
    expect(matchMedia("(prefers-contrast: more)").matches).toBe(true);
    const { element } = withRange();
    element.style.color = "rgb(0, 0, 0)";
    expect(highlight(element).backgroundColor).toBe(systemColor("Highlight"));
    expect(range(element).color).toBe("rgb(0, 0, 0)");
    expect(caretLine(element).borderLeftWidth).toBe("2px");
  });

  /** An input with a range over a fraction, and its fraction bar's color. */
  function fractionInRange() {
    const mounted = mount([bead(fraction, {}, { numerator: chars("1") })]);
    mounted.element.style.color = "rgb(0, 0, 0)";
    mounted.input.act((tx) =>
      tx.select({ anchor: { path: [], gap: 0 }, head: { path: [], gap: 1 } }),
    );
    const bar = mounted.element.querySelector(".math-mark-bar")!;
    return {
      ...mounted,
      bar: () => getComputedStyle(bar).stroke,
    };
  }

  test("in forced colors, marks in the range are HighlightText, and Canvas without focus", async () => {
    await emulateContrast({ forcedColors: "active" });
    const { input, bar } = fractionInRange();
    input.focus();
    expect(bar()).toBe(systemColor("HighlightText"));
    input.blur();
    expect(bar()).toBe(systemColor("Canvas"));
  });

  test("the help screen's backdrop is darker with prefers-contrast: more, and Canvas in forced colors", async () => {
    const plain = mount();
    expect(helpBackdrop(plain.element, plain.input)).toBe("rgba(0, 0, 0, 0.4)");
    await emulateContrast({ contrast: "more" });
    const more = mount();
    expect(helpBackdrop(more.element, more.input)).toBe("rgba(0, 0, 0, 0.7)");
    await emulateContrast({
      contrast: "no-preference",
      forcedColors: "active",
    });
    const forced = mount();
    expect(helpBackdrop(forced.element, forced.input)).toBe(
      systemColor("Canvas"),
    );
  });

  test("with prefers-contrast: more, marks in the range keep the text color", async () => {
    await emulateContrast({ contrast: "more" });
    const { input, bar } = fractionInRange();
    input.focus();
    expect(bar()).toBe("rgb(0, 0, 0)");
  });
});
