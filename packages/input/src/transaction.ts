import type {
  Context,
  PathStep as StructsPathStep,
} from "@math-libraries/structs";
import { replaceNode, type ReplaceNodeOptions } from "./replace-node.js";
import { addOptionalSlot } from "./add-optional-slot.js";
import {
  defaultAnnouncement,
  type ShorthandReplacement,
  type TakenAction,
} from "./announcement.js";
import { pasteClipboard, type ClipboardContent } from "./clipboard.js";
import type { InputConfig, InputContext } from "./config.js";
import { deleteRange, insert, replaceRange } from "./edit.js";
import { endTyping, record, travel } from "./history.js";
import type { KeyPress } from "./key-press.js";
import {
  unknownBeadType,
  type PathStep,
  type Bead,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/strands";
import { checkPosition, samePosition } from "./strand-helpers.js";
import { parseContents } from "./parsing.js";
import {
  preferenceValues,
  resolvePreference,
  type PreferenceName,
  type Preferences,
} from "./preferences.js";
import { rangeOf, type Range, type StrandRange } from "./range.js";
import { moveSelection, type MoveKey, type Selection } from "./selection.js";
import { applyShorthands, insertedBeforeCaret } from "./shorthand.js";
import {
  addSlotArrayItem,
  removeSlotArrayItem,
  resizeGrid,
  type GridLocation,
  type GridSize,
  type SlotArrayGrowth,
  type SlotArrayRemoval,
} from "./slot-arrays.js";
import type { InputState, Snapshot } from "./state.js";
import {
  removeOptionalSlot,
  unwrap,
  type EditDirection,
} from "./structure-edits.js";
import { wrap } from "./wrap.js";

/**
 * AI-GENERATED DESCRIPTION: Options for {@link Transaction.insert}. Both
 * default to `false`; a key handler for typing sets both.
 */
export interface InsertOptions {
  /**
   * AI-GENERATED DESCRIPTION: Whether to treat the insert as typing, so it
   * joins the current run of typing as one undo step. It only joins when the
   * insert is the transaction's only edit and the selection is a caret.
   */
  mergeTyping?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Whether to check for a completed shorthand at
   * the caret after the transaction ends. Replacing one is a separate undo
   * step after the transaction's own.
   */
  applyShorthands?: boolean;
}

// ADR 0018.
/**
 * AI-GENERATED DESCRIPTION: The user preferences as a transaction sees them,
 * including changes made earlier in the same transaction.
 */
export interface TransactionPreferences {
  /** AI-GENERATED DESCRIPTION: The value the input uses for a preference. */
  get<K extends PreferenceName>(name: K): Preferences[K];
  /**
   * AI-GENERATED DESCRIPTION: Changes a preference. The change isn't an edit
   * and is never undone. It's written to the preference store after the
   * transaction ends.
   *
   * @throws If the input doesn't allow `value`.
   */
  set<K extends PreferenceName>(name: K, value: Preferences[K]): void;
  /**
   * AI-GENERATED DESCRIPTION: The values the input allows for a preference.
   */
  allowed<K extends PreferenceName>(name: K): readonly Preferences[K][];
}

// ADR 0019.
/**
 * AI-GENERATED DESCRIPTION: Everything one key press, pointer gesture or call
 * to `act` does to an input, built up from actions. A key handler receives
 * one as `tx`.
 *
 * Each action changes a draft, and `state` always shows the draft, so a
 * later action builds on the earlier ones. Nothing is applied until the
 * transaction ends, and nothing at all if anything in it throws.
 *
 * A transaction that changes the contents is one undo step. One that only
 * moves the selection isn't an undo step, but ends a run of typing. One that
 * takes no action at all lets the key press pass to the next key handler.
 *
 * The edit actions run the exported edit helpers of the same names on the
 * draft, such as {@link insert} and {@link wrap}. Those that return a
 * `boolean` return `false`, and take no action, when the edit isn't
 * possible there.
 */
export interface Transaction {
  /**
   * AI-GENERATED DESCRIPTION: The draft: the state as the actions so far have
   * left it.
   */
  readonly state: InputState;
  /** AI-GENERATED DESCRIPTION: The input's config. */
  readonly config: InputConfig;
  /** AI-GENERATED DESCRIPTION: The user preferences, to read or change. */
  readonly preferences: TransactionPreferences;
  /**
   * AI-GENERATED DESCRIPTION: Whether the input speaks to a screen reader. A
   * key handler that only reads aloud, such as a review command, should do
   * nothing when it's `false`.
   */
  readonly reading: boolean;
  /**
   * AI-GENERATED DESCRIPTION: The draft's contents parsed with the config's
   * grammar, or `undefined` when the config has no grammar. Parsed the first
   * time it's read, and again only if the contents change.
   */
  readonly parsed: StructsParseResult | undefined;
  // Root ADR 0002.
  /**
   * AI-GENERATED DESCRIPTION: The structs context the input was given, if
   * any, which says which names are functions.
   */
  readonly structsContext: Context | undefined;
  /**
   * AI-GENERATED DESCRIPTION: Inserts beads at the selection, replacing what
   * it covers, and leaves a caret just after them. See {@link insert}.
   */
  insert(beads: readonly Bead[], options?: InsertOptions): void;
  /**
   * AI-GENERATED DESCRIPTION: Deletes what `range` covers, or what the
   * selection covers if it's left out. See {@link deleteRange}.
   */
  delete(range?: Range): void;
  /**
   * AI-GENERATED DESCRIPTION: Sets the selection.
   *
   * @throws If the anchor or head isn't a position in the contents.
   */
  select(selection: Selection): void;
  /**
   * AI-GENERATED DESCRIPTION: Moves the selection as the key would, following
   * the user's preferences. See {@link moveSelection}.
   */
  move(key: MoveKey, options?: { shift?: boolean }): void;
  /**
   * AI-GENERATED DESCRIPTION: Wraps the beads a strand range covers in a new
   * bead. See {@link wrap}.
   */
  wrap(range: StrandRange, wrapper: Bead, slot: string, caretIn?: string): void;
  /**
   * AI-GENERATED DESCRIPTION: Replaces the bead at `index` in the strand at
   * `path` with the contents of its slots. See {@link unwrap}.
   */
  unwrap(path: readonly PathStep[], index: number): void;
  /**
   * AI-GENERATED DESCRIPTION: Adds an item, row or column to a slot array.
   * See {@link addSlotArrayItem}.
   */
  addSlotArrayItem(
    slotPath: readonly PathStep[],
    growth: SlotArrayGrowth,
  ): boolean;
  /**
   * AI-GENERATED DESCRIPTION: Removes an item, row or column of a slot array.
   * See {@link removeSlotArrayItem}.
   */
  removeSlotArrayItem(
    slotPath: readonly PathStep[],
    removal: SlotArrayRemoval,
    direction: EditDirection,
  ): boolean;
  /**
   * AI-GENERATED DESCRIPTION: Replaces some beads without moving the
   * selection to them, as a drag or slider changing a number does. See
   * {@link replaceRange}.
   */
  replaceRange(
    range: { path: readonly PathStep[]; start: number; end: number },
    beads: readonly Bead[],
  ): void;
  /**
   * AI-GENERATED DESCRIPTION: Replaces the beads a parsed node was written
   * with, so the contents mean the same with that node swapped for what
   * `beads` mean. See {@link replaceNode}.
   */
  replaceNode(
    path: readonly StructsPathStep[],
    beads: readonly Bead[],
    options?: ReplaceNodeOptions,
  ): boolean;
  /**
   * AI-GENERATED DESCRIPTION: Resizes a grid, such as a matrix's cells. See
   * {@link resizeGrid}.
   */
  resizeGrid(grid: GridLocation, size: GridSize): boolean;
  /**
   * AI-GENERATED DESCRIPTION: Adds an empty optional slot and puts the caret
   * in it. See {@link addOptionalSlot}.
   */
  addOptionalSlot(slotPath: readonly PathStep[]): boolean;
  /**
   * AI-GENERATED DESCRIPTION: Removes an optional slot and its contents. See
   * {@link removeOptionalSlot}.
   */
  removeOptionalSlot(
    slotPath: readonly PathStep[],
    direction: EditDirection,
  ): boolean;
  /**
   * AI-GENERATED DESCRIPTION: Pastes clipboard content at the selection,
   * preferring the input's own bead format, then LaTeX, then plain text.
   * Returns `false`, taking no action, when there's nothing it can paste
   * there.
   */
  paste(clipboard: ClipboardContent): boolean;
  /**
   * AI-GENERATED DESCRIPTION: Replaces the contents and selection outright,
   * for an edit no other action covers, such as one specific to a custom
   * bead type.
   */
  replace(snapshot: Snapshot): void;
  /**
   * AI-GENERATED DESCRIPTION: Takes back the latest undo step. Counts as an
   * action even when there's nothing to undo, so the key press isn't passed
   * on.
   */
  undo(): void;
  /**
   * AI-GENERATED DESCRIPTION: Brings back what the latest undo took back.
   * Counts as an action even when there's nothing to redo.
   */
  redo(): void;
  // ADR 0009.
  /**
   * AI-GENERATED DESCRIPTION: Puts content on the clipboard.
   *
   * @throws Unless the key press is a copy or cut that came with the
   *   clipboard. It always throws inside `act`.
   */
  setClipboard(content: ClipboardContent): void;
  /**
   * AI-GENERATED DESCRIPTION: Has the screen reader say `text` instead of the
   * default announcement. Several announcements are said in order.
   */
  announce(text: string): void;
  // ADR 0022.
  /**
   * AI-GENERATED DESCRIPTION: Opens the help screen after the transaction
   * ends. It isn't an edit and has no default announcement.
   */
  showHelp(): void;
}

/**
 * AI-GENERATED DESCRIPTION: What a transaction that took an action produced,
 * as plain data for the DOM layer to apply.
 */
export interface TransactionResult {
  /**
   * AI-GENERATED DESCRIPTION: The new state, with the transaction recorded in
   * its undo history.
   */
  state: InputState;
  /**
   * AI-GENERATED DESCRIPTION: What to have the screen reader say, or
   * `undefined` for nothing.
   */
  announcement?: string;
  /**
   * AI-GENERATED DESCRIPTION: The user preferences the transaction changed,
   * to write to their preference stores.
   */
  preferences?: Partial<Preferences>;
  /** AI-GENERATED DESCRIPTION: Content to put on the clipboard. */
  clipboard?: ClipboardContent;
  /** AI-GENERATED DESCRIPTION: `true` when the help screen should open. */
  showHelp?: true;
}

/**
 * Runs `body` as a transaction on `state`, for a key press or, with no
 * press, for `act`. Returns what to apply, or `undefined` if `body` took no
 * action. Throws, applying nothing, if `body`, an action or a shorthand
 * throws.
 */
export function runTransaction(
  state: InputState,
  config: InputConfig,
  context: InputContext,
  press: KeyPress | undefined,
  body: (tx: Transaction) => void,
): TransactionResult | undefined {
  const allowed = <K extends PreferenceName>(name: K) =>
    context.allowedPreferences?.[name] ?? preferenceValues[name];
  const current: Partial<Preferences> = { ...context.preferences };
  for (const name of Object.keys(current) as PreferenceName[]) {
    if (!allowed(name).includes(current[name] as never)) {
      throw new Error(
        `The user preference ${name} is ${JSON.stringify(current[name])}, which the input doesn't allow. Pass the value effectivePreference gives, which is always allowed.`,
      );
    }
  }
  for (const name of Object.keys(preferenceValues) as PreferenceName[]) {
    if (current[name] === undefined) {
      Object.assign(current, {
        [name]: resolvePreference(name, { allowed: allowed(name) }).start,
      });
    }
  }
  const before = { ...current } as Preferences;
  const get = <K extends PreferenceName>(name: K): Preferences[K] =>
    current[name] as Preferences[K];
  /**
   * A root strand parsed with the config's grammar and the structs
   * context, or `undefined` when the config has no grammar.
   */
  const parse = (root: Strand) =>
    parseContents(root, config, context.structsContext);
  let draft = state;
  /** The draft as the last undo or redo left it, or the start. */
  let stepStart = state;
  /** The actions since `stepStart` that changed the contents. */
  let edits = 0;
  /** Whether the latest of those was a `mergeTyping` insert at a caret. */
  let typing = false;
  /** Whether any of those was a paste. */
  let pasted = false;
  let taken = false;
  let shorthands = false;
  let ended = false;
  const announcements: string[] = [];
  /** The actions taken, for the default announcement. */
  const actions: TakenAction[] = [];
  let clipboard: ClipboardContent | undefined;
  let showHelp = false;

  /** Throws if the transaction has ended. */
  const open = (name: string): void => {
    if (!ended) return;
    throw new Error(
      `tx.${name} was called after its transaction ended. Take every action before the key handler returns; to act on the input later, call input.act.`,
    );
  };
  /** Runs one action on the draft, checking what it leaves. */
  const action = (
    name: string,
    run: () => void,
    logged?: TakenAction,
  ): void => {
    open(name);
    const previous = draft;
    run();
    taken = true;
    actions.push(
      logged ??
        (draft.root !== previous.root
          ? { action: "edit", name }
          : name === "select"
            ? { action: "select" }
            : { action: "other", name }),
    );
    if (draft.root === previous.root) return;
    const unknown = unknownBeadType(draft.root, config.beadTypes);
    if (unknown !== undefined) {
      throw new Error(
        `tx.${name} left a bead whose bead type "${unknown}" isn't in the config's bead types. Add the bead type to the config's beadTypes, or don't make beads of it.`,
      );
    }
    edits++;
  };
  /** Runs a helper that may find nothing to do, taking no action then. */
  const maybe = (
    name: string,
    run: () => InputState | undefined,
    logged?: TakenAction,
  ): boolean => {
    open(name);
    const next = run();
    if (!next) return false;
    edit(name, () => next, logged);
    return true;
  };
  const edit = (name: string, run: () => InputState, logged?: TakenAction) =>
    action(
      name,
      () => {
        typing = false;
        draft = run();
      },
      logged,
    );
  /** Records the contents' changes since `stepStart` as an undo step. */
  const recorded = (): InputState => {
    if (draft.root === stepStart.root) {
      return { ...draft, history: endTyping(draft.history) };
    }
    const kind = pasted
      ? "paste"
      : edits === 1 && typing
        ? "merge-typing"
        : "own-step";
    return { ...draft, history: record(stepStart, draft, kind) };
  };
  /** Undoes or redoes, starting a new undo step from where it lands. */
  const travelTo = (from: "undo" | "redo") => {
    action(from, () => {
      draft = travel(recorded(), from);
      stepStart = draft;
    });
    // Counted after the action, which counts the undo itself as an edit.
    edits = 0;
    typing = false;
    pasted = false;
  };

  const tx: Transaction = {
    get state() {
      return draft;
    },
    config,
    reading: context.reading ?? false,
    structsContext: context.structsContext,
    get parsed() {
      return parse(draft.root);
    },
    preferences: {
      get,
      allowed,
      set(name, value) {
        action("preferences.set", () => {
          if (!allowed(name).includes(value)) {
            throw new Error(
              `tx.preferences.set was called with ${JSON.stringify(value)} for ${name}, which the input doesn't allow. Check tx.preferences.allowed("${name}") first.`,
            );
          }
          current[name] = value;
        });
      },
    },
    insert(beads, options = {}) {
      action(
        "insert",
        () => {
          const { anchor, head } = draft.selection;
          draft = insert(draft, beads, config);
          typing = !!options.mergeTyping && samePosition(anchor, head);
          if (options.applyShorthands) shorthands = true;
        },
        { action: "edit", name: "insert", beads },
      );
    },
    delete(range) {
      edit("delete", () =>
        deleteRange(
          draft,
          range ?? rangeOf(draft.root, draft.selection, config),
        ),
      );
    },
    select(selection) {
      action("select", () => {
        checkPosition(draft.root, selection.anchor);
        checkPosition(draft.root, selection.head);
        draft = { ...draft, selection };
      });
    },
    move(key, options = {}) {
      action(
        "move",
        () => {
          draft = moveSelection(draft, { key, shift: options.shift }, config, {
            arrowMovementStyle: get("arrowMovementStyle"),
            upDownToEdges: get("upDownToEdges"),
          });
        },
        { action: "move", key, shift: !!options.shift },
      );
    },
    wrap(range, wrapper, slot, caretIn) {
      edit("wrap", () => wrap(draft, range, wrapper, slot, caretIn));
    },
    unwrap(path, index) {
      edit("unwrap", () => unwrap(draft, path, index, config));
    },
    addSlotArrayItem(slotPath, growth) {
      return maybe("addSlotArrayItem", () =>
        addSlotArrayItem(draft, slotPath, growth, config),
      );
    },
    removeSlotArrayItem(slotPath, removal, direction) {
      return maybe(
        "removeSlotArrayItem",
        () => removeSlotArrayItem(draft, slotPath, removal, direction, config),
        { action: "edit", name: "removeSlotArrayItem", slotPath, removal },
      );
    },
    replaceRange(range, beads) {
      edit("replaceRange", () => replaceRange(draft, range, beads));
    },
    replaceNode(path, beads, options) {
      return maybe("replaceNode", () =>
        replaceNode(draft, path, beads, parse, options),
      );
    },
    resizeGrid(grid, size) {
      return maybe("resizeGrid", () => resizeGrid(draft, grid, size, config));
    },
    addOptionalSlot(slotPath) {
      return maybe("addOptionalSlot", () =>
        addOptionalSlot(draft, slotPath, config),
      );
    },
    removeOptionalSlot(slotPath, direction) {
      return maybe(
        "removeOptionalSlot",
        () => removeOptionalSlot(draft, slotPath, direction, config),
        { action: "edit", name: "removeOptionalSlot", slotPath },
      );
    },
    paste(content) {
      const took = maybe("paste", () => pasteClipboard(draft, content, config));
      if (took) pasted = true;
      return took;
    },
    replace({ root, selection }) {
      edit("replace", () => {
        checkPosition(root, selection.anchor);
        checkPosition(root, selection.head);
        return { ...draft, root, selection };
      });
    },
    undo() {
      travelTo("undo");
    },
    redo() {
      travelTo("redo");
    },
    setClipboard(content) {
      action("setClipboard", () => {
        if (!press?.clipboard) {
          throw new Error(
            press
              ? `tx.setClipboard was called for a key press that didn't come with the clipboard. Only a copy or cut event can write to it (ADR 0009): check press.clipboard before calling setClipboard, and take no action without it, so that the browser fires the copy or cut event.`
              : `tx.setClipboard was called in input.act, which can't write to the clipboard: browsers only let a page write to it in a copy or cut event. Copy from a key handler for Mod+C or Mod+X instead.`,
          );
        }
        clipboard = content;
      });
    },
    announce(text) {
      action("announce", () => {
        announcements.push(text);
      });
    },
    showHelp() {
      action("showHelp", () => {
        showHelp = true;
      });
    },
  };

  try {
    body(tx);
  } finally {
    ended = true;
  }
  if (!taken) return undefined;
  const changed: Partial<Preferences> = {};
  for (const name of Object.keys(before) as PreferenceName[]) {
    if (current[name] !== before[name]) {
      Object.assign(changed, { [name]: current[name] });
    }
  }
  let next = recorded();
  let replaced: ShorthandReplacement | undefined;
  if (shorthands && insertedBeforeCaret(state.root, next)) {
    ({ state: next, replaced } = replaceShorthand(next, config));
  }
  // Any announcement replaces the default, worked out after shorthands.
  // Opening help has none: the screen reader reads the help screen.
  const announcement =
    announcements.length > 0
      ? announcements.join(" ")
      : showHelp
        ? undefined
        : !context.reading
          ? undefined
          : defaultAnnouncement({
              before: state,
              after: next,
              actions,
              ...(replaced && { shorthand: replaced }),
              config,
              verbosity: get("verbosity"),
              platform: context.platform,
              ...(press && { key: press.key }),
              ...(config.grammar && { parsed: parse }),
              ...(context.structsContext && {
                structsContext: context.structsContext,
              }),
            });
  return {
    state: next,
    ...(announcement !== undefined && { announcement }),
    ...(Object.keys(changed).length > 0 && { preferences: changed }),
    ...(clipboard && { clipboard }),
    ...(showHelp ? { showHelp: true as const } : {}),
  };
}

/**
 * The state with the shorthand that fires at the caret replaced, as an undo
 * step of its own after the transaction that completed it, so that undoing
 * it brings back what the user typed (ADR 0008), and where its replacement
 * is. The state as it was, and no replacement, if none fires.
 */
function replaceShorthand(
  state: InputState,
  config: InputConfig,
): { state: InputState; replaced?: ShorthandReplacement } {
  const fired = applyShorthands(state, config.shorthands);
  if (!fired) return { state };
  const after = fired.state;
  const unknown = unknownBeadType(after.root, config.beadTypes);
  if (unknown !== undefined) {
    throw new Error(
      `A shorthand replaced its match with a bead whose bead type "${unknown}" isn't in the config's bead types. Add the bead type to the config's beadTypes, or remove the shorthand.`,
    );
  }
  return {
    state: { ...after, history: record(state, after, "own-step") },
    replaced: fired.replaced,
  };
}
