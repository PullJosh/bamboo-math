import type { Platform } from "./config.js";
import type { KeyHandler } from "./key-handler.js";
import { entryKeys, parse, type KeyEntry } from "./key-press.js";

/** The help section the review commands are listed in. */
export const reviewSection = "Review";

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
  return keyHandlers
    .filter((handler) => handler.help?.section === reviewSection)
    .flatMap((handler) => handler.keys ?? [])
    .map((entry) => ariaKeys(entry, platform === "mac"))
    .join(" ");
}

const ariaModifiers = [
  ["ctrl", "Control"],
  ["alt", "Alt"],
  ["shift", "Shift"],
  ["meta", "Meta"],
] as const;

/** One key entry as `aria-keyshortcuts` writes it, as in "Control+Shift+Z". */
function ariaKeys(entry: KeyEntry, mac: boolean): string {
  const { key, modifiers } = parse(entryKeys(entry, mac), mac);
  const held = ariaModifiers
    .filter(([modifier]) => modifiers.has(modifier))
    .map(([, name]) => name);
  return [...held, printedKey(key)].join("+");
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
