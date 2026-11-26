// The bead model lives in the beads package; its whole API is exported
// here too, so app authors import everything from one place.
export * from "@math-libraries/strands";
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
  type PluginList,
  type PresetPlugins,
  type UntypedBeadOverride,
  type UntypedOverrides,
} from "./plugin.js";
export {
  type Box,
  type DragHandler,
  type DragMove,
  type Overlay,
  type OverlayDrag,
  type OverlayPart,
  type OverlaySource,
  type PointerClick,
  type PointerModifiers,
} from "./overlay.js";
export {
  bracketPairs,
  rangeAnchorOf,
  type BeadAnchor,
  type BeadRun,
  type PluginView,
  type RangeAnchor,
} from "./view.js";
export type {
  SemanticAttributes,
  SemanticStyle,
  SemanticStyleSource,
} from "./semantic-style.js";
export {
  charBead,
  defaultKeyMap,
  speakCharacter,
  symbolNames,
  typing,
  type TypingOptions,
} from "./plugins/typing/index.js";
export { editing } from "./plugins/editing/index.js";
export {
  screenReader,
  type ScreenReaderOptions,
} from "./plugins/screen-reader/index.js";
export {
  defaultNameReader,
  defaultSpokenFunctions,
  defineNameReader,
  mixedNumberReader,
  negativeReader,
  numberReader,
} from "./plugins/screen-reader/run-readers.js";
export { greek, greekShorthands } from "./plugins/greek/index.js";
export {
  uprightNames,
  type UprightNamesOptions,
} from "./plugins/upright-names/index.js";
export { symbols, symbolShorthands } from "./plugins/symbols/index.js";
export { names } from "./plugins/names/index.js";
export { bracketDepth } from "./plugins/bracket-depth/index.js";
export {
  fractionBead,
  fractions,
  type FractionsOptions,
} from "./plugins/fractions/index.js";
export { scripts, subsupBead } from "./plugins/scripts/index.js";
export {
  radicalBead,
  radicals,
  radicalShorthands,
} from "./plugins/radicals/index.js";
export {
  matrices,
  matrixBead,
  matrixShorthands,
} from "./plugins/matrices/index.js";
export {
  matrixResizing,
  type MatrixResizeSizeLabel,
  type MatrixResizingOptions,
} from "./plugins/matrix-resizing/index.js";
export {
  defaultMatrixResizeHandle,
  matrixResizeCircle,
  matrixResizeCorner,
  matrixResizeGrip,
  matrixResizeTriangle,
  type MatrixResizeHandle,
  type MatrixResizeHandleStyle,
  type MatrixResizeHandleView,
} from "./plugins/matrix-resizing/handles.js";
export { parameters } from "./plugins/parameters/index.js";
export {
  scrubbableDecimals,
  type ScrubbableDecimalsOptions,
} from "./plugins/scrubbable-decimals/index.js";
export { systemBead, systems } from "./plugins/systems/index.js";
export {
  piecewiseBead,
  piecewiseFunctions,
} from "./plugins/piecewise-functions/index.js";
export { sumBead, sums, sumShorthands } from "./plugins/sums/index.js";
export {
  integralBead,
  integrals,
  integralShorthands,
} from "./plugins/integrals/index.js";
export { limitBead, limits, limitShorthands } from "./plugins/limits/index.js";
export { caretMatches } from "./plugins/caret-matches/index.js";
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
  doubleVerticalBarShape,
  mark,
  markCharacters,
  parenShape,
  radicalShape,
  stack,
  verticalBarShape,
  type Align,
  type BesideOptions,
  type CellPart,
  type CellsOptions,
  type CharacterMarkOptions,
  type MarkCharacter,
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
  latexMimeType,
  pasteClipboard,
  type Block,
  type ClipboardContent,
} from "./clipboard.js";
export {
  clipboardKeyHandlers,
  copy,
  cut,
  paste,
} from "./plugins/editing/clipboard.js";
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
} from "./plugins/editing/move.js";
export {
  chunkKeyHandlers,
  deleteChunk,
  moveByChunk,
  selectByChunk,
} from "./plugins/editing/chunk.js";
export {
  backspace,
  deleteKeyHandlers,
  forwardDelete,
} from "./plugins/editing/delete.js";
export {
  scriptKeyHandlers,
  subscript,
  superscript,
} from "./plugins/scripts/key-handlers.js";
export {
  addColumn,
  addRow,
  slotArrayKeyHandlers,
} from "./plugins/editing/slot-arrays.js";
export {
  cycleVerbosity,
  readAllCommand,
  readSelectionCommand,
  readSlotCommand,
  reviewKeyHandlers,
  showHelpKeyHandler,
  whereAmICommand,
} from "./plugins/screen-reader/key-handlers.js";
export {
  readAll,
  readCurrentSlot,
  readSelection,
  whereAmI,
  type ReviewOptions,
} from "./review.js";
export { typeCharacter, typeKey } from "./plugins/typing/key-handlers.js";
export { redo, undo, undoKeyHandlers } from "./plugins/editing/undo.js";
export { selectAll } from "./plugins/editing/select-all.js";
export { replaceNode, type ReplaceNodeOptions } from "./replace-node.js";
export {
  caretAt,
  deleteRange,
  insert,
  replaceRange,
  updateStrand,
} from "./edit.js";
export { wrap } from "./wrap.js";
export {
  defaultNumerator,
  defineSlashFraction,
  numeratorOperators,
  slashFraction,
  type NumeratorRule,
} from "./plugins/fractions/key-handlers.js";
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
  resizeGrid,
  type GridLocation,
  type GridSize,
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
export { chunkBoundary, type ChunkConfig } from "./run-readers.js";
