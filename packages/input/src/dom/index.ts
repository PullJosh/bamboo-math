// `@math-libraries/input/dom`: everything that touches the DOM. The main
// entry point never imports or re-exports it.

export {
  createInput,
  type CreateInputOptions,
  type Input,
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
export {
  defineRenderer,
  h,
  slot,
  type AttributeValue,
  type Attributes,
  type BeadRenderer,
  type BeadRenderers,
  type Child,
  type ElementDescription,
  type RenderedBead,
  type SlotAddressOf,
  type SlotMarker,
  type SlotShape,
  type SlotShapeOf,
} from "./renderer.js";
export {
  charRenderer,
  defaultRenderers,
  fractionRenderer,
  integralRenderer,
  limitRenderer,
  matrixRenderer,
  piecewiseRenderer,
  radicalRenderer,
  subsupRenderer,
  sumRenderer,
  systemRenderer,
} from "./renderers.js";
