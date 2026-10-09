import type { InputOptions, KeyPress } from "@math-libraries/input";
import { formatContents, formatStep } from "./render.js";
import type { ReviewScenario as Scenario } from "./scenarios.js";

// Everything the reviewer does, kept in localStorage so it survives reloads.

/** The editing options the playground has a switch for: the on/off ones. */
export type SwitchedOption = "leftRightThroughColumns" | "upDownToEdges";

/** What Backspace and Delete do, the playground's one non-switch option. */
export type BackspaceMode = NonNullable<InputOptions["backspaceAndDelete"]>;

export type Mark = "good" | "bad";

/** Where a scenario stands in the review: its mark, or not marked yet. */
export type Status = Mark | "unreviewed";

export interface Saved {
  scenarioId: string | null;
  example: number;
  /** The editing options free play uses. */
  playOptions: Record<SwitchedOption, boolean> & {
    backspaceAndDelete: BackspaceMode;
  };
  debug: {
    beads: boolean;
    slots: boolean;
    absent: boolean;
    labels: boolean;
    anchor: boolean;
    readout: boolean;
  };
  /** Which scenarios the list shows. No statuses means every status. */
  filter: { statuses: Status[]; comments: boolean };
  marks: Record<string, Mark>;
  /** Scenario id → step index → comment. */
  comments: Record<string, Record<number, string>>;
}

const KEY = "caret-playground:v1";

const defaults: Saved = {
  scenarioId: null,
  example: 0,
  playOptions: {
    leftRightThroughColumns: false,
    upDownToEdges: false,
    backspaceAndDelete: "move",
  },
  debug: {
    beads: true,
    slots: true,
    absent: true,
    labels: true,
    anchor: true,
    readout: true,
  },
  filter: { statuses: [], comments: false },
  marks: {},
  comments: {},
};

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Saved>;
      // Which tab is open now lives in the URL; older saves stored it here.
      delete (parsed as Record<string, unknown>).mode;
      return {
        ...defaults,
        ...parsed,
        debug: { ...defaults.debug, ...parsed.debug },
        playOptions: { ...defaults.playOptions, ...parsed.playOptions },
        filter: { ...defaults.filter, ...parsed.filter },
      };
    }
  } catch {
    // Storage is unavailable or holds something unreadable; start fresh.
  }
  return structuredClone(defaults);
}

function save(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Nothing to do; the page still works without persistence.
  }
}

export const saved: Saved = $state(load());

// Saving reads every field, so any change saves again.
$effect.root(() => {
  $effect(() => save(saved));
});

export function statusOf(saved: Saved, id: string): Status {
  return saved.marks[id] ?? "unreviewed";
}

export function commentsOf(saved: Saved, id: string): [number, string][] {
  return Object.entries(saved.comments[id] ?? {})
    .map(([i, text]) => [Number(i), text.trim()] as [number, string])
    .filter(([, text]) => text !== "")
    .sort(([a], [b]) => a - b);
}

export function commentCount(saved: Saved): number {
  return Object.keys(saved.comments).reduce(
    (n, id) => n + commentsOf(saved, id).length,
    0,
  );
}

const keyNames: Record<string, string> = {
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
  Home: "Home",
  End: "End",
  " ": "Space",
};

const modifierNames = [
  ["ctrl", "Ctrl"],
  ["alt", "Alt"],
  ["shift", "Shift"],
  ["meta", "Meta"],
] as const;

/** A key press written out, as in "Shift+Left" or "Ctrl+Alt+@". */
export function keyName(press: KeyPress): string {
  const modifiers = modifierNames
    .filter(([m]) => press[m])
    .map(([, name]) => `${name}+`);
  return modifiers.join("") + (keyNames[press.key] ?? press.key);
}

/** A markdown report of the marks and comments, for pasting to an agent. */
export function exportReport(saved: Saved, scenarios: Scenario[]): string {
  const bad = scenarios.filter((s) => saved.marks[s.id] === "bad");
  const commented = scenarios.filter(
    (s) => saved.marks[s.id] !== "bad" && commentsOf(saved, s.id).length > 0,
  );
  const good = scenarios.filter((s) => saved.marks[s.id] === "good").length;
  const lines = [
    "# Caret and selection review",
    "",
    `Reviewed ${good + bad.length} of ${scenarios.length} scenarios by hand in the playground: ${good} feel right, ${bad.length} feel wrong.`,
    "",
    "Movement scenarios are defined in `packages/input/src/fixtures/scenarios.ts`, and editing scenarios in `packages/input/src/fixtures/editing/`. Both run as tests in `packages/input/src/scenarios.test.ts`. Selections below are written with the fixtures' helpers. Each step is a key press and the selection the scenario expects after it, and for an editing scenario the contents too.",
  ];
  const section = (title: string, list: Scenario[], allSteps: boolean) => {
    if (list.length === 0) return;
    lines.push("", `## ${title}`);
    for (const s of list) {
      const comments = new Map(commentsOf(saved, s.id));
      const mark = saved.marks[s.id];
      lines.push(
        "",
        `### ${s.id}`,
        "",
        `- Marked: ${mark === "bad" ? "✗ feels wrong" : mark === "good" ? "✓ feels right" : "not yet"}`,
        `- Expression: \`${s.expression}\``,
      );
      if (s.options) lines.push(`- Options: \`${JSON.stringify(s.options)}\``);
      lines.push(`- Start: \`${formatStep(s.start)}\``);
      s.steps.forEach((step, i) => {
        const comment = comments.get(i);
        if (!allSteps && !comment) return;
        lines.push(
          `- Step ${i + 1}: ${keyName(step.press)} → \`${formatStep(step.selection, step.range)}\``,
        );
        if (s.kind === "editing") {
          lines.push(`  - Contents: \`${formatContents(step.root)}\``);
        }
        if (comment)
          lines.push(`  - Comment: ${comment.replace(/\n/g, "\n    ")}`);
      });
    }
  };
  section("Feels wrong", bad, true);
  section("Other comments", commented, false);
  if (bad.length === 0 && commented.length === 0) {
    lines.push("", "No scenarios marked wrong and no comments.");
  }
  return lines.join("\n") + "\n";
}
