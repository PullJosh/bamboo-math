import {
  didYouMean,
  type PresetOptions,
  type WithFallback,
} from "@math-libraries/strands";
import {
  flattenParts,
  inPriorityOrder,
  nameFactory,
  presetParts,
} from "@math-libraries/parse";
import { checkConfig, type InputConfig } from "./config.js";
import type { BeadDefinition } from "./define-bead.js";
import type { KeyHandler } from "./key-handler.js";
import type { Overlay } from "./overlay.js";
import type { RunReader, SlotNames } from "./reading.js";
import type { SemanticStyle } from "./semantic-style.js";
import type { Shorthand } from "./shorthand.js";
import type { PluginView } from "./view.js";

// Plugins: everything one feature of an input's editing needs, written,
// installed and removed as one unit (ADR 0029, ADR 0031), and how a plugin
// list combines into one config (ADR 0030), with the composition grammars
// share (`@math-libraries/parse`).

/**
 * A bead definition of any bead type. `render` and `read` take the bead
 * they're given as a parameter, so a definition of one bead type isn't a
 * `BeadDefinition` of every bead type: this one accepts them all.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any bead type's
export type AnyBeadDefinition = BeadDefinition<any, any, any>;

/**
 * What a plugin brings to an input: everything one feature of its editing
 * needs. What the contents mean comes from the input's grammar, never from
 * plugins (ADR 0031). In the first-match lists (key handlers and run
 * readers), the item listed first wins over the plugin's others.
 */
export interface PluginContents<
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
> {
  /** Its bead types, each with how it's drawn and read aloud. */
  beads?: Beads;
  shorthands?: readonly Shorthand[];
  keyHandlers?: readonly WithFallback<KeyHandler>[];
  runReaders?: readonly WithFallback<RunReader>[];
  /**
   * What the plugin draws over the math (ADR 0032): overlays covering beads
   * or strand ranges, worked out again after every draw, with pointer
   * targets that click or drag to edit the contents. A later plugin's are
   * drawn on top. Anything a pointer target does must also be possible
   * from the keyboard.
   */
  overlays?: (view: PluginView) => readonly Overlay[];
  /**
   * The plugin's styler (ADR 0035): the semantic styles it gives beads,
   * worked out again after every draw from the same view as overlays. Each
   * attribute is set as `data-math-<name>` on the elements of the beads it's
   * `at`. A later plugin's value wins on the same bead and attribute, and
   * within the plugin, a later style's. It says what beads are, never how
   * they look: that's for CSS.
   */
  semanticStyles?: (view: PluginView) => readonly SemanticStyle[];
  /**
   * The names of the plugins this one needs. A missing one is an error: it's
   * never added.
   */
  requires?: readonly string[];
  /**
   * Overrides of how bead types are drawn, read aloud or serialized, its own or other
   * plugins'. Plugins' overrides apply in plugin order, then the input
   * author's. Type them with `satisfies Overrides<…>`.
   */
  overrides?: UntypedOverrides;
}

/**
 * A plugin, as a plugin factory makes it: a name, unique in the input, and
 * what it brings. A preset brings nothing of its own, only its plugins. Its
 * type carries the bead definitions it brings, its plugins' included (see
 * `PluginBeads`).
 */
export interface MathPlugin<
  Name extends string = string,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
  Plugins extends readonly AnyPlugin[] = readonly AnyPlugin[],
> extends PluginContents<Beads> {
  readonly name: Name;
  /** A preset's plugins, in order. Only presets have them. */
  readonly plugins?: Plugins;
  /**
   * Set by `replace`: this plugin takes the place of the earlier plugin with
   * its name.
   */
  readonly replaces?: true;
}

/** A plugin of any name and bead types, preset or not. */
export type AnyPlugin = MathPlugin<
  string,
  readonly AnyBeadDefinition[],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any plugins
  readonly any[]
>;

/**
 * Every bead definition a plugin brings, its plugins' included, as a union.
 */
export type PluginBeads<Plugin> = 0 extends 1 & Plugin
  ? AnyBeadDefinition
  : Plugin extends MathPlugin<string, infer Beads, infer Plugins>
    ? Beads[number] | PluginBeads<Plugins[number]>
    : never;

/**
 * A replacement for how one bead type is drawn (`render`), read aloud
 * (`read`) or written out as plain text and LaTeX (`serialize`), typed from
 * its definition. Each replaces the whole of the original; spread the
 * original to change part of it.
 */
export interface BeadOverride<Bead extends AnyBeadDefinition> {
  render?: Bead["render"];
  read?: Bead["read"];
  serialize?: Bead["serialize"];
}

/**
 * An override of a bead type TypeScript doesn't know: its slots aren't
 * checked.
 */
export interface UntypedBeadOverride {
  render?: AnyBeadDefinition["render"];
  serialize?: AnyBeadDefinition["serialize"];
  read?: {
    name: string;
    speech?: AnyBeadDefinition["read"]["speech"];
    slots?: Readonly<Record<string, SlotNames>>;
    arrays?: Readonly<Record<string, { item: string }>>;
  };
}

/** Overrides of bead types TypeScript doesn't know, by any name. */
export type UntypedOverrides = Readonly<Record<string, UntypedBeadOverride>>;

/**
 * The bead definitions in `T`: a bead definition, a plugin (its plugins'
 * included), a plugin factory's plugin, or a list of any of those.
 */
export type BeadsIn<T> = T extends AnyBeadDefinition
  ? T
  : // A factory first: with its name, it has a plugin's shape too.
    T extends AnyPluginFactory
    ? PluginBeads<ReturnType<T>>
    : T extends AnyPlugin
      ? PluginBeads<T>
      : T extends readonly (infer Item)[]
        ? BeadsIn<Item>
        : never;

/**
 * Overrides of how bead types are drawn, read aloud or serialized, keyed by bead type
 * name: `{ fraction: { read: … } }`. `T` gives the bead types, as a bead
 * definition, a plugin, a plugin factory or a list of them, such as
 * `Overrides<typeof defaults>`. A plugin or list whose bead types aren't
 * known to TypeScript, such as one annotated as a plain `MathPlugin`, allows
 * any name.
 */
export type Overrides<T = AnyBeadDefinition> = [string] extends [
  BeadsIn<T>["name"],
]
  ? UntypedOverrides
  : { [Bead in BeadsIn<T> as Bead["name"]]?: BeadOverride<Bead> };

/**
 * Makes a plugin, configured by at most one options object. It carries the
 * plugin's name.
 */
export interface PluginFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
  Plugins extends readonly MathPlugin[] = readonly [],
> {
  (options?: Options): MathPlugin<Name, Beads, Plugins>;
  readonly name: Name;
}

/**
 * Defines a plugin, made by calling the factory this returns, even with no
 * options: `star()`. `makeFn` takes the options the factory is called with,
 * if any, and returns what the plugin brings. Options configure behavior,
 * never how a bead type is drawn or read aloud.
 *
 * Name a third-party plugin's bead types `scope/name`, such as `acme/star`.
 * A plugin whose beads need styles ships a stylesheet beside it for the
 * input author to import, never imported by the plugin's module (ADR 0029).
 * Its class names take its bead type's namespace, `acme-star-…`, and so do
 * the custom properties it tunes its numbers with, read as
 * `var(--acme-star-<thing>, default)`. Built-ins keep `math-`.
 */
export function definePlugin<
  const Name extends string,
  const Beads extends readonly AnyBeadDefinition[] = readonly [],
  Options extends object | undefined = undefined,
>(
  name: Name,
  makeFn: (options?: Options) => PluginContents<Beads>,
): PluginFactory<Name, Options, Beads> {
  return nameFactory(
    name,
    (options?: Options): MathPlugin<Name, Beads, readonly []> => ({
      ...makeFn(options),
      name,
    }),
  ) as PluginFactory<Name, Options, Beads>;
}

/** A plugin factory of any plugin, preset or not. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
export type AnyPluginFactory = PluginFactory<string, any, any, any>;

/** The plugins a preset's factories make, in order. */
export type PresetPlugins<Factories extends readonly AnyPluginFactory[]> = {
  readonly [Index in keyof Factories]: ReturnType<Factories[Index]>;
};

/**
 * Defines a preset: a plugin made of the plugins `factories` make, in that
 * order, which brings nothing of its own. Its options are generated from its
 * plugins': `defaults({ greek: false, fractions: { slashKey: false } })`
 * turns `greek` off and passes `{ slashKey: false }` to `fractions`, and
 * `true` keeps a plugin as it is. Turning a plugin off removes everything it
 * brings. `defaults` are the preset's own options, used for each plugin its
 * options don't name: `definePreset("p", [a, b], { b: false })` leaves `b`
 * out unless it's turned on with `p({ b: true })`.
 */
export function definePreset<
  const Name extends string,
  const Factories extends readonly AnyPluginFactory[],
>(
  name: Name,
  factories: Factories,
  defaults: PresetOptions<Factories> = {},
): PluginFactory<
  Name,
  PresetOptions<Factories>,
  readonly [],
  PresetPlugins<Factories>
> {
  const factory = nameFactory(
    name,
    (options?: PresetOptions<Factories>): MathPlugin => ({
      name,
      plugins: presetParts<MathPlugin>(factories, options, defaults),
    }),
  );
  return factory as unknown as PluginFactory<
    Name,
    PresetOptions<Factories>,
    readonly [],
    PresetPlugins<Factories>
  >;
}

/**
 * A plugin list as an input takes it. `false`, `null` and `undefined` are
 * left out, so a plugin is turned on and off where the list is written:
 * `[defaults(), dragging && scrubbableDecimals()]`.
 */
export type PluginList = readonly (MathPlugin | false | null | undefined)[];

/**
 * Combines a plugin list into one config: every plugin's bead types, key
 * handlers, shorthands and run readers. Presets are flattened into their
 * plugins, in order, and each `replace(…)` takes its target's place;
 * `false`, `null` and `undefined` in the list are left out. The
 * config has no grammar: the input adds its own (ADR 0031). The list is the
 * whole list: nothing is added to it. Key handlers and run readers are
 * in priority order (ADR 0030): a later plugin's win, and within a plugin the
 * one listed first; those marked `fallback` come after all others, by the
 * same rule. Shorthands are in the same order, so a later plugin's wins a
 * tie. The help screen lists them in plugin order (`helpOrder`). Throws if
 * two plugins share a name, presets included, if two bead types do, if a
 * plugin requires one that isn't in the list, or if a replacement has no
 * earlier plugin to replace.
 *
 * The bead types are their definitions with their effective `render` and
 * `read`: plugins' `overrides` apply in plugin order, then `overrides`, whose
 * keys TypeScript infers from the list. Throws if an override names a bead
 * type no plugin defines, and if the config is otherwise invalid, as when an
 * untyped override's reading leaves out a slot's name or two shorthands
 * clash (see `checkConfig`).
 */
export function resolvePlugins<Plugins extends PluginList>(
  list: Plugins,
  overrides?: NoInfer<Overrides<Plugins>>,
): InputConfig {
  const present = list.filter((plugin): plugin is MathPlugin => !!plugin);
  const { all, leaves: plugins } = flattenParts<MathPlugin>(present, {
    parts: (plugin) => plugin.plugins,
    noun: "plugin",
  });
  checkPlugins(all, plugins);
  const config: InputConfig = {
    beadTypes: overridden(
      plugins.flatMap((plugin) => plugin.beads ?? []),
      [
        ...plugins.map((plugin) => plugin.overrides),
        overrides as UntypedOverrides | undefined,
      ],
    ),
    keyHandlers: inPriorityOrder(plugins, (plugin) => plugin.keyHandlers),
    shorthands: inPriorityOrder(plugins, (plugin) => plugin.shorthands),
    runReaders: inPriorityOrder(plugins, (plugin) => plugin.runReaders),
    overlays: plugins.flatMap(({ name, overlays }) =>
      overlays ? [{ plugin: name, overlays }] : [],
    ),
    semanticStyles: plugins.flatMap(({ name, semanticStyles }) =>
      semanticStyles ? [{ plugin: name, semanticStyles }] : [],
    ),
    helpOrder: {
      keyHandlers: plugins.flatMap((plugin) => plugin.keyHandlers ?? []),
      shorthands: plugins.flatMap((plugin) => plugin.shorthands ?? []),
    },
  };
  checkConfig(config);
  return config;
}

/**
 * The bead definitions with each override applied, in order, so a later
 * one wins. Throws if an override names a bead type that isn't there.
 */
function overridden(
  beads: readonly AnyBeadDefinition[],
  overrides: readonly (UntypedOverrides | undefined)[],
): AnyBeadDefinition[] {
  const byName = new Map<string, AnyBeadDefinition>(
    beads.map((bead) => [bead.name, bead]),
  );
  for (const override of overrides) {
    for (const [name, { render, read, serialize } = {}] of Object.entries(
      override ?? {},
    )) {
      const bead = byName.get(name);
      if (!bead) throw missingBeadType(name, [...byName.keys()]);
      byName.set(name, {
        ...bead,
        ...(render && { render }),
        ...(serialize && { serialize }),
        // An untyped reading may leave out `slots`, as any reading of a
        // bead type with no slots does: readers treat both alike.
        ...(read && { read: read as AnyBeadDefinition["read"] }),
      });
    }
  }
  return [...byName.values()];
}

function missingBeadType(name: string, names: readonly string[]): Error {
  return new Error(
    `An override names the bead type "${name}", which no plugin defines.` +
      didYouMean(name, names),
  );
}

/**
 * Checks bead types and requirements across the plugins an input is made of.
 * Plugin names, presets included, are checked as the list is flattened.
 */
function checkPlugins(
  all: readonly MathPlugin[],
  plugins: readonly MathPlugin[],
): void {
  const names = new Set(all.map(({ name }) => name));
  const beadTypePlugins = new Map<string, string>();
  for (const plugin of plugins) {
    for (const { name } of plugin.beads ?? []) {
      const earlier = beadTypePlugins.get(name);
      if (earlier !== undefined) {
        throw new Error(
          `Two bead types are named "${name}", from the plugins ` +
            `"${earlier}" and "${plugin.name}".`,
        );
      }
      beadTypePlugins.set(name, plugin.name);
    }
  }
  for (const plugin of plugins) {
    for (const required of plugin.requires ?? []) {
      if (!names.has(required)) {
        throw new Error(
          `The plugin "${plugin.name}" requires the plugin "${required}". ` +
            `Add it to the plugin list.`,
        );
      }
    }
  }
}
