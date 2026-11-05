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
  return input;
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
    const input = mount([]);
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

// In this order: the input warns about each plugin once a page, so the
// built-ins are warned about only in the last test.
describe("the built-in plugins' stylesheets", () => {
  test("defaults.css has every built-in plugin's", async () => {
    await link("defaults.css");
    mount([defaults()]);
    expect(warnings()).toEqual([]);
  });

  test("renderers.css has every built-in plugin's, as it always has", async () => {
    await link("renderers.css");
    mount([defaults()]);
    expect(warnings()).toEqual([]);
  });

  test.each([
    ["fractions.css", [fractions()]],
    ["scripts.css", [scripts()]],
    ["radicals.css", [typing(), radicals()]],
    ["matrices.css", [matrices()]],
    ["systems.css", [systems()]],
    ["piecewise-functions.css", [piecewiseFunctions()]],
    ["sums.css", [sums()]],
    ["integrals.css", [integrals()]],
    ["limits.css", [limits()]],
  ])("%s is its plugin's", async (file, plugins) => {
    await link(file);
    mount(plugins);
    expect(warnings()).toEqual([]);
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
