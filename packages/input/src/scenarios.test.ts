import { describe, expect, test } from "vitest";
import {
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineInputConfig,
  defaultShorthands,
  handleKeyPress,
  rangeOf,
  type InputConfig,
  type InputOptions,
  type InputState,
  type KeyPress,
} from "./index.js";
import {
  customBeadTypes,
  editingScenarios,
  keyPressOn,
  scenarios,
  type EditingScenario,
  type Scenario,
} from "./fixtures/index.js";

// Runs every scenario in the fixtures, movement and editing, through
// `handleKeyPress` with the built-in key handlers and shorthands.

const beadTypes = [...defaultBeadTypes, ...customBeadTypes];

function configWith(options?: InputOptions): InputConfig {
  return defineInputConfig({
    beadTypes,
    keyHandlers: defaultKeyHandlers,
    shorthands: defaultShorthands,
    options,
  });
}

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

function checkMovement(scenario: Scenario): void {
  const config = configWith(scenario.options);
  let state: InputState = {
    ...createState(scenario.root),
    selection: scenario.start,
  };
  for (const [i, { key, shift, expected, range }] of scenario.steps.entries()) {
    const press = `${shift ? "Shift+" : ""}${key}`;
    const next = handleKeyPress(state, { key, shift }, config);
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
 * Runs an editing scenario on the platform its options set, or else on each
 * platform, so that steps written with `mod` are checked as both Cmd and Ctrl.
 */
function checkEditing(scenario: EditingScenario): void {
  const pinned = scenario.options?.platform;
  for (const platform of pinned ? [pinned] : (["mac", "other"] as const)) {
    checkEditingOn(scenario, platform);
  }
}

function checkEditingOn(
  scenario: EditingScenario,
  platform: "mac" | "other",
): void {
  const config = configWith({ ...scenario.options, platform });
  let state: InputState = {
    ...createState(scenario.root),
    selection: scenario.start,
  };
  for (const [i, step] of scenario.steps.entries()) {
    const press = keyPressOn(step.press, platform);
    const label = `on ${platform}, step ${i + 1}, ${describePress(press)}`;
    const next = handleKeyPress(state, press, config);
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
