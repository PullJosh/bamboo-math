// The bead model lives in the beads package; its whole API is exported
// here too, so app authors import everything from one place.
export * from "@math-libraries/beads";
export {
  type AllowedPreferences,
  type InputConfig,
  type InputContext,
  type Platform,
} from "./config.js";
export {
  defineBead,
  type BeadDefinition,
  type BeadReading,
  type BeadRender,
} from "./define-bead.js";
export {
  definePlugin,
  definePreset,
  rename,
  replace,
  resolvePlugins,
  type AnyBeadDefinition,
  type AnyPlugin,
  type AnyPluginFactory,
  type BeadOverride,
  type BeadsIn,
  type MathPlugin,
  type Overrides,
  type PluginBeads,
  type PluginContents,
  type PluginFactory,
  type PresetOptions,
  type PresetPlugins,
  type UntypedBeadOverride,
  type UntypedOverrides,
  type WithFallback,
} from "./plugin.js";
export {
  charBead,
  speakCharacter,
  symbolNames,
  typing,
} from "./plugins/typing.js";
export { editing } from "./plugins/editing.js";
export { screenReader } from "./plugins/screen-reader.js";
export {
  mixedNumberReader,
  negativeReader,
  numberReader,
  numbers,
} from "./plugins/numbers.js";
export {
  defaultFunctionNameReader,
  defaultFunctionNames,
  defineFunctionNames,
  letters,
  type LettersOptions,
} from "./plugins/letters.js";
export { greek, greekShorthands } from "./plugins/greek.js";
export { symbols, symbolShorthands } from "./plugins/symbols.js";
export { operators } from "./plugins/operators.js";
export { brackets, type BracketsOptions } from "./plugins/brackets.js";
export {
  fractionBead,
  fractions,
  type FractionsOptions,
} from "./plugins/fractions.js";
export { scripts, subsupBead } from "./plugins/scripts.js";
export {
  radicalBead,
  radicals,
  radicalShorthands,
} from "./plugins/radicals.js";
export { matrices, matrixBead, matrixShorthands } from "./plugins/matrices.js";
export { systemBead, systems } from "./plugins/systems.js";
export {
  piecewiseBead,
  piecewiseFunctions,
} from "./plugins/piecewise-functions.js";
export { sumBead, sums, sumShorthands } from "./plugins/sums.js";
export {
  integralBead,
  integrals,
  integralShorthands,
} from "./plugins/integrals.js";
export { limitBead, limits, limitShorthands } from "./plugins/limits.js";
export {
  defaults,
  structureShorthands,
  type DefaultPlugins,
} from "./presets/defaults.js";
export { bigOperator, limitSlots, underOver } from "./big-operator.js";
export {
  h,
  renderSlot,
  type Attributes,
  type AttributeValue,
  type Child,
  type ElementDescription,
  type RenderedBead,
  type SlotMarker,
  type SlotOptions,
  type SlotShape,
  type SlotShapeOf,
  type SlotSize,
} from "./renderer.js";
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
  defaultPreferences,
  effectivePreference,
  memoryPreferenceStore,
  preferenceValues,
  resolvePreference,
  type PreferenceChoices,
  type PreferenceName,
  type PreferenceOption,
  type PreferenceOptions,
  type Preferences,
  type PreferenceStore,
  type Verbosity,
} from "./preferences.js";
export {
  act,
  handleKeyPress,
  type HandledKeyPress,
} from "./handle-key-press.js";
export {
  type InsertOptions,
  type Transaction,
  type TransactionPreferences,
  type TransactionResult,
} from "./transaction.js";
export {
  beadsMimeType,
  clipboardOf,
  pasteClipboard,
  type Block,
  type ClipboardContent,
} from "./clipboard.js";
export {
  clipboardKeyHandlers,
  copy,
  cut,
  paste,
} from "./key-handlers/clipboard.js";
export {
  defineKeyHandler,
  type KeyHandler,
  type KeyHandlerHelp,
} from "./key-handler.js";
export {
  editingSection,
  keysLabel,
  keysSpoken,
  listShortcuts,
  listShorthands,
  movingSection,
  preferencesSection,
  reviewSection,
  structuresSection,
  type ListedShorthand,
  type Shortcut,
  type ShortcutKeys,
} from "./shortcuts.js";
export {
  moveDown,
  moveEnd,
  moveHome,
  moveKeyHandlers,
  moveLeft,
  moveRight,
  moveUp,
} from "./key-handlers/move.js";
export {
  chunkKeyHandlers,
  deleteChunk,
  moveByChunk,
  selectByChunk,
} from "./key-handlers/chunk.js";
export {
  backspace,
  deleteKeyHandlers,
  forwardDelete,
} from "./key-handlers/delete.js";
export {
  scriptKeyHandlers,
  subscript,
  superscript,
} from "./key-handlers/scripts.js";
export {
  addColumn,
  addRow,
  slotArrayKeyHandlers,
} from "./key-handlers/slot-arrays.js";
export {
  cycleVerbosity,
  readAllCommand,
  readSelectionCommand,
  readSlotCommand,
  reviewKeyHandlers,
  showHelpKeyHandler,
  whereAmICommand,
} from "./key-handlers/review.js";
export {
  readAll,
  readCurrentSlot,
  readSelection,
  whereAmI,
  type ReviewOptions,
} from "./review.js";
export { tabKeyHandler } from "./key-handlers/tab.js";
export {
  asteriskDot,
  typeCharacter,
  typeKey,
  typeKeyHandlers,
} from "./key-handlers/type.js";
export { redo, undo, undoKeyHandlers } from "./key-handlers/undo.js";
export { selectAll } from "./key-handlers/select-all.js";
export { caretAt, deleteRange, insert, updateStrand } from "./edit.js";
export { wrap } from "./wrap.js";
export {
  defaultNumerator,
  defineSlashFraction,
  numeratorOperators,
  slashFraction,
  type NumeratorRule,
} from "./key-handlers/fraction.js";
export { type KeyEntry, type KeyPress, type Modifier } from "./key-press.js";
export {
  defineShorthand,
  type Shorthand,
  type ShorthandHelp,
  type ShorthandMatch,
} from "./shorthand.js";
export {
  createState,
  type History,
  type InputState,
  type Snapshot,
  type UndoStep,
} from "./state.js";
export {
  rangeOf,
  sameRange,
  type Range,
  type SlotRange,
  type SlotRangeDirection,
  type StrandRange,
} from "./range.js";
export {
  moveSelection,
  type MoveKey,
  type MovePreferences,
  type Selection,
} from "./selection.js";
export { addOptionalSlot } from "./add-optional-slot.js";
export {
  addSlotArrayItem,
  inSameItem,
  removeSlotArrayItem,
  type SlotArrayGrowth,
  type SlotArrayRemoval,
} from "./slot-arrays.js";
export {
  presentSlots,
  removeOptionalSlot,
  unwrap,
  type EditDirection,
  type PresentSlot,
} from "./structure-edits.js";
export {
  genericSpeech,
  nestingDepth,
  ordinal,
  readAloud,
  readRunBead,
  readSlot,
  type ReadAloudOptions,
  type ReadingContext,
  type RunBeadMarker,
  type RunReader,
  type RunReading,
  type ScriptLevel,
  type SlotNames,
  type Speech,
  type SpeechSlotMarker,
} from "./reading.js";
export { chunkBoundary } from "./run-readers.js";
