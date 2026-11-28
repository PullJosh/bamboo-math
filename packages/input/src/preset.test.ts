import { testSerializers } from "@math-libraries/strands/fixtures";
import { describe, expect, expectTypeOf, test } from "vitest";
import { symbol } from "@math-libraries/structs";
import {
  defineBead,
  defineKeyHandler,
  definePlugin,
  definePreset,
  defineShorthand,
  h,
  renderSlot,
  resolvePlugins,
} from "./index.js";
import { type PluginBeads } from "./plugin.js";
import { bead, row, slot } from "@math-libraries/strands";
import { rename, replace } from "./compose.js";

// Presets, replace and rename (ADR 0029), through the core entry point. Each
// test plugin brings one key handler whose key is its label, so the help
// order (plugin order) shows which plugins an input has, in order.

function labelled<const Name extends string>(name: Name, label: string = name) {
  return definePlugin(name, () => ({
    keyHandlers: [defineKeyHandler({ keys: label, handle: () => {} })],
  }));
}

function labelsOf(config: ReturnType<typeof resolvePlugins>): string[] {
  return (config.helpOrder?.keyHandlers ?? [])
    .flatMap((handler) => handler.keys ?? [])
    .map(String);
}

const a = labelled("a");
const b = labelled("b");
const c = labelled("c");
const d = labelled("d");

describe("definePreset", () => {
  test("flattens nested presets in order", () => {
    const inner = definePreset("inner", [b, c]);
    const outer = definePreset("outer", [a, inner, d]);
    expect(labelsOf(resolvePlugins([outer(), labelled("e")()]))).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });

  test("false turns a plugin off, removing everything it brings", () => {
    const star = defineBead({
      serialize: testSerializers,
      name: "acme/star",
      render: () => h("span", {}, "★"),
      read: { name: "star" },
    });
    const stars = definePlugin("acme/star", () => ({
      beads: [star],
      keyHandlers: [defineKeyHandler({ keys: "*", handle: () => {} })],
      shorthands: [defineShorthand({ match: "star", replace: [bead(star)] })],
      parselets: [{ kind: "leaf", parse: () => symbol("★") }],
      runReaders: [{ read: () => ({ length: 1, speech: ["star"] }) }],
    }));
    const preset = definePreset("preset", [a, stars]);
    expect(resolvePlugins([preset({ "acme/star": false })])).toMatchObject({
      beadTypes: [],
      keyHandlers: [{ keys: ["a"] }],
      shorthands: [],
      runReaders: [],
    });
  });

  test.each([
    ["left out keeps it, with no options", {}, ["a", "k"], [undefined]],
    [
      "true keeps it, with no options",
      { keyed: true },
      ["a", "k"],
      [undefined],
    ],
    ["false turns it off", { keyed: false }, ["a"], []],
    [
      "an options object reaches its factory",
      { keyed: { key: "z" } },
      ["a", "z"],
      [{ key: "z" }],
    ],
  ] as const)(
    "a plugin's option %s",
    (_case, presetOptions, labels, received) => {
      const calls: unknown[] = [];
      const keyed = definePlugin("keyed", (options?: { key?: string }) => {
        calls.push(options);
        return {
          keyHandlers: [
            defineKeyHandler({ keys: options?.key ?? "k", handle: () => {} }),
          ],
        };
      });
      const preset = definePreset("preset", [a, keyed]);
      expect(labelsOf(resolvePlugins([preset(presetOptions)]))).toEqual(labels);
      expect(calls).toEqual(received);
    },
  );

  test.each([
    ["left out leaves it out", {}, ["a"], []],
    ["true turns it on", { keyed: true }, ["a", "k"], [undefined]],
    ["false leaves it out", { keyed: false }, ["a"], []],
    [
      "an options object turns it on",
      { keyed: { key: "z" } },
      ["a", "z"],
      [{ key: "z" }],
    ],
  ] as const)(
    "a plugin the preset turns off by default: its option %s",
    (_case, presetOptions, labels, received) => {
      const calls: unknown[] = [];
      const keyed = definePlugin("keyed", (options?: { key?: string }) => {
        calls.push(options);
        return {
          keyHandlers: [
            defineKeyHandler({ keys: options?.key ?? "k", handle: () => {} }),
          ],
        };
      });
      const preset = definePreset("preset", [a, keyed], { keyed: false });
      expect(labelsOf(resolvePlugins([preset(presetOptions)]))).toEqual(labels);
      expect(calls).toEqual(received);
    },
  );

  test("a plugin the preset turns off by default can still be listed on its own", () => {
    const preset = definePreset("preset", [a, b], { b: false });
    expect(labelsOf(resolvePlugins([preset(), b()]))).toEqual(["a", "b"]);
  });

  test.each([
    ["two presets", [definePreset("p", [a])(), definePreset("q", [a])()]],
    ["a preset and a plugin", [definePreset("p", [b, a])(), a()]],
    ["a preset and its own plugin", [definePreset("a", [a])()]],
    [
      "two nested presets",
      [definePreset("p", [definePreset("q", [b, c])])(), c()],
    ],
  ])("plugin names are unique across %s", (_case, plugins) => {
    expect(() => resolvePlugins(plugins)).toThrow(
      /Two plugins are named "\w"\..*replace.*rename/,
    );
  });

  test("its options are typed from its plugins' factories", () => {
    const keyed = definePlugin(
      "keyed",
      (_options: { key?: string } = {}) => ({}),
    );
    const preset = definePreset("preset", [a, keyed]);
    expectTypeOf(preset)
      .parameter(0)
      .toEqualTypeOf<
        { a?: boolean; keyed?: boolean | { key?: string } } | undefined
      >();
    preset({ a: false, keyed: { key: "z" } });
    preset({ a: true, keyed: true });
    // @ts-expect-error: a misspelled plugin name
    preset({ keyd: false });
    // @ts-expect-error: the key is a string
    preset({ keyed: { key: 1 } });
    // @ts-expect-error: a plugin is on, off or configured
    preset({ a: "on" });
  });

  test("its type carries every bead definition, nested ones included", () => {
    const star = defineBead({
      serialize: testSerializers,
      name: "acme/star",
      render: () => h("span", {}),
      read: { name: "star" },
    });
    const moon = defineBead({
      serialize: testSerializers,
      name: "acme/moon",
      layout: row(slot("inside")),
      render: () => h("span", renderSlot("inside")),
      read: { name: "moon", slots: { inside: { name: "inside" } } },
    });
    const stars = definePlugin("stars", () => ({ beads: [star] }));
    const moons = definePlugin("moons", () => ({ beads: [moon] }));
    const sky = definePreset("sky", [a, definePreset("night", [moons]), stars]);
    expectTypeOf<PluginBeads<ReturnType<typeof sky>>>().toEqualTypeOf<
      typeof star | typeof moon
    >();
    expect(resolvePlugins([sky()]).beadTypes).toEqual([moon, star]);
  });

  test("requires is satisfied by a plugin inside a preset", () => {
    const needsB = definePlugin("needsB", () => ({ requires: ["b"] }));
    const preset = definePreset("preset", [a, b]);
    expect(labelsOf(resolvePlugins([needsB(), preset()]))).toEqual(["a", "b"]);
    expect(() => resolvePlugins([needsB(), preset({ b: false })])).toThrow(
      /The plugin "needsB" requires the plugin "b"\./,
    );
  });
});

describe("replace", () => {
  const preset = definePreset("preset", [a, definePreset("inner", [b, c])]);

  test.each([
    ["by its own name", [a(), b(), c(), replace(labelled("b", "B")())]],
    ["by another name", [a(), b(), c(), replace(labelled("x", "B")(), "b")]],
    ["nested in a preset", [preset(), replace(labelled("b", "B")())]],
    [
      "a preset with a plugin",
      [preset(), replace(labelled("y", "B")(), "inner")],
      ["a", "B"],
    ],
    [
      "a plugin with a preset",
      [a(), b(), c(), replace(definePreset("p", [d, labelled("e")])(), "b")],
      ["a", "d", "e", "c"],
    ],
  ])("takes over the target's place %s", (_case, plugins, labels?) => {
    expect(labelsOf(resolvePlugins(plugins))).toEqual(
      labels ?? ["a", "B", "c"],
    );
  });

  test("takes over the target's name", () => {
    const needsB = definePlugin("needsB", () => ({ requires: ["b"] }));
    expect(() =>
      resolvePlugins([b(), needsB(), replace(labelled("x")(), "b")]),
    ).not.toThrow();
    expectTypeOf(replace(labelled("x")(), "b").name).toEqualTypeOf<"b">();
  });

  test.each([
    [
      "a misspelled name",
      [preset(), replace(d(), "inenr")],
      / Did you mean "inner"\?/,
    ],
    ["a later plugin", [replace(labelled("a", "A")()), a()], /^[^?]*$/],
    ["no near name", [a(), replace(d(), "zebra")], /^[^?]*$/],
  ])(
    "throws when no earlier plugin has the target's name: %s",
    (_case, plugins, suggestion) => {
      expect(() => resolvePlugins(plugins)).toThrow(
        /replace\(…\) found no earlier plugin named "\w+"/,
      );
      expect(() => resolvePlugins(plugins)).toThrow(suggestion);
    },
  );
});

describe("rename", () => {
  test("changes a plugin's name, so two copies can be used", () => {
    const needsB2 = definePlugin("needsB2", () => ({ requires: ["b2"] }));
    const renamed = rename(labelled("b", "B")(), "b2");
    expectTypeOf(renamed.name).toEqualTypeOf<"b2">();
    expect(labelsOf(resolvePlugins([b(), renamed, needsB2()]))).toEqual([
      "b",
      "B",
    ]);
  });
});
