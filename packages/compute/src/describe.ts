import { toDebugString } from "@math-libraries/structs";
import { builtinRules } from "./builtins.js";
import type { Rule } from "./rule.js";
import type { AnyStep, Description } from "./trace.js";

export interface DescribeOptions {
  /** Custom rules whose steps may appear, alongside the built-in ones. */
  readonly rules?: readonly Rule[];
}

const builtins = new Map<string, Rule>(
  builtinRules.map((rule) => [rule.id, rule]),
);

function ruleFor(id: string, options: DescribeOptions): Rule {
  for (const rule of options.rules ?? []) {
    const builtin = builtins.get(rule.id);
    if (builtin && builtin !== rule) {
      throw new Error(
        `The custom rule "${rule.id}" has the id of a built-in rule`,
      );
    }
  }
  const rule = options.rules?.find((r) => r.id === id) ?? builtins.get(id);
  if (!rule) throw new Error(`No rule has the id "${id}"`);
  return rule;
}

/**
 * A step described in words, as text and math parts for typesetting:
 * `["Factor out the greatest common factor, ", { math: 3x }]`. Throws for a
 * rule id that is neither built in nor in `options.rules`.
 */
export function describeStep(
  step: AnyStep,
  options: DescribeOptions = {},
): Description {
  return ruleFor(step.rule, options).describe(step.details);
}

/** A step described in plain text, with math written by `toDebugString`. */
export function describeStepText(
  step: AnyStep,
  options: DescribeOptions = {},
): string {
  return describeStep(step, options)
    .map((part) => (typeof part === "string" ? part : toDebugString(part.math)))
    .join("");
}
