import type { ClipboardContent } from "./clipboard.js";

/**
 * One press of a key, physical or on-screen, with the modifiers held. Plain
 * data, never a DOM event (ADR 0009).
 */
export interface KeyPress {
  /** The key, named as in `KeyboardEvent.key`, such as `"a"` or `"ArrowLeft"`. */
  key: string;
  /**
   * The physical key, named as in `KeyboardEvent.code`, such as `"KeyR"`,
   * when the press comes from one. It stays the same whatever the modifiers
   * turn `key` into, as Option does on a Mac (ADR 0009).
   */
  code?: string;
  shift?: boolean;
  ctrl?: boolean;
  alt?: boolean;
  /** Cmd on a Mac, the Windows key elsewhere. */
  meta?: boolean;
  /**
   * The clipboard, when the press comes with access to it, as from a copy,
   * cut or paste event: what it holds, for a paste, or nothing, for a copy or
   * cut, whose edit can put content on it (ADR 0009).
   */
  clipboard?: ClipboardContent;
}

/**
 * An entry of a key handler's `keys`: keys written as a string, such as
 * `"Mod+z"`, or an object with the keys for a Mac apart, following VS Code's
 * keybinding format: `{ key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" }`.
 * `mac` is used on a Mac, and `key` elsewhere, or on a Mac too when there's no
 * `mac` (ADR 0017).
 */
export type KeyEntry = string | { key: string; mac?: string };

/** The keys a key entry gives for a platform: `mac` on a Mac, if it has one. */
export function entryKeys(entry: KeyEntry, mac: boolean): string {
  if (typeof entry === "string") return entry;
  return mac ? (entry.mac ?? entry.key) : entry.key;
}

export type Modifier = "shift" | "ctrl" | "alt" | "meta";

/** A parsed entry of a key handler's `keys`. */
export interface KeyPattern {
  key: string;
  modifiers: Set<Modifier>;
}

/**
 * Parses keys such as `"/"`, `"Shift+ArrowLeft"` or `"Mod+Shift+z"`. The key
 * comes last; before it, any of `Shift`, `Ctrl`, `Alt`, `Meta` and `Mod`,
 * where `Mod` is Meta on a Mac and Ctrl elsewhere. Throws on an unknown
 * modifier.
 */
export function parse(keys: string, mac: boolean): KeyPattern {
  // Split on "+" that joins parts, so that "+" and "Ctrl++" name the + key.
  const parts = keys.length > 1 ? keys.split(/\+(?!$)/) : [keys];
  const key = parts.pop()!;
  const modifiers = new Set<Modifier>();
  for (const part of parts) {
    const name = part.toLowerCase();
    if (name === "mod") modifiers.add(mac ? "meta" : "ctrl");
    else if (
      name === "shift" ||
      name === "ctrl" ||
      name === "alt" ||
      name === "meta"
    ) {
      modifiers.add(name);
    } else {
      throw new Error(`Unknown modifier "${part}" in the keys "${keys}".`);
    }
  }
  return { key, modifiers };
}

/**
 * Whether a key press matches a key entry, written as for `parse`. The key must be
 * the press's key, ignoring case for letters, or its physical key, as in
 * `"Alt+Shift+KeyR"`. Exactly the modifiers written must be held, except
 * that a single-character key written without Ctrl, Meta or Mod ignores
 * modifiers that only change which character is typed: Shift, Alt (Option on
 * a Mac), and Ctrl together with Alt, which is AltGr on Windows. So `"^"`
 * matches Shift+^, while `"Mod+z"` doesn't match Mod+Shift+z.
 */
export function matchesKeys(
  press: KeyPress,
  entry: KeyEntry,
  mac: boolean,
): boolean {
  const pattern = parse(entryKeys(entry, mac), mac);
  const byKey = pattern.key.toLowerCase() === press.key.toLowerCase();
  if (!byKey && pattern.key !== press.code) return false;
  const held = {
    shift: press.shift ?? false,
    ctrl: press.ctrl ?? false,
    alt: press.alt ?? false,
    meta: press.meta ?? false,
  };
  // Keys that type a character, rather than shortcuts written with Ctrl or
  // Meta, tolerate the modifiers that pick the character.
  const character =
    byKey &&
    [...press.key].length === 1 &&
    !pattern.modifiers.has("ctrl") &&
    !pattern.modifiers.has("meta");
  const altGr = held.ctrl && held.alt;
  for (const modifier of ["shift", "ctrl", "alt", "meta"] as const) {
    if (pattern.modifiers.has(modifier)) {
      if (!held[modifier]) return false;
      continue;
    }
    if (!held[modifier]) continue;
    const typesCharacter =
      modifier === "shift" ||
      modifier === "alt" ||
      (modifier === "ctrl" && altGr);
    if (!(character && typesCharacter)) return false;
  }
  return true;
}
