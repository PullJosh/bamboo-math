// User preferences (ADR 0018): choices the user makes while using the input,
// each kept in its own preference store outside the input.

/** How much the input says: MathSpeak's three verbosities. */
export type Verbosity = "verbose" | "brief" | "superbrief";

/** The user preferences and their values. */
export interface Preferences {
  /** How much the input says. `"verbose"` by default. */
  verbosity: Verbosity;
  /**
   * What Left and Right follow (ADR 0014). With `"layout"`, the default,
   * they follow rows: past the edge of a slot they go to the next present
   * slot along the row that holds it, or else out beside the bead, and they
   * enter a column at its first present child. With `"reading-order"`, they
   * walk every position in reading order: past the edge of a slot they go to
   * the next present slot in reading order, and they enter a bead at its
   * first slot in reading order, or its last from the right. Shift+Left and
   * Shift+Right follow reading order out of the anchor's slot, then go along
   * rows while the head is in another slot of the bead (ADR 0006). Up and
   * Down are spatial either way, and either way Left and Right collapse a
   * slot range to its first or last slot in reading order.
   */
  arrowMovementStyle: "layout" | "reading-order";
  /**
   * What Backspace and Delete do beside a bead and at the edge of a slot.
   * With `"move"`, the default, they move the caret: into the bead's nearest
   * slot, to the neighbouring slot, or out beside the bead. With `"delete"`,
   * they delete the bead beside the caret, and unwrap the bead from the edge
   * of any of its slots, keeping its slots' contents in reading order. Either
   * way, they delete a bead whose slots are all empty, and remove an empty
   * optional slot or slot-array item.
   */
  backspaceAndDelete: "move" | "delete";
  /**
   * Whether Up and Down that no column takes move to the start and end of
   * the root strand. Otherwise, they leave the head where it is. Off by
   * default.
   */
  upDownToEdges: boolean;
}

/** The name of a user preference. */
export type PreferenceName = keyof Preferences;

/** Every value each user preference can take, the default first. */
export const preferenceValues: {
  readonly [K in PreferenceName]: readonly Preferences[K][];
} = {
  verbosity: ["verbose", "brief", "superbrief"],
  arrowMovementStyle: ["layout", "reading-order"],
  backspaceAndDelete: ["move", "delete"],
  upDownToEdges: [false, true],
};

/** Each user preference's built-in starting value. */
export const defaultPreferences: Readonly<Preferences> = {
  verbosity: "verbose",
  arrowMovementStyle: "layout",
  backspaceAndDelete: "move",
  upDownToEdges: false,
};

/**
 * Where one user preference's current value lives, outside the input: it can
 * be read, changed and watched, by the input and by anything else on the
 * page (ADR 0018). Inputs that share a store share the preference. The store
 * holds the user's raw choice, which an input may not allow; `get` may give
 * anything, such as a value saved by an older version of the page.
 */
export interface PreferenceStore<T> {
  /** The stored value, or `undefined` if there's none. */
  get(): unknown;
  /** Changes the stored value, telling every watcher. */
  set(value: T): void;
  /**
   * Calls `listener` whenever the stored value changes, until the returned
   * function is called.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * What the input author chooses for one user preference, every part
 * optional: where the user starts, which values they may choose from, and
 * the store that holds their choice. With one value allowed, the user can't
 * change it.
 */
export interface PreferenceOption<T> {
  /**
   * The value to use until the user chooses one this input allows. By
   * default, the built-in default if it's allowed, or else the first allowed
   * value.
   */
  start?: T;
  /** The values the user may choose from. By default, all of them. */
  allowed?: readonly T[];
  /** Where the user's choice is kept. */
  store?: PreferenceStore<T>;
}

/** What the input author chooses for each user preference. */
export type PreferenceOptions = {
  [K in PreferenceName]?: PreferenceOption<Preferences[K]>;
};

/** A user preference's starting value and allowed values, all filled in. */
export interface PreferenceChoices<T> {
  start: T;
  allowed: readonly T[];
}

/**
 * The starting value and allowed values a preference has with `option`,
 * filling in the defaults (see `PreferenceOption`). Throws if no value is
 * allowed or the starting value isn't allowed.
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
 * The value an input uses for a preference, given what's stored: the stored
 * value if the input allows it, and otherwise its starting value. The input
 * never writes back a value it couldn't use, so a help screen calls this to
 * show what the input actually uses rather than the user's raw choice.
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
 * A preference store that keeps its value in memory, starting with
 * `initial` if given. Inputs given the same store share the preference.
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
