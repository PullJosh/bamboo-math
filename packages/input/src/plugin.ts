import {
  flattenParts,
  inPriorityOrder,
  nameFactory,
  presetParts,
  type PresetOptions,
  type WithFallback,
} from "./compose.js";
import type { FormatPiece } from "@bamboo-math/strands";
import { unreadBead } from "./unread.js";
import { didYouMean } from "./did-you-mean.js";
import { checkConfig, type InputConfig } from "./config.js";
import type { BeadDefinition } from "./define-bead.js";
import type { KeyHandler } from "./key-handler.js";
import type { Overlay } from "./overlay.js";
import type { RunReader, SlotNames } from "./reading.js";
import type { SemanticStyle } from "./semantic-style.js";
import type { Shorthand } from "./shorthand.js";
import type { Input } from "./dom/create-input.js";
import type { PluginView } from "./view.js";

// Plugins: everything one feature of an input's editing needs, written,
// installed and removed as one unit (ADR 0029, ADR 0031), and how a plugin
// list combines into one config (ADR 0030). Strands keeps its own copy of the
// composition code for grammars (root ADR 0004).

/**
 * A {@link BeadDefinition} of any bead type, for
 * lists that hold several.
 *
 * A plain `BeadDefinition` doesn't accept them all, because `render` and
 * `read` take a bead of their own bead type as a parameter.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any bead type's
export type AnyBeadDefinition = BeadDefinition<any, any, any>;

// ADR 0031: what the contents mean comes from the grammar, never plugins.
/**
 * What a plugin adds to an input, as returned from
 * the function passed to {@link definePlugin}. Every entry is optional.
 */
export interface PluginContents<
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
> {
  /**
   * The bead types the plugin adds, made with
   * {@link defineBead}.
   */
  beads?: Beads;
  /** The plugin's shorthands. */
  shorthands?: readonly Shorthand[];
  /**
   * The plugin's key handlers. Among them, the one
   * listed first is tried first. Wrap one with `fallback(…)` to try it only
   * after every plugin's other key handlers.
   */
  keyHandlers?: readonly WithFallback<KeyHandler>[];
  /**
   * The plugin's run readers, in the same order as
   * key handlers, `fallback(…)` included.
   */
  runReaders?: readonly WithFallback<RunReader>[];
  // ADR 0032.
  /**
   * Works out what the plugin draws over the math.
   * Called again whenever the input is drawn. A later plugin's overlays are
   * drawn on top. Anything a pointer target does must also be possible from
   * the keyboard.
   */
  overlays?: (view: PluginView) => readonly Overlay[];
  // ADR 0035.
  /**
   * The plugin's styler: works out which semantic
   * styles go on which beads. Called again whenever the input is drawn. When
   * two styles set the same attribute on a bead, a later plugin's wins, and
   * within one plugin the later style wins. It should say what beads are, and
   * leave how they look to CSS.
   */
  semanticStyles?: (view: PluginView) => readonly SemanticStyle[];
  // ADR 0044.
  /**
   * Called with the input once it's on the page, for what a plugin can't say
   * as data: listening to the input's element, or adding elements of its own
   * to it, such as a menu. Return a function that takes it all away again.
   *
   * That function is called when the input is destroyed, and when a change of
   * the input's plugins or editing mode leaves this plugin out. A plugin made
   * again with other options is a new plugin: the old one's is called, then
   * the new one's `mount`. It isn't called where there's no page, as with
   * {@link handleKeyPress} or on a server.
   *
   * Everything the user can do through what a plugin adds must also be
   * possible from the keyboard, and be announced.
   *
   * @example
   * ```ts
   * import { definePlugin } from "@bamboo-math/input";
   *
   * const dropHint = definePlugin("acme/drop-hint", () => ({
   *   mount(input) {
   *     const show = () => input.element.setAttribute("data-acme-drop", "");
   *     input.element.addEventListener("dragenter", show);
   *     return () => input.element.removeEventListener("dragenter", show);
   *   },
   * }));
   * ```
   */
  mount?: PluginMount;
  // Root ADR 0006.
  /**
   * How the plugin's beads are written as text and read back, in each format,
   * such as pieces made with `defineLatexPiece` and `definePlainTextPiece`.
   * Each goes to the format it was made for, wherever the input uses that
   * format, and is ignored if it doesn't. A later plugin's piece wins, and
   * takes the place of an earlier one with the same name.
   */
  formatPieces?: readonly FormatPiece[];
  /**
   * The names of plugins this one needs.
   * {@link resolvePlugins} throws if one of them isn't in the list; it never
   * adds them.
   */
  requires?: readonly string[];
  /**
   * Replacements for how bead types are drawn or
   * read aloud, whether the plugin's own or another plugin's.
   * Plugins' overrides apply in plugin order, then the input author's. Check
   * the names and types with `satisfies Overrides<…>`.
   */
  overrides?: UntypedOverrides;
}

/**
 * A plugin's `mount`: sets up what the plugin adds to an input's page, and
 * returns what takes it away again, if there's anything to.
 */
export type PluginMount = (input: Input) => (() => void) | void;

/** One plugin's `mount`, as {@link InputConfig} holds it. */
export interface MountSource {
  /** The plugin's name. */
  plugin: string;
  mount: PluginMount;
}

/**
 * A plugin, as made by calling the factory
 * {@link definePlugin} returns: its name and what it adds to an input.
 *
 * A preset adds nothing of its own, only its `plugins`. The type parameters
 * carry the bead types the plugin adds, so {@link Overrides} can check
 * overrides against them.
 */
export interface MathPlugin<
  Name extends string = string,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
  Plugins extends readonly AnyPlugin[] = readonly AnyPlugin[],
> extends PluginContents<Beads> {
  /**
   * The plugin's name, which must be unique among
   * the plugins in an input.
   */
  readonly name: Name;
  /**
   * A preset's plugins, in order. Only presets have
   * them.
   */
  readonly plugins?: Plugins;
  /**
   * `true` when the plugin was wrapped in
   * `replace(…)`, so it takes the place of the earlier plugin with the same
   * name.
   */
  readonly replaces?: true;
}

/**
 * A {@link MathPlugin} with any name and bead
 * types, preset or not.
 */
export type AnyPlugin = MathPlugin<
  string,
  readonly AnyBeadDefinition[],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any plugins
  readonly any[]
>;

/**
 * The bead definitions a plugin adds, including
 * those of a preset's plugins, as a union type.
 */
export type PluginBeads<Plugin> = 0 extends 1 & Plugin
  ? AnyBeadDefinition
  : Plugin extends MathPlugin<string, infer Beads, infer Plugins>
    ? Beads[number] | PluginBeads<Plugins[number]>
    : never;

/**
 * Replacements for parts of one bead type, checked
 * against its definition.
 *
 * Each entry replaces the original's entry whole. To change only part of
 * one, spread the original definition's entry into the new one.
 */
export interface BeadOverride<Bead extends AnyBeadDefinition> {
  /** Replaces how the bead type is drawn. */
  render?: Bead["render"];
  /** Replaces how the bead type is read aloud. */
  read?: Bead["read"];
}

/**
 * Replacements for parts of a bead type whose
 * definition TypeScript doesn't know, so slot names aren't checked until
 * {@link resolvePlugins} runs.
 */
export interface UntypedBeadOverride {
  /** Replaces how the bead type is drawn. */
  render?: AnyBeadDefinition["render"];
  /** Replaces how the bead type is read aloud. */
  read?: {
    name: string;
    speech?: AnyBeadDefinition["read"]["speech"];
    slots?: Readonly<Record<string, SlotNames>>;
    arrays?: Readonly<Record<string, { item: string }>>;
  };
}

/**
 * Overrides keyed by bead type name, for bead types
 * TypeScript doesn't know. Any name is accepted.
 */
export type UntypedOverrides = Readonly<Record<string, UntypedBeadOverride>>;

/**
 * The bead definitions in `T`, as a union. `T` can
 * be a bead definition, a plugin, a plugin factory, or a list of any of
 * those. A preset's plugins are included.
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
 * Overrides keyed by bead type name, such as
 * `{ fraction: { read: … } }`, checked against the bead types in `T`.
 *
 * `T` can be a bead definition, a plugin, a plugin factory, or a list of
 * any of those, such as `Overrides<typeof defaults>`. A preset's plugins are
 * included. When TypeScript doesn't know `T`'s bead
 * types, as for a plugin typed as a plain `MathPlugin`, any name is
 * accepted.
 *
 * @example
 * ```ts
 * import { defaults, type Overrides } from "@bamboo-math/input";
 *
 * const overrides = {
 *   fraction: {
 *     read: {
 *       name: "ratio",
 *       slots: {
 *         numerator: { name: "antecedent" },
 *         denominator: { name: "consequent" },
 *       },
 *     },
 *   },
 * } satisfies Overrides<typeof defaults>;
 * ```
 */
export type Overrides<T = AnyBeadDefinition> = [string] extends [
  BeadsIn<T>["name"],
]
  ? UntypedOverrides
  : { [Bead in BeadsIn<T> as Bead["name"]]?: BeadOverride<Bead> };

/**
 * A function that makes a plugin from an optional
 * options object, as returned by {@link definePlugin} and
 * {@link definePreset}. Call it even with no options: `star()`.
 */
export interface PluginFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
  Plugins extends readonly MathPlugin[] = readonly [],
> {
  (options?: Options): MathPlugin<Name, Beads, Plugins>;
  /** The name of the plugins it makes. */
  readonly name: Name;
}

// ADR 0029.
/**
 * Defines a plugin and returns a factory that makes
 * it.
 *
 * `makeFn` receives the options the factory is called with, if any, and
 * returns what the plugin adds. Options should configure behavior; changing
 * how a bead type is drawn or read is done with overrides instead.
 *
 * Conventions for a plugin published for others: name its bead types
 * `scope/name`, such as `acme/star`. If its beads need styles, ship a
 * stylesheet next to the module for the input author to import; the module
 * shouldn't import it. Prefix its class names and CSS custom properties with
 * the same scope, as in `acme-star-…` and `var(--acme-star-size, 1em)`. The
 * `math-` prefix is reserved for built-ins.
 *
 * @example
 * ```ts
 * import { defineKeyHandler, definePlugin } from "@bamboo-math/input";
 * import { bead, char } from "@bamboo-math/strands";
 *
 * export const star = definePlugin("acme/star", () => ({
 *   keyHandlers: [
 *     defineKeyHandler({
 *       keys: "Alt+8",
 *       handle: (_, tx) => tx.insert([bead(char, { value: "⋆" })]),
 *     }),
 *   ],
 * }));
 * ```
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

/**
 * A {@link PluginFactory} for any plugin, preset or
 * not.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
export type AnyPluginFactory = PluginFactory<string, any, any, any>;

/**
 * The plugin types a preset's factories make, as a
 * tuple in the same order.
 */
export type PresetPlugins<Factories extends readonly AnyPluginFactory[]> = {
  readonly [Index in keyof Factories]: ReturnType<Factories[Index]>;
};

/**
 * Defines a preset, a plugin made only of other
 * plugins, and returns a factory that makes it.
 *
 * The preset's plugins are the ones `factories` make, in that order. Its
 * options have one entry per plugin name: `false` removes that plugin and
 * everything it adds, `true` keeps it with its default options, and an
 * object is passed to the plugin's factory as its options. A plugin the
 * options don't name takes its entry from `defaults`, and is kept as it is
 * if `defaults` doesn't name it either.
 *
 * @example
 * ```ts
 * import { definePlugin, definePreset } from "@bamboo-math/input";
 *
 * const a = definePlugin("a", () => ({}));
 * const b = definePlugin("b", () => ({}));
 *
 * // `b` is off unless the input author turns it on with `both({ b: true })`.
 * const both = definePreset("both", [a, b], { b: false });
 * ```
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
 * The plugins an input is made of, in order.
 *
 * `false`, `null` and `undefined` entries are skipped, so a plugin can be
 * switched on and off in the list itself:
 * `[defaults(), dragging && scrubbableDecimals()]`.
 */
export type PluginList = readonly (MathPlugin | false | null | undefined)[];

// ADR 0030 (priority order) and ADR 0031 (the grammar is the input's).
/**
 * Combines a plugin list into one
 * {@link InputConfig}, with the overrides applied.
 *
 * Presets are expanded into their plugins, and a plugin wrapped in
 * `replace(…)` takes the place of the earlier plugin with its name. Nothing
 * is added that isn't in the list. The config has no grammar; add one with
 * {@link resolveGrammar}.
 *
 * Key handlers, run readers and shorthands are put in priority order: a
 * later plugin's come before an earlier plugin's, and within one plugin they
 * keep the order they're listed in. Those wrapped in `fallback(…)` come after
 * all the rest, in the same order among themselves. The help screen lists
 * them in plugin order instead.
 *
 * Plugins' own overrides apply first, in plugin order, then `overrides`,
 * whose keys TypeScript checks against the bead types in the list.
 *
 * @throws If two plugins (presets included) or two bead types share a name,
 *   if a plugin requires one that isn't in the list, if a `replace(…)` has no
 *   earlier plugin to replace, if an override names a bead type no plugin
 *   defines, or if the combined config is invalid, for example because a
 *   reading leaves out a slot's name or one shorthand is a prefix of
 *   another.
 *
 * @example
 * ```ts
 * import { defaults, resolvePlugins } from "@bamboo-math/input";
 *
 * const config = resolvePlugins([defaults({ greek: false })]);
 * ```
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
      [unreadBead, ...plugins.flatMap((plugin) => plugin.beads ?? [])],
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
    mounts: plugins.flatMap(({ name, mount }) =>
      mount ? [{ plugin: name, mount }] : [],
    ),
    formatPieces: plugins.flatMap((plugin) => plugin.formatPieces ?? []),
    helpOrder: {
      keyHandlers: plugins.flatMap((plugin) => plugin.keyHandlers ?? []),
      shorthands: plugins.flatMap((plugin) => plugin.shorthands ?? []),
    },
  };
  checkConfig(config);
  return config;
}

/** The name of the plugin in `list` that adds a bead type. */
export function pluginOfBeadType(
  list: PluginList,
  beadType: string,
): string | undefined {
  for (const plugin of list) {
    if (!plugin) continue;
    if (plugin.beads?.some(({ name }) => name === beadType)) return plugin.name;
    const inside = pluginOfBeadType(plugin.plugins ?? [], beadType);
    if (inside !== undefined) return inside;
  }
  return undefined;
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
    for (const [name, { render, read } = {}] of Object.entries(
      override ?? {},
    )) {
      const bead = byName.get(name);
      if (!bead) throw missingBeadType(name, [...byName.keys()]);
      byName.set(name, {
        ...bead,
        ...(render && { render }),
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
    for (const definition of plugin.beads ?? []) {
      const { name } = definition;
      // The same one is fine, as when a config's bead types are reused.
      if (definition === unreadBead) continue;
      if (name === unreadBead.name) {
        throw new Error(
          `The plugin "${plugin.name}" has a bead type named "${name}", ` +
            `which every input already has. Give yours another name, or ` +
            `change how the built-in one is drawn or read with overrides.`,
        );
      }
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
