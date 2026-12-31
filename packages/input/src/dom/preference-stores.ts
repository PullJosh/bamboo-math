import type {
  PreferenceName,
  PreferenceOption,
  PreferenceStore,
} from "../preferences.js";

/** The watchers of each localStorage key in this tab. */
const watchers = new Map<string, Set<() => void>>();
/** Values kept here when localStorage can't be used, as in some private modes. */
const fallback = new Map<string, string>();

function notify(key: string | null): void {
  for (const [watched, listeners] of watchers) {
    if (key !== null && key !== watched) continue;
    for (const listener of [...listeners]) listener();
  }
}

// Another tab changed localStorage (`key` is null when it was cleared).
let listening = false;
function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("storage", (event) => notify(event.key));
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return fallback.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    fallback.set(key, value);
  }
}

/**
 * Saves one of the user's preferences in the browser's `localStorage`, under a
 * key you choose. Preferences are the settings that users change for
 * themselves, such as how much a screen reader says.
 *
 * Inputs already save preferences this way, under keys such as
 * `math-input:verbosity`. Use this function to choose a different key, for
 * example so that two apps on the same site keep separate preferences. To keep
 * a preference only until the page closes, use {@link memoryPreferenceStore}.
 *
 * Every store with the same key shares one value, across all the inputs on the
 * page and all the site's open tabs. A change in one place shows up in the
 * others. If the browser blocks `localStorage`, as some private windows do, the
 * value is kept in memory until the page closes.
 *
 * @typeParam T - The type of the preference's value. It's worked out from where
 * you pass the store.
 * @param key - The `localStorage` key to save the value under. The value is
 *   stored as JSON.
 * @returns A store to pass as a preference's `store`, in the
 *   `preferenceOptions` of {@link createInput}. Its `get` gives whatever is
 *   saved under the key, without checking that it's a value the preference can
 *   have, or `undefined` if it isn't valid JSON.
 *
 * @example
 * ```ts
 * import { createInput, localStoragePreferenceStore } from "@bamboo-math/input/dom";
 *
 * createInput("#answer", {
 *   preferenceOptions: {
 *     verbosity: { store: localStoragePreferenceStore("my-app:verbosity") },
 *   },
 * });
 * ```
 */
export function localStoragePreferenceStore<T>(
  key: string,
): PreferenceStore<T> {
  return {
    get() {
      const raw = read(key);
      if (raw === null) return undefined;
      try {
        return JSON.parse(raw) as unknown;
      } catch {
        return undefined;
      }
    },
    set(value) {
      write(key, JSON.stringify(value));
      notify(key);
    },
    subscribe(listener) {
      listen();
      let listeners = watchers.get(key);
      if (!listeners) watchers.set(key, (listeners = new Set()));
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) watchers.delete(key);
      };
    },
  };
}

/**
 * The preference store a user preference uses when
 * the input author gives none: {@link localStoragePreferenceStore} under the
 * key `math-input:` followed by the preference's name, such as
 * `math-input:verbosity`. Every input on the site shares it.
 */
export function defaultPreferenceStore<K extends PreferenceName>(
  name: K,
): PreferenceStore<unknown> {
  return localStoragePreferenceStore(`math-input:${name}`);
}

/**
 * The store a user preference is kept in: the one the input author gave in
 * its option, or else the default one.
 */
export function storeFor<K extends PreferenceName>(
  name: K,
  option: PreferenceOption<unknown> | undefined,
): PreferenceStore<unknown> {
  return option?.store ?? defaultPreferenceStore(name);
}
