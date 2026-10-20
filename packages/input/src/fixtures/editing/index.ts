import { chunkScenarios } from "./chunks.js";
import { clipboardScenarios } from "./clipboard.js";
import { deletingScenarios } from "./deleting.js";
import type { EditingDraft, EditingScenario } from "./scenario.js";
import { fractionScenarios } from "./fraction.js";
import { reviewScenarios } from "./review.js";
import { scriptScenarios } from "./scripts.js";
import { selectingScenarios } from "./selecting.js";
import { shorthandScenarios } from "./shorthands.js";
import { tabScenarios } from "./tab.js";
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
  // Tab and Shift+Tab.
  ...tabScenarios,
  // The chunk keys: moving, selecting and deleting by chunk.
  ...chunkScenarios,
  // Copy, cut and paste.
  ...clipboardScenarios,
  // Review commands and cycling verbosity.
  ...reviewScenarios,
];

export const editingScenarios: EditingScenario[] = drafts.map(
  ({ groups = [], ...d }) => ({
    ...d,
    groups,
    id: [...groups, d.name].join(" › "),
  }),
);
