// `@math-libraries/input/dom`: everything that touches the DOM. The main
// entry point never imports or re-exports it.

export {
  createInput,
  type CreateInputOptions,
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
} from "../drawing.js";
// The bead renderer helpers are in the main entry point, which plain data
// lets them be (ADR 0012); they're here too until the old API goes. The main
// entry point's `slot` is the layout's, so there `slot` is `renderSlot`.
export {
  defineRenderer,
  h,
  renderSlot,
  renderSlot as slot,
  type Attributes,
  type AttributeValue,
  type BeadRenderer,
  type BeadRenderers,
  type Child,
  type ElementDescription,
  type RenderedBead,
  type SlotAddressOf,
  type SlotMarker,
  type SlotOptions,
  type SlotShape,
  type SlotShapeOf,
  type SlotSize,
} from "../renderer.js";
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
