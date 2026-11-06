import type { StructsParselet } from "@math-libraries/beads";
import { checkConfig, type InputConfig } from "./config.js";
import type { BeadDefinition } from "./define-bead.js";
import type { KeyHandler } from "./key-handler.js";
import type { RunReader, SlotNames } from "./reading.js";
import type { Shorthand } from "./shorthand.js";

// Plugins: everything one feature of an input needs, written, installed and
// removed as one unit (ADR 0029), and how a plugin list combines into one
// config (ADR 0030).

/**
 * A bead definition of any bead type. `render` and `read` take the bead
 * they're given as a parameter, so a definition of one bead type isn't a
 * `BeadDefinition` of every bead type: this one accepts them all.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any bead type's
export type AnyBeadDefinition = BeadDefinition<any, any, any>;

/**
 * An item of a first-match list, which can be marked `fallback: true` to be
 * tried after every item that isn't, such as a catch-all (ADR 0030).
 */
export type WithFallback<T> = T & { fallback?: boolean };

/**
 * What a plugin brings to an input: everything one feature needs. In the
 * first-match lists (key handlers, parselets and run readers), the item listed
 * first wins over the plugin's others.
 */
export interface PluginContents<
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
> {
  /** Its bead types, each with how it's drawn and read aloud. */
  beads?: Beads;
  shorthands?: readonly Shorthand[];
  keyHandlers?: readonly WithFallback<KeyHandler>[];
  parselets?: readonly WithFallback<StructsParselet>[];
  runReaders?: readonly WithFallback<RunReader>[];
  /**
   * The names of the plugins this one needs. A missing one is an error: it's
   * never added.
   */
  requires?: readonly string[];
  /**
   * Overrides of how bead types are drawn or read aloud, its own or other
   * plugins'. Plugins' overrides apply in plugin order, then the input
   * author's. Type them with `satisfies Overrides<…>`.
   */
  overrides?: UntypedOverrides;
  /**
   * The custom property its stylesheet defines, if it ships one. CSS stays
   * out of plugins (ADR 0029): a plugin package ships a stylesheet for the
   * input author to import, and in development a mounted input warns, naming
   * the plugin, when this property isn't set on it.
   *
   * The convention, so plugins' styles never collide:
   *
   * - The stylesheet sets `--<scope>-plugin-<name>` on `[data-math-input]`,
   *   to any value, and nothing else sets it:
   *   `[data-math-input] { --acme-plugin-star: loaded; }` for `acme/star`.
   *   Built-ins use the scope `math`, as in `--math-plugin-fractions`.
   * - Its class names take its bead type's namespace, `acme-star-…`, and so
   *   do the custom properties it tunes its numbers with, read as
   *   `var(--acme-star-<thing>, default)`. Built-ins keep `math-`.
   */
  stylesheet?: string;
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
 * A replacement for how one bead type is drawn (`render`) or read aloud
 * (`read`), typed from its definition. Each replaces the whole of the
 * original; spread the original to change part of it.
 */
export interface BeadOverride<Bead extends AnyBeadDefinition> {
  render?: Bead["render"];
  read?: Bead["read"];
}

/**
 * An override of a bead type TypeScript doesn't know: its slots aren't
 * checked.
 */
export interface UntypedBeadOverride {
  render?: AnyBeadDefinition["render"];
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
 * Overrides of how bead types are drawn or read aloud, keyed by bead type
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
 * A plugin whose beads need styles ships a stylesheet beside it, never
 * imported by the plugin's module, and names the custom property the
 * stylesheet sets in `stylesheet`, so the input can warn when it's missing:
 * see `PluginContents.stylesheet` for the naming convention.
 */
export function definePlugin<
  const Name extends string,
  const Beads extends readonly AnyBeadDefinition[] = readonly [],
  Options extends object | undefined = undefined,
>(
  name: Name,
  makeFn: (options?: Options) => PluginContents<Beads>,
): PluginFactory<Name, Options, Beads> {
  const factory = (
    options?: Options,
  ): MathPlugin<Name, Beads, readonly []> => ({
    ...makeFn(options),
    name,
  });
  Object.defineProperty(factory, "name", { value: name });
  return factory as PluginFactory<Name, Options, Beads>;
}

/** A plugin factory of any plugin, preset or not. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
export type AnyPluginFactory = PluginFactory<string, any, any, any>;

/**
 * A preset's options: for each of its plugins, by name, `false` turns it off
 * and an object is passed to its factory.
 */
export type PresetOptions<Factories extends readonly AnyPluginFactory[]> = {
  [Factory in Factories[number] as Factory["name"]]?:
    false | Exclude<Parameters<Factory>[0], undefined>;
};

/** The plugins a preset's factories make, in order. */
export type PresetPlugins<Factories extends readonly AnyPluginFactory[]> = {
  readonly [Index in keyof Factories]: ReturnType<Factories[Index]>;
};

/**
 * Defines a preset: a plugin made of the plugins `factories` make, in that
 * order, which brings nothing of its own. Its options are generated from its
 * plugins': `defaults({ greek: false, fractions: { slashKey: false } })`
 * turns `greek` off and passes `{ slashKey: false }` to `fractions`. Turning
 * a plugin off removes everything it brings.
 */
export function definePreset<
  const Name extends string,
  const Factories extends readonly AnyPluginFactory[],
>(
  name: Name,
  factories: Factories,
): PluginFactory<
  Name,
  PresetOptions<Factories>,
  readonly [],
  PresetPlugins<Factories>
> {
  const factory = (options: PresetOptions<Factories> = {}): MathPlugin => {
    const byName = options as Record<string, object | false | undefined>;
    const plugins = factories.flatMap((pluginFactory) => {
      const pluginOptions = byName[pluginFactory.name];
      return pluginOptions === false ? [] : [pluginFactory(pluginOptions)];
    });
    return { name, plugins };
  };
  Object.defineProperty(factory, "name", { value: name });
  return factory as unknown as PluginFactory<
    Name,
    PresetOptions<Factories>,
    readonly [],
    PresetPlugins<Factories>
  >;
}

/**
 * Puts `plugin` in the place of the earlier plugin named `target`, at any
 * depth inside presets, under that name: `replace(fractions({ slashKey:
 * false }))` reconfigures the `fractions` plugin inside `defaults()`, and
 * `replace(myFractions(), "fractions")` swaps in another plugin. Resolving
 * the list throws if no earlier plugin has that name.
 */
export function replace<
  Name extends string,
  Beads extends readonly AnyBeadDefinition[],
  Plugins extends readonly AnyPlugin[],
  const Target extends string = Name,
>(
  plugin: MathPlugin<Name, Beads, Plugins>,
  target?: Target,
): MathPlugin<Target, Beads, Plugins> {
  return {
    ...plugin,
    name: target ?? plugin.name,
    replaces: true,
  } as MathPlugin<Target, Beads, Plugins>;
}

/**
 * Gives `plugin` another name, as when two plugins in one input would
 * otherwise share one.
 */
export function rename<
  Beads extends readonly AnyBeadDefinition[],
  Plugins extends readonly AnyPlugin[],
  const Name extends string,
>(
  plugin: MathPlugin<string, Beads, Plugins>,
  name: Name,
): MathPlugin<Name, Beads, Plugins> {
  return { ...plugin, name };
}

/**
 * Combines a plugin list into one config: every plugin's bead types, key
 * handlers, shorthands, parselets and run readers. Presets are flattened into
 * their plugins, in order, and each `replace(…)` takes its target's place.
 * The list is the whole list: nothing is added to it. Key handlers, parselets and run readers are
 * in priority order (ADR 0030): a later plugin's win, and within a plugin the
 * one listed first; those marked `fallback` come after all others, by the
 * same rule. Shorthands are in the same order, so a later plugin's wins a
 * tie. The help screen lists them in plugin order (`helpOrder`), and
 * `stylesheets` names each plugin's stylesheet property. Throws if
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
export function resolvePlugins<Plugins extends readonly MathPlugin[]>(
  list: Plugins,
  overrides?: NoInfer<Overrides<Plugins>>,
): InputConfig {
  const tree = placeAll(list);
  const plugins = leaves(tree);
  checkPlugins(allPlugins(tree), plugins);
  const parselets = byPriority(plugins, (plugin) => plugin.parselets);
  const config: InputConfig = {
    beadTypes: overridden(
      plugins.flatMap((plugin) => plugin.beads ?? []),
      [
        ...plugins.map((plugin) => plugin.overrides),
        overrides as UntypedOverrides | undefined,
      ],
    ),
    keyHandlers: byPriority(plugins, (plugin) => plugin.keyHandlers),
    shorthands: byPriority(plugins, (plugin) => plugin.shorthands),
    // With no parselets, the contents are never parsed.
    ...(parselets.length > 0 && { parselets }),
    runReaders: byPriority(plugins, (plugin) => plugin.runReaders),
    stylesheets: plugins.flatMap(({ name, stylesheet }) =>
      stylesheet === undefined ? [] : [{ plugin: name, property: stylesheet }],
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
  const suggestion = closest(name, names);
  return new Error(
    `An override names the bead type "${name}", which no plugin defines.` +
      (suggestion === undefined ? "" : ` Did you mean "${suggestion}"?`),
  );
}

/**
 * One list from every plugin's, in priority order: later plugins first,
 * each plugin's items in its order, and fallbacks after all others.
 */
function byPriority<T extends object>(
  plugins: readonly MathPlugin[],
  list: (plugin: MathPlugin) => readonly T[] | undefined,
): T[] {
  const items = [...plugins].reverse().flatMap((plugin) => list(plugin) ?? []);
  return [
    ...items.filter((item) => !isFallback(item)),
    ...items.filter(isFallback),
  ];
}

function isFallback(item: object): boolean {
  return "fallback" in item && item.fallback === true;
}

/** A plugin in the list, with a preset's plugins below it. */
interface PluginNode {
  plugin: MathPlugin;
  children: PluginNode[];
}

/**
 * Arranges a plugin list into a tree, presets' plugins below them, with each
 * replacement in its target's place.
 */
function placeAll(list: readonly MathPlugin[]): PluginNode[] {
  const tree: PluginNode[] = [];
  const place = (plugin: MathPlugin, into: PluginNode[]): void => {
    const node: PluginNode = { plugin, children: [] };
    if (plugin.replaces) {
      const target = find(tree, plugin.name);
      if (!target) throw missingTarget(plugin.name, allPlugins(tree));
      target.list[target.index] = node;
    } else {
      into.push(node);
    }
    for (const child of plugin.plugins ?? []) place(child, node.children);
  };
  for (const plugin of list) place(plugin, tree);
  return tree;
}

function find(
  nodes: PluginNode[],
  name: string,
): { list: PluginNode[]; index: number } | undefined {
  for (const [index, node] of nodes.entries()) {
    if (node.plugin.name === name) return { list: nodes, index };
    const found = find(node.children, name);
    if (found) return found;
  }
  return undefined;
}

/** Every plugin in the tree, presets included, in order. */
function allPlugins(nodes: readonly PluginNode[]): MathPlugin[] {
  return nodes.flatMap((node) => [node.plugin, ...allPlugins(node.children)]);
}

/** The plugins that aren't presets, in order: what an input is made of. */
function leaves(nodes: readonly PluginNode[]): MathPlugin[] {
  return nodes.flatMap((node) =>
    node.plugin.plugins ? leaves(node.children) : [node.plugin],
  );
}

function missingTarget(target: string, earlier: readonly MathPlugin[]): Error {
  const suggestion = closest(
    target,
    earlier.map(({ name }) => name),
  );
  return new Error(
    `replace(…) found no earlier plugin named "${target}" to take the ` +
      `place of.` +
      (suggestion === undefined ? "" : ` Did you mean "${suggestion}"?`),
  );
}

/** The name nearest `name` by edit distance, if any is near enough. */
function closest(name: string, names: readonly string[]): string | undefined {
  let best: string | undefined;
  let bestDistance = Math.max(2, Math.floor(name.length / 2)) + 1;
  for (const candidate of names) {
    const distance = editDistance(name, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** Levenshtein distance: the fewest one-character edits from a to b. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (const [i, charA] of [...a].entries()) {
    const current = [i + 1];
    for (const [j, charB] of [...b].entries()) {
      current.push(
        Math.min(
          previous[j + 1]! + 1,
          current[j]! + 1,
          previous[j]! + (charA === charB ? 0 : 1),
        ),
      );
    }
    previous = current;
  }
  return previous[b.length]!;
}

/**
 * Checks names across every plugin, presets included, and bead types and
 * requirements across the plugins an input is made of.
 */
function checkPlugins(
  all: readonly MathPlugin[],
  plugins: readonly MathPlugin[],
): void {
  const names = new Set<string>();
  for (const { name } of all) {
    if (names.has(name)) {
      throw new Error(
        `Two plugins are named "${name}". Use replace(…) to put one in the ` +
          `other's place, or rename(…) to keep both.`,
      );
    }
    names.add(name);
  }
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
