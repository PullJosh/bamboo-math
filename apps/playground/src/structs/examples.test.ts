import { describe, expect, test } from "vitest";
import { validate, type Node } from "@math-libraries/structs";
import { run } from "./evaluate.js";
import { sections, type Example } from "./examples.js";

// Example code is plain strings, so nothing typechecks it. Running every
// example here catches one that structs has stopped accepting.

type Expect = "node" | "value" | "throws" | "problems";

/** Every piece of code a card runs, and what it should give. */
function codesOf(example: Example): [string, Expect][] {
  switch (example.kind) {
    case "missing":
      return [];
    case "error":
      return [[example.code, "throws"]];
    case "problems":
      return [[example.code, "problems"]];
    case "compare":
      return [
        [example.a.code, "node"],
        [example.b.code, "node"],
      ];
    case "contexts":
      return [
        [example.code, "node"],
        ...example.readings.map((r): [string, Expect] => [r.context, "value"]),
      ];
    case "node":
      return [
        [example.code, "node"],
        ...(example.context
          ? [[example.context, "value"] as [string, Expect]]
          : []),
      ];
    case "paths":
    case "free":
      return [[example.code, "node"]];
    default:
      return [[example.code, "value"]];
  }
}

describe.each(sections)("$title", (section) => {
  test.each(section.examples)("$title", (example) => {
    for (const [code, expected] of codesOf(example)) {
      const outcome = run(code);
      if (expected === "throws") {
        expect(outcome.ok, `expected to throw:\n${code}`).toBe(false);
        continue;
      }
      expect(outcome.ok ? null : outcome.error, code).toBeNull();
      if ((expected === "node" || expected === "problems") && outcome.ok) {
        expect(outcome.value, code).toHaveProperty("kind");
      }
      if (expected === "problems" && outcome.ok) {
        expect(validate(outcome.value as Node), code).not.toEqual([]);
      }
    }
  });
});

test("section ids are unique", () => {
  const ids = sections.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});
