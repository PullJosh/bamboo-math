import { expect, test } from "vitest";
import * as input from "./index.js";

// Issues #221 and #222 decided which names the entry keeps: 68 in all, 40
// values and the 28 types below. Types are checked with `@ts-expect-error`,
// since only values exist at run time.
test("the entry exports exactly the values it keeps", () => {
  expect(Object.keys(input).sort()).toEqual(
    [
      "act",
      "beside",
      "bracketDepth",
      "caretMatches",
      "cells",
      "createState",
      "defaults",
      "defineBead",
      "defineKeyHandler",
      "definePlugin",
      "definePreset",
      "defineShorthand",
      "editing",
      "fractions",
      "greek",
      "h",
      "handleKeyPress",
      "integrals",
      "limits",
      "mark",
      "matrices",
      "matrixResizing",
      "memoryPreferenceStore",
      "names",
      "parameters",
      "piecewiseFunctions",
      "radicals",
      "readRunBead",
      "readSlot",
      "renderSlot",
      "resolvePlugins",
      "screenReader",
      "scripts",
      "scrubbableDecimals",
      "stack",
      "sums",
      "symbols",
      "systems",
      "typing",
      "uprightNames",
    ].sort(),
  );
});

// Each type the entry keeps; every line must resolve.
export type Kept = [
  input.BeadAnchor,
  input.BeadRun,
  input.InputConfig,
  input.InputState,
  input.KeyHandler,
  input.MathPlugin,
  input.MatrixResizeHandle,
  input.MatrixResizeHandleView,
  input.MoveKey,
  input.Overlay,
  input.OverlayPart,
  input.Overrides<input.PluginList>,
  input.Platform,
  input.PluginList,
  input.PluginView,
  input.PreferenceName,
  input.PreferenceOptions,
  input.Preferences,
  input.PreferenceStore<"verbosity">,
  input.RangeAnchor,
  input.RunReader,
  input.Selection,
  input.SemanticStyle,
  input.Shorthand,
  input.Speech,
  input.StrandRange,
  input.Transaction,
  input.Verbosity,
];

// Each line names a type that went private; it must not resolve.
export type Private = [
  // @ts-expect-error AllowedPreferences is private.
  input.AllowedPreferences,
  // @ts-expect-error InputContext is private.
  input.InputContext,
  // @ts-expect-error KeyPress is private.
  input.KeyPress,
  // @ts-expect-error KeyEntry is private.
  input.KeyEntry,
  // @ts-expect-error Modifier is private.
  input.Modifier,
  // @ts-expect-error HandledKeyPress is private.
  input.HandledKeyPress,
  // @ts-expect-error TransactionResult is private.
  input.TransactionResult,
  // @ts-expect-error History is private.
  input.History,
  // @ts-expect-error Snapshot is private.
  input.Snapshot,
  // @ts-expect-error UndoStep is private.
  input.UndoStep,
  // @ts-expect-error Range is private.
  input.Range,
  // @ts-expect-error SlotRange is private.
  input.SlotRange,
  // @ts-expect-error SlotRangeDirection is private.
  input.SlotRangeDirection,
  // @ts-expect-error PreferenceChoices is private.
  input.PreferenceChoices,
  // @ts-expect-error PreferenceOption is private.
  input.PreferenceOption,
  // @ts-expect-error Shortcut is private.
  input.Shortcut,
  // @ts-expect-error ShortcutKeys is private.
  input.ShortcutKeys,
  // @ts-expect-error ListedShorthand is private.
  input.ListedShorthand,
  // @ts-expect-error ReviewOptions is private.
  input.ReviewOptions,
  // @ts-expect-error ReadAloudOptions is private.
  input.ReadAloudOptions,
  // @ts-expect-error ReadingContext is private.
  input.ReadingContext,
  // @ts-expect-error Block is private.
  input.Block,
  // @ts-expect-error ClipboardContent is private.
  input.ClipboardContent,
  // @ts-expect-error DefaultPlugins is private: derive it from createInput.
  input.DefaultPlugins,
  // @ts-expect-error UntypedOverrides is private.
  input.UntypedOverrides,
  // @ts-expect-error BeadDefinition is private.
  input.BeadDefinition,
  // @ts-expect-error Box is private.
  input.Box,
  // @ts-expect-error MarkShape is private.
  input.MarkShape,
];
