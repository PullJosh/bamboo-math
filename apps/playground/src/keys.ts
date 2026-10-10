import type { KeyPress } from "@math-libraries/input";

const keyGlyphs: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Home: "Home",
  End: "End",
  " ": "Space",
};

/** A key press as it's drawn on a keycap, as in "⌃⌥@" or "⇧←". */
export function keyGlyph(press: KeyPress): string {
  const modifiers =
    (press.ctrl ? "⌃" : "") +
    (press.alt ? "⌥" : "") +
    (press.shift ? "⇧" : "") +
    (press.meta ? "⌘" : "");
  return modifiers + (keyGlyphs[press.key] ?? press.key);
}

const modifierKeys = new Set([
  "Shift",
  "Control",
  "Alt",
  "AltGraph",
  "Meta",
  "CapsLock",
]);

/** Whether a key is a modifier on its own, which doesn't press anything. */
export function isModifierKey(key: string): boolean {
  return modifierKeys.has(key);
}

/**
 * Whether a key press, or a copy, cut or paste, is meant for the input on the
 * page: not typed into a text box or dialog. Escape leaves a text box.
 */
export function isForInput(event: KeyboardEvent | ClipboardEvent): boolean {
  const target = event.target as HTMLElement;
  if (target.closest("textarea, input, select, dialog")) {
    if ("key" in event && event.key === "Escape") target.blur();
    return false;
  }
  return true;
}

/**
 * Whether a key press is meant for the playground's own controls: for the
 * input, and not a shortcut.
 */
export function isForPage(event: KeyboardEvent): boolean {
  return isForInput(event) && !(event.metaKey || event.ctrlKey || event.altKey);
}

/** The key press a keyboard event makes, as key handlers take it. */
export function keyPressOf(event: KeyboardEvent): KeyPress {
  return {
    key: event.key,
    shift: event.shiftKey,
    ctrl: event.ctrlKey,
    alt: event.altKey,
    meta: event.metaKey,
  };
}

/**
 * The platform this page runs on, detected as the input detects it when its
 * options don't set one.
 */
export const platform: "mac" | "other" = /mac|iphone|ipad|ipod/i.test(
  (navigator as { userAgentData?: { platform?: string } }).userAgentData
    ?.platform ?? navigator.platform,
)
  ? "mac"
  : "other";

const clipboardKeys = { copy: "c", cut: "x", paste: "v" } as const;

/**
 * The key press a copy, cut or paste event makes, as key handlers take it:
 * Mod+C, Mod+X or Mod+V, with the clipboard. A paste brings what the
 * clipboard holds; a copy or cut brings it empty, for the edit to fill.
 */
export function keyPressOfClipboard(event: ClipboardEvent): KeyPress {
  const type = event.type as keyof typeof clipboardKeys;
  const data = event.clipboardData;
  const clipboard =
    type === "paste" && data
      ? Object.fromEntries(data.types.map((t) => [t, data.getData(t)]))
      : {};
  const mod = platform === "mac" ? { meta: true } : { ctrl: true };
  return { key: clipboardKeys[type], ...mod, clipboard };
}
