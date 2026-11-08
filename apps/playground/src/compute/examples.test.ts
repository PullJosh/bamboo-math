import type { Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { sections } from "./examples.js";
import { run } from "./run.js";

// Example code is plain strings, so nothing typechecks it. Running every card
// here catches one compute has stopped accepting.

describe.each(sections)("$title", (section) => {
  test.each(section.examples)("$title", (example) => {
    const input = run(example.input);
    if (!input.ok) throw input.error;
    expect(input.value).toHaveProperty("kind");
    const outcome = run(example.code, input.value as Node);
    if (example.kind === "error") expect(outcome.ok).toBe(false);
    else if (!outcome.ok) throw outcome.error;
  });
});

test("section ids are unique", () => {
  const ids = sections.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});
