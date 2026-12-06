// User preferences (ADR 0018): choices the user makes while using the input,
// each kept in its own preference store outside the input.

/**
 * AI-GENERATED DESCRIPTION: How much an announcement or a reading says,
 * following MathSpeak's three levels, from most to least.
 */
export type Verbosity = "verbose" | "brief" | "superbrief";

// User preferences: ADR 0018.
/**
 * AI-GENERATED DESCRIPTION: The user preferences, each with the type of its
 * value.
 *
 * The user can change these for themselves while using the input, on the
 * help screen. The input author sets where each starts and which values are
 * allowed with {@link PreferenceOptions}.
 */
export interface Preferences {
  /**
   * AI-GENERATED DESCRIPTION: How much announcements and readings say.
   * Defaults to `"verbose"`.
   */
  verbosity: Verbosity;
  // ADR 0014; Shift+arrows: ADR 0006.
  /**
   * AI-GENERATED DESCRIPTION: How Left and Right move through a bead's slots.
   * Defaults to `"layout"`.
   *
   * With `"layout"`, they move along rows as the slots are drawn: past the
   * edge of a slot they go to the next present slot in the same row, or out
   * beside the bead, and they enter a column at its first present child.
   * With `"reading-order"`, they visit every position in reading order:
   * past the edge of a slot they go to the next present slot in reading
   * order, and they enter a bead at its first slot, or its last when coming
   * from the right.
   *
   * Either way, Up and Down move by where things are drawn, and Left or Right
   * collapses a slot range to its first or last slot in reading order.
   * Shift+Left and Shift+Right leave the anchor's slot in reading order, then
   * move along rows while the head is in another slot of the same bead.
   */
  arrowMovementStyle: "layout" | "reading-order";
  /**
   * AI-GENERATED DESCRIPTION: What Backspace and Delete do next to a bead and
   * at the edge of a slot. Defaults to `"delete"`.
   *
   * With `"delete"`, they delete the bead next to the caret, and at the edge
   * of a slot they unwrap the bead, keeping its slots' contents in reading
   * order. With `"move"`, they move the caret: into the bead's nearest slot,
   * to the next slot, or out beside the bead. Either way, they delete a
   * bead whose slots are all empty, and remove an empty optional slot or slot
   * array item.
   */
  backspaceAndDelete: "delete" | "move";
  /**
   * AI-GENERATED DESCRIPTION: Whether Up and Down move the caret to the start
   * or end of the contents when there's nothing above or below to move to.
   * When `false`, the default, they leave the caret where it is.
   */
  upDownToEdges: boolean;
}

/** AI-GENERATED DESCRIPTION: The name of one user preference. */
export type PreferenceName = keyof Preferences;

/**
 * AI-GENERATED DESCRIPTION: Every value each user preference can take, the
 * default first, in the order a help screen lists them.
 */
export const preferenceValues: {
  readonly [K in PreferenceName]: readonly Preferences[K][];
} = {
  verbosity: ["verbose", "brief", "superbrief"],
  arrowMovementStyle: ["layout", "reading-order"],
  backspaceAndDelete: ["delete", "move"],
  upDownToEdges: [false, true],
};

/**
 * AI-GENERATED DESCRIPTION: The value each user preference starts at when the
 * input author doesn't choose one.
 */
export const defaultPreferences: Readonly<Preferences> = {
  verbosity: "verbose",
  arrowMovementStyle: "layout",
  backspaceAndDelete: "delete",
  upDownToEdges: false,
};

// ADR 0018.
/**
 * AI-GENERATED DESCRIPTION: Where the current value of one user preference is
 * kept, outside any input, such as in memory or in `localStorage`.
 *
 * Inputs given the same store share the preference, and other code on the
 * page can read, change and watch it too. The store holds the user's choice
 * as it is, which a given input may not allow; see
 * {@link effectivePreference}.
 */
export interface PreferenceStore<T> {
  /**
   * AI-GENERATED DESCRIPTION: Returns the stored value, or `undefined` if
   * there's none. It can be any value, such as one saved by an older version
   * of the page, so it's typed `unknown`.
   */
  get(): unknown;
  /**
   * AI-GENERATED DESCRIPTION: Changes the stored value and calls every
   * listener.
   */
  set(value: T): void;
  /**
   * AI-GENERATED DESCRIPTION: Calls `listener` whenever the stored value
   * changes. Returns a function that stops it.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * AI-GENERATED DESCRIPTION: What the input author chooses for one user
 * preference. Every entry is optional.
 *
 * To fix a preference so the user can't change it, allow only one value:
 * `{ allowed: ["brief"] }`.
 */
export interface PreferenceOption<T> {
  /**
   * AI-GENERATED DESCRIPTION: The value to use until the user chooses one
   * this input allows. Defaults to the value in {@link defaultPreferences} if
   * it's allowed, or else the first allowed value.
   */
  start?: T;
  /**
   * AI-GENERATED DESCRIPTION: The values the user may choose from. Defaults
   * to all of them.
   */
  allowed?: readonly T[];
  /**
   * AI-GENERATED DESCRIPTION: Where the user's choice is kept. Pass the same
   * store to several inputs to share the preference between them.
   */
  store?: PreferenceStore<T>;
}

/**
 * AI-GENERATED DESCRIPTION: What the input author chooses for each user
 * preference, by name. A preference left out keeps its defaults.
 *
 * @example
 * ```ts
 * import type { PreferenceOptions } from "@math-libraries/input";
 *
 * const preferences: PreferenceOptions = {
 *   verbosity: { start: "brief" },
 *   backspaceAndDelete: { allowed: ["delete"] },
 * };
 * ```
 */
export type PreferenceOptions = {
  [K in PreferenceName]?: PreferenceOption<Preferences[K]>;
};

/**
 * AI-GENERATED DESCRIPTION: A user preference's starting value and allowed
 * values with the defaults filled in, as {@link resolvePreference} returns
 * them.
 */
export interface PreferenceChoices<T> {
  /** AI-GENERATED DESCRIPTION: The value used until the user chooses one. */
  start: T;
  /** AI-GENERATED DESCRIPTION: The values the user may choose from. */
  allowed: readonly T[];
}

/**
 * AI-GENERATED DESCRIPTION: Fills in the defaults of a
 * {@link PreferenceOption}, giving the preference's starting value and
 * allowed values.
 *
 * @throws If `option.allowed` is empty, or if `option.start` isn't one of
 *   the allowed values.
 */
export function resolvePreference<K extends PreferenceName>(
  name: K,
  option: Omit<PreferenceOption<Preferences[K]>, "store"> = {},
): PreferenceChoices<Preferences[K]> {
  const allowed = option.allowed ?? preferenceValues[name];
  if (allowed.length === 0) {
    throw new Error(
      `No value is allowed for the user preference ${name}. Allow at least one, or leave out allowed to allow them all.`,
    );
  }
  const fallback = defaultPreferences[name];
  const start =
    option.start ?? (allowed.includes(fallback) ? fallback : allowed[0]!);
  if (!allowed.includes(start)) {
    throw new Error(
      `The user preference ${name} starts at ${JSON.stringify(start)}, which isn't allowed. Add it to allowed, or start at one of ${allowed.map((v) => JSON.stringify(v)).join(", ")}.`,
    );
  }
  return { start, allowed };
}

/**
 * AI-GENERATED DESCRIPTION: The value an input uses for a preference: the
 * stored value if the input allows it, and otherwise the starting value.
 *
 * A store can hold a value one input allows and another doesn't, and the
 * input never overwrites it. A help screen should show this value, not the
 * stored one.
 */
export function effectivePreference<T>(
  stored: unknown,
  { start, allowed }: PreferenceChoices<T>,
): T {
  return (allowed as readonly unknown[]).includes(stored)
    ? (stored as T)
    : start;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a {@link PreferenceStore} that keeps its
 * value in memory, starting at `initial`, or with no value when it's left
 * out. The value is lost when the page is closed.
 */
export function memoryPreferenceStore<T>(initial?: T): PreferenceStore<T> {
  let value: unknown = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      value = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
