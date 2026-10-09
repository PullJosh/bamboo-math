import { describe, expect, test } from "vitest";
import {
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  handleKeyPress,
  rangeOf,
  type InputConfig,
  type InputState,
} from "./index.js";
import { customBeadTypes, scenarios, type Scenario } from "./fixtures/index.js";

// Runs every scenario in the fixtures through `handleKeyPress` with the
// built-in key handlers.

const beadTypes = [...defaultBeadTypes, ...customBeadTypes];

interface ScenarioTree {
  scenarios: Scenario[];
  groups: Map<string, ScenarioTree>;
}

/** Nests the scenarios by their groups, keeping their order. */
function nest(scenarios: Scenario[]): ScenarioTree {
  const tree: ScenarioTree = { scenarios: [], groups: new Map() };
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

function run(tree: ScenarioTree): void {
  for (const [name, inner] of tree.groups) describe(name, () => run(inner));
  for (const scenario of tree.scenarios) {
    test(scenario.name, () => {
      const config: InputConfig = {
        beadTypes,
        keyHandlers: defaultKeyHandlers,
        shorthands: [],
        options: scenario.options,
      };
      let state: InputState = {
        ...createState(scenario.root),
        selection: scenario.start,
      };
      for (const [
        i,
        { key, shift, expected, range },
      ] of scenario.steps.entries()) {
        const press = `${shift ? "Shift+" : ""}${key}`;
        const next = handleKeyPress(state, { key, shift }, config);
        expect(next, `step ${i + 1}, ${press} is handled`).toBeDefined();
        state = next!;
        expect(state.root, `step ${i + 1}, ${press}`).toEqual(scenario.root);
        expect(state.selection, `step ${i + 1}, ${press}`).toEqual(expected);
        if (range) {
          expect(
            rangeOf(state.root, state.selection, config),
            `range after step ${i + 1}, ${press}`,
          ).toEqual(range);
        }
      }
    });
  }
}

describe("scenarios", () => {
  run(nest(scenarios));

  test("scenarios have unique ids", () => {
    const ids = scenarios.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
