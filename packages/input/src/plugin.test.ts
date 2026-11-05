import { describe, expect, expectTypeOf, test } from "vitest";
import {
  bead,
  charBead,
  createState,
  defineBead,
  defineKeyHandler,
  definePlugin,
  definePreset,
  defineShorthand,
  fractionBead,
  h,
  handleKeyPress,
  matrixBead,
  parseStructs,
  readAloud,
  rename,
  resolvePlugins,
  type MathPlugin,
  type RunReader,
} from "./index.js";
import { symbol } from "@math-libraries/structs";
import { chars } from "./fixtures/index.js";

// Plugins (ADR 0029) and how a plugin list combines into one config (ADR
// 0030), through the core entry point.

const star = defineBead({
  name: "acme/star",
  render: () => h("span", { class: "acme-star" }, "★"),
  read: { name: "star" },
});

describe("definePlugin", () => {
  test("its factory carries the plugin's name, and so does the plugin", () => {
    const stars = definePlugin("acme/star", () => ({ beads: [star] }));
    expect(stars.name).toBe("acme/star");
    expect(stars().name).toBe("acme/star");
  });

  test("its factory passes its options to makeFn", () => {
    const stars = definePlugin(
      "acme/star",
      (options: { key?: string } = {}) => ({
        keyHandlers: [
          defineKeyHandler({ keys: options.key ?? "*", handle: () => {} }),
        ],
      }),
    );
    expect(resolvePlugins([stars({ key: "s" })]).keyHandlers).toMatchObject([
      { keys: ["s"] },
    ]);
    expect(resolvePlugins([stars()]).keyHandlers).toMatchObject([
      { keys: ["*"] },
    ]);
  });
});

describe("plugin types", () => {
  test("a plugin's type carries the bead definitions it brings, and its name", () => {
    const stars = definePlugin("acme/star", () => ({ beads: [star] }));
    expectTypeOf(stars.name).toEqualTypeOf<"acme/star">();
    expectTypeOf(stars().name).toEqualTypeOf<"acme/star">();
    expectTypeOf(stars().beads).toEqualTypeOf<
      readonly [typeof star] | undefined
    >();
  });

  test("the built-in bead definitions go in a plugin", () => {
    const fractions = definePlugin("fractions", () => ({
      beads: [charBead, fractionBead, matrixBead],
    }));
    expectTypeOf(fractions().beads).toEqualTypeOf<
      | readonly [typeof charBead, typeof fractionBead, typeof matrixBead]
      | undefined
    >();
    expect(resolvePlugins([fractions()]).beadTypes).toEqual([
      charBead,
      fractionBead,
      matrixBead,
    ]);
  });

  test("a factory's options are typed from makeFn's", () => {
    const stars = definePlugin(
      "acme/star",
      (options: { key?: string } = {}) => ({
        requires: options.key ? [] : [],
      }),
    );
    stars();
    stars({ key: "s" });
    // @ts-expect-error: the key is a string
    stars({ key: 1 });
    // @ts-expect-error: makeFn's options must be optional
    definePlugin("acme/moon", (options: { key: string }) => ({
      requires: [options.key],
    }));
  });
});

describe("resolvePlugins", () => {
  test("combines every piece of the plugins, and nothing else", () => {
    const starShorthand = defineShorthand({ match: "star", replace: "★" });
    const stars = definePlugin("acme/star", () => ({
      beads: [star],
      shorthands: [starShorthand],
    }));
    expect(resolvePlugins([stars()])).toMatchObject({
      beadTypes: [star],
      keyHandlers: [],
      shorthands: [starShorthand],
      parselets: [],
      runReaders: [],
    });
  });

  test("lists each plugin's stylesheet property, under the name it has in the list", () => {
    const stars = definePlugin("acme/star", () => ({
      beads: [star],
      stylesheet: "--acme-plugin-star",
    }));
    const plain = definePlugin("plain", () => ({}));
    const pack = definePreset("acme/pack", [stars]);
    expect(
      resolvePlugins([plain(), rename(pack(), "pack")]).stylesheets,
    ).toEqual([{ plugin: "acme/star", property: "--acme-plugin-star" }]);
    expect(resolvePlugins([rename(stars(), "stars")]).stylesheets).toEqual([
      { plugin: "stars", property: "--acme-plugin-star" },
    ]);
  });
});

describe("combining rules", () => {
  const typing = definePlugin("typing", () => ({}));
  const stars = definePlugin("acme/star", () => ({
    beads: [star],
    requires: ["typing"],
  }));
  const otherStars = definePlugin("other/star", () => ({ beads: [star] }));
  const plain = definePlugin("plain", () => ({}));

  test.each([
    ["the required plugin before", [typing(), stars()]],
    ["the required plugin after", [stars(), typing()]],
  ])("requires is satisfied with %s", (_case, plugins) => {
    expect(resolvePlugins(plugins).beadTypes).toEqual([star]);
  });

  test.each([
    [
      "two plugins with one name",
      [plain(), typing(), plain()],
      /Two plugins are named "plain"\..*replace.*rename/,
    ],
    [
      "two bead types with one name",
      [typing(), stars(), otherStars()],
      /Two bead types are named "acme\/star", from the plugins "acme\/star" and "other\/star"\./,
    ],
    [
      "a required plugin missing",
      [stars()],
      /The plugin "acme\/star" requires the plugin "typing"\. Add it to the plugin list\./,
    ],
  ])("throws on %s", (_case, plugins, message) => {
    expect(() => resolvePlugins(plugins)).toThrow(message);
  });
});

describe("priority", () => {
  // Plugins whose items all match the same input, each named by a label:
  // "a1" is plugin a's first item. A label ending in "?" is marked
  // `fallback: true`. The expected label is the item that wins.
  type Lists = Record<string, string[]>;
  const cases: [string, Lists, string][] = [
    ["a later plugin wins", { a: ["a1"], b: ["b1"] }, "b1"],
    ["a later plugin wins in either order", { b: ["b1"], a: ["a1"] }, "a1"],
    ["within a plugin, the item listed first wins", { a: ["a1", "a2"] }, "a1"],
    ["a fallback loses to an earlier plugin", { a: ["a1"], b: ["b1?"] }, "a1"],
    ["a fallback loses within its plugin", { a: ["a1?", "a2"] }, "a2"],
    ["of fallbacks, a later plugin's wins", { a: ["a1?"], b: ["b1?"] }, "b1?"],
    ["of fallbacks, the first listed wins", { a: ["a1?", "a2?"] }, "a1?"],
  ];

  function pluginsOf(
    lists: Lists,
    key: "keyHandlers" | "parselets" | "runReaders",
    item: (label: string) => object,
  ): MathPlugin[] {
    return Object.entries(lists).map(([name, labels]) =>
      definePlugin(name, () => ({
        [key]: labels.map((label) => ({
          ...item(label),
          fallback: label.endsWith("?"),
        })),
      }))(),
    );
  }

  test.each(cases)("key handlers: %s", (_case, lists, winner) => {
    const plugins = pluginsOf(lists, "keyHandlers", (label) =>
      defineKeyHandler({ keys: "x", handle: (_p, tx) => tx.announce(label) }),
    );
    const handled = handleKeyPress(
      createState([]),
      { key: "x" },
      resolvePlugins(plugins),
      { platform: "other" },
    );
    expect(handled?.announcement).toBe(winner);
  });

  test.each([
    ["a later plugin's wins", ["toA", "toB"], "test/b"],
    ["a later plugin's wins in either order", ["toB", "toA"], "test/a"],
    ["within a plugin, the one listed first wins", ["toEither"], "test/a"],
  ])("shorthand ties: %s", (_case, names, winner) => {
    // Typing x inserts a star, which a shorthand of each plugin turns into
    // its own bead: a tie.
    const [a, b] = ["test/a", "test/b"].map((name) =>
      defineBead({ name, render: () => h("span", {}), read: { name } }),
    );
    const into = (to: typeof a) =>
      defineShorthand({
        match: { length: 1, test: ([one]) => one!.type === star.name },
        replace: [bead(to!)],
      });
    const shorthandPlugins: Record<string, MathPlugin> = {
      toA: definePlugin("toA", () => ({ shorthands: [into(a)] }))(),
      toB: definePlugin("toB", () => ({ shorthands: [into(b)] }))(),
      toEither: definePlugin("toEither", () => ({
        shorthands: [into(a), into(b)],
      }))(),
    };
    const stars = definePlugin("stars", () => ({
      beads: [star, a!, b!],
      keyHandlers: [
        defineKeyHandler({
          keys: "x",
          handle: (_press, tx) =>
            tx.insert([bead(star)], { applyShorthands: true }),
        }),
      ],
    }));
    const config = resolvePlugins([
      stars(),
      ...names.map((name) => shorthandPlugins[name]!),
    ]);
    const handled = handleKeyPress(createState([]), { key: "x" }, config, {
      platform: "other",
    });
    expect(handled?.state.root).toEqual([
      { type: winner, properties: {}, slots: {} },
    ]);
  });

  test.each(cases)("parselets: %s", (_case, lists, winner) => {
    const plugins = pluginsOf(lists, "parselets", (label) => ({
      kind: "leaf",
      parse: (reader: { consume(): unknown }) => {
        reader.consume();
        return symbol(label);
      },
    }));
    const { parselets = [] } = resolvePlugins(plugins);
    expect(parseStructs(chars("x"), parselets, {}).result).toEqual(
      symbol(winner),
    );
  });

  test.each(cases)("run readers: %s", (_case, lists, winner) => {
    const plugins = pluginsOf(lists, "runReaders", (label): RunReader => ({
      read: () => ({ length: 1, speech: [label] }),
    }));
    expect(
      readAloud(chars("x"), resolvePlugins(plugins), {
        readers: {},
        verbosity: "verbose",
      }),
    ).toBe(winner);
  });
});
