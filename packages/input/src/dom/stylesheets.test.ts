import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  type MockInstance,
} from "vitest";
import {
  defaults,
  definePlugin,
  fractions,
  integrals,
  limits,
  matrices,
  piecewiseFunctions,
  radicals,
  rename,
  scripts,
  sums,
  systems,
  typing,
  type MathPlugin,
} from "../index.js";
import { createInput } from "./index.js";

// Each plugin package ships its own stylesheet, and in development a mounted
// input warns when one isn't loaded (ADR 0029). These plugins' properties
// are unique to each test, since the input warns about each only once a
// page.

const cleanups: (() => void)[] = [];
let warn: MockInstance<typeof console.warn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.restoreAllMocks();
});

/** A plugin whose stylesheet sets `property`. */
function styled(name: string, property: string) {
  return definePlugin(name, () => ({ stylesheet: property }))();
}

/** Adds a stylesheet setting `property` on inputs. */
function load(property: string) {
  const style = document.createElement("style");
  style.textContent = `[data-math-input] { ${property}: loaded; }`;
  document.head.append(style);
  cleanups.push(() => style.remove());
}

function mount(plugins: readonly MathPlugin[]) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, { plugins });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { input, element };
}

const warnings = () => warn.mock.calls.map(([message]) => String(message));

describe("in development, a missing plugin stylesheet", () => {
  test("is warned about when the input mounts, naming the plugin and its property", () => {
    mount([styled("acme/star", "--acme-plugin-star")]);
    expect(warnings()).toEqual([
      expect.stringMatching(
        /The plugin "acme\/star" has a stylesheet that isn't loaded.*--acme-plugin-star/s,
      ),
    ]);
  });

  test("is warned about once, however many inputs use the plugin", () => {
    mount([styled("acme/moon", "--acme-plugin-moon")]);
    mount([styled("acme/moon", "--acme-plugin-moon")]);
    expect(warnings()).toHaveLength(1);
  });

  test("is named as the plugin is in the list", () => {
    mount([rename(styled("acme/sun", "--acme-plugin-sun"), "sun")]);
    expect(warnings()).toEqual([expect.stringContaining('The plugin "sun"')]);
  });

  test("is warned about when the input's plugins change", () => {
    const { input } = mount([]);
    input.plugins = [styled("acme/comet", "--acme-plugin-comet")];
    expect(warnings()).toEqual([expect.stringContaining('"acme/comet"')]);
  });

  test("isn't warned about once the stylesheet is loaded", () => {
    load("--acme-plugin-planet");
    mount([styled("acme/planet", "--acme-plugin-planet")]);
    expect(warnings()).toEqual([]);
  });

  test("isn't warned about for a plugin with no stylesheet", () => {
    mount([definePlugin("plain", () => ({}))()]);
    expect(warnings()).toEqual([]);
  });
});

/** Links the package's stylesheet `file`, and waits for it to load. */
async function link(file: string) {
  const sheet = document.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = new URL(`./${file}`, import.meta.url).href;
  document.head.append(sheet);
  cleanups.push(() => sheet.remove());
  await new Promise((resolve, reject) => {
    sheet.onload = resolve;
    sheet.onerror = reject;
  });
}

// Whether a stylesheet is loaded is checked by the custom properties it
// sets, not by the warnings, which come once a page: a test that warned
// about a plugin would leave later tests nothing to see.
const builtInProperties = [
  "--math-plugin-fractions",
  "--math-plugin-scripts",
  "--math-plugin-radicals",
  "--math-plugin-sums",
  "--math-plugin-integrals",
  "--math-plugin-limits",
  "--math-plugin-matrices",
  "--math-plugin-systems",
  "--math-plugin-piecewise-functions",
];

describe("the built-in plugins' stylesheets", () => {
  test.each([
    ["defaults.css", [defaults()], builtInProperties],
    // As it always has.
    ["renderers.css", [defaults()], builtInProperties],
    ["fractions.css", [fractions()], ["--math-plugin-fractions"]],
    ["scripts.css", [scripts()], ["--math-plugin-scripts"]],
    ["radicals.css", [typing(), radicals()], ["--math-plugin-radicals"]],
    ["matrices.css", [matrices()], ["--math-plugin-matrices"]],
    ["systems.css", [systems()], ["--math-plugin-systems"]],
    [
      "piecewise-functions.css",
      [piecewiseFunctions()],
      ["--math-plugin-piecewise-functions"],
    ],
    ["sums.css", [sums()], ["--math-plugin-sums"]],
    ["integrals.css", [integrals()], ["--math-plugin-integrals"]],
    ["limits.css", [limits()], ["--math-plugin-limits"]],
  ])("%s is its plugins'", async (file, plugins, properties) => {
    await link(file);
    const { input, element } = mount(plugins);
    expect(input.config.stylesheets.map(({ property }) => property)).toEqual(
      properties,
    );
    const style = getComputedStyle(element);
    expect(
      properties.filter((property) => !style.getPropertyValue(property)),
    ).toEqual([]);
  });

  test("without them, the input warns about each built-in plugin that draws its beads with classes", () => {
    mount([defaults()]);
    expect(warnings().map((message) => message.match(/"(.*?)"/)?.[1])).toEqual([
      "fractions",
      "scripts",
      "radicals",
      "sums",
      "integrals",
      "limits",
      "matrices",
      "systems",
      "piecewiseFunctions",
    ]);
  });
});
