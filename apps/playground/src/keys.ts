import type { KeyPress, MoveKey } from "@math-libraries/input";

const moveKeys = new Set<string>([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
]);

export function isMoveKey(key: string): key is MoveKey {
  return moveKeys.has(key);
}

export const keyGlyphs: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Home: "Home",
  End: "End",
};

/**
 * Whether a key press is meant for the input on the page: not typed into a
 * text box or dialog. Escape leaves a text box.
 */
export function isForInput(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement;
  if (target.closest("textarea, input, select, dialog")) {
    if (event.key === "Escape") target.blur();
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
