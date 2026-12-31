// Composing grammar pieces: each piece has a name unique in its grammar, is
// made by a factory called with at most one options object, and may be a
// preset made of other pieces. A list of pieces combines into one
// priority-ordered list of parselets, where later pieces win (ADR 0030 of the
// input package). Input keeps its own copy for its plugins (root ADR 0004).

/**
 * A named part of a list that combines into one,
 * such as an input's plugin or a grammar piece. Parts can be presets made of
 * other parts.
 */
export interface Composable<Name extends string = string> {
  /**
   * The part's name. No two parts in a list may
   * share one, counting the parts inside presets.
   */
  readonly name: Name;
}

/**
 * Adds an optional `fallback` field to `T`. An item with `fallback: true`, such
 * as a catch-all, is tried only after every item without it.
 */
export type WithFallback<T> = T & { fallback?: boolean };

/**
 * A function that makes a part from an optional
 * options object, with the part's name as its own `name`. A preset uses the
 * name to find each part's options. Give a function its name with
 * {@link nameFactory}.
 */
export interface ComposableFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
  Made extends Composable<Name> = Composable<Name>,
> {
  (options?: Options): Made;
  /** The name of the parts it makes. */
  readonly name: Name;
}

/**
 * A {@link ComposableFactory} with any name,
 * options and part type, for lists of mixed factories.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
export type AnyComposableFactory = ComposableFactory<string, any, any>;

/**
 * `PresetOptions` is the type of the options you pass to a preset, which is a
 * ready-made bundle of smaller parts. {@link defaultGrammar}, for example,
 * bundles the parsing rules for numbers, fractions, matrices and more. The
 * options have one key for each part, named after it, so you can turn parts off
 * or configure them.
 *
 * For each part, you can pass:
 *
 * - `false` to leave it out.
 * - `true` to include it with its own default options.
 * - An object to include it with those options.
 *
 * If you leave a part's key out, the preset decides. Most parts are included,
 * but a preset can have some turned off until you pass `true`.
 *
 * You rarely write this type yourself. It's what makes your editor suggest the
 * right keys when you call a preset.
 *
 * @typeParam Factories The functions that make the preset's parts, as a tuple
 *   type.
 *
 * @example
 * ```ts
 * import { defaultGrammar, resolveGrammar } from "@bamboo-math/strands";
 *
 * const grammar = resolveGrammar([
 *   defaultGrammar({ matrices: false, names: { symbols: ["cost"] } }),
 * ]);
 * ```
 */
export type PresetOptions<Factories extends readonly AnyComposableFactory[]> = {
  [Factory in Factories[number] as Factory["name"]]?:
    boolean | Exclude<Parameters<Factory>[0], undefined>;
};

/**
 * Sets `factory.name` to `name` and returns
 * `factory`, so presets can find its options and error messages can name it.
 * Use it when the function's own name isn't the part's name.
 */
export function nameFactory<Factory extends (options?: never) => unknown>(
  name: string,
  factory: Factory,
): Factory {
  Object.defineProperty(factory, "name", { value: name });
  return factory;
}

/**
 * Calls each of a preset's factories with that
 * part's options and returns the parts, in the order of `factories`.
 *
 * Each part's option is looked up by factory name, first in `options` and
 * then in `defaults`. `false` leaves the part out, and `true` or no option
 * makes it with no options. An object is passed to the factory. A preset
 * turns a part off by default with `{ name: false }` in `defaults`, and a
 * caller turns it back on with `{ name: true }`.
 *
 * @param options The options the preset was called with, shaped like
 *   {@link PresetOptions}.
 * @param defaults The preset's own options for parts the caller didn't
 *   mention.
 */
export function presetParts<Made>(
  factories: readonly ((options?: never) => Made)[],
  options: object = {},
  defaults: object = {},
): Made[] {
  type ByName = Record<string, object | boolean | undefined>;
  const given = options as ByName;
  const fallback = defaults as ByName;
  return factories.flatMap((factory) => {
    const partOptions = given[factory.name] ?? fallback[factory.name];
    if (partOptions === false) return [];
    return [factory((partOptions === true ? undefined : partOptions) as never)];
  });
}

/**
 * Tells {@link flattenParts} how to find a preset's
 * parts and what to call a part in error messages.
 */
export interface PartsOf<Part extends Composable> {
  /**
   * The parts of a preset, in order, or
   * `undefined` for a part that isn't a preset.
   */
  parts(part: Part): readonly Part[] | undefined;
  /**
   * What a part is called in error messages, such
   * as `"plugin"`.
   */
  noun: string;
}

/** What {@link flattenParts} returns. */
export interface FlattenedParts<Part extends Composable> {
  /**
   * Every part, presets included, each preset
   * followed by its parts.
   */
  all: Part[];
  /**
   * The parts that aren't presets, in order. These
   * are what the combined list is made of.
   */
  leaves: Part[];
}

/**
 * Expands the presets in a list of parts into
 * their parts, in order.
 *
 * @throws {Error} If two parts share a name, counting presets and the parts
 *   inside them.
 */
export function flattenParts<Part extends Composable>(
  list: readonly Part[],
  of: PartsOf<Part>,
): FlattenedParts<Part> {
  const tree = placeAll(list, of);
  const all = allParts(tree);
  const names = new Set<string>();
  for (const { name } of all) {
    if (names.has(name)) {
      throw new Error(
        `Two ${of.noun}s are named "${name}". To use your own in place of ` +
          `a preset's, leave the preset's out with \`false\` in its options.`,
      );
    }
    names.add(name);
  }
  return { all, leaves: leaves(tree, of) };
}

/**
 * Joins the items each part contributes, such as
 * parselets or key handlers, into one list in the order they should be tried.
 *
 * Items from later parts come first, so a part added later wins over an
 * earlier one. Within a part, items keep their order. Items marked
 * `fallback: true` go after all the others, ordered by the same rule.
 *
 * @param list Returns the items a part contributes, if any.
 */
export function inPriorityOrder<Part, Item extends object>(
  parts: readonly Part[],
  list: (part: Part) => readonly Item[] | undefined,
): Item[] {
  const items = [...parts].reverse().flatMap((part) => list(part) ?? []);
  return [
    ...items.filter((item) => !isFallback(item)),
    ...items.filter(isFallback),
  ];
}

function isFallback(item: object): boolean {
  return "fallback" in item && item.fallback === true;
}

/**
 * A part in the list, with a preset's parts below it.
 */
interface PartNode<Part> {
  part: Part;
  children: PartNode<Part>[];
}

/**
 * Arranges a list into a tree, presets' parts below
 * them.
 */
function placeAll<Part extends Composable>(
  list: readonly Part[],
  of: PartsOf<Part>,
): PartNode<Part>[] {
  const tree: PartNode<Part>[] = [];
  const place = (part: Part, into: PartNode<Part>[]): void => {
    const node: PartNode<Part> = { part, children: [] };
    into.push(node);
    for (const child of of.parts(part) ?? []) place(child, node.children);
  };
  for (const part of list) place(part, tree);
  return tree;
}

function allParts<Part>(nodes: readonly PartNode<Part>[]): Part[] {
  return nodes.flatMap((node) => [node.part, ...allParts(node.children)]);
}

function leaves<Part extends Composable>(
  nodes: readonly PartNode<Part>[],
  of: PartsOf<Part>,
): Part[] {
  return nodes.flatMap((node) =>
    of.parts(node.part) ? leaves(node.children, of) : [node.part],
  );
}
