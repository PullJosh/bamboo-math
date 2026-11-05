import type { StructsParselet } from "@math-libraries/beads";
import type { InputConfig } from "./config.js";
import type { BeadDefinition } from "./define-bead.js";
import type { KeyHandler } from "./key-handler.js";
import type { RunReader } from "./reading.js";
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
}

/**
 * A plugin, as a plugin factory makes it: a name, unique in the input, and
 * what it brings. Its type carries the bead definitions it brings.
 */
export interface MathPlugin<
  Name extends string = string,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
> extends PluginContents<Beads> {
  readonly name: Name;
}

/**
 * Makes a plugin, configured by at most one options object. It carries the
 * plugin's name.
 */
export interface PluginFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
  Beads extends readonly AnyBeadDefinition[] = readonly AnyBeadDefinition[],
> {
  (options?: Options): MathPlugin<Name, Beads>;
  readonly name: Name;
}

/**
 * Defines a plugin, made by calling the factory this returns, even with no
 * options: `star()`. `makeFn` takes the options the factory is called with,
 * if any, and returns what the plugin brings. Options configure behavior,
 * never how a bead type is drawn or read aloud.
 */
export function definePlugin<
  const Name extends string,
  const Beads extends readonly AnyBeadDefinition[] = readonly [],
  Options extends object | undefined = undefined,
>(
  name: Name,
  makeFn: (options?: Options) => PluginContents<Beads>,
): PluginFactory<Name, Options, Beads> {
  const factory = (options?: Options): MathPlugin<Name, Beads> => ({
    ...makeFn(options),
    name,
  });
  Object.defineProperty(factory, "name", { value: name });
  return factory as PluginFactory<Name, Options, Beads>;
}

/**
 * Combines a plugin list into one config: every plugin's bead types, key
 * handlers, shorthands, parselets and run readers. The list is the whole
 * list: nothing is added to it. Key handlers, parselets and run readers are
 * in priority order (ADR 0030): a later plugin's win, and within a plugin the
 * one listed first; those marked `fallback` come after all others, by the
 * same rule. Shorthands are in the same order, so a later plugin's wins a
 * tie. The help screen lists them in plugin order (`helpOrder`). Throws if
 * two plugins share a name, if two
 * bead types do, or if a plugin requires one that isn't in the list.
 */
export function resolvePlugins(plugins: readonly MathPlugin[]): InputConfig {
  checkPlugins(plugins);
  return {
    beadTypes: plugins.flatMap((plugin) => plugin.beads ?? []),
    keyHandlers: byPriority(plugins, (plugin) => plugin.keyHandlers),
    shorthands: byPriority(plugins, (plugin) => plugin.shorthands),
    parselets: byPriority(plugins, (plugin) => plugin.parselets),
    runReaders: byPriority(plugins, (plugin) => plugin.runReaders),
    helpOrder: {
      keyHandlers: plugins.flatMap((plugin) => plugin.keyHandlers ?? []),
      shorthands: plugins.flatMap((plugin) => plugin.shorthands ?? []),
    },
  };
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

function checkPlugins(plugins: readonly MathPlugin[]): void {
  const names = new Set<string>();
  for (const { name } of plugins) {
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
