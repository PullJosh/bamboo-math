// Shortcut data for help screens (ADR 0022): what the key handlers and
// shorthands that describe themselves do, and their keys, resolved for a
// platform. Plain functions of the config, so a custom help screen stays
// current with `useMemo` or `$derived`.

import type { Platform } from "./config.js";
import type { KeyHandler } from "./key-handler.js";
import { entryKeys, parse, type KeyEntry, type Modifier } from "./key-press.js";
import type { Shorthand } from "./shorthand.js";

/** The help section the review commands are listed in. */
export const reviewSection = "Review";

/** The help section of the built-in keys that move and select. */
export const movingSection = "Moving";

/** The help section of the built-in keys that build and delete math. */
export const editingSection = "Editing";

/**
 * The help section of the user preferences, and of the built-in keys that
 * change them. The default help screen puts its preference controls here.
 */
export const preferencesSection = "Preferences";

/** The help section of the built-in shorthands that build structures. */
export const structuresSection = "Structures";

/**
 * One way to press a shortcut, resolved for a platform: `Mod` is Meta
 * (Command) on a Mac and Ctrl elsewhere, a `{ key, mac }` entry gives the
 * platform's keys, and a key matched by `code` is the key it prints, so
 * `"Alt+Shift+KeyR"` has the key `"R"`. Format it with `keysLabel` or
 * `keysSpoken`.
 */
export interface ShortcutKeys {
  /**
   * The key, named as in `KeyboardEvent.key`, such as `"R"`, `"/"` or
   * `"ArrowLeft"`, with a letter in upper case.
   */
  key: string;
  /** The modifiers held, in the order Ctrl, Alt, Shift, Meta. */
  modifiers: readonly Modifier[];
  /** The platform the keys are resolved for. */
  platform: Platform;
}

/** A key handler that describes itself, as `listShortcuts` lists it. */
export interface Shortcut {
  /** What it does: "Read all". */
  name: string;
  /** The help section it's listed in. */
  section?: string;
  /** Each way to press it, in the order its keys are written. */
  keys: readonly ShortcutKeys[];
}

/** A shorthand that describes itself, as `listShorthands` lists it. */
export interface ListedShorthand {
  /** What typing it gives: "Square root". */
  name: string;
  /** The help section it's listed in. */
  section?: string;
  /**
   * What the user types, for a shorthand that matches a string. A
   * shorthand that matches beads or with a function has none.
   */
  typed?: string;
}

/**
 * Every key handler with `help`, in config order, with its keys resolved
 * for the platform (ADR 0022). Key handlers without `help`, such as the
 * arrows, typing and undo, aren't listed.
 */
export function listShortcuts(
  keyHandlers: readonly KeyHandler[],
  platform: Platform,
): Shortcut[] {
  return keyHandlers.flatMap((handler) => {
    if (!handler.help) return [];
    const { name, section } = handler.help;
    return [
      {
        name,
        ...(section !== undefined && { section }),
        keys: (handler.keys ?? []).map((entry) =>
          shortcutKeys(entry, platform),
        ),
      },
    ];
  });
}

/** Every shorthand with `help`, in order, with what the user types. */
export function listShorthands(
  shorthands: readonly Shorthand[],
): ListedShorthand[] {
  return shorthands.flatMap((shorthand) => {
    if (!shorthand.help) return [];
    const { name, section } = shorthand.help;
    const { match } = shorthand;
    return [
      {
        name,
        ...(section !== undefined && { section }),
        ...(typeof match === "string" && { typed: match }),
      },
    ];
  });
}

/** The order modifiers are listed in, on every platform. */
const modifierOrder: readonly Modifier[] = ["ctrl", "alt", "shift", "meta"];

/** One key entry, resolved for a platform. */
export function shortcutKeys(
  entry: KeyEntry,
  platform: Platform,
): ShortcutKeys {
  const mac = platform === "mac";
  const { key, modifiers } = parse(entryKeys(entry, mac), mac);
  return {
    key: printedKey(key),
    modifiers: modifierOrder.filter((modifier) => modifiers.has(modifier)),
    platform,
  };
}

const macSymbols: Record<Modifier, string> = {
  ctrl: "⌃",
  alt: "⌥",
  shift: "⇧",
  meta: "⌘",
};

const labels: Record<Modifier, string> = {
  ctrl: "Ctrl",
  alt: "Alt",
  shift: "Shift",
  meta: "Meta",
};

/**
 * Keys for display: with the Mac's symbols on a Mac, as in "⌥⇧R", and
 * names joined with "+" elsewhere, as in "Alt+Shift+R".
 */
export function keysLabel(keys: ShortcutKeys): string {
  const { key, modifiers, platform } = keys;
  if (platform === "mac") {
    return [
      ...modifiers.map((modifier) => macSymbols[modifier]),
      macKeyLabels[key] ?? keyLabels[key] ?? key,
    ].join("");
  }
  return [
    ...modifiers.map((modifier) =>
      modifier === "meta" && platform === "windows" ? "Win" : labels[modifier],
    ),
    keyLabels[key] ?? key,
  ].join("+");
}

const spokenModifiers: Record<Modifier, string> = {
  ctrl: "Control",
  alt: "Alt",
  shift: "Shift",
  meta: "Meta",
};

/**
 * Keys for speech, the names separated by spaces: "Option Shift R" on a Mac,
 * "Alt Shift R" elsewhere, "Control Slash".
 */
export function keysSpoken(keys: ShortcutKeys): string {
  const { key, modifiers, platform } = keys;
  const mac = platform === "mac";
  return [
    ...modifiers.map((modifier) =>
      mac && modifier === "alt"
        ? "Option"
        : mac && modifier === "meta"
          ? "Command"
          : platform === "windows" && modifier === "meta"
            ? "Windows"
            : spokenModifiers[modifier],
    ),
    (mac && macSpokenKeys[key]) || spokenKeys[key] || key,
  ].join(" ");
}

/** Labels of keys whose name doesn't show well, everywhere. */
const keyLabels: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  " ": "Space",
};

/** Labels of keys that a Mac's keyboard shows as symbols. */
const macKeyLabels: Record<string, string> = {
  Enter: "↩",
  Tab: "⇥",
  Backspace: "⌫",
  Delete: "⌦",
  Escape: "⎋",
};

/** How keys are said, where it isn't their name. */
const spokenKeys: Record<string, string> = {
  ArrowLeft: "Left Arrow",
  ArrowRight: "Right Arrow",
  ArrowUp: "Up Arrow",
  ArrowDown: "Down Arrow",
  " ": "Space",
  "/": "Slash",
  "\\": "Backslash",
  "^": "Caret",
  _: "Underscore",
  ",": "Comma",
  ";": "Semicolon",
  ":": "Colon",
  ".": "Period",
  "*": "Asterisk",
  "+": "Plus",
  "-": "Minus",
  "=": "Equals",
  "(": "Left Parenthesis",
  ")": "Right Parenthesis",
  "[": "Left Bracket",
  "]": "Right Bracket",
  "'": "Apostrophe",
};

/** How a Mac's keyboard names keys, where it differs. */
const macSpokenKeys: Record<string, string> = {
  Enter: "Return",
  Backspace: "Delete",
  Delete: "Forward Delete",
};

/**
 * The value of `aria-keyshortcuts` for an input: the keys of every key
 * handler in the help section `"Review"`, in config order, resolved for the
 * platform and written as ARIA names them, such as `"Alt+Shift+R"` (Alt is
 * Option on a Mac). Empty when there are none.
 */
export function ariaKeyShortcuts(
  keyHandlers: readonly KeyHandler[],
  platform: Platform,
): string {
  return listShortcuts(
    keyHandlers.filter((handler) => handler.help?.section === reviewSection),
    platform,
  )
    .flatMap((shortcut) => shortcut.keys)
    .map(ariaKeys)
    .join(" ");
}

const ariaModifiers: Record<Modifier, string> = {
  ctrl: "Control",
  alt: "Alt",
  shift: "Shift",
  meta: "Meta",
};

/** Keys as `aria-keyshortcuts` writes them, as in "Control+Shift+Z". */
function ariaKeys(keys: ShortcutKeys): string {
  return [
    ...keys.modifiers.map((modifier) => ariaModifiers[modifier]),
    keys.key,
  ].join("+");
}

/**
 * The key a physical key prints, such as "R" for `KeyR` or "1" for
 * `Digit1`; other keys as written, with a letter in upper case.
 */
function printedKey(key: string): string {
  const physical = /^(?:Key|Digit)(.)$/.exec(key);
  if (physical) return physical[1]!;
  return key.length === 1 ? key.toUpperCase() : key;
}
