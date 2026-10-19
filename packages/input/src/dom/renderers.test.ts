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
});

/** The HTML drawn for the root strand, with the caret left out. */
function drawn(value: Strand) {
  const { element } = mount(value);
  element.querySelector("[data-caret]")?.remove();
  return element.querySelector("[data-root]")!.innerHTML;
}

const x = bead(char, { value: "x" });
const y = bead(char, { value: "y" });
const X = '<span class="math-char" data-bead="char">x</span>';
const Y = '<span class="math-char" data-bead="char">y</span>';

describe("subsup", () => {
  test("with both scripts, draws the superscript over the subscript", () => {
    expect(drawn([bead(subsup, {}, { sup: [x], sub: [y] })])).toBe(
      '<span class="math-subsup" data-bead="subsup">' +
        `<span class="math-subsup-sup" data-slot="sup">${X}</span>` +
        `<span class="math-subsup-sub" data-slot="sub">${Y}</span>` +
        "</span>",
    );
  });

  test("with only a superscript, draws only it and says so", () => {
    expect(drawn([bead(subsup, {}, { sup: [x] })])).toBe(
      '<span class="math-subsup math-subsup-sup-only" data-bead="subsup">' +
        `<span class="math-subsup-sup" data-slot="sup">${X}</span>` +
        "</span>",
    );
  });

  test("with only a subscript, draws only it and says so", () => {
    expect(drawn([bead(subsup, {}, { sub: [y] })])).toBe(
      '<span class="math-subsup math-subsup-sub-only" data-bead="subsup">' +
        `<span class="math-subsup-sub" data-slot="sub">${Y}</span>` +
        "</span>",
    );
  });
});

describe("radical", () => {
  test("without an index, draws the sign and the radicand", () => {
    expect(drawn([bead(radical, {}, { radicand: [x] })])).toBe(
      '<span class="math-radical" data-bead="radical">' +
        '<span class="math-radical-sign">√</span>' +
        `<span class="math-radical-radicand" data-slot="radicand">${X}</span>` +
        "</span>",
    );
  });

  test("with an index, draws it before the sign", () => {
    expect(drawn([bead(radical, {}, { index: [y], radicand: [x] })])).toBe(
      '<span class="math-radical" data-bead="radical">' +
        `<span class="math-radical-index" data-slot="index">${Y}</span>` +
        '<span class="math-radical-sign">√</span>' +
        `<span class="math-radical-radicand" data-slot="radicand">${X}</span>` +
        "</span>",
    );
  });
});

describe("matrix", () => {
  test("draws a 2×3 matrix's entries row by row, in a grid of 3 columns, between brackets", () => {
    const value = [
      bead(
        matrix,
        {},
        {
          cells: [
            [{ entry: [x] }, { entry: [] }, { entry: [] }],
            [{ entry: [] }, { entry: [] }, { entry: [y] }],
          ],
        },
      ),
    ];
    const empty = (row: number, col: number) =>
      `<span class="math-matrix-entry" data-slot="cells[${row},${col}].entry" data-empty=""></span>`;
    expect(drawn(value)).toBe(
      '<span class="math-matrix" data-bead="matrix">' +
        '<span class="math-matrix-bracket math-matrix-bracket-left"></span>' +
        '<span class="math-matrix-cells" style="grid-template-columns: repeat(3, auto)">' +
        `<span class="math-matrix-entry" data-slot="cells[0,0].entry">${X}</span>` +
        empty(0, 1) +
        empty(0, 2) +
        empty(1, 0) +
        empty(1, 1) +
        `<span class="math-matrix-entry" data-slot="cells[1,2].entry">${Y}</span>` +
        "</span>" +
        '<span class="math-matrix-bracket math-matrix-bracket-right"></span>' +
        "</span>",
    );
  });
});

describe("sum, integral and limit", () => {
  test("a sum with both limits draws them above and below its sign", () => {
    expect(drawn([bead(sum, {}, { upper: [x], lower: [y] })])).toBe(
      '<span class="math-sum" data-bead="sum">' +
        `<span class="math-sum-upper" data-slot="upper">${X}</span>` +
        '<span class="math-sum-sign">∑</span>' +
        `<span class="math-sum-lower" data-slot="lower">${Y}</span>` +
        "</span>",
    );
  });

  test("an integral with no limits draws only its sign", () => {
    expect(drawn([bead(integral)])).toBe(
      '<span class="math-integral" data-bead="integral">' +
        '<span class="math-integral-sign">∫</span>' +
        "</span>",
    );
  });

  test("a limit with only a lower limit draws it below lim", () => {
    expect(drawn([bead(limit, {}, { lower: [x] })])).toBe(
      '<span class="math-limit" data-bead="limit">' +
        '<span class="math-limit-sign">lim</span>' +
        `<span class="math-limit-lower" data-slot="lower">${X}</span>` +
        "</span>",
    );
  });
});

describe("piecewise", () => {
  test("draws a brace, then each case's value, separator and condition", () => {
    const value = [
      bead(
        piecewise,
        { separator: "if" },
        {
          cases: [
            { value: [x], condition: [y] },
            { value: [], condition: [] },
          ],
        },
      ),
    ];
    expect(drawn(value)).toBe(
      '<span class="math-piecewise" data-bead="piecewise">' +
        '<span class="math-piecewise-brace"></span>' +
        '<span class="math-piecewise-cases">' +
        `<span class="math-piecewise-value" data-slot="cases[0].value">${X}</span>` +
        '<span class="math-piecewise-separator">if</span>' +
        `<span class="math-piecewise-condition" data-slot="cases[0].condition">${Y}</span>` +
        '<span class="math-piecewise-value" data-slot="cases[1].value" data-empty=""></span>' +
        '<span class="math-piecewise-separator">if</span>' +
        '<span class="math-piecewise-condition" data-slot="cases[1].condition" data-empty=""></span>' +
        "</span>" +
        "</span>",
    );
  });

  test("a space separator draws an empty separator", () => {
    const html = drawn([bead(piecewise, { separator: "space" })]);
    expect(html).toContain('<span class="math-piecewise-separator"></span>');
  });
});

describe("renderers.css", () => {
  // Range display marks every bead in the range with `data-in-range`; here
  // the attribute is set by hand, so only the CSS's response to it is checked.
  const marks = [
    {
      name: "a fraction's bar",
      value: [bead(fraction)],
      mark: ".math-fraction-numerator",
      property: "border-bottom-color",
    },
    {
      name: "a radical's sign",
      value: [bead(radical)],
      mark: ".math-radical-sign",
      property: "color",
    },
    {
      name: "a radical's bar",
      value: [bead(radical)],
      mark: ".math-radical-radicand",
      property: "border-top-color",
    },
    {
      name: "a matrix's brackets",
      value: [bead(matrix)],
      mark: ".math-matrix-bracket",
      property: "border-left-color",
    },
    {
      name: "a piecewise function's brace",
      value: [bead(piecewise, { separator: "," })],
      mark: ".math-piecewise-brace",
      property: "border-left-color",
    },
    {
      name: "a system's brace",
      value: [bead(system)],
      mark: ".math-system-brace",
      property: "border-left-color",
    },
  ];

  test.each(marks)(
    "$name changes colour when its bead is in the range, dimmed without focus",
    ({ value, mark, property }) => {
      const { element, input } = mount(value);
      element.style.color = "rgb(0, 0, 0)";
      const markElement = element.querySelector(mark)!;
      const colour = () =>
        getComputedStyle(markElement).getPropertyValue(property);
      expect(colour()).toBe("rgb(0, 0, 0)");
      element.querySelector("[data-bead]")!.setAttribute("data-in-range", "");
      input.focus();
      const focused = colour();
      expect(focused).not.toBe("rgb(0, 0, 0)");
      input.blur();
      const dimmed = colour();
      expect(dimmed).not.toBe(focused);
      expect(dimmed).not.toBe("rgb(0, 0, 0)");
    },
  );
});

describe("system", () => {
  test("draws a brace before its equations, one per line", () => {
    const value = [
      bead(system, {}, { equations: [{ equation: [x] }, { equation: [y] }] }),
    ];
    expect(drawn(value)).toBe(
      '<span class="math-system" data-bead="system">' +
        '<span class="math-system-brace"></span>' +
        '<span class="math-system-equations">' +
        `<span class="math-system-equation" data-slot="equations[0].equation">${X}</span>` +
        `<span class="math-system-equation" data-slot="equations[1].equation">${Y}</span>` +
        "</span>" +
        "</span>",
    );
  });
});
