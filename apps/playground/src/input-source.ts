// What the lab takes from the input's source rather than its entry points:
// its test data (scenarios, test bead types, examples) and the internals the
// lab inspects. None of it is public API, so it's imported by workspace path.
// The lab is private and isn't one of the faithful example playgrounds.

export * from "../../../packages/input/src/fixtures/index.js";
export { detectPlatform } from "../../../packages/input/src/config.js";
export type { KeyPress } from "../../../packages/input/src/key-press.js";
export type { BeadDefinition } from "../../../packages/input/src/define-bead.js";
export type { MarkShape } from "../../../packages/input/src/drawing.js";
export {
  rangeOf,
  sameRange,
  type Range,
} from "../../../packages/input/src/range.js";
export {
  defaultPreferences,
  preferenceValues,
} from "../../../packages/input/src/preferences.js";
export {
  keysLabel,
  keysSpoken,
  type ShortcutKeys,
} from "../../../packages/input/src/shortcuts.js";
export { defaultPreferenceStore } from "../../../packages/input/src/dom/preference-stores.js";
