/**
 * Puts math inputs on a web page. Start with {@link createInput}, which turns
 * an element on your page into a math input.
 *
 * In a React or Svelte app, use the `MathInput` component from
 * `@bamboo-math/input-react` or `@bamboo-math/input-svelte` instead. To choose
 * or write the features an input has, see `@bamboo-math/input`.
 *
 * @packageDocumentation
 */

// `@bamboo-math/input/dom`: everything that touches the DOM. The main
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
