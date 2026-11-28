import { didYouMean } from "./did-you-mean.js";

// Composing named parts: what an input's plugins and a grammar's pieces have
// in common. Each part has a name unique in its list, is made by a factory
// called with at most one options object, and may be a preset made of other
// parts. A later part replaces an earlier one by name, and a list of parts
// combines into one priority-ordered list of items (ADR 0030 of the input
// package).

/**
 * AI-GENERATED DESCRIPTION: A named part of a list that combines into one,
 * such as an input's plugin or a grammar piece. Parts can be presets made of
 * other parts.
 */
export interface Composable<Name extends string = string> {
  /**
   * AI-GENERATED DESCRIPTION: The part's name. No two parts in a list may
   * share one, counting the parts inside presets.
   */
  readonly name: Name;
  /**
   * AI-GENERATED DESCRIPTION: Set by {@link replace}. The part takes the
   * place of the earlier part with the same name instead of being added.
   */
  readonly replaces?: true;
}

/**
 * AI-GENERATED DESCRIPTION: An item of a list where the first match wins,
 * such as a list of parselets or key handlers. An item with `fallback: true`,
 * such as a catch-all, is tried after every item without it.
 */
export type WithFallback<T> = T & { fallback?: boolean };

/**
 * AI-GENERATED DESCRIPTION: A function that makes a part from an optional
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
  /** AI-GENERATED DESCRIPTION: The name of the parts it makes. */
  readonly name: Name;
}

/**
 * AI-GENERATED DESCRIPTION: A {@link ComposableFactory} with any name,
 * options and part type, for lists of mixed factories.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
export type AnyComposableFactory = ComposableFactory<string, any, any>;

/**
 * AI-GENERATED DESCRIPTION: The options a preset made from `Factories`
 * takes, with one optional key per part, named after the part.
 *
 * `false` leaves the part out and `true` makes it with no options. An object
 * is passed to the part's factory. Leaving the key out uses the preset's own
 * default for that part.
 */
export type PresetOptions<Factories extends readonly AnyComposableFactory[]> = {
  [Factory in Factories[number] as Factory["name"]]?:
    boolean | Exclude<Parameters<Factory>[0], undefined>;
};

/**
 * AI-GENERATED DESCRIPTION: Sets `factory.name` to `name` and returns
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
 * AI-GENERATED DESCRIPTION: Calls each of a preset's factories with that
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
 * AI-GENERATED DESCRIPTION: Marks `part` to take the place of the earlier
 * part named `target` when the list is combined, instead of being added. The
 * earlier part can be at any depth inside presets. `target` defaults to the
 * part's own name, and the part takes on `target` as its name.
 *
 * Combining the list throws if no earlier part has that name.
 *
 * @example
 * ```ts
 * import { defaults, fractions } from "@math-libraries/input";
 * import { replace } from "@math-libraries/strands";
 *
 * // Reconfigure the `fractions` plugin inside `defaults()`.
 * const plugins = [defaults(), replace(fractions({ slashKey: false }))];
 * ```
 */
export function replace<
  Part extends Composable,
  const Target extends string = Part["name"],
>(
  part: Part,
  target?: Target,
): Omit<Part, "name" | "replaces"> & {
  readonly name: Target;
  readonly replaces: true;
} {
  return { ...part, name: target ?? part.name, replaces: true } as never;
}

/**
 * AI-GENERATED DESCRIPTION: A copy of `part` with another name, so two parts
 * made by the same factory can both be in one list.
 */
export function rename<Part extends Composable, const Name extends string>(
  part: Part,
  name: Name,
): Omit<Part, "name"> & { readonly name: Name } {
  return { ...part, name } as never;
}

/**
 * AI-GENERATED DESCRIPTION: Tells {@link flattenParts} how to find a preset's
 * parts and what to call a part in error messages.
 */
export interface PartsOf<Part extends Composable> {
  /**
   * AI-GENERATED DESCRIPTION: The parts of a preset, in order, or
   * `undefined` for a part that isn't a preset.
   */
  parts(part: Part): readonly Part[] | undefined;
  /**
   * AI-GENERATED DESCRIPTION: What a part is called in error messages, such
   * as `"plugin"`.
   */
  noun: string;
}

/** AI-GENERATED DESCRIPTION: What {@link flattenParts} returns. */
export interface FlattenedParts<Part extends Composable> {
  /**
   * AI-GENERATED DESCRIPTION: Every part, presets included, each preset
   * followed by its parts.
   */
  all: Part[];
  /**
   * AI-GENERATED DESCRIPTION: The parts that aren't presets, in order. These
   * are what the combined list is made of.
   */
  leaves: Part[];
}

/**
 * AI-GENERATED DESCRIPTION: Expands the presets in a list of parts into
 * their parts, in order, putting each part marked by {@link replace} in its
 * target's place.
 *
 * @throws {Error} If two parts share a name, counting presets and the parts
 *   inside them, or if a replacement has no earlier part to replace. The
 *   message suggests a close name when there is one.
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
        `Two ${of.noun}s are named "${name}". Use replace(…) to put one in ` +
          `the other's place, or rename(…) to keep both.`,
      );
    }
    names.add(name);
  }
  return { all, leaves: leaves(tree, of) };
}

/**
 * AI-GENERATED DESCRIPTION: Joins the items each part contributes, such as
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

/** A part in the list, with a preset's parts below it. */
interface PartNode<Part> {
  part: Part;
  children: PartNode<Part>[];
}

/**
 * Arranges a list into a tree, presets' parts below them, with each
 * replacement in its target's place.
 */
function placeAll<Part extends Composable>(
  list: readonly Part[],
  of: PartsOf<Part>,
): PartNode<Part>[] {
  const tree: PartNode<Part>[] = [];
  const place = (part: Part, into: PartNode<Part>[]): void => {
    const node: PartNode<Part> = { part, children: [] };
    if (part.replaces) {
      const target = find(tree, part.name);
      if (!target) throw missingTarget(part.name, allParts(tree), of.noun);
      target.list[target.index] = node;
    } else {
      into.push(node);
    }
    for (const child of of.parts(part) ?? []) place(child, node.children);
  };
  for (const part of list) place(part, tree);
  return tree;
}

function find<Part extends Composable>(
  nodes: PartNode<Part>[],
  name: string,
): { list: PartNode<Part>[]; index: number } | undefined {
  for (const [index, node] of nodes.entries()) {
    if (node.part.name === name) return { list: nodes, index };
    const found = find(node.children, name);
    if (found) return found;
  }
  return undefined;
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

function missingTarget(
  target: string,
  earlier: readonly Composable[],
  noun: string,
): Error {
  return new Error(
    `replace(…) found no earlier ${noun} named "${target}" to take the ` +
      `place of.` +
      didYouMean(
        target,
        earlier.map(({ name }) => name),
      ),
  );
}
