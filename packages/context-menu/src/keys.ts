// Keys, written as a key handler's `keys` are, for the menu to show, tell
// screen readers, press and compare.

import type { Input } from "@bamboo-math/input/dom";

type Platform = Input["platform"];
type KeyPress = Parameters<Input["press"]>[0];
export type Keys = string | { key: string; mac?: string };

interface Parsed {
  /** The key: `"z"`, `"ArrowLeft"`, or a physical key such as `"KeyF"`. */
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

function parse(keys: Keys, platform: Platform): Parsed {
  const mac = platform === "mac";
  const written =
    typeof keys === "string" ? keys : mac ? (keys.mac ?? keys.key) : keys.key;
  // Split on the "+" that joins, so that "+" and "Ctrl++" name the + key.
  const parts = written.length > 1 ? written.split(/\+(?!$)/) : [written];
  const key = parts.pop()!;
  const held = new Set(parts.map((part) => part.toLowerCase()));
  if (held.delete("mod")) held.add(mac ? "meta" : "ctrl");
  return {
    key,
    ctrl: held.has("ctrl"),
    alt: held.has("alt"),
    shift: held.has("shift"),
    meta: held.has("meta"),
  };
}

/** The key that a physical key such as `KeyF` prints, or the key itself. */
const printed = (key: string) =>
  /^(?:Key|Digit)(.)$/.exec(key)?.[1] ??
  (key.length === 1 ? key.toUpperCase() : key);

/** The press of some keys, to pass to `input.press`. */
export function pressOf(keys: Keys, platform: Platform): KeyPress {
  const { key, ...held } = parse(keys, platform);
  const physical = printed(key) !== key && key.length > 1;
  return {
    key: physical ? printed(key).toLowerCase() : key,
    ...(physical && { code: key }),
    ...held,
  };
}

/** Whether two ways of writing keys mean the same ones. */
export function sameKeys(a: Keys, b: Keys, platform: Platform): boolean {
  const written = (keys: Keys) => {
    const { key, ...held } = parse(keys, platform);
    return JSON.stringify([printed(key).toLowerCase(), held]);
  };
  return written(a) === written(b);
}

/** Keys as `aria-keyshortcuts` has them, such as `"Meta+Z"`. */
export function ariaKeys(keys: Keys, platform: Platform): string {
  const { key, ctrl, alt, shift, meta } = parse(keys, platform);
  return [
    ctrl && "Control",
    alt && "Alt",
    shift && "Shift",
    meta && "Meta",
    key === " " ? "Space" : key === "+" ? "Plus" : printed(key),
  ]
    .filter(Boolean)
    .join("+");
}

/** Keys to show, such as `"⇧⌘Z"` on a Mac or `"Ctrl+Y"` elsewhere. */
export function keysLabel(keys: Keys, platform: Platform): string {
  const { key, ctrl, alt, shift, meta } = parse(keys, platform);
  if (platform === "mac") {
    return [
      ctrl && "⌃",
      alt && "⌥",
      shift && "⇧",
      meta && "⌘",
      macSymbols[key] ?? symbols[key] ?? printed(key),
    ]
      .filter(Boolean)
      .join("");
  }
  return [
    ctrl && "Ctrl",
    alt && "Alt",
    shift && "Shift",
    meta && (platform === "windows" ? "Win" : "Meta"),
    symbols[key] ?? printed(key),
  ]
    .filter(Boolean)
    .join("+");
}

/** Keys to say, such as "Command V" on a Mac or "Control V" elsewhere. */
export function keysSpoken(keys: Keys, platform: Platform): string {
  const { key, ctrl, alt, shift, meta } = parse(keys, platform);
  const mac = platform === "mac";
  return [
    ctrl && "Control",
    alt && (mac ? "Option" : "Alt"),
    shift && "Shift",
    meta && (mac ? "Command" : platform === "windows" ? "Windows" : "Meta"),
    printed(key),
  ]
    .filter(Boolean)
    .join(" ");
}

const symbols: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  " ": "Space",
};

const macSymbols: Record<string, string> = {
  Enter: "↩",
  Tab: "⇥",
  Backspace: "⌫",
  Delete: "⌦",
  Escape: "⎋",
};
