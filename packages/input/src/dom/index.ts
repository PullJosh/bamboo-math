// `@math-libraries/input/dom`: everything that touches the DOM. The main
// entry point never imports or re-exports it. The bead renderer helpers
// return plain data, so they're in the main entry point (ADR 0029).

export {
  createInput,
  type EditInfo,
  type HeldTransaction,
  type Input,
  type InputEventMap,
} from "./create-input.js";
export {
  helpScreen,
  helpSections,
  type HelpItem,
  type HelpSection,
} from "./help.js";
export { localStoragePreferenceStore } from "./preference-stores.js";
