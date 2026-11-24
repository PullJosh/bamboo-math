// `@math-libraries/input/dom`: everything that touches the DOM. The main
// entry point never imports or re-exports it. The bead renderer helpers
// return plain data, so they're in the main entry point (ADR 0029).

export {
  createInput,
  type CreateInputOptions,
  type EditInfo,
  type HeldTransaction,
  type Input,
  type InputEventMap,
} from "./create-input.js";
export { detectPlatform } from "../config.js";
export {
  defaultShowHelp,
  defineShowHelp,
  helpSections,
  type HelpItem,
  type HelpSection,
  type ShowHelpOptions,
} from "./help.js";
export {
  defaultPreferenceStore,
  localStoragePreferenceStore,
} from "./preference-stores.js";
