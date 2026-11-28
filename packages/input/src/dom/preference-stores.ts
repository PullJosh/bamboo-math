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
 * AI-GENERATED DESCRIPTION: Makes a preference store that keeps its value in
 * localStorage under `key`, as JSON.
 *
 * Stores with the same key share one value, across inputs on the page and
 * across the site's tabs, and a store's subscribers hear about changes made
 * through any of them or in another tab. A stored value that isn't valid
 * JSON reads as `undefined`. The value isn't checked against `T`. Where
 * localStorage can't be used, as in some private browsing modes, the value
 * is kept in memory and lasts only as long as the page.
 *
 * @example
 * ```ts
 * import { createInput, localStoragePreferenceStore } from "@math-libraries/input/dom";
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
 * AI-GENERATED DESCRIPTION: The preference store a user preference uses when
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
