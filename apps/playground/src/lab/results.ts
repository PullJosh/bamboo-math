// What a tester heard running one of the lab's checks, as Markdown to paste
// into an issue (#109). Nothing is saved.

import type { Platform, Verbosity } from "@math-libraries/input";
import { expectedText, stepKeys, type LabCheck } from "./checks.js";

/** What the tester marked for one row of a check. */
export interface RowResult {
  heard?: "yes" | "no";
  note?: string;
}

/** One row of a check: starting it (if its focus is checked), then each step. */
export interface CheckRow {
  /** "Start", or the step's number. */
  step: string;
  keys: { label: string; spoken: string };
  /** As `expectedText` gives it. */
  expected: string | null | undefined;
}

/** The rows of a check, as run on a platform at a verbosity. */
export function checkRows(
  check: LabCheck,
  platform: Platform,
  verbosity: Verbosity,
): CheckRow[] {
  const focus: CheckRow[] =
    check.focus === undefined
      ? []
      : [
          {
            step: "Start",
            keys: { label: "Start", spoken: "Start" },
            expected: expectedText(check.focus, platform, verbosity),
          },
        ];
  return [
    ...focus,
    ...check.steps.map((step, i) => ({
      step: String(i + 1),
      keys: stepKeys(step.press, platform),
      expected: expectedText(step.announcement, platform, verbosity),
    })),
  ];
}

/** How an expected announcement is written out. */
export function expectedLabel(expected: string | null | undefined): string {
  if (expected === undefined) return "Not checked";
  return expected === null ? "Nothing" : expected;
}

const platformNames: Record<Platform, string> = {
  mac: "Mac",
  windows: "Windows",
  other: "Other",
};

/** A table cell's text, with pipes and line breaks kept out of the table. */
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** The results of a check, as Markdown. */
export function resultsMarkdown(run: {
  check: LabCheck;
  /** A link that opens the check. */
  link: string;
  screenReader: string;
  browser: string;
  platform: Platform;
  /** Whether the lab's platform override set the platform. */
  platformOverridden: boolean;
  verbosity: Verbosity;
  /** One for each row, in order. */
  results: readonly RowResult[];
}): string {
  const { check } = run;
  const rows = checkRows(check, run.platform, run.verbosity);
  const given = (value: string) => value || "not given";
  const platform = `${platformNames[run.platform]} (${run.platformOverridden ? "set in the lab" : "detected"})`;
  return [
    `**Lab check:** ${[...check.groups, check.name].join(" › ")}`,
    "",
    `- Screen reader: ${given(run.screenReader)}`,
    `- Browser: ${given(run.browser)}`,
    `- Platform: ${platform}`,
    `- Verbosity: ${run.verbosity}`,
    `- Check: ${given(run.link)}`,
    "",
    "| Step | Keys | Expected | Result | Note |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map((row, i) => {
      const { heard, note = "" } = run.results[i] ?? {};
      const result =
        row.expected === undefined
          ? "Not checked"
          : heard === "yes"
            ? "Heard it"
            : heard === "no"
              ? "Heard something else"
              : "Not marked";
      return `| ${[
        row.step,
        row.keys.label,
        expectedLabel(row.expected),
        result,
        note,
      ]
        .map(cell)
        .join(" | ")} |`;
    }),
  ].join("\n");
}
