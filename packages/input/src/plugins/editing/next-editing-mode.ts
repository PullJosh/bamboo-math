import { defineKeyHandler } from "../../key-handler.js";

// ADR 0043. Not Alt+Shift+M, which ChromeOS takes.
/**
 * The key handler for Alt+Shift+F (Option+Shift+F on
 * a Mac), which changes the user's `editingMode` preference to the input's
 * next mode, and from the last back to the first.
 *
 * With one mode it ignores the key press. The help screen lists it as "Next
 * editing mode" when there's more than one.
 */
export const nextEditingMode = defineKeyHandler({
  help: {
    name: "Next editing mode",
    section: "Preferences",
    preference: "editingMode",
  },
  keys: "Alt+Shift+KeyF",
  inTextModes: true,
  handle: (_press, tx) => {
    const modes = tx.preferences.allowed("editingMode");
    if (modes.length < 2) return;
    const current = modes.indexOf(tx.preferences.get("editingMode"));
    // The input announces the mode it changes to.
    tx.preferences.set("editingMode", modes[(current + 1) % modes.length]!);
  },
});
