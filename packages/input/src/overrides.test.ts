import { testSerializers } from "@math-libraries/strands/fixtures";
import { describe, expect, expectTypeOf, test } from "vitest";
import {
  defineBead,
  definePlugin,
  definePreset,
  h,
  renderSlot,
  resolvePlugins,
  type MathPlugin,
  type Overrides,
} from "./index.js";
import { type UntypedOverrides } from "./plugin.js";
import { type AnyBeadDefinition } from "./plugin.js";
import { row, slot } from "@math-libraries/strands";

// Overrides of a bead type's render, read and serializers (ADR 0029), through the core
// entry point.

const star = defineBead({
  serialize: testSerializers,
  name: "acme/star",
  render: () => h("span", { class: "acme-star" }, "★"),
  read: { name: "star" },
});
const stars = definePlugin("acme/star", () => ({ beads: [star] }));

/** The effective bead definition named `name` in a resolved config. */
function beadNamed(
  config: ReturnType<typeof resolvePlugins>,
  name: string,
): AnyBeadDefinition | undefined {
  return config.beadTypes.find((type) => type.name === name) as
    AnyBeadDefinition | undefined;
}

describe("overrides", () => {
  test("an override replaces a bead type's read and leaves the rest alone", () => {
    const config = resolvePlugins([stars()], {
      "acme/star": { read: { name: "étoile" } },
    });
    expect(beadNamed(config, "acme/star")).toMatchObject({
      name: "acme/star",
      read: { name: "étoile" },
      render: star.render,
    });
  });

  test("an override can replace render, and spreading the original changes part of read", () => {
    const render = () => h("span", { class: "acme-star" }, "*");
    const config = resolvePlugins([stars()], {
      "acme/star": {
        render,
        read: { ...star.read, speech: () => ["twinkle"] },
      },
    });
    expect(beadNamed(config, "acme/star")).toMatchObject({
      render,
      read: { name: "star" },
    });
  });

  test("an override can replace how a bead type is serialized", () => {
    const serialize = {
      plainText: () => ({ text: "star", closed: true }),
      latex: () => "\\star",
    };
    const config = resolvePlugins([stars()], {
      "acme/star": { serialize },
    });
    expect(beadNamed(config, "acme/star")).toMatchObject({
      serialize,
      read: star.read,
      render: star.render,
    });
  });

  test("a plugin can override another plugin's bead type", () => {
    const french = definePlugin("french", () => ({
      overrides: {
        "acme/star": { read: { name: "étoile" } },
      } satisfies Overrides<typeof stars>,
    }));
    const config = resolvePlugins([stars(), french()]);
    expect(beadNamed(config, "acme/star")?.read).toEqual({ name: "étoile" });
  });

  test.each([
    {
      order: "plugins' in plugin order",
      plugins: [stars(), reading("first")(), reading("second")()],
      overrides: undefined,
      read: "second",
    },
    {
      order: "plugins' in plugin order, even before the bead type's",
      plugins: [reading("first")(), stars(), reading("second")()],
      overrides: undefined,
      read: "second",
    },
    {
      order: "the input author's after every plugin's",
      plugins: [stars(), reading("plugin")()],
      overrides: { "acme/star": { read: { name: "author" } } },
      read: "author",
    },
  ])("overrides apply in order: $order", ({ plugins, overrides, read }) => {
    const config = resolvePlugins(plugins, overrides);
    expect(beadNamed(config, "acme/star")?.read).toEqual({ name: read });
  });

  test("overriding render leaves an earlier override's read in place", () => {
    const render = () => h("span", {}, "*");
    const config = resolvePlugins([stars(), reading("plugin")()], {
      "acme/star": { render },
    });
    expect(beadNamed(config, "acme/star")).toMatchObject({
      render,
      read: { name: "plugin" },
    });
  });

  test.each([
    {
      from: "the input author",
      plugins: [stars()],
      overrides: { "acme/starr": { read: { name: "x" } } },
    },
    {
      from: "a plugin",
      plugins: [
        stars(),
        definePlugin("typo", () => ({
          overrides: { "acme/starr": { read: { name: "x" } } },
        }))(),
      ],
      overrides: undefined,
    },
  ])(
    "an override from $from of a bead type no plugin defines throws, with a did you mean",
    ({ plugins, overrides }) => {
      // A list built at runtime, so TypeScript doesn't catch the typo.
      const list: MathPlugin[] = plugins;
      expect(() => resolvePlugins(list, overrides)).toThrow(
        'An override names the bead type "acme/starr", which no plugin ' +
          'defines. Did you mean "acme/star"?',
      );
    },
  );

  test("an override of a bead type nothing like any defined one throws with no suggestion", () => {
    expect(() =>
      // @ts-expect-error: no plugin defines a bead type "fraction"
      resolvePlugins([stars()], { fraction: { read: { name: "x" } } }),
    ).toThrow(
      /^An override names the bead type "fraction", which no plugin defines\.$/,
    );
  });
});

describe("override types", () => {
  const pair = defineBead({
    serialize: testSerializers,
    name: "acme/pair",
    layout: row(slot("left"), slot("right")),
    render: () => h("span", renderSlot("left"), renderSlot("right")),
    read: {
      name: "pair",
      slots: { left: { name: "left" }, right: { name: "right" } },
    },
  });
  const pairs = definePlugin("acme/pair", () => ({ beads: [pair] }));
  const sky = definePreset("sky", [stars, pairs]);

  test("override keys are inferred through presets", () => {
    resolvePlugins([sky()], {
      "acme/star": { read: { name: "étoile" } },
      "acme/pair": { read: { ...pair.read, name: "paire" } },
    });
    expect(() =>
      resolvePlugins([sky()], {
        // @ts-expect-error: no plugin defines a bead type "acme/starr"
        "acme/starr": { read: { name: "x" } },
      }),
    ).toThrow(/Did you mean "acme\/star"/);
    expectTypeOf<keyof Overrides<typeof sky>>().toEqualTypeOf<
      "acme/star" | "acme/pair"
    >();
  });

  test("slot names in an overriding read and render are checked", () => {
    expect(() =>
      resolvePlugins([pairs()], {
        "acme/pair": {
          read: {
            name: "paire",
            // @ts-expect-error: there's no slot "rigth"
            slots: { left: { name: "gauche" }, rigth: { name: "droite" } },
          },
        },
      }),
    ).toThrow('The reading of "acme/pair" has no name for slot "right".');
    expect(() =>
      resolvePlugins([pairs()], {
        "acme/pair": {
          read: {
            name: "paire",
            // @ts-expect-error: the slot "right" has no name
            slots: { left: { name: "x" } },
          },
        },
      }),
    ).toThrow('The reading of "acme/pair" has no name for slot "right".');
    ({
      "acme/pair": {
        // @ts-expect-error: there's no slot "rigth"
        render: () => h("span", renderSlot("left"), renderSlot("rigth")),
      },
    }) satisfies Overrides<typeof pairs>;
  });

  test("a plugin's overrides, typed from a preset, are its overrides", () => {
    const french = definePlugin("french", () => ({
      overrides: {
        "acme/star": { read: { name: "étoile" } },
        "acme/pair": {
          read: {
            name: "paire",
            slots: { left: { name: "gauche" }, right: { name: "droite" } },
          },
          render: pair.render,
        },
      } satisfies Overrides<typeof sky>,
    }));
    expect(resolvePlugins([sky(), french()]).beadTypes).toMatchObject([
      { name: "acme/star", read: { name: "étoile" } },
      { name: "acme/pair", read: { name: "paire" } },
    ]);
  });

  test("a plugin annotated as a plain MathPlugin falls back to untyped overrides", () => {
    const plain = (): MathPlugin => pairs();
    expect(() =>
      resolvePlugins([plain()], { "acme/anything": { read: { name: "x" } } }),
    ).toThrow(/no plugin defines/);
    expectTypeOf<Overrides<typeof plain>>().toEqualTypeOf<UntypedOverrides>();
  });

  test("a plugin list built at runtime falls back to untyped overrides", () => {
    const list: MathPlugin[] = [stars()];
    resolvePlugins(list, { "acme/star": { read: { name: "étoile" } } });
    expectTypeOf<Overrides<typeof list>>().toEqualTypeOf<UntypedOverrides>();
  });
});

/** A plugin, named `name`, that overrides how stars are read aloud. */
function reading<const Name extends string>(name: Name) {
  return definePlugin(name, () => ({
    overrides: { "acme/star": { read: { name } } },
  }));
}
