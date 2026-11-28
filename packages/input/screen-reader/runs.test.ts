import { describe, expect, test } from "vitest";
import { bead, fraction } from "@math-libraries/strands";
import {
  accent,
  chars,
  editingScenarios,
  scenarios,
  type EditingScenario,
  type Scenario,
} from "../src/fixtures/index.js";
import { caret } from "../src/fixtures/scenarios.js";
import { screenReaderRuns } from "./runs.js";

function movement(overrides: Partial<Scenario> = {}): Scenario {
  return {
    id: "Right › x then y",
    groups: ["Right"],
    name: "x then y",
    expression: "xy",
    root: chars("xy"),
    start: caret(0),
    steps: [
      { key: "ArrowRight", expected: caret(1), announcement: "x" },
      { key: "ArrowRight", expected: caret(2), announcement: "y" },
    ],
    screenReader: true,
    ...overrides,
  };
}

function editing(overrides: Partial<EditingScenario> = {}): EditingScenario {
  return {
    id: "Undo › Mod+Z",
    groups: ["Undo"],
    name: "Mod+Z",
    expression: "x",
    root: chars("x"),
    start: caret(1),
    steps: [
      {
        press: { key: "z", mod: true },
        selection: caret(1),
        announcement: "nothing to undo",
      },
    ],
    screenReader: true,
    ...overrides,
  };
}

describe("screenReaderRuns", () => {
  test("runs only the Scenarios marked for screen readers", () => {
    const runs = screenReaderRuns(
      {
        scenarios: [
          movement(),
          movement({ id: "unmarked", screenReader: undefined }),
        ],
        editingScenarios: [
          editing({ id: "unmarked too", screenReader: false }),
        ],
      },
      "windows",
    );
    expect(runs.map((run) => run.id)).toEqual(["Right › x then y"]);
  });

  test("presses each step's keys and expects what it says at the default verbosity", () => {
    const [run] = screenReaderRuns(
      {
        scenarios: [
          movement({
            steps: [
              {
                key: "ArrowRight",
                shift: true,
                expected: caret(1),
                announcement: { verbose: "x selected", brief: "x" },
              },
              { key: "ArrowRight", expected: caret(1), announcement: null },
              { key: "ArrowLeft", expected: caret(0) },
            ],
          }),
        ],
        editingScenarios: [],
      },
      "windows",
    );
    expect(run.steps).toEqual([
      {
        press: { key: "ArrowRight", code: "ArrowRight", shift: true },
        announcement: "x selected",
      },
      { press: { key: "ArrowRight", code: "ArrowRight" } },
      { press: { key: "ArrowLeft", code: "ArrowLeft" } },
    ]);
  });

  test("presses Mod as Ctrl for NVDA and Cmd for VoiceOver", () => {
    const fixtures = { scenarios: [], editingScenarios: [editing()] };
    const [nvda] = screenReaderRuns(fixtures, "windows");
    const [voiceOver] = screenReaderRuns(fixtures, "mac");
    expect(nvda.steps[0].press).toEqual({ key: "z", ctrl: true });
    expect(voiceOver.steps[0].press).toEqual({ key: "z", meta: true });
  });

  test("expects what an editing step says on the screen reader's platform", () => {
    const fixtures = {
      scenarios: [],
      editingScenarios: [
        editing({
          steps: [
            {
              press: { key: "x" },
              root: chars("xx"),
              selection: caret(2),
              announcement: { mac: "x", windows: null, other: "x" },
            },
          ],
        }),
      ],
    };
    const [nvda] = screenReaderRuns(fixtures, "windows");
    const [voiceOver] = screenReaderRuns(fixtures, "mac");
    expect(nvda.steps).toEqual([{ press: { key: "x" } }]);
    expect(voiceOver.steps).toEqual([
      { press: { key: "x" }, announcement: "x" },
    ]);
  });

  test("runs an editing Scenario pinned to a platform only on that platform", () => {
    const fixtures = {
      scenarios: [],
      editingScenarios: [editing({ platform: "mac" })],
    };
    expect(screenReaderRuns(fixtures, "mac")).toHaveLength(1);
    expect(screenReaderRuns(fixtures, "windows")).toEqual([]);
  });

  test("mounts the input as the Scenario starts, and expects the focus reading", () => {
    const [run] = screenReaderRuns(
      {
        scenarios: [
          movement({
            preferences: { arrowMovementStyle: "layout" },
            focus: { verbose: "x y", superbrief: "xy" },
          }),
        ],
        editingScenarios: [],
      },
      "mac",
    );
    expect(run).toMatchObject({
      root: chars("xy"),
      start: caret(0),
      preferences: { arrowMovementStyle: "layout" },
      platform: "mac",
      focus: "x y",
    });
  });

  test("fails loudly for a marked Scenario the suite can't run", () => {
    expect(() =>
      screenReaderRuns(
        {
          scenarios: [],
          editingScenarios: [
            editing({
              steps: [
                {
                  press: {
                    key: "v",
                    mod: true,
                    clipboard: { "text/plain": "y" },
                  },
                  selection: caret(1),
                },
              ],
            }),
          ],
        },
        "windows",
      ),
    ).toThrow(/Undo › Mod\+Z/);
  });

  test("runs a marked Scenario whose bead types the defaults bring", () => {
    const root = [
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
    ];
    const runs = screenReaderRuns(
      { scenarios: [movement({ root })], editingScenarios: [] },
      "mac",
    );
    expect(runs.map((run) => run.root)).toEqual([root]);
  });

  test("fails loudly for a marked Scenario with a bead type the defaults don't bring", () => {
    const root = [bead(accent, { style: "hat" }, { base: chars("x") })];
    expect(() =>
      screenReaderRuns(
        { scenarios: [movement({ root })], editingScenarios: [] },
        "mac",
      ),
    ).toThrow(/Right › x then y/);
  });

  test("every Scenario marked in the fixtures runs on both screen readers", () => {
    for (const platform of ["windows", "mac"] as const) {
      const runs = screenReaderRuns({ scenarios, editingScenarios }, platform);
      expect(runs.length, platform).toBeGreaterThan(0);
    }
  });
});
