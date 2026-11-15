// The screen reader lab's Checks section: one disclosure per check, opened
// one at a time, built when it's opened. What a tester marks lives only in
// this page (#109).

import type { Platform, Preferences } from "@math-libraries/input";
import { labChecks, type LabCheck } from "./checks.js";
import { preferencesToSet } from "./preferences.js";
import {
  checkRows,
  expectedLabel,
  resultsMarkdown,
  type RowResult,
} from "./results.js";

/** What the checks need from the rest of the lab. */
export interface ChecksContext {
  platform(): Platform;
  platformOverridden(): boolean;
  /** The saved user preferences, which the input uses. */
  preferences(): Preferences;
  screenReader(): string;
  browser(): string;
  /** Called with the open check's id, or `undefined` when none is open. */
  opened(id: string | undefined): void;
  /** Loads the check's starting math and caret and focuses the input. */
  start(check: LabCheck): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), properties);
  made.append(...children);
  return made;
}

/** Keys as the help screen shows them: a label, and words to say. */
function keysElement(keys: { label: string; spoken: string }): HTMLElement {
  return element(
    "kbd",
    {},
    element("span", { ariaHidden: "true" }, keys.label),
    element("span", { className: "visually-hidden" }, keys.spoken),
  );
}

const platformNames: Record<Platform, string> = {
  mac: "Mac",
  windows: "Windows",
  other: "other platforms",
};

/** Mounts every check into `list`, opening `open` if it's one of them. */
export function mountChecks(
  list: HTMLElement,
  context: ChecksContext,
  open: string | undefined,
): { refresh(): void } {
  /** What's been marked, by check id, row by row. */
  const results = new Map<string, RowResult[]>();
  const bodies = new Map<string, HTMLElement>();

  const fillBody = (check: LabCheck, body: HTMLElement) => {
    const marked = results.get(check.id) ?? [];
    results.set(check.id, marked);
    const platform = context.platform();
    const notes: string[] = [];
    if (check.platform && check.platform !== platform) {
      notes.push(
        `Written for ${platformNames[check.platform]}: Start sets the platform to it.`,
      );
    }
    const preferences = context.preferences();
    const toSet = Object.entries(
      preferencesToSet(check.preferences ?? {}, preferences),
    );
    if (toSet.length > 0) {
      const named = toSet
        .map(([name, value]) => `${name} ${String(value)}`)
        .join(", ");
      notes.push(`Before Start, set these in the input's help: ${named}.`);
    }
    const startButton = element(
      "button",
      { type: "button", className: "primary" },
      "Start",
    );
    startButton.addEventListener("click", () => context.start(check));

    const rows = checkRows(check, platform, preferences.verbosity);
    const steps = element("ol", { className: "steps" });
    rows.forEach((row, i) => {
      const result = (marked[i] ??= {});
      const item = element(
        "li",
        {},
        element(
          "div",
          { className: "step-keys" },
          row.step === "Start" ? "On Start" : "Press ",
          ...(row.step === "Start" ? [] : [keysElement(row.keys)]),
        ),
        element(
          "div",
          { className: "expected" },
          row.expected === undefined
            ? "Not checked"
            : `Expected: ${expectedLabel(row.expected)}`,
        ),
      );
      if (row.expected !== undefined) {
        const group = `${check.id}-${i}`;
        const choice = (value: "yes" | "no", label: string) => {
          const radio = element("input", {
            type: "radio",
            name: group,
            value,
            checked: result.heard === value,
          });
          radio.addEventListener("change", () => {
            result.heard = value;
          });
          return element("label", { className: "heard" }, radio, label);
        };
        const note = element("input", {
          type: "text",
          value: result.note ?? "",
        });
        note.addEventListener("input", () => {
          result.note = note.value;
        });
        item.append(
          element(
            "fieldset",
            {},
            element(
              "legend",
              { className: "visually-hidden" },
              `Step ${row.step}`,
            ),
            choice("yes", "Heard it"),
            choice("no", "Heard something else"),
          ),
          element("label", { className: "note" }, "Note (optional)", note),
        );
      }
      steps.append(item);
    });

    const copied = element("span", { role: "status", className: "copied" });
    const fallback = element("textarea", {
      rows: 8,
      readOnly: true,
      hidden: true,
      ariaLabel: "Results to copy",
    });
    const copy = element("button", { type: "button" }, "Copy results");
    copy.addEventListener("click", async () => {
      const markdown = resultsMarkdown({
        check,
        screenReader: context.screenReader(),
        browser: context.browser(),
        platform: context.platform(),
        platformOverridden: context.platformOverridden(),
        verbosity: context.preferences().verbosity,
        results: marked,
      });
      try {
        await navigator.clipboard.writeText(markdown);
        fallback.hidden = true;
        copied.textContent = "Copied as Markdown.";
      } catch {
        // Without clipboard access, the Markdown is shown to copy by hand.
        fallback.value = markdown;
        fallback.hidden = false;
        fallback.select();
        copied.textContent = "Couldn't copy: select the results below.";
      }
    });

    body.replaceChildren(
      element(
        "p",
        { className: "expression" },
        "Starts with ",
        element("code", {}, check.expression || "nothing"),
      ),
      ...notes.map((note) => element("p", { className: "note-line" }, note)),
      element("div", { className: "row" }, startButton),
      steps,
      element("div", { className: "row" }, copy, copied),
      fallback,
    );
  };

  const all: HTMLDetailsElement[] = [];
  for (const check of labChecks) {
    const summary = element(
      "summary",
      {},
      element("span", { className: "check-name" }, check.name),
      element(
        "span",
        { className: "check-groups" },
        check.groups.join(" › ") +
          (check.screenReader ? " · run in CI on screen readers" : ""),
      ),
    );
    const body = element("div", { className: "check-body" });
    const details = element("details", {}, summary, body);
    details.dataset.check = check.id;
    details.addEventListener("toggle", () => {
      if (details.open) {
        for (const other of all) if (other !== details) other.open = false;
        bodies.set(check.id, body);
        fillBody(check, body);
        context.opened(check.id);
      } else {
        bodies.delete(check.id);
        if (!all.some((other) => other.open)) context.opened(undefined);
      }
    });
    all.push(details);
    list.append(element("li", {}, details));
    if (check.id === open) {
      details.open = true;
      // Once the page is laid out, so nothing moves it again.
      const reveal = () =>
        setTimeout(() => details.scrollIntoView({ block: "start" }));
      if (document.readyState === "complete") reveal();
      else addEventListener("load", reveal, { once: true });
    }
  }

  return {
    /** Rebuilds the open check, as the platform or preferences changed. */
    refresh() {
      for (const [id, body] of bodies) {
        const check = labChecks.find((c) => c.id === id);
        if (check) fillBody(check, body);
      }
    },
  };
}
