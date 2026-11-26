import { didYouMean } from "./did-you-mean.js";

// Composing named parts: what an input's plugins and a grammar's pieces have
// in common. Each part has a name unique in its list, is made by a factory
// called with at most one options object, and may be a preset made of other
// parts. A later part replaces an earlier one by name, and a list of parts
// combines into one priority-ordered list of items (ADR 0030 of the input
// package).

/**
 * A part of a list that combines into one, such as a plugin or a grammar
 * piece: a name unique in the list, and whether it takes the place of an
 * earlier part with that name (see `replace`).
 */
export interface Composable<Name extends string = string> {
  readonly name: Name;
  /**
   * Set by `replace`: this part takes the place of the earlier part with its
   * name.
   */
  readonly replaces?: true;
}

/**
 * An item of a first-match list, which can be marked `fallback: true` to be
 * tried after every item that isn't, such as a catch-all.
 */
export type WithFallback<T> = T & { fallback?: boolean };

/**
 * Makes a part, configured by at most one options object. It carries the
 * part's name.
 */
export interface ComposableFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
  Made extends Composable<Name> = Composable<Name>,
> {
  (options?: Options): Made;
  readonly name: Name;
}

/** A factory of any part. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
export type AnyComposableFactory = ComposableFactory<string, any, any>;

/**
 * A preset's options: for each of its parts, by name, `false` turns it off,
 * `true` keeps it with no options, as leaving it out does, and an object is
 * passed to its factory.
 */
export type PresetOptions<Factories extends readonly AnyComposableFactory[]> = {
  [Factory in Factories[number] as Factory["name"]]?:
    boolean | Exclude<Parameters<Factory>[0], undefined>;
};

/**
 * Gives a factory its part's name, as its own `name`, so presets' options
 * and error messages can name it.
 */
export function nameFactory<Factory extends (options?: never) => unknown>(
  name: string,
  factory: Factory,
): Factory {
  Object.defineProperty(factory, "name", { value: name });
  return factory;
}

/** Marks a factory made by `offByDefault`. */
const offByDefaultMark = Symbol("offByDefault");

/**
 * The same factory, marked so a preset that lists it leaves its part out
 * unless the preset's options name it: `true` or an options object turns it
 * on, and leaving it out or `false` keeps it off.
 */
export function offByDefault<Factory extends AnyComposableFactory>(
  factory: Factory,
): Factory {
  const marked = nameFactory(factory.name, ((options?: never) =>
    factory(options)) as Factory);
  Object.defineProperty(marked, offByDefaultMark, { value: true });
  return marked;
}

/**
 * The parts a preset's factories make with the preset's options, in order:
 * one turned off with `false` is left out, `true` makes it with no options,
 * and an object is passed to its factory. One marked `offByDefault` is left
 * out unless its options are `true` or an object.
 */
export function presetParts<Made>(
  factories: readonly ((options?: never) => Made)[],
  options: object = {},
): Made[] {
  const byName = options as Record<string, object | boolean | undefined>;
  return factories.flatMap((factory) => {
    const partOptions = byName[factory.name];
    if (partOptions === false) return [];
    if (partOptions === undefined && offByDefaultMark in factory) return [];
    return [factory((partOptions === true ? undefined : partOptions) as never)];
  });
}

/**
 * Puts `part` in the place of the earlier part named `target`, at any depth
 * inside presets, under that name: `replace(fractions({ slashKey: false }))`
 * reconfigures the `fractions` plugin inside `defaults()`, and
 * `replace(myFractions(), "fractions")` swaps in another one. Combining the
 * list throws if no earlier part has that name.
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
 * Gives `part` another name, as when two parts in one list would otherwise
 * share one.
 */
export function rename<Part extends Composable, const Name extends string>(
  part: Part,
  name: Name,
): Omit<Part, "name"> & { readonly name: Name } {
  return { ...part, name } as never;
}

/** How to read a list of parts, and what to call them in error messages. */
export interface PartsOf<Part extends Composable> {
  /** A preset's parts, in order, or nothing for a part that isn't one. */
  parts(part: Part): readonly Part[] | undefined;
  /** What a part is called in error messages: "plugin". */
  noun: string;
}

/** A list of parts, flattened. */
export interface FlattenedParts<Part extends Composable> {
  /** Every part, presets included, in order. */
  all: Part[];
  /** The parts that aren't presets, in order: what the list is made of. */
  leaves: Part[];
}

/**
 * Flattens a list of parts: presets into their parts, in order, with each
 * `replace(…)` in its target's place. Throws if two parts share a name,
 * presets included, or if a replacement has no earlier part to replace.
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
 * One list from every part's, in priority order: later parts first, each
 * part's items in its order, and fallbacks after all others, by the same
 * rule.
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
