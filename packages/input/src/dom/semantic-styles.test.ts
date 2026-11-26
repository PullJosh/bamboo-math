import { afterEach, describe, expect, test } from "vitest";
import {
  defaults,
  definePlugin,
  type Bead,
  type Overlay,
  type PluginList,
  type PluginView,
  type SemanticStyle,
} from "../index.js";
import { caret, chars } from "../fixtures/index.js";
import { createInput, type CreateInputOptions } from "./index.js";
import "./defaults.css";

// Semantic styles (ADR 0035): attributes a plugin's styler sets on beads'
// elements, from the parsed contents.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function mount(
  value: Bead[],
  options: Partial<CreateInputOptions<PluginList>> = {},
) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, { value, ...options });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input };
}

/** The elements of the root strand's beads. */
const beads = (element: Element) => [
  ...element.querySelectorAll("[data-root] > [data-bead]"),
];

/** Each root bead's `data-math-<name>` attribute, or null where it has none. */
const attribute = (element: Element, name: string) =>
  beads(element).map((bead) => bead.getAttribute(`data-math-${name}`));

/** A plugin whose styler gives what `styles` returns. */
const styling = (name: string, styles: (view: PluginView) => SemanticStyle[]) =>
  definePlugin(name, () => ({ semanticStyles: styles }))();

const tagsSymbols = (name: string, attributes: SemanticStyle["attributes"]) =>
  styling(name, ({ parsed }) =>
    (parsed?.nodes("symbol") ?? []).map((n) => ({ at: n, attributes })),
  );

describe("a styler", () => {
  test("sets bare attributes for true on exactly the beads of each symbol", () => {
    const { element } = mount(chars("x+2y"), {
      plugins: [defaults(), tagsSymbols("tag", { variable: true })],
    });
    expect(attribute(element, "variable")).toEqual(["", null, null, ""]);
  });

  test("sets attributes with a value for strings and numbers, and none for false or undefined", () => {
    const { element } = mount(chars("x+y"), {
      plugins: [
        defaults(),
        tagsSymbols("tag", {
          kind: "variable",
          index: 2,
          off: false,
          missing: undefined,
        }),
      ],
    });
    expect(attribute(element, "kind")).toEqual(["variable", null, "variable"]);
    expect(attribute(element, "index")).toEqual(["2", null, "2"]);
    expect(attribute(element, "off")).toEqual([null, null, null]);
    expect(attribute(element, "missing")).toEqual([null, null, null]);
  });

  test("tags the beads of each node of a name written with several letters", () => {
    const named = styling("named", ({ parsed }) =>
      (parsed?.nodes("symbol") ?? []).map((n) => ({
        at: n,
        attributes: { name: n.node.name },
      })),
    );
    const { element } = mount(chars("ab"), {
      plugins: [defaults(), named],
    });
    // `ab` is a product of two symbols, each one bead.
    expect(attribute(element, "name")).toEqual(["a", "b"]);
  });

  test("a later plugin's value wins over an earlier one's on the same bead", () => {
    const { element } = mount(chars("x+y"), {
      plugins: [
        defaults(),
        tagsSymbols("first", { color: "red", first: true }),
        tagsSymbols("second", { color: "blue" }),
      ],
    });
    expect(attribute(element, "color")).toEqual(["blue", null, "blue"]);
    expect(attribute(element, "first")).toEqual(["", null, ""]);
  });

  test("within one plugin, a later entry wins", () => {
    const plugin = styling("twice", () => [
      { at: { path: [], index: 0 }, attributes: { color: "red" } },
      { at: { path: [], index: 0 }, attributes: { color: "blue" } },
    ]);
    const { element } = mount(chars("x"), { plugins: [defaults(), plugin] });
    expect(attribute(element, "color")).toEqual(["blue"]);
  });

  test("an attribute goes away when an edit means no styler gives it", () => {
    const { element, input } = mount(chars("x+y"), {
      plugins: [defaults(), tagsSymbols("tag", { variable: true })],
    });
    input.act((tx) =>
      tx.replaceRange({ path: [], start: 0, end: 1 }, chars("2")),
    );
    expect(attribute(element, "variable")).toEqual([null, null, ""]);
  });

  test("an attribute goes away when the selection moves so no styler gives it", () => {
    const beforeCaret = styling("before-caret", ({ state }) => {
      const { head } = state.selection;
      return head.gap === 0
        ? []
        : [
            {
              at: { path: head.path, index: head.gap - 1 },
              attributes: { "before-caret": true },
            },
          ];
    });
    const { element, input } = mount(chars("abc"), {
      plugins: [defaults(), beforeCaret],
    });
    input.act((tx) => tx.select(caret(2)));
    expect(attribute(element, "before-caret")).toEqual([null, "", null]);
    input.act((tx) => tx.select(caret(1)));
    expect(attribute(element, "before-caret")).toEqual(["", null, null]);
  });

  test("contents that don't parse still get styles from their fragments", () => {
    const { element } = mount(chars("x+@y"), {
      plugins: [defaults(), tagsSymbols("tag", { variable: true })],
    });
    expect(attribute(element, "variable")).toEqual(["", null, null, ""]);
  });

  test("a strand range tags every bead in it", () => {
    const plugin = styling("range", () => [
      { at: { path: [], start: 1, end: 3 }, attributes: { middle: true } },
    ]);
    const { element } = mount(chars("abcd"), { plugins: [defaults(), plugin] });
    expect(attribute(element, "middle")).toEqual([null, "", "", null]);
  });

  test("an input with no grammar gives its stylers no parse", () => {
    const seen: unknown[] = [];
    const plugin = styling("sees", ({ parsed }) => {
      seen.push(parsed);
      return [];
    });
    mount(chars("x"), { plugins: [defaults(), plugin], grammar: null });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((parsed) => parsed === undefined)).toBe(true);
  });

  test("overlays and semantic styles take the same view", () => {
    const views: PluginView[] = [];
    const both = definePlugin("both", () => ({
      overlays: (view: PluginView): Overlay[] => {
        views.push(view);
        return [];
      },
      semanticStyles: (view: PluginView): SemanticStyle[] => {
        views.push(view);
        return [];
      },
    }))();
    mount(chars("x"), { plugins: [defaults(), both] });
    expect(views.length).toBeGreaterThanOrEqual(2);
  });

  test("an overlay can be anchored to a located node", () => {
    const boxed = definePlugin("boxed", () => ({
      overlays: ({ parsed }: PluginView): Overlay[] =>
        (parsed?.nodes("symbol") ?? []).map((n) => ({
          at: n,
          class: "test-box",
        })),
    }))();
    const { element } = mount(chars("x+y"), { plugins: [defaults(), boxed] });
    expect(element.querySelectorAll(".test-box")).toHaveLength(2);
  });
});
