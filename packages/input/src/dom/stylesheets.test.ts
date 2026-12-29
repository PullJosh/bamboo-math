import { afterEach, describe, expect, test } from "vitest";
import {
  fractions,
  integrals,
  limits,
  matrices,
  piecewiseFunctions,
  radicals,
  scripts,
  products,
  sums,
  systems,
  typing,
  type MathPlugin,
} from "../index.js";
import { bead, type Bead } from "@bamboo-math/strands";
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
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";

// Each built-in plugin that draws its beads with classes has its own
// stylesheet in `dom/`, named for the plugin, for the input author to import
// as `@bamboo-math/input/dom/fractions.css` (ADR 0029); renderers.css has
// them all, and defaults.css has it and base.css.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Whether a rule in `sheet` styles `element` or something inside it. */
function styles(sheet: CSSStyleSheet, element: Element) {
  return [...sheet.cssRules].some(
    (rule) =>
      rule instanceof CSSStyleRule &&
      (element.matches(rule.selectorText) ||
        element.querySelector(rule.selectorText) !== null),
  );
}

/** The selectors of `sheet`'s style rules, its media queries' included. */
function selectors(sheet: CSSStyleSheet | CSSGroupingRule): Set<string> {
  return new Set(
    [...sheet.cssRules].flatMap((rule) =>
      rule instanceof CSSStyleRule
        ? [rule.selectorText]
        : rule instanceof CSSGroupingRule
          ? [...selectors(rule)]
          : [],
    ),
  );
}

/**
 * Links the package's stylesheet `file`, a path from `dom/`, and waits for it
 * to load. The path is passed to `new URL` as it is: Vite rewrites a template
 * literal there into an asset import that only finds files in `dom/`.
 */
async function link(file: string) {
  const element = document.createElement("link");
  element.rel = "stylesheet";
  element.href = new URL(file, import.meta.url).href;
  document.head.append(element);
  cleanups.push(() => element.remove());
  await new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = reject;
  });
  return element.sheet!;
}

/** Mounts an input made of `plugins`, holding `value`. */
function mount(plugins: readonly MathPlugin[], value: readonly Bead[]) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, { plugins, value: [...value] });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return element;
}

const perPlugin = [
  ["./fractions.css", [fractions()], bead(fractionBead)],
  ["./scripts.css", [scripts()], bead(subsupBead)],
  ["./radicals.css", [typing(), radicals()], bead(radicalBead)],
  ["./matrices.css", [matrices()], bead(matrixBead)],
  ["./systems.css", [systems()], bead(systemBead)],
  [
    "./piecewise-functions.css",
    [piecewiseFunctions()],
    bead(piecewiseBead, { separator: "," }),
  ],
  ["./sums.css", [sums()], bead(sumBead)],
  ["./products.css", [products()], bead(productBead)],
  ["./integrals.css", [integrals()], bead(integralBead)],
  ["./limits.css", [limits()], bead(limitBead)],
] as const;

describe("the built-in plugins' stylesheets", () => {
  test.each(perPlugin)(
    "%s styles its plugin's bead",
    async (file, plugins, value) => {
      const sheet = await link(file);
      expect(styles(sheet, mount(plugins, [value]))).toBe(true);
    },
  );

  test.each(["renderers.css", "defaults.css"])(
    "%s has every rule of every built-in plugin's",
    async (file) => {
      const all = selectors(await link(file));
      const missing: string[] = [];
      for (const [perPluginFile] of perPlugin) {
        for (const selector of selectors(await link(perPluginFile))) {
          if (!all.has(selector)) missing.push(`${perPluginFile}: ${selector}`);
        }
      }
      expect(missing).toEqual([]);
    },
  );
});

describe("the base stylesheet", () => {
  test("draws a letter italic, and upright where a styler tags it upright", async () => {
    await link("./base.css");
    const element = mount([typing()], [...chars("xy")]);
    const [x, y] = element.querySelectorAll('[data-bead="char"]');
    y!.setAttribute("data-bamboo-upright", "");
    expect(getComputedStyle(x!).fontStyle).toBe("italic");
    expect(getComputedStyle(y!).fontStyle).toBe("normal");
  });
});
