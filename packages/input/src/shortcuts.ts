// Shortcut data for help screens (ADR 0022): what the key handlers and
// shorthands that describe themselves do, and their keys, resolved for a
// platform. Plain functions of the config, so a custom help screen stays
// current with `useMemo` or `$derived`.

import type { Platform } from "./config.js";
import type { KeyHandler } from "./key-handler.js";
import { entryKeys, parse, type KeyEntry, type Modifier } from "./key-press.js";
import type { Shorthand } from "./shorthand.js";

/**
 * AI-GENERATED DESCRIPTION: The help screen section for the review commands,
 * such as read all and where am I.
 */
export const reviewSection = "Review";

/**
 * AI-GENERATED DESCRIPTION: The help screen section for the built-in keys
 * that move and select.
 */
export const movingSection = "Moving";

/**
 * AI-GENERATED DESCRIPTION: The help screen section for the built-in keys
 * that build and delete math.
 */
export const editingSection = "Editing";

/**
 * AI-GENERATED DESCRIPTION: The help screen section for the built-in keys
 * that change user preferences. The default help screen puts its preference
 * controls in this section too.
 */
export const preferencesSection = "Preferences";

/**
 * AI-GENERATED DESCRIPTION: The help screen section for the built-in
 * shorthands that build structures, such as "sqrt" for a square root.
 */
export const structuresSection = "Structures";

/**
 * AI-GENERATED DESCRIPTION: One way to press a shortcut on a given platform,
 * ready to show with {@link keysLabel} or speak with {@link keysSpoken}.
 *
 * `Mod` has been resolved to Meta or Ctrl, and a `{ key, mac }` entry to the
 * platform's keys. A physical key is given as the key it prints, so
 * `"Alt+Shift+KeyR"` has the key `"R"`.
 */
export interface ShortcutKeys {
  /**
   * AI-GENERATED DESCRIPTION: The key, named as `KeyboardEvent.key` names it,
   * such as `"/"` or `"ArrowLeft"`. Letters are upper case.
   */
  key: string;
  /**
   * AI-GENERATED DESCRIPTION: The modifiers to hold, always in the order
   * Ctrl, Alt, Shift, Meta.
   */
  modifiers: readonly Modifier[];
  /** AI-GENERATED DESCRIPTION: The platform the keys were resolved for. */
  platform: Platform;
}

/**
 * AI-GENERATED DESCRIPTION: A key handler as a help screen lists it, from
 * {@link listShortcuts}.
 */
export interface Shortcut {
  /** AI-GENERATED DESCRIPTION: What it does, such as "Read all". */
  name: string;
  /** AI-GENERATED DESCRIPTION: The help screen section it's listed in. */
  section?: string;
  /**
   * AI-GENERATED DESCRIPTION: Each way to press it, in the order its key
   * handler lists its keys.
   */
  keys: readonly ShortcutKeys[];
}

/**
 * AI-GENERATED DESCRIPTION: A shorthand as a help screen lists it, from
 * {@link listShorthands}.
 */
export interface ListedShorthand {
  /** AI-GENERATED DESCRIPTION: What it makes, such as "Square root". */
  name: string;
  /** AI-GENERATED DESCRIPTION: The help screen section it's listed in. */
  section?: string;
  /**
   * AI-GENERATED DESCRIPTION: What the user types, such as `"sqrt"`. Only
   * shorthands that match a string have it.
   */
  typed?: string;
}

/**
 * AI-GENERATED DESCRIPTION: Lists the key handlers that describe themselves
 * for the help screen, in the order given, with their keys resolved for
 * `platform`.
 *
 * Key handlers without `help`, such as the arrows, typing and undo, are left
 * out. Pass the config's `helpOrder.keyHandlers` to list them the way the
 * built-in help screen does.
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

/**
 * AI-GENERATED DESCRIPTION: Lists the shorthands that describe themselves for
 * the help screen, in the order given. Shorthands without `help` are left
 * out.
 */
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
 * AI-GENERATED DESCRIPTION: Writes keys for display: with the modifier
 * symbols on a Mac, such as "⌥⇧R", and as names joined with "+" elsewhere,
 * such as "Alt+Shift+R". Meta is "Win" on Windows.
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
 * AI-GENERATED DESCRIPTION: Writes keys for a screen reader to speak, as
 * names separated by spaces, such as "Option Shift R" on a Mac, "Alt Shift
 * R" elsewhere, or "Control Slash".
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
 * The key a physical key prints, such as "R" for `KeyR` or "1" for
 * `Digit1`; other keys as written, with a letter in upper case.
 */
function printedKey(key: string): string {
  const physical = /^(?:Key|Digit)(.)$/.exec(key);
  if (physical) return physical[1]!;
  return key.length === 1 ? key.toUpperCase() : key;
}
