import { reviewKeyHandlers } from "../key-handlers/review.js";
import { definePlugin } from "../plugin.js";

// The `screenReader` plugin (ADR 0029), made with the same public exports plugin
// authors use.

/** The screen reader's review commands, verbosity and the help screen. */
export const screenReader = definePlugin("screenReader", () => ({
  keyHandlers: reviewKeyHandlers,
}));
