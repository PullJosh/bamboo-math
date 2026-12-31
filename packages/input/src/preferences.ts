// User preferences (ADR 0018): choices the user makes while using the input,
// each kept in its own preference store outside the input.

/**
 * Controls how much a screen reader says when it reads math aloud. `"verbose"`
 * says the most, and is the default. `"brief"` and `"superbrief"` use shorter
 * words, for people who know the terms well.
 *
 * For example, the fraction 1/x is read as "StartFraction 1 Over x
 * EndFraction", "StartFrac 1 Over x EndFrac" or "Frac 1 Over x EndFrac". The
 * wording follows MathSpeak, a standard way of reading math aloud.
 *
 * Users can choose this for themselves in an input (see {@link Preferences}).
 * You can also pass it to {@link readStrand}.
 */
export type Verbosity = "verbose" | "brief" | "superbrief";

// User preferences: ADR 0018.
/**
 * Lists the settings that users can change for themselves in a math input, and
 * the type of each one's value. They're matters of taste or need, such as how
 * the arrow keys move and how much a screen reader says.
 *
 * Users change them on the input's help screen, which opens with Alt+Shift+H
 * (Option+Shift+H on a Mac). To set where a preference starts, or to limit what
 * users can choose, use {@link PreferenceOptions}.
 */
export interface Preferences {
  /**
   * How much a screen reader says when it reads the math or announces a change,
   * from `"verbose"` to `"superbrief"`. Defaults to `"verbose"`.
   */
  verbosity: Verbosity;
  // ADR 0014; Shift+arrows: ADR 0006.
  /**
   * How the Left and Right arrow keys move through structures such as
   * fractions. Defaults to `"layout"`.
   *
   * With `"layout"`, they follow how the math is drawn. At the end of a
   * numerator, Right leaves the fraction, because nothing is drawn to the right
   * of it. The denominator is reached with Down.
   *
   * With `"reading-order"`, they visit every place in the math, one after
   * another. At the end of a numerator, Right goes to the denominator, and then
   * out of the fraction.
   *
   * Either way, Up and Down follow how the math is drawn. When part of the math
   * is selected, Left and Right go to the start or end of the selection. With
   * Shift held, Left and Right extend the selection, the same way for both
   * values: past the end of the place where the selection began, they go to the
   * next one in reading order, and from there along rows.
   */
  arrowMovementStyle: "layout" | "reading-order";
  /**
   * What Backspace and Delete do when the caret is beside a structure such as a
   * fraction, or at the edge of a place inside one. Defaults to `"delete"`.
   *
   * With `"delete"`, Backspace just after the fraction 1/2 deletes the whole
   * fraction. At the start of its numerator or denominator, Backspace removes
   * the fraction but keeps what's in it, leaving `12`.
   *
   * With `"move"`, Backspace moves the caret in those cases, and deletes
   * nothing. Just after the fraction, it goes to the end of the denominator.
   * From the start of the denominator, it goes to the end of the numerator, and
   * from there it deletes the 1 as usual.
   *
   * Delete does the same in the other direction. With either value, an empty
   * structure is deleted, and so is an empty part that can be left out, such as
   * an empty exponent or an empty row. A sign such as ∫ stays when an empty
   * limit is deleted.
   */
  backspaceAndDelete: "delete" | "move";
  /**
   * Whether Up and Down go to the start or end of the math when there's nothing
   * above or below the caret. Defaults to `false`, which leaves the caret where
   * it is.
   */
  upDownToEdges: boolean;
  // ADR 0043.
  /**
   * The name of the way the user is editing the math, such as `"math"` for
   * drawn math or `"latex"` for typing LaTeX. The possible values are the names
   * of the input's `modes` (see {@link createInput}). Defaults to the first of
   * them.
   */
  editingMode: string;
}

/**
 * Names one of the settings that users can change for themselves in a math
 * input, such as `"verbosity"`. See {@link Preferences} for what each one does.
 */
export type PreferenceName = keyof Preferences;

/**
 * Every value each user preference can take, the
 * default first, in the order a help screen lists them. An input with `modes`
 * takes their names as the values of `editingMode` instead, and without
 * `modes`, those of `defaultModes`.
 */
export const preferenceValues: {
  readonly [K in PreferenceName]: readonly Preferences[K][];
} = {
  verbosity: ["verbose", "brief", "superbrief"],
  arrowMovementStyle: ["layout", "reading-order"],
  backspaceAndDelete: ["delete", "move"],
  upDownToEdges: [false, true],
  editingMode: ["math"],
};

/**
 * The value each user preference starts at when the
 * input author doesn't choose one.
 */
export const defaultPreferences: Readonly<Preferences> = {
  verbosity: "verbose",
  arrowMovementStyle: "layout",
  backspaceAndDelete: "delete",
  upDownToEdges: false,
  editingMode: "math",
};

// ADR 0018.
/**
 * Saves the value of one user preference, and tells whoever is listening when
 * it changes. Preferences are the settings that users change for themselves in
 * a math input, such as how much a screen reader says.
 *
 * You rarely need to think about this. By default, inputs save preferences in
 * the browser's `localStorage`, using {@link localStoragePreferenceStore}.
 * There's also {@link memoryPreferenceStore}, which forgets them when the page
 * closes. Write your own store to save them somewhere else, such as in the
 * user's account.
 *
 * To use a store, pass it in {@link PreferenceOptions}. Inputs with the same
 * store share the preference, and your own code can read, change and watch it
 * too. If the store holds a value that an input doesn't allow, that input uses
 * its starting value instead, and leaves the store as it is.
 *
 * @typeParam T - The type of the preference's value, such as {@link Verbosity}.
 *
 * @example
 * ```ts
 * import {
 *   memoryPreferenceStore,
 *   type PreferenceStore,
 *   type Verbosity,
 * } from "@bamboo-math/input";
 *
 * // Keeps the choice in memory, and also sends it to a server.
 * export function accountStore(saved: Verbosity): PreferenceStore<Verbosity> {
 *   const memory = memoryPreferenceStore(saved);
 *   return {
 *     ...memory,
 *     set(value) {
 *       memory.set(value);
 *       void fetch("/preferences", {
 *         method: "POST",
 *         body: JSON.stringify({ verbosity: value }),
 *       });
 *     },
 *   };
 * }
 * ```
 */
export interface PreferenceStore<T> {
  /**
   * Returns the saved value, or `undefined` if the user hasn't chosen one. An
   * input checks the value before using it, so it's fine to return something
   * out of date, such as a value saved by an older version of your app.
   */
  get(): unknown;
  /**
   * Saves a new value, and calls every listener added with `subscribe`.
   *
   * @param value - The value to save.
   */
  set(value: T): void;
  /**
   * Calls a function whenever the saved value changes. Returns a function that
   * stops it.
   *
   * @param listener - Called after each change, with no arguments. Call `get`
   *   to find out the new value.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * What to do with one user preference: where it starts, which values are
 * allowed, and where it's saved. All of them are optional.
 */
export interface PreferenceOption<T> {
  /**
   * The value to use until the user chooses one. Defaults to the preference's
   * usual default, or the first allowed value if that one isn't allowed.
   */
  start?: T;
  /**
   * The values the user can choose from. Defaults to all of them. Allow only
   * one to stop the user from changing the preference.
   */
  allowed?: readonly T[];
  /** Where the user's choice is saved. Inputs with the same store share it. */
  store?: PreferenceStore<T>;
}

/**
 * Controls the settings that users can change for themselves in a math input,
 * such as how much a screen reader says. You can choose where each one starts,
 * limit what users can pick, and decide where their choice is saved. Pass it to
 * {@link createInput} as `preferenceOptions`.
 *
 * The keys are the names in {@link Preferences}. For each one, you can give:
 *
 * - `start`: the value to use until the user chooses one.
 * - `allowed`: the values the user can choose from. Allow only one to stop the
 *   user from changing it.
 * - `store`: where the user's choice is saved, as a {@link PreferenceStore}.
 *   Give several inputs the same store to share the choice between them.
 *
 * Anything you leave out keeps its default: the usual starting value, every
 * value allowed, and the choice saved in the browser's `localStorage` for your
 * whole site.
 *
 * @example
 * ```ts
 * import type { PreferenceOptions } from "@bamboo-math/input";
 *
 * const preferenceOptions: PreferenceOptions = {
 *   // Say less at first. The user can still change it.
 *   verbosity: { start: "brief" },
 *   // Always delete, and don't offer the other choice.
 *   backspaceAndDelete: { allowed: ["delete"] },
 * };
 * ```
 */
export type PreferenceOptions = {
  [K in PreferenceName]?: PreferenceOption<Preferences[K]>;
};

/**
 * A user preference's starting value and allowed
 * values with the defaults filled in, as {@link resolvePreference} returns
 * them.
 */
export interface PreferenceChoices<T> {
  /** The value used until the user chooses one. */
  start: T;
  /** The values the user may choose from. */
  allowed: readonly T[];
}

/**
 * Fills in the defaults of a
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
 * The value an input uses for a preference: the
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
 * Keeps one of the user's preferences in memory, so it's forgotten when the
 * page closes. Preferences are the settings that users change for themselves in
 * a math input, such as how much a screen reader says.
 *
 * By default, inputs remember preferences between visits, using
 * {@link localStoragePreferenceStore}. Use this one when they shouldn't, such
 * as on a shared computer or in a test. It's also a simple starting point for a
 * {@link PreferenceStore} of your own.
 *
 * @typeParam T - The type of the preference's value. It's usually worked out
 * from `initial`.
 * @param initial - The value to start with. If you leave it out, the store is
 *   empty, and inputs use the preference's starting value.
 * @returns A store to pass as a preference's `store`, in the
 *   `preferenceOptions` of {@link createInput}. Pass the same one to several
 *   inputs to share the preference between them.
 *
 * @example
 * ```ts
 * import { memoryPreferenceStore } from "@bamboo-math/input";
 * import { createInput } from "@bamboo-math/input/dom";
 *
 * createInput("#answer", {
 *   preferenceOptions: {
 *     verbosity: { store: memoryPreferenceStore("brief") },
 *   },
 * });
 * ```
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
