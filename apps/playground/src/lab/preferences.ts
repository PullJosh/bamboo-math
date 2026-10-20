// The user preferences the screen reader lab's input reads: the saved ones,
// in the input's own localStorage stores (ADR 0018). The lab changes them
// only to clear them; testers change them through the input's help screen
// and Alt/Option+Shift+V, which is what the lab is for (#109).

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
 * What the tester sets in the help screen before starting a check written
 * for `wanted`, given the `saved` preferences: each preference it names, and
 * each other one back to its default, except the verbosity, which the lab's
 * expectations follow. Empty when the saved preferences already suit it.
 */
export function preferencesToSet(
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

/**
 * Puts every saved preference back to its default, through the stores the
 * input reads, so the input and everything watching them hear about it.
 */
export function clearSavedPreferences(): void {
  for (const name of names) {
    defaultPreferenceStore(name).set(defaultPreferences[name]);
  }
}

/** Calls `onChange` whenever a saved preference changes. */
export function watchPreferences(onChange: () => void): void {
  for (const name of names) defaultPreferenceStore(name).subscribe(onChange);
}
