// The user preferences the screen reader lab's input reads: the saved ones,
// in the input's own localStorage stores (ADR 0018). The lab changes them
// only to start a check and to clear them; testers change them through the
// input's help screen and Alt/Option+Shift+V.

import {
  defaultPreferences,
  preferenceValues,
  type PreferenceName,
  type Preferences,
} from "@math-libraries/input";
import { defaultPreferenceStore } from "@math-libraries/input/dom";

const names = Object.keys(preferenceValues) as PreferenceName[];

/** The preferences the input uses now: each saved one, or its default. */
export function savedPreferences(): Preferences {
  const preferences: Partial<Record<PreferenceName, unknown>> = {};
  for (const name of names) {
    const stored = defaultPreferenceStore(name).get();
    preferences[name] = (preferenceValues[name] as readonly unknown[]).includes(
      stored,
    )
      ? stored
      : defaultPreferences[name];
  }
  return preferences as Preferences;
}

/**
 * What starting a check written for `wanted` changes in `saved`: each
 * preference it names, and each other one back to its default, except the
 * verbosity, which the lab's expectations follow.
 */
export function preferencesToStart(
  wanted: Partial<Preferences>,
  saved: Preferences,
): Partial<Preferences> {
  const changes: Partial<Record<PreferenceName, unknown>> = {};
  for (const name of names) {
    const value =
      wanted[name] ??
      (name === "verbosity" ? saved.verbosity : defaultPreferences[name]);
    if (value !== saved[name]) changes[name] = value;
  }
  return changes as Partial<Preferences>;
}

/** Saves preferences to the stores the input reads. */
export function savePreferences(changes: Partial<Preferences>): void {
  for (const name of Object.keys(changes) as PreferenceName[]) {
    defaultPreferenceStore(name).set(changes[name]);
  }
}

/** Removes every saved preference, so each is back to its default. */
export function clearSavedPreferences(): void {
  for (const name of names) {
    try {
      localStorage.removeItem(`math-input:${name}`);
    } catch {
      // Nothing was saved where localStorage can't be used.
    }
  }
}

/** Calls `onChange` whenever a saved preference changes. */
export function watchPreferences(onChange: () => void): void {
  for (const name of names) defaultPreferenceStore(name).subscribe(onChange);
}
