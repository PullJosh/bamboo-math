import { describeStep, type AnyStep } from "@math-libraries/compute";
import { expectValidTrace } from "@math-libraries/compute/testing";
import type { Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { sections } from "./examples.js";
import { computationOf, run, type Ran } from "./run.js";

// Example code is plain strings, so nothing typechecks it. Running every card
// here catches one compute has stopped accepting, and checks its trace.

function value(code: string, input?: Node): unknown {
  const outcome = run(code, input);
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

const allSteps = (steps: readonly AnyStep[]): AnyStep[] =>
  steps.flatMap((s) => [s, ...allSteps(s.substeps ?? [])]);

describe.each(sections)("$title", (section) => {
  test.each(section.examples)("$title", (example) => {
    const input = value(example.input) as Node;
    expect(input).toHaveProperty("kind");
    switch (example.kind) {
      case "computation": {
        const { computation, rules } = computationOf(
          value(example.code, input) as Ran,
        );
        expectValidTrace(computation, input);
        for (const step of allSteps(computation.steps)) {
          expect(describeStep(step, { rules }).length).toBeGreaterThan(0);
        }
        break;
      }
      case "matches":
        expect(Array.isArray(value(example.code, input))).toBe(true);
        break;
      case "value":
        expect(run(example.code, input).ok).toBe(true);
        break;
      case "error":
        expect(run(example.code, input).ok).toBe(false);
        break;
    }
  });
});

test("section ids are unique", () => {
  const ids = sections.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});
