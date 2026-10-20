import { expect, test } from "vitest";
import { findCheck } from "./checks.js";
import { resultsMarkdown } from "./results.js";

const check = findCheck(
  "Left and Right over beads with no present slots › Right moves one gap at a time through the root strand",
)!;

test("writes the setup and each step's result as Markdown", () => {
  const markdown = resultsMarkdown({
    check,
    link: "https://example.test/lab?check=x",
    screenReader: "VoiceOver (macOS)",
    browser: "Safari",
    platform: "mac",
    platformOverridden: false,
    verbosity: "verbose",
    results: [{ heard: "yes" }, { heard: "no", note: "said x | y" }],
  });
  expect(markdown.split("\n").slice(0, 9)).toEqual([
    "**Lab check:** Left and Right over beads with no present slots › Right moves one gap at a time through the root strand",
    "",
    "- Screen reader: VoiceOver (macOS)",
    "- Browser: Safari",
    "- Platform: Mac (detected)",
    "- Verbosity: verbose",
    "- Check: https://example.test/lab?check=x",
    "",
    "| Step | Keys | Expected | Result | Note |",
  ]);
  const rows = markdown.split("\n").slice(10);
  expect(rows[0]).toMatch(/^\| 1 \| → \| x \| Heard it \|  \|$/);
  expect(rows[1]).toMatch(
    /^\| 2 \| → \| y \| Heard something else \| said x \\\| y \|$/,
  );
  expect(rows).toHaveLength(2);
});

test("names a platform set in the lab, and what wasn't given", () => {
  const markdown = resultsMarkdown({
    check,
    link: "",
    screenReader: "",
    browser: "",
    platform: "windows",
    platformOverridden: true,
    verbosity: "brief",
    results: [],
  });
  expect(markdown).toContain("- Screen reader: not given");
  expect(markdown).toContain("- Platform: Windows (set in the lab)");
  expect(markdown).toContain("| 1 | → | x | Not marked |  |");
});
