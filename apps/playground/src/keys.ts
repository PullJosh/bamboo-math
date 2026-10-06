import type { MoveKey } from "@math-libraries/input";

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
 * Whether a key press is meant for the playground: not typed into a text box
 * or dialog, and not a shortcut. Escape leaves a text box.
 */
export function isForPage(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement;
  if (target.closest("textarea, input, select, dialog")) {
    if (event.key === "Escape") target.blur();
    return false;
  }
  return !(event.metaKey || event.ctrlKey || event.altKey);
}
