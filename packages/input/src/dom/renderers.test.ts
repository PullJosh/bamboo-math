import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { defaultReaders, defaultRunReaders } from "../index.js";
import {
  bead,
  char,
  charBead,
  fractionBead,
  integralBead,
  limitBead,
  matrixBead,
  piecewiseBead,
  radicalBead,
  subsupBead,
  sumBead,
  systemBead,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultShorthands,
  defineInputConfig,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
  type Strand,
} from "../index.js";
import {
  charRenderer,
  createInput,
  defaultRenderers,
  fractionRenderer,
  integralRenderer,
  limitRenderer,
  matrixRenderer,
  piecewiseRenderer,
  radicalRenderer,
  subsupRenderer,
  sumRenderer,
  systemRenderer,
} from "./index.js";

// The package's CSS files, as an input author would link them.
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

// The built-in bead renderers, checked through `createInput` by the DOM they
// draw with the default config.

const config = defineInputConfig({
  beadTypes: defaultBeadTypes,
  keyHandlers: defaultKeyHandlers,
  shorthands: defaultShorthands,
});

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Mounts an input with the default config and bead renderers. */
function mount(value: Strand = []) {
  const element = document.createElement("span");
  document.body.append(element);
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

describe("default bead renderers", () => {
  test("an input with the default config and defaultRenderers mounts", () => {
    expect(() => mount()).not.toThrow();
  });

  test("each built-in bead renderer is exported on its own", () => {
    expect(defaultRenderers).toEqual({
      char: charRenderer,
      fraction: fractionRenderer,
      subsup: subsupRenderer,
      radical: radicalRenderer,
      matrix: matrixRenderer,
      sum: sumRenderer,
      integral: integralRenderer,
      limit: limitRenderer,
      piecewise: piecewiseRenderer,
      system: systemRenderer,
    });
  });

  test.each([
    ["char", charBead],
    ["fraction", fractionBead],
    ["subsup", subsupBead],
    ["radical", radicalBead],
    ["matrix", matrixBead],
    ["sum", sumBead],
    ["integral", integralBead],
    ["limit", limitBead],
    ["piecewise", piecewiseBead],
    ["system", systemBead],
  ] as const)("%s draws as its bead definition does", (name, definition) => {
    expect(defaultRenderers[name].render).toBe(definition.render);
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
function inLine(value: Strand) {
  const line = document.createElement("div");
  line.style.font = "32px / 1.5 serif";
  // The input takes the line's font, as a text field's own doesn't.
  const element = document.createElement("span");
  element.style.font = "inherit";
  const probe = document.createElement("span");
  probe.style.cssText = "display: inline-block; width: 0; height: 1ex";
  line.append("a ", element, " b", probe);
  document.body.append(line);
  const input = createInput(element, {
    config,
    renderers: defaultRenderers,
    readers: defaultReaders,
    runReaders: defaultRunReaders,
    value,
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
    const bar = box(element, ":scope [data-root] > * > .math-mark-bar");
    expect(Math.abs((bar.top + bar.bottom) / 2 - axis)).toBeLessThan(0.5);
  });

  test("its bar spans the wider slot", () => {
    const { element } = inLine([frac(x, chars("1234"))]);
    const bar = box(element, ".math-mark-bar");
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
      const sign = box(element, ".math-mark-radical");
      const drawnRadicand = slot.getBoundingClientRect();
      expect(Math.abs(sign.top - drawnRadicand.top)).toBeLessThan(0.5);
      expect(Math.abs(sign.bottom - drawnRadicand.bottom)).toBeLessThan(0.5);
    },
  );
});

describe("sum, integral and limit", () => {
  test.each([
    ["sum", sum, ".math-sum-sign", 0.35],
    ["integral", integral, ".math-integral-glyph", 0.32],
    ["limit", limit, ".math-limit-sign", 0],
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
      const sign = box(element, ".math-integral-sign");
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
    const grid = box(element, ".math-cells");
    expect(Math.abs((grid.top + grid.bottom) / 2 - axis)).toBeLessThan(0.5);
  });

  test("a matrix's cells in a row share a baseline", () => {
    const { element } = inLine([twoByTwo]);
    // The x and the ½ sit on one line: the line the ½'s cell holds.
    const first = element.querySelector('[data-slot="cells[0,0].entry"]')!;
    const second = element.querySelector('[data-slot="cells[0,1].entry"]')!;
    expect(Math.abs(lineOf(first) - lineOf(second))).toBeLessThan(0.5);
  });

  test.each([
    ["a matrix's brackets", twoByTwo, ".math-mark-bracket"],
    ["a piecewise function's brace", cases, ".math-mark-brace"],
  ])("%s are as tall as its cells", (_, value, selector) => {
    const { element } = inLine([value]);
    const grid = box(element, ".math-cells");
    const drawnMark = box(element, selector);
    expect(Math.abs(drawnMark.top - grid.top)).toBeLessThan(0.5);
    expect(Math.abs(drawnMark.bottom - grid.bottom)).toBeLessThan(0.5);
  });
});

describe("renderers.css", () => {
  // Marks are always drawn in the text's color, which the range sets with
  // `--math-input-range-text-color` (ADR 0026).
  const marks = [
    {
      name: "a fraction's bar",
      value: [bead(fraction)],
      mark: ".math-mark-bar",
    },
    {
      name: "a radical's sign",
      value: [bead(radical)],
      mark: ".math-mark-radical",
    },
    {
      name: "a matrix's brackets",
      value: [bead(matrix)],
      mark: ".math-mark-bracket",
    },
    {
      name: "a piecewise function's brace",
      value: [bead(piecewise, { separator: "," })],
      mark: ".math-piecewise-brace",
    },
    {
      name: "a system's brace",
      value: [bead(system)],
      mark: ".math-system-brace",
    },
  ];

  test.each(marks)(
    "$name is the text's colour, in the range too, with or without focus",
    ({ value, mark }) => {
      const { element, input } = mount(value);
      element.style.color = "rgb(0, 0, 0)";
      element.style.setProperty(
        "--math-input-range-text-color",
        "rgb(255, 0, 0)",
      );
      element.style.setProperty(
        "--math-input-blurred-range-text-color",
        "rgb(0, 0, 255)",
      );
      const markElement = element.querySelector(mark)!;
      const colour = () => getComputedStyle(markElement).stroke;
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
