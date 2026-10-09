import type { EditingDraft, EditingScenario } from "./scenario.js";
import { typingScenarios } from "./typing.js";
import { undoScenarios } from "./undo.js";

export * from "./scenario.js";

// The editing scenarios, one module per group of key handlers. Each group is
// spread in on its own line.

const drafts: EditingDraft[] = [
  // Typing characters.
  ...typingScenarios,
  // Undo and redo.
  ...undoScenarios,
];

export const editingScenarios: EditingScenario[] = drafts.map(
  ({ groups = [], ...d }) => ({
    ...d,
    groups,
    id: [...groups, d.name].join(" › "),
  }),
);
