import type { ClipboardContent } from "./clipboard.js";

// Plain data, never a DOM event (ADR 0009).
/**
 * AI-GENERATED DESCRIPTION: One press of a key, physical or on-screen, with
 * the modifiers held, as plain data.
 *
 * A modifier left out is not held.
 */
export interface KeyPress {
  /**
   * AI-GENERATED DESCRIPTION: The key, named as `KeyboardEvent.key` names it,
   * such as `"a"`, `"^"` or `"ArrowLeft"`.
   */
  key: string;
  /**
   * AI-GENERATED DESCRIPTION: The physical key, named as `KeyboardEvent.code`
   * names it, such as `"KeyR"`. It doesn't change when a modifier changes
   * `key`, as Option does on a Mac. Left out for an on-screen key.
   */
  code?: string;
  /** AI-GENERATED DESCRIPTION: Whether Shift is held. */
  shift?: boolean;
  /** AI-GENERATED DESCRIPTION: Whether Ctrl is held. */
  ctrl?: boolean;
  /** AI-GENERATED DESCRIPTION: Whether Alt (Option on a Mac) is held. */
  alt?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Whether Meta is held: Cmd on a Mac, the Windows
   * key elsewhere.
   */
  meta?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Present only when the press comes with access
   * to the clipboard, from a copy, cut or paste. For a paste it holds what
   * the clipboard holds. For a copy or cut it's empty, and the key handler
   * can put content on the clipboard.
   */
  clipboard?: ClipboardContent;
}

// ADR 0017. The object form follows VS Code's keybinding format.
/**
 * AI-GENERATED DESCRIPTION: One of the keys a key handler listens to, such as
 * `"/"`, `"Mod+z"` or `"Shift+ArrowLeft"`.
 *
 * The key comes last, named as `KeyboardEvent.key` names it, or by the
 * physical key as `KeyboardEvent.code` names it (`"Alt+Shift+KeyR"`).
 * Before it come any of `Shift`, `Ctrl`, `Alt`, `Meta` and `Mod`, where
 * `Mod` is Cmd on a Mac and Ctrl elsewhere. `"+"` and `"Ctrl++"` name the
 * `+` key. Letters match either case.
 *
 * A press matches only with exactly the modifiers written, with one
 * exception: a single character written without `Ctrl`, `Meta` or `Mod`
 * also matches when Shift, Alt or AltGr is held to type it. So `"^"` matches
 * Shift+6 on a US keyboard, but `"Mod+z"` doesn't match Mod+Shift+z.
 *
 * Use the object form to give a Mac different keys:
 * `{ key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" }`. Without `mac`, `key`
 * is used on a Mac too.
 */
export type KeyEntry = string | { key: string; mac?: string };

/** The keys a key entry gives for a platform: `mac` on a Mac, if it has one. */
export function entryKeys(entry: KeyEntry, mac: boolean): string {
  if (typeof entry === "string") return entry;
  return mac ? (entry.mac ?? entry.key) : entry.key;
}

/**
 * AI-GENERATED DESCRIPTION: One of the modifier keys a {@link KeyPress} can
 * hold.
 */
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
