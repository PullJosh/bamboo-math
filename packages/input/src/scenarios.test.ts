import { describe, expect, test } from "vitest";
import {
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineInputConfig,
  defaultShorthands,
  handleKeyPress,
  rangeOf,
  readAloud,
  type InputConfig,
  type InputState,
  type KeyPress,
  type Platform,
  type Verbosity,
} from "./index.js";
import {
  customBeadTypes,
  editingScenarios,
  fixtureReading,
  type ExpectedAnnouncement,
  expectedOn,
  keyPressOn,
  scenarios,
  type EditingScenario,
  type Scenario,
} from "./fixtures/index.js";

// Runs every scenario in the fixtures, movement and editing, through
// `handleKeyPress` with the built-in key handlers and shorthands.

const beadTypes = [...defaultBeadTypes, ...customBeadTypes];

const config: InputConfig = defineInputConfig({
  beadTypes,
  keyHandlers: defaultKeyHandlers,
  shorthands: defaultShorthands,
});

interface ScenarioTree<T> {
  scenarios: T[];
  groups: Map<string, ScenarioTree<T>>;
}

/** Nests the scenarios by their groups, keeping their order. */
function nest<T extends { groups: string[] }>(scenarios: T[]): ScenarioTree<T> {
  const tree: ScenarioTree<T> = { scenarios: [], groups: new Map() };
  for (const scenario of scenarios) {
    let node = tree;
    for (const name of scenario.groups) {
      if (!node.groups.has(name)) {
        node.groups.set(name, { scenarios: [], groups: new Map() });
      }
      node = node.groups.get(name)!;
    }
    node.scenarios.push(scenario);
  }
  return tree;
}

function run<T extends { groups: string[]; name: string }>(
  tree: ScenarioTree<T>,
  check: (scenario: T) => void,
): void {
  for (const [name, inner] of tree.groups) {
    describe(name, () => run(inner, check));
  }
  for (const scenario of tree.scenarios) {
    test(scenario.name, () => check(scenario));
  }
}

const verbosities = ["verbose", "brief", "superbrief"] as const;

/** What an expected announcement says at a verbosity. */
function expectedAt(
  expected: ExpectedAnnouncement,
  verbosity: Verbosity,
): string | undefined {
  if (expected === null) return undefined;
  if (typeof expected === "string") return expected;
  const { verbose, brief = verbose, superbrief = brief } = expected;
  return { verbose, brief, superbrief }[verbosity];
}

/**
 * Checks what focusing the input as the scenario starts says, when the
 * scenario gives it: the whole contents, read aloud.
 */
function checkFocus(scenario: Scenario | EditingScenario): void {
  if (scenario.focus === undefined) return;
  for (const verbosity of verbosities) {
    expect(
      readAloud(scenario.root, config, { ...fixtureReading, verbosity }),
      `focus, ${verbosity}`,
    ).toBe(expectedAt(scenario.focus, verbosity) ?? "");
  }
}

function checkMovement(scenario: Scenario): void {
  checkFocus(scenario);
  const context = {
    platform: "other",
    preferences: scenario.preferences,
    reading: fixtureReading,
  } as const;
  let state: InputState = {
    ...createState(scenario.root),
    selection: scenario.start,
  };
  for (const [i, step] of scenario.steps.entries()) {
    const { key, shift, expected, range, announcement } = step;
    const press = `${shift ? "Shift+" : ""}${key}`;
    if (announcement !== undefined) {
      for (const verbosity of verbosities) {
        const said = handleKeyPress(state, { key, shift }, config, {
          ...context,
          preferences: { ...context.preferences, verbosity },
        })?.announcement;
        expect(said, `step ${i + 1}, ${press}, ${verbosity}`).toBe(
          expectedAt(announcement, verbosity),
        );
      }
    }
    const next = handleKeyPress(state, { key, shift }, config, context);
    expect(next, `step ${i + 1}, ${press} is handled`).toBeDefined();
    state = next!.state;
    expect(state.root, `step ${i + 1}, ${press}`).toEqual(scenario.root);
    expect(state.selection, `step ${i + 1}, ${press}`).toEqual(expected);
    if (range) {
      expect(
        rangeOf(state.root, state.selection, config),
        `range after step ${i + 1}, ${press}`,
      ).toEqual(range);
    }
  }
}

/** A key press written out, as in "Ctrl+Alt+q". */
function describePress(press: KeyPress): string {
  const mods = (["ctrl", "alt", "shift", "meta"] as const).filter(
    (m) => press[m],
  );
  return [...mods.map((m) => m[0].toUpperCase() + m.slice(1)), press.key].join(
    "+",
  );
}

/**
 * Runs an editing scenario on the platform it sets, or else on each
 * platform, so that steps written with `mod` are checked as both Cmd and Ctrl.
 */
function checkEditing(scenario: EditingScenario): void {
  checkFocus(scenario);
  const pinned = scenario.platform;
  const platforms = ["mac", "windows", "other"] as const;
  for (const platform of pinned ? [pinned] : platforms) {
    checkEditingOn(scenario, platform);
  }
}

function checkEditingOn(scenario: EditingScenario, platform: Platform): void {
  const context = {
    platform,
    preferences: scenario.preferences,
    reading: fixtureReading,
  };
  let state: InputState = {
    ...createState(scenario.root),
    selection: scenario.start,
  };
  for (const [i, step] of scenario.steps.entries()) {
    const press = keyPressOn(step.press, platform);
    const label = `on ${platform}, step ${i + 1}, ${describePress(press)}`;
    if (step.announcement !== undefined) {
      const expected = expectedOn(step.announcement, platform);
      for (const verbosity of verbosities) {
        const said = handleKeyPress(state, press, config, {
          ...context,
          preferences: { ...context.preferences, verbosity },
        })?.announcement;
        expect(said, `${label}, ${verbosity}`).toBe(
          expectedAt(expected, verbosity),
        );
      }
    }
    const next = handleKeyPress(state, press, config, context);
    expect(next, `${label} is handled`).toBeDefined();
    const root = step.root ?? state.root;
    state = next!.state;
    expect(state.root, `${label}, contents`).toEqual(root);
    expect(state.selection, `${label}, selection`).toEqual(step.selection);
  }
}

describe("scenarios", () => {
  run(nest(scenarios), checkMovement);
});

describe("editing scenarios", () => {
  run(nest(editingScenarios), checkEditing);
});

test("scenarios have unique ids, across movement and editing", () => {
  const ids = [...scenarios, ...editingScenarios].map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});
