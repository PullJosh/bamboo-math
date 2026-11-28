import { chunkScenarios } from "./chunks.js";
import { clipboardScenarios } from "./clipboard.js";
import { deletingScenarios } from "./deleting.js";
import type { EditingDraft, EditingScenario } from "./scenario.js";
import { fractionScenarios } from "./fraction.js";
import { reviewScenarios } from "./review.js";
import { scriptScenarios } from "./scripts.js";
import { selectingScenarios } from "./selecting.js";
import { shorthandScenarios } from "./shorthands.js";
import { typingScenarios } from "./typing.js";
import { undoScenarios } from "./undo.js";

export * from "./scenario.js";

// The editing scenarios, one module per group of key handlers. Each group is
// spread in on its own line.

const drafts: EditingDraft[] = [
  // Typing characters.
  ...typingScenarios,
  // Making fractions with `/`.
  ...fractionScenarios,
  // ^ and _ for superscripts and subscripts.
  ...scriptScenarios,
  // Backspace and Delete.
  ...deletingScenarios,
  // Undo and redo.
  ...undoScenarios,
  // Shorthands, such as "sqrt" and "pi".
  ...shorthandScenarios,
  // Mod+A.
  ...selectingScenarios,
  // The chunk keys: moving, selecting and deleting by chunk.
  ...chunkScenarios,
  // Copy, cut and paste.
  ...clipboardScenarios,
  // Review commands and cycling verbosity.
  ...reviewScenarios,
];

/**
 * AI-GENERATED DESCRIPTION: Edits to check, each a starting state and a
 * series of key presses with the contents, selection and announcement each
 * should lead to. They cover typing, fractions, scripts, deleting, undo,
 * shorthands, select all, the chunk keys, the clipboard and review commands.
 * The input's tests run them, and the playground shows them as demos.
 */
export const editingScenarios: EditingScenario[] = drafts.map(
  ({ groups = [], ...d }) => ({
    ...d,
    groups,
    id: [...groups, d.name].join(" › "),
  }),
);
