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
   * New kinds of structure that can appear in the input, such as a fraction,
   * each made with {@link defineBead}.
   */
  beads?: Beads;
  /**
   * Pieces of text that turn into something else as soon as they're typed, such
   * as `sqrt` becoming a square root. Make each one with
   * {@link defineShorthand}.
   */
  shorthands?: readonly Shorthand[];
  /**
   * What the plugin does when keys are pressed. Make each one with
   * {@link defineKeyHandler}.
   *
   * If several respond to the same key, the first one listed that does
   * something wins, and plugins later in the input's list go before earlier
   * ones. For something that should only happen when nothing else wants the
   * key, add `fallback: true`, as in `{ ...keyHandler, fallback: true }`. It's
   * then tried after every other plugin's key handlers.
   */
  keyHandlers?: readonly WithFallback<KeyHandler>[];
  /**
   * Functions that read several characters aloud as one thing, such as the
   * digits of 312 as a single number. See {@link RunReader}. They're tried in
   * the same order as key handlers, and can be marked `fallback: true` in the
   * same way.
   */
  runReaders?: readonly WithFallback<RunReader>[];
  // ADR 0032.
  /**
   * Draws things on top of the math, such as a handle to drag or a highlight.
   * The function receives a {@link PluginView}, which describes the input's
   * current contents, and returns a list of {@link Overlay}s. It's called again
   * each time the input is drawn.
   *
   * Overlays from later plugins are drawn above those from earlier ones. If the
   * user can click or drag an overlay to do something, make sure there's also a
   * way to do it from the keyboard.
   */
  overlays?: (view: PluginView) => readonly Overlay[];
  // ADR 0035.
  /**
   * Lets your CSS style parts of the math based on what they mean, such as
   * every number or every use of one variable. The function receives a
   * {@link PluginView}, which includes the parsed math, and returns a list of
   * {@link SemanticStyle}s. Each one puts attributes on some of the drawn
   * characters, for a stylesheet to match. It's called again each time the
   * input is drawn.
   *
   * It's best to have the attributes say what something is, such as `number`,
   * and to leave how it looks to CSS. If two styles set the same attribute in
   * the same place, the later one wins, and later plugins go after earlier
   * ones.
   */
  semanticStyles?: (view: PluginView) => readonly SemanticStyle[];
  // ADR 0044.
  /**
   * Runs your own code when the input is put on the page. Use it for what the
   * other entries can't do, such as listening for events on the input's element
   * or adding a menu to it. It receives the {@link Input}. Return a function
   * that undoes everything it did.
   *
   * The returned function is called when the input is destroyed, and when the
   * input switches to other plugins, or to an editing mode, without this one.
   * Making a plugin again with different options counts as switching: the old
   * plugin's function is called, and then the new one's `mount`.
   *
   * `mount` isn't called when there's no page, such as on a server or with
   * {@link handleKeyPress}.
   *
   * If the plugin adds something the user can do, make sure it can also be done
   * from the keyboard, and that screen readers announce it.
   *
   * @example
   * ```ts
   * import { definePlugin } from "@bamboo-math/input";
   *
   * // Marks the input while something is dragged over it.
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
   * How the plugin's structures are written as text, and read back from it, so
   * they can be copied and pasted. Make one for each text format, such as with
   * `defineLatexPiece` from `@bamboo-math/latex` and `definePlainTextPiece`
   * from `@bamboo-math/plain-text`.
   *
   * You don't need to know which formats the input uses: a piece for a format
   * it doesn't use is ignored. If two pieces for a format have the same name,
   * the later plugin's replaces the earlier one. Otherwise both are used, and
   * the later plugin's is preferred.
   */
  formatPieces?: readonly FormatPiece[];
  /**
   * The names of other plugins this one can't work without, such as
   * `["typing"]`. If one is missing from the input's list, making the input
   * throws an error that names it. It isn't added automatically.
   */
  requires?: readonly string[];
  /**
   * Changes how existing structures are drawn or read aloud, whether they come
   * from this plugin or another one. For example, `{ fraction: { read: … } }`
   * changes how fractions are read.
   *
   * Later plugins' overrides win over earlier ones, and those given to the
   * input itself win over any plugin's. Write `satisfies Overrides<…>` after
   * the object to have TypeScript check it, as {@link Overrides} shows.
   */
  overrides?: UntypedOverrides;
}

/**
 * Runs a plugin's own code when an input is put on the page. This is the type
 * of the `mount` function in a plugin, which you'd use to listen for events on
 * the input's element or to add elements of your own.
 *
 * It receives the {@link Input}. It can return a function that undoes what it
 * did, which is called when the input is destroyed or stops using the plugin.
 * You only need this type if you write `mount` separately from the plugin.
 * {@link MathPlugin} describes `mount` in full, with an example.
 */
export type PluginMount = (input: Input) => (() => void) | void;

/** One plugin's `mount`, as {@link InputConfig} holds it. */
export interface MountSource {
  /** The plugin's name. */
  plugin: string;
  mount: PluginMount;
}

/**
 * A plugin adds one feature to a math input, such as typing fractions. This is
 * the object an input's `plugins` list is made of. Its properties are
 * everything a plugin can add: new structures, typing shortcuts, key presses,
 * things drawn over the math, and more.
 *
 * You don't write a `MathPlugin` directly. Use {@link definePlugin}, whose
 * function returns an object with any of the properties below except `name` and
 * `plugins`. All of them are optional.
 *
 * @typeParam Name - The plugin's name, as a string literal type.
 * @typeParam Beads - The types of the structures the plugin adds, which let
 *   TypeScript check {@link Overrides} for them.
 * @typeParam Plugins - For a preset, the types of the plugins it contains.
 */
export interface MathPlugin<
  Name extends string = string,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
  Plugins extends readonly AnyPlugin[] = readonly AnyPlugin[],
> extends PluginContents<Beads> {
  /** The plugin's name. No two plugins in an input can share one. */
  readonly name: Name;
  /**
   * For a preset, the plugins it's made of, in order. A preset is a plugin that
   * only groups others, such as {@link defaults}. Other plugins don't have
   * this.
   */
  readonly plugins?: Plugins;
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
 * Lets TypeScript check your changes to how math is drawn or read aloud.
 * Overrides are for changing a structure that a plugin already provides, such
 * as making screen readers say "ratio" instead of "fraction", without replacing
 * the plugin.
 *
 * An overrides object has an entry for each structure you're changing, under
 * the name of its bead type, such as `fraction` or `matrix`. Each entry can
 * have a `render` function, a `read` object, or both, in the form
 * {@link defineBead} takes. What you give replaces the original completely, so
 * spread the original in if you only want to change part of it.
 *
 * Pass the object as the `overrides` of an input. TypeScript checks it for you
 * there. You only need this type when you write the overrides somewhere else,
 * such as in a plugin or a file of their own.
 *
 * @typeParam T - Where the structures come from: usually the plugin that
 *   provides them, as in `Overrides<typeof defaults>`. It can also be a bead
 *   definition, or a list of plugins or bead definitions. If TypeScript can't
 *   tell which structures `T` has, it accepts any name.
 *
 * @example
 * ```ts
 * import { defaults, type Overrides } from "@bamboo-math/input";
 *
 * // Read a fraction as "Start ratio, antecedent, 1, consequent, x, End ratio".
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
 * A `PluginFactory` is a function that makes a plugin, such as
 * {@link fractions} or {@link defaults}. Call it to get the plugin to put in an
 * input's `plugins`: write `fractions()`, not `fractions`. If the plugin has
 * options, pass them as an object.
 *
 * {@link definePlugin} and {@link definePreset} return one of these, so you
 * rarely need to write the type yourself.
 *
 * @typeParam Name - The name of the plugin it makes, as a string literal type.
 * @typeParam Options - The type of the options object it takes, or `undefined`
 *   if it takes none.
 * @typeParam Beads - The types of the structures the plugin adds.
 * @typeParam Plugins - For a preset, the types of the plugins it contains.
 */
export interface PluginFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
  Plugins extends readonly MathPlugin[] = readonly [],
> {
  (options?: Options): MathPlugin<Name, Beads, Plugins>;
  /** The name of the plugin it makes. */
  readonly name: Name;
}

// ADR 0029.
/**
 * Creates a plugin, which adds a feature to a math input. A plugin can add
 * typing shortcuts, respond to keys, define new kinds of notation, style the
 * math, or draw on top of it. Bamboo's own features, such as fractions, are
 * made with this same function.
 *
 * It returns a function that makes the plugin. Call that function in an input's
 * list of plugins, as in `plugins: [defaults(), star()]`.
 *
 * Use options for changing what your plugin does. You don't need options for
 * how its structures are drawn or read aloud, since anyone using your plugin
 * can already change that with {@link Overrides}.
 *
 * If you're publishing a plugin for others to use:
 *
 * - Start its name, and the names of any beads it defines, with a name of your
 *   own, such as `acme/star`.
 * - Do the same for CSS classes and custom properties, as in `acme-star-…` and
 *   `var(--acme-star-size, 1em)`. The `bamboo-` prefix is for Bamboo's own.
 * - If it needs styles, ship a stylesheet for people to import. Don't import it
 *   from your code.
 *
 * @param name - A unique name for the plugin, such as `"acme/star"`.
 * @param makeFn - A function that returns what the plugin adds: an object with
 *   any of `beads`, `shorthands`, `keyHandlers` and the other properties of
 *   {@link MathPlugin}. If your plugin takes options, they're passed to this
 *   function. Give the parameter a default, since it's `undefined` when no
 *   options are given.
 *
 * @returns A function that makes the plugin, taking the plugin's options if it
 *   has any.
 *
 * @example
 * ```ts
 * import {
 *   defaults,
 *   defineKeyHandler,
 *   definePlugin,
 * } from "@bamboo-math/input";
 * import { bead, char } from "@bamboo-math/strands";
 *
 * interface StarOptions {
 *   // The character to type.
 *   symbol?: string;
 * }
 *
 * // Alt+8 types a star.
 * export const star = definePlugin(
 *   "acme/star",
 *   ({ symbol = "⋆" }: StarOptions = {}) => ({
 *     keyHandlers: [
 *       defineKeyHandler({
 *         keys: "Alt+8",
 *         handle: (_, tx) => tx.insert([bead(char, { value: symbol })]),
 *       }),
 *     ],
 *   }),
 * );
 *
 * const plugins = [defaults(), star({ symbol: "★" })];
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
 * Accepts any function that makes a plugin, whatever its name and options, such
 * as {@link fractions}, {@link defaults} or one of your own. Use it to type a
 * variable or parameter that can hold different ones. To describe one in
 * particular, use {@link PluginFactory}.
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
 * Groups several plugins into one, so they can be added to a math input
 * together and configured in one place. The built-in {@link defaults} is a
 * preset. Make your own if you use the same set of plugins in several inputs,
 * or publish plugins that belong together.
 *
 * It returns a function that makes the preset. That function's options have an
 * entry for each plugin, under the plugin's name: `false` leaves it out, `true`
 * includes it with its own default options, and an object is passed to it as
 * its options.
 *
 * @param name - A unique name for the preset. It can't match the name of any
 *   plugin in the same input, including those inside the preset.
 * @param factories - The plugins to include, in order. Pass the functions
 *   themselves, without calling them: `[fractions, scripts]`. When two plugins
 *   respond to the same key, the later one goes first.
 * @param defaults - What to use for a plugin that the options don't mention, in
 *   the same form as the options. For example, `{ greek: false }` leaves
 *   `greek` out unless someone asks for it. Plugins you don't list here are
 *   included.
 *
 * @returns A function that makes the preset, taking the options described
 *   above.
 *
 * @example
 * ```ts
 * import {
 *   definePreset,
 *   editing,
 *   fractions,
 *   greek,
 *   screenReader,
 *   scripts,
 *   typing,
 * } from "@bamboo-math/input";
 *
 * const algebra = definePreset(
 *   "acme/algebra",
 *   [typing, editing, screenReader, fractions, scripts, greek],
 *   // Off unless it's turned on with `algebra({ greek: true })`.
 *   { greek: false },
 * );
 *
 * const plugins = [algebra({ fractions: { slashKey: false } })];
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
 * Lists the plugins that make up a math input. It's the type of an input's
 * `plugins` option.
 *
 * The order matters when two plugins do the same thing, such as respond to the
 * same key: the later one goes first.
 *
 * You can put `false`, `null` or `undefined` in the list, and they're skipped.
 * That makes it easy to include a plugin only sometimes, as in
 * `[defaults(), canDrag && scrubbableDecimals()]`.
 */
export type PluginList = readonly (MathPlugin | false | null | undefined)[];

// ADR 0030 (priority order) and ADR 0031 (the grammar is the input's).
/**
 * Combines a list of plugins into an {@link InputConfig}, one object with
 * everything the input can do. `createInput` does this for you. You only need
 * it to work with an input's contents without putting an input on the page,
 * such as testing a plugin with {@link handleKeyPress}.
 *
 * The result has only what's in your list, so include {@link defaults} if you
 * want the built-in features. It has no grammar, the rules for understanding
 * what typed math means. If you need one, add it as in the example.
 *
 * When plugins compete for something, such as a key or a shorthand, later
 * plugins go first, and within a plugin, whatever is listed first. Anything
 * marked `fallback: true` goes after all the rest. The help screen lists things
 * in the order of the plugins instead.
 *
 * To replace a built-in plugin with your own, leave the original out:
 * `[defaults({ fractions: false }), myFractions()]`.
 *
 * @param list - The plugins to combine. Presets, such as `defaults()`, are
 *   replaced by the plugins they contain.
 * @param overrides - Changes to how structures are drawn or read aloud, under
 *   their bead type names, as {@link Overrides} describes. They're applied
 *   after any overrides that the plugins have.
 *
 * @returns The combined config.
 *
 * @throws If two plugins (presets included) or two bead types share a name, if
 *   a plugin requires one that isn't in the list, if an override names a bead
 *   type no plugin defines, or if the combined config is invalid. For example,
 *   it's invalid if a bead has a slot with no spoken name, or if one shorthand
 *   is the beginning of another, as `in` is of `int`, since the shorter one
 *   could then never be used.
 *
 * @example
 * ```ts
 * import { defaults, resolvePlugins } from "@bamboo-math/input";
 * import { defaultGrammar, resolveGrammar } from "@bamboo-math/strands";
 *
 * const config = {
 *   ...resolvePlugins([defaults({ greek: false })]),
 *   grammar: resolveGrammar([defaultGrammar()]),
 * };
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
