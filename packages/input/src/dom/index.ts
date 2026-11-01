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
  angleShape,
  barShape,
  beside,
  braceShape,
  bracketShape,
  cells,
  mark,
  parenShape,
  radicalShape,
  stack,
  type Align,
  type BesideOptions,
  type CellPart,
  type CellsOptions,
  type MarkDescription,
  type MarkOptions,
  type MarkShape,
  type Part,
  type StackBaseline,
  type StackOptions,
} from "./drawing.js";
export {
  defineRenderer,
  h,
  slot,
  type SlotOptions,
  type SlotSize,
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
