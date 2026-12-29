import { afterEach, beforeAll, describe, expect, test } from "vitest";
import {
  defaults,
  resolvePlugins,
  beside,
  cells,
  mark,
  renderSlot,
} from "../index.js";
import { type MarkShape } from "../drawing.js";
import { type MarkDescription } from "../drawing.js";
import {
  bead,
  char,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  product,
  sum,
  system,
  type Strand,
} from "@bamboo-math/strands";
import { charBead } from "../plugins/typing/index.js";
import { fractionBead } from "../plugins/fractions/index.js";
import { integralBead } from "../plugins/integrals/index.js";
import { limitBead } from "../plugins/limits/index.js";
import { matrixBead } from "../plugins/matrices/index.js";
import { piecewiseBead } from "../plugins/piecewise-functions/index.js";
import { productBead } from "../plugins/products/index.js";
import { radicalBead } from "../plugins/radicals/index.js";
import { subsupBead } from "../plugins/scripts/index.js";
import { sumBead } from "../plugins/sums/index.js";
import { systemBead } from "../plugins/systems/index.js";
import { createInput } from "./index.js";

// The package's CSS files, as an input author would link them.
beforeAll(async () => {
  await Promise.all(
    ["./defaults.css"].map((file) => {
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

// The built-in bead renderers, checked through `createInput` by the DOM they
// draw in an input made from `defaults()`.

const plugins = [defaults()];

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Mounts an input made from `defaults()`. */
function mount(value: Strand = []) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, {
    plugins,
    value,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input };
}

describe("default bead renderers", () => {
  test("an input made from defaults() mounts", () => {
    expect(() => mount()).not.toThrow();
  });

  test.each([
    ["char", charBead],
    ["fraction", fractionBead],
    ["subsup", subsupBead],
    ["radical", radicalBead],
    ["matrix", matrixBead],
    ["sum", sumBead],
    ["product", productBead],
    ["integral", integralBead],
    ["limit", limitBead],
    ["piecewise", piecewiseBead],
    ["system", systemBead],
  ] as const)("%s draws as its bead definition does", (name, definition) => {
    const { beadTypes } = resolvePlugins(plugins);
    const drawn = beadTypes.find((type) => type.name === name);
    expect(drawn?.render).toBe(definition.render);
  });
});

const chars = (text: string) => [...text].map((value) => bead(char, { value }));
const x = chars("x");
const frac = (numerator: Strand, denominator: Strand) =>
  bead(fraction, {}, { numerator, denominator });
const half = () => [frac(chars("1"), chars("2"))];

/**
 * Mounts an input in a line of 32px text, and returns it with the text's
 * baseline and math axis (half an x-height above it), as y coordinates.
 */
function inLine(
  value: Strand,
  overrides?: { system: { render: typeof systemBead.render } },
) {
  const line = document.createElement("div");
  line.style.font = "32px / 1.5 serif";
  // The input takes the line's font, as a text field's own doesn't.
  const element = document.createElement("span");
  element.style.font = "inherit";
  // Sized to its contents, since a text field's 20ch in a wide font (as
  // Linux's serif is) overflows the test page and wraps the line.
  element.style.width = "fit-content";
  const probe = document.createElement("span");
  probe.style.cssText = "display: inline-block; width: 0; height: 1ex";
  line.append("a ", element, " b", probe);
  document.body.append(line);
  const input = createInput(element, {
    plugins,
    value,
    overrides,
  });
  cleanups.push(() => {
    input.destroy();
    line.remove();
  });
  const box = probe.getBoundingClientRect();
  const ex = box.height;
  return { element, base: box.bottom, axis: box.bottom - ex / 2, ex };
}

/** The baseline of an element's last line of text, as a y coordinate. */
function lineOf(element: Element): number {
  const probe = document.createElement("span");
  probe.style.cssText = "display: inline-block; width: 0; height: 0";
  element.append(probe);
  const y = probe.getBoundingClientRect().bottom;
  probe.remove();
  return y;
}

function box(element: Element, selector: string): DOMRect {
  return element.querySelector(selector)!.getBoundingClientRect();
}

// Each built-in bead is checked where it's drawn, against the baseline and
// math axis of the text around it, in every engine (ADR 0025).

describe("fraction", () => {
  test.each([
    ["x/y", frac(x, chars("y"))],
    ["(1/2)/y", frac(half(), chars("y"))],
    ["x/(1/2)", frac(x, half())],
  ])("%s has its bar's middle on the math axis", (_, value) => {
    const { element, axis } = inLine([value]);
    const bar = box(element, ":scope [data-root] > * > .bamboo-mark-bar");
    expect(Math.abs((bar.top + bar.bottom) / 2 - axis)).toBeLessThan(0.5);
  });

  test("its bar spans the wider slot", () => {
    const { element } = inLine([frac(x, chars("1234"))]);
    const bar = box(element, ".bamboo-mark-bar");
    const denominator = box(element, '[data-slot="denominator"]');
    expect(bar.left).toBeLessThanOrEqual(denominator.left + 0.5);
    expect(bar.right).toBeGreaterThanOrEqual(denominator.right - 0.5);
  });
});

describe("subsup", () => {
  test("a lone superscript's bottom is half an x-height up", () => {
    const { element, base, ex } = inLine([
      ...x,
      bead(subsup, {}, { sup: chars("2") }),
    ]);
    const sup = box(element, '[data-slot="sup"]');
    expect(Math.abs(sup.bottom - (base - ex / 2))).toBeLessThan(0.5);
  });

  test("a lone subscript's top is four fifths of an x-height up", () => {
    const { element, base, ex } = inLine([
      ...x,
      bead(subsup, {}, { sub: chars("1") }),
    ]);
    const sub = box(element, '[data-slot="sub"]');
    expect(Math.abs(sub.top - (base - 0.8 * ex))).toBeLessThan(0.5);
  });

  test("with both, the subscript's line is 0.55 of an x-height down, under the superscript", () => {
    const { element, base, ex } = inLine([
      ...x,
      bead(subsup, {}, { sup: chars("2"), sub: chars("1") }),
    ]);
    const sub = element.querySelector('[data-slot="sub"]')!;
    expect(Math.abs(lineOf(sub) - (base + 0.55 * ex))).toBeLessThan(0.5);
    expect(box(element, '[data-slot="sup"]').bottom).toBeLessThanOrEqual(
      sub.getBoundingClientRect().top + 0.5,
    );
  });

  test("a superscript in a numerator still rises", () => {
    const { element } = inLine([
      frac([...x, bead(subsup, {}, { sup: chars("2") })], chars("y")),
    ]);
    const numerator = element.querySelector('[data-slot="numerator"]')!;
    const base = lineOf(numerator.querySelector('[data-bead="char"]')!);
    expect(lineOf(element.querySelector('[data-slot="sup"]')!)).toBeLessThan(
      base - 1,
    );
  });
});

describe("radical", () => {
  test.each([
    ["√x", x],
    ["√(1/2)", half()],
  ])(
    "%s has its radicand on the baseline, under a sign as tall as it",
    (_, radicand) => {
      const { element, base } = inLine([bead(radical, {}, { radicand })]);
      const slot = element.querySelector('[data-slot="radicand"]')!;
      expect(Math.abs(lineOf(slot) - base)).toBeLessThan(0.5);
      const sign = box(element, ".bamboo-mark-radical");
      const drawnRadicand = slot.getBoundingClientRect();
      expect(Math.abs(sign.top - drawnRadicand.top)).toBeLessThan(0.5);
      expect(Math.abs(sign.bottom - drawnRadicand.bottom)).toBeLessThan(0.5);
    },
  );
});

describe("a radical's index", () => {
  const tall = () => [frac(half(), chars("2"))];
  test.each([
    ["∛x", chars("3"), x, false],
    ["∛(1/2)", chars("3"), half(), false],
    ["∛((1/2)/2)", chars("3"), tall(), false],
    ["the 1/2 root of x", half(), x, true],
    ["the 1/2 root of 1/2", half(), half(), true],
    ["the 1/2 root of (1/2)/2", half(), tall(), false],
  ])(
    "%s has its index above the sign's hook, and room for it",
    (_, index, radicand, pastBar) => {
      const { element, base } = inLine([
        ...x,
        bead(radical, {}, { index, radicand }),
      ]);
      const drawn = box(element, '[data-slot="index"]');
      const sign = box(element, ".bamboo-mark-radical");
      const whole = box(element, ".bamboo-radical");
      const slot = element.querySelector('[data-slot="radicand"]')!;
      // The hook is 44% of the way up the sign.
      const up = (sign.bottom - drawn.bottom) / sign.height;
      expect(up).toBeGreaterThan(0.42);
      expect(up).toBeLessThan(0.55);
      expect(drawn.top).toBeGreaterThanOrEqual(whole.top - 0.5);
      expect(drawn.top < sign.top - 3).toBe(pastBar);
      // The sign keeps the radicand's height, and the radicand the baseline.
      const { height } = slot.getBoundingClientRect();
      expect(Math.abs(sign.height - height)).toBeLessThan(0.5);
      expect(Math.abs(lineOf(slot) - base)).toBeLessThan(0.5);
    },
  );
});

describe("sum, integral and limit", () => {
  test.each([
    ["sum", sum, ".bamboo-sum-sign", 0],
    ["product", product, ".bamboo-product-sign", 0],
    ["integral", integral, ".bamboo-integral-glyph", 0],
    ["limit", limit, ".bamboo-limit-sign", 0],
  ] as const)(
    "a %s's sign sits its drop below the baseline, whatever its limits",
    (_, type, selector, drop) => {
      for (const limits of [
        {},
        { upper: chars("n"), lower: chars("i=1") },
        { upper: half(), lower: chars("i=1") },
      ]) {
        const value = bead(type, {}, limits as never);
        const { element, base } = inLine([value]);
        const sign = element.querySelector(selector)!;
        expect(Math.abs(lineOf(sign) - (base + drop * 32))).toBeLessThan(0.5);
      }
    },
  );

  test("an integral's limits are beside its sign, and neither moves the other", () => {
    const placed = [
      { upper: chars("1"), lower: chars("0") },
      { upper: half(), lower: chars("0") },
      { upper: chars("1"), lower: half() },
      { upper: chars("1") },
      { lower: chars("0") },
    ].map((limits) => {
      const { element, base } = inLine([bead(integral, {}, limits as never)]);
      const sign = box(element, ".bamboo-integral-sign");
      const upper = element.querySelector('[data-slot="upper"]');
      const lower = element.querySelector('[data-slot="lower"]');
      for (const slot of [upper, lower]) {
        if (slot) {
          expect(slot.getBoundingClientRect().left).toBeGreaterThanOrEqual(
            sign.right - 0.5,
          );
        }
      }
      return {
        upper: upper && lineOf(upper) - base,
        lower: lower && lower.getBoundingClientRect().top - base,
      };
    });
    const uppers = placed.flatMap((p) => (p.upper === null ? [] : [p.upper]));
    const lowers = placed.flatMap((p) => (p.lower === null ? [] : [p.lower]));
    // The upper's baseline is above the sign's middle, the lower's top below.
    expect(uppers[0]).toBeLessThan(-16);
    expect(lowers[0]).toBeGreaterThan(0);
    for (const y of uppers) expect(Math.abs(y - uppers[0]!)).toBeLessThan(0.5);
    for (const y of lowers) expect(Math.abs(y - lowers[0]!)).toBeLessThan(0.5);
  });
});

describe("matrix, piecewise and system", () => {
  const twoByTwo = bead(
    matrix,
    {},
    {
      cells: [
        [{ entry: x }, { entry: half() }],
        [{ entry: chars("1") }, { entry: [] }],
      ],
    },
  );
  const cases = bead(
    piecewise,
    { separator: "if" },
    {
      cases: [
        { value: x, condition: chars("x>0") },
        { value: half(), condition: chars("x<0") },
      ],
    },
  );
  const equations = bead(
    system,
    {},
    { equations: [{ equation: chars("x=1") }, { equation: half() }] },
  );

  test.each([
    ["a matrix", twoByTwo],
    ["a piecewise function", cases],
    ["a system", equations],
  ])("%s has its cells' middle on the math axis", (_, value) => {
    const { element, axis } = inLine([value]);
    const grid = box(element, ".bamboo-cells");
    expect(Math.abs((grid.top + grid.bottom) / 2 - axis)).toBeLessThan(0.5);
  });

  test("a piecewise function's otherwise starts where its conditions do", () => {
    const { element } = inLine([
      bead(
        piecewise,
        { separator: "if" },
        {
          cases: [{ value: x, condition: chars("x>0") }],
          otherwise: chars("0"),
        },
      ),
    ]);
    const word = box(element, ".bamboo-piecewise-otherwise");
    const condition = box(element, ".bamboo-piecewise-condition");
    expect(element.textContent).toContain("otherwise");
    expect(word.top).toBeGreaterThan(condition.top);
    expect(Math.abs(word.left - condition.left)).toBeLessThan(0.5);
  });

  test("a matrix's cells in a row share a baseline", () => {
    const { element } = inLine([twoByTwo]);
    // The x and the ½ sit on one line: the line the ½'s cell holds.
    const first = element.querySelector('[data-slot="cells[0,0].entry"]')!;
    const second = element.querySelector('[data-slot="cells[0,1].entry"]')!;
    expect(Math.abs(lineOf(first) - lineOf(second))).toBeLessThan(0.5);
  });

  test.each([
    ["a matrix's brackets", twoByTwo, ".bamboo-mark-bracket"],
    ["a piecewise function's brace", cases, ".bamboo-mark-brace"],
  ])("%s are as tall as its cells", (_, value, selector) => {
    const { element } = inLine([value]);
    const grid = box(element, ".bamboo-cells");
    const drawnMark = box(element, selector);
    expect(Math.abs(drawnMark.top - grid.top)).toBeLessThan(0.5);
    expect(Math.abs(drawnMark.bottom - grid.bottom)).toBeLessThan(0.5);
  });
});

describe("marks named by their character", () => {
  // A system of three equations, with a mark before them in place of its
  // brace: a tall row for the mark to stretch to, or not.
  const three = bead(
    system,
    {},
    {
      equations: [
        { equation: chars("x") },
        { equation: chars("y") },
        { equation: chars("z") },
      ],
    },
  );
  const ceilShape: MarkShape = {
    name: "ceil",
    viewBox: "0 0 10 100",
    path: "M9 0 L2 0 L2 100",
    size: "0.25em",
  };

  /** Draws `three` with `drawn` before its equations, in a line of text. */
  function before(drawn: MarkDescription) {
    const mounted = inLine([three], {
      system: {
        render: ({ slots }) =>
          beside([
            drawn,
            cells(
              Array.from({ length: slots.equations }, (_, item) =>
                renderSlot({ array: "equations", item, slot: "equation" }),
              ),
              { columns: 1 },
            ),
          ]),
      },
    });
    const markElement = mounted.element.querySelector(".bamboo-mark")!;
    return {
      ...mounted,
      markElement,
      drawingElement: markElement.querySelector(".bamboo-mark-drawing")!,
      rows: box(mounted.element, ".bamboo-cells"),
    };
  }

  function expectSameBox(actual: DOMRect, expected: DOMRect) {
    for (const side of ["top", "bottom", "left", "right"] as const) {
      expect(Math.abs(actual[side] - expected[side])).toBeLessThan(0.5);
    }
  }

  test.each([
    ["with its built-in shape", mark("[")],
    ["with the fallback shape", mark("⌈", { shape: ceilShape })],
  ])(
    "a character drawn %s stretches to its row, its drawing filling it",
    (_, drawn) => {
      const { markElement, drawingElement, rows } = before(drawn);
      const markBox = markElement.getBoundingClientRect();
      expect(Math.abs(markBox.top - rows.top)).toBeLessThan(0.5);
      expect(Math.abs(markBox.bottom - rows.bottom)).toBeLessThan(0.5);
      expect(markBox.width).toBeGreaterThan(1);
      expectSameBox(drawingElement.getBoundingClientRect(), markBox);
    },
  );

  test("a character with no shape is drawn as its text, unstretched", () => {
    const { markElement, drawingElement, rows } = before(mark("⌈"));
    expect(drawingElement.textContent).toBe("⌈");
    const markBox = markElement.getBoundingClientRect();
    expect(markBox.width).toBeGreaterThan(1);
    expect(markBox.height).toBeLessThan(rows.height / 2);
  });

  describe("drawn by a font stylesheet", () => {
    // What a font stylesheet does to draw a character (ADR 0033): it hides
    // the built-in drawing, and fills the mark's `::before`, here with a
    // solid box, sizing the mark as it needs.
    const fontStylesheet = `
      [data-bamboo][data-bamboo-font="test"] .bamboo-mark:is([data-char="["], [data-char="⌈"]) {
        contain: size;
        align-self: stretch;
        width: 0.3em;
      }
      [data-bamboo][data-bamboo-font="test"] .bamboo-mark:is([data-char="["], [data-char="⌈"]) > .bamboo-mark-drawing {
        display: none;
      }
      [data-bamboo][data-bamboo-font="test"] .bamboo-mark:is([data-char="["], [data-char="⌈"])::before {
        content: "";
        position: absolute;
        inset: 0;
        background-color: currentColor;
      }
    `;
    beforeAll(() => {
      const style = document.createElement("style");
      style.textContent = fontStylesheet;
      document.head.append(style);
      return () => style.remove();
    });

    test.each([
      ["with a built-in shape", mark("[")],
      ["drawn as text", mark("⌈")],
    ])(
      "a character %s is drawn by the font in its place, stretched to its row",
      (_, drawn) => {
        const { element, markElement, drawingElement, rows } = before(drawn);
        element.setAttribute("data-bamboo-font", "test");
        expect(getComputedStyle(drawingElement).display).toBe("none");
        const markBox = markElement.getBoundingClientRect();
        expect(Math.abs(markBox.top - rows.top)).toBeLessThan(0.5);
        expect(Math.abs(markBox.bottom - rows.bottom)).toBeLessThan(0.5);
        const drawnByFont = getComputedStyle(markElement, "::before");
        expect(
          Math.abs(parseFloat(drawnByFont.height) - markBox.height),
        ).toBeLessThan(0.5);
        expect(
          Math.abs(parseFloat(drawnByFont.width) - markBox.width),
        ).toBeLessThan(0.5);
      },
    );

    test("an input without the font keeps the built-in drawing", () => {
      const { drawingElement } = before(mark("["));
      expect(getComputedStyle(drawingElement).display).not.toBe("none");
    });
  });

  test.each([
    ["a fraction", bead(fraction)],
    ["a radical", bead(radical)],
    ["a matrix", bead(matrix)],
    ["a piecewise function", bead(piecewise, { separator: "," })],
    ["a system", bead(system)],
  ])("%s's marks each sit in a grid row", (_, value) => {
    const { element } = inLine([value]);
    const marks = [...element.querySelectorAll(".bamboo-mark")];
    expect(marks.length).toBeGreaterThan(0);
    for (const drawnMark of marks) {
      expect(getComputedStyle(drawnMark.parentElement!).display).toMatch(
        /grid/,
      );
    }
  });

  test.each([
    ["a fraction", bead(fraction), [null]],
    ["a radical", bead(radical), ["√"]],
    ["a matrix", bead(matrix), ["[", "]"]],
    ["a piecewise function", bead(piecewise, { separator: "," }), ["{"]],
    ["a system", bead(system), ["{"]],
  ])("%s's marks are named %j", (_, value, names) => {
    const { element } = inLine([value]);
    const named = [...element.querySelectorAll(".bamboo-mark")].map((drawn) =>
      drawn.getAttribute("data-char"),
    );
    expect(named).toEqual(names);
  });

  test.each([
    ["a sum", sum, ".bamboo-sum-sign", "∑"],
    ["a product", product, ".bamboo-product-sign", "∏"],
    ["an integral", integral, ".bamboo-integral-glyph", "∫"],
    ["a limit", limit, ".bamboo-limit-sign", "lim"],
  ] as const)("%s's sign is named by its text", (_, type, selector, sign) => {
    const { element } = inLine([bead(type)]);
    const drawn = element.querySelector(selector)!;
    expect(drawn.getAttribute("data-char")).toBe(sign);
    expect(drawn.textContent).toBe(sign);
  });
});

describe("renderers.css", () => {
  // Marks are always drawn in the text's color, which the range sets with
  // `--bamboo-range-text-color` (ADR 0026).
  const marks = [
    {
      name: "a fraction's bar",
      value: [bead(fraction)],
      mark: ".bamboo-mark-bar",
    },
    {
      name: "a radical's sign",
      value: [bead(radical)],
      mark: ".bamboo-mark-radical",
    },
    {
      name: "a matrix's brackets",
      value: [bead(matrix)],
      mark: ".bamboo-mark-bracket",
    },
    {
      name: "a piecewise function's brace",
      value: [bead(piecewise, { separator: "," })],
      mark: ".bamboo-piecewise-brace",
    },
    {
      name: "a system's brace",
      value: [bead(system)],
      mark: ".bamboo-system-brace",
    },
  ];

  test.each(marks)(
    "$name is the text's colour, in the range too, with or without focus",
    ({ value, mark: selector }) => {
      const { element, input } = mount(value);
      element.style.color = "rgb(0, 0, 0)";
      element.style.setProperty("--bamboo-range-text-color", "rgb(255, 0, 0)");
      element.style.setProperty(
        "--bamboo-blurred-range-text-color",
        "rgb(0, 0, 255)",
      );
      const drawing = element.querySelector(
        `${selector} > .bamboo-mark-drawing`,
      )!;
      const colour = () => getComputedStyle(drawing).stroke;
      expect(colour()).toBe("rgb(0, 0, 0)");
      input.focus();
      input.act((tx) =>
        tx.select({ anchor: { path: [], gap: 0 }, head: { path: [], gap: 1 } }),
      );
      expect(colour()).toBe("rgb(255, 0, 0)");
      input.blur();
      expect(colour()).toBe("rgb(0, 0, 255)");
    },
  );
});
