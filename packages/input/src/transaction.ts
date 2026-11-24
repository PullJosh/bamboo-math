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
  checkPosition,
  samePosition,
  type PathStep,
  type Bead,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/strands";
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

/** Options for `tx.insert`. Both are off by default. */
export interface InsertOptions {
  /**
   * Whether the insert is typing: as the transaction's only edit, at a
   * caret, it merges into a run of typing for undo.
   */
  mergeTyping?: boolean;
  /**
   * Whether shorthands are checked at the caret once the transaction ends.
   * Replacing one is an undo step of its own, after the transaction's.
   */
  applyShorthands?: boolean;
}

/**
 * The user preferences as a transaction sees them (ADR 0018): the current
 * values, as the transaction's actions have left them, and the values the
 * input allows.
 */
export interface TransactionPreferences {
  /** The value the input uses for a preference. */
  get<K extends PreferenceName>(name: K): Preferences[K];
  /**
   * Changes a preference. It isn't an edit and is never undone. Whatever
   * owns the DOM writes it to the preference store once the transaction
   * ends. Throws if the input doesn't allow the value.
   */
  set<K extends PreferenceName>(name: K, value: Preferences[K]): void;
  /** The values the input allows for a preference. */
  allowed<K extends PreferenceName>(name: K): readonly Preferences[K][];
}

/**
 * Everything one key press, or one call to `act`, does to an input (ADR
 * 0019). Each action runs one of the exported pure helpers on a draft, and
 * `state` always shows the draft as it stands, so a later action builds on
 * an earlier one. Nothing is applied until the transaction ends, and nothing
 * at all if anything in it throws.
 *
 * A transaction that changes the contents is one undo step. One that changes
 * only the selection records nothing, but ends a run of typing. One that
 * takes no action ignores the key press.
 */
export interface Transaction {
  /** The draft: the state as the actions so far have left it. */
  readonly state: InputState;
  /** The input's config. */
  readonly config: InputConfig;
  /** The user preferences: read them, and change them as an action. */
  readonly preferences: TransactionPreferences;
  /**
   * Whether the input reads aloud, for key handlers that read part of it,
   * such as the review commands: when it doesn't, they read nothing. What
   * it reads with, the bead types' readings and the run readers, is in
   * `config`.
   */
  readonly reading: boolean;
  /**
   * The draft's contents parsed with the config's grammar, and the structs
   * context the input was given, or `undefined` when the config has none.
   * Parsed when first read, at most once for the same contents.
   */
  readonly parsed: StructsParseResult | undefined;
  /**
   * The structs context the input was given, for key handlers that find
   * names in runs of letters, such as the chunk keys: its `functions` are
   * the function names (root ADR 0002).
   */
  readonly structsContext: Context | undefined;
  /**
   * Inserts beads at the selection, replacing what its range covers, and
   * leaves a caret just after them (see `insert`).
   */
  insert(beads: readonly Bead[], options?: InsertOptions): void;
  /**
   * Deletes what a range covers, by default the selection's (see
   * `deleteRange`).
   */
  delete(range?: Range): void;
  /** Sets the selection. Throws if it doesn't point into the contents. */
  select(selection: Selection): void;
  /** Moves the selection as a move key would (see `moveSelection`). */
  move(key: MoveKey, options?: { shift?: boolean }): void;
  /** Wraps the beads a strand range covers in a new bead (see `wrap`). */
  wrap(range: StrandRange, wrapper: Bead, slot: string, caretIn?: string): void;
  /** Unwraps the bead at `index` in the strand at `path` (see `unwrap`). */
  unwrap(path: readonly PathStep[], index: number): void;
  /**
   * Adds an item to a slot array (see `addSlotArrayItem`). Returns `false`,
   * taking no action, when the slot array can't grow that way.
   */
  addSlotArrayItem(
    slotPath: readonly PathStep[],
    growth: SlotArrayGrowth,
  ): boolean;
  /**
   * Removes an item of a slot array (see `removeSlotArrayItem`). Returns
   * `false`, taking no action, when there's no such item to remove.
   */
  removeSlotArrayItem(
    slotPath: readonly PathStep[],
    removal: SlotArrayRemoval,
    direction: EditDirection,
  ): boolean;
  /**
   * Replaces the beads a strand range covers, keeping the selection where it
   * was in the contents around them (see `replaceRange`), as a drag or a
   * slider changing a number does.
   */
  replaceRange(
    range: { path: readonly PathStep[]; start: number; end: number },
    beads: readonly Bead[],
  ): void;
  /**
   * Replaces the beads a parsed node was written with, so that the contents
   * parse as the node replaced by what `beads` parse to, in brackets if they
   * need them, or folding their sign into the operator before the node with
   * `flipOperator` (see `replaceNode`). Returns `false`, taking no action,
   * when there's no such node or no way of writing the beads there gives
   * that.
   */
  replaceNode(
    path: readonly StructsPathStep[],
    beads: readonly Bead[],
    options?: ReplaceNodeOptions,
  ): boolean;
  /**
   * Resizes a grid, such as a matrix's cells (see `resizeGrid`). Returns
   * `false`, taking no action, when there's no such grid or it's already
   * that size within its limits.
   */
  resizeGrid(grid: GridLocation, size: GridSize): boolean;
  /**
   * Adds an optional slot (see `addOptionalSlot`). Returns `false`, taking no
   * action, when there's no optional slot there.
   */
  addOptionalSlot(slotPath: readonly PathStep[]): boolean;
  /**
   * Removes an optional slot (see `removeOptionalSlot`). Returns `false`,
   * taking no action, when the slot isn't optional.
   */
  removeOptionalSlot(
    slotPath: readonly PathStep[],
    direction: EditDirection,
  ): boolean;
  /**
   * Pastes clipboard content at the selection (see `pasteClipboard`).
   * Returns `false`, taking no action, when there's nothing to paste here.
   */
  paste(clipboard: ClipboardContent): boolean;
  /**
   * Replaces the contents and selection, for edits no other action covers,
   * such as a custom bead type's.
   */
  replace(snapshot: Snapshot): void;
  /**
   * Brings back the contents and selection from before the latest undo step.
   * Takes the press even when there is nothing to undo.
   */
  undo(): void;
  /**
   * Brings back what the latest undo took back. Takes the press even when
   * there is nothing to redo.
   */
  redo(): void;
  /**
   * Puts content on the clipboard. Only works when the key press came with
   * the clipboard, from a copy or cut event (ADR 0009); throws anywhere else,
   * including in `act`.
   */
  setClipboard(content: ClipboardContent): void;
  /**
   * Has the screen reader say `text`, in place of the default announcement.
   * Several are said in order.
   */
  announce(text: string): void;
  /**
   * Opens the help screen (ADR 0022): whatever owns the DOM calls the
   * input's `showHelp`. It isn't an edit, and has no default announcement.
   */
  showHelp(): void;
}

/**
 * What a transaction that took an action leaves, as plain data for whatever
 * owns the DOM to apply: the new state, with the edit recorded in its undo
 * history, what to announce, the user preferences it changed, and any content
 * for the clipboard.
 */
export interface TransactionResult {
  state: InputState;
  /** What the transaction announced, its announcements in order. */
  announcement?: string;
  /**
   * The user preferences the transaction changed, for whatever owns the DOM
   * to write to their preference stores.
   */
  preferences?: Partial<Preferences>;
  /** Content for whatever owns the DOM to put on the clipboard. */
  clipboard?: ClipboardContent;
  /** Whether to open the help screen, for whatever owns the DOM. */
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
