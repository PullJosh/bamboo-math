// For browser tests only: records what an input reports to listeners added
// with `input.on`. Not part of the package's exports, and left out of its
// build.

import { vi } from "vitest";
import type { InputState } from "../state.js";
import type { Input } from "./create-input.js";

/**
 * A mock called with the event and state of each event `input` reports from
 * now on, such as `"input"`.
 */
export function recordEvents(input: Input) {
  const events = vi.fn<(type: string, state: InputState) => void>();
  input.on("input", (state) => events("input", state));
  input.on("selectionchange", (state) => events("selectionchange", state));
  return events;
}
