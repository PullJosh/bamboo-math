import type { AnyStep } from "@math-libraries/compute";
import { nodeAt, toDebugString, type Node } from "@math-libraries/structs";
import { expect, test } from "vitest";
import { sections } from "./examples.js";
import { computationOf, run, type Ran } from "./run.js";

// What every card's trace highlights, as text, kept as a snapshot. Any change
// to a highlight shows up as a readable diff for a person to review, and a
// highlight pointing at nothing shows as MISSING.

function value(code: string, input?: Node): unknown {
  const outcome = run(code, input);
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

function describeSteps(steps: readonly AnyStep[], indent: string): string[] {
  const part = (root: Node, path: readonly (string | number)[]) => {
    const node = nodeAt(root, path);
    return node ? toDebugString(node) : `MISSING ${JSON.stringify(path)}`;
  };
  return steps.flatMap((step) => [
    `${indent}${step.rule}: ${toDebugString(step.before)}  →  ${toDebugString(step.after)}`,
    ...step.highlights.map(
      (h) =>
        `${indent}  ${h.role ? `${h.role}: ` : ""}${h.before.map((p) => part(step.before, p)).join(", ")} → ${h.after.map((p) => part(step.after, p)).join(", ")}`,
    ),
    ...describeSteps(step.substeps ?? [], indent + "    "),
  ]);
}

test("every card's highlights", () => {
  const text = sections.flatMap((section) =>
    section.examples.flatMap((example) => {
      if (example.kind !== "computation") return [];
      const input = value(example.input) as Node;
      const { computation } = computationOf(value(example.code, input) as Ran);
      return [
        `## ${section.title} / ${example.title}`,
        ...describeSteps(computation.steps, ""),
        "",
      ];
    }),
  );
  expect(text.join("\n")).toMatchSnapshot();
  expect(text.join("\n")).not.toContain("MISSING");
});
