import { describe, expect, test } from "vitest";
import { bead } from "./bead-type.js";
import { moveCaret, type Caret } from "./caret.js";
import {
  beadTypes,
  caretScenarios,
  chars,
  fraction,
  subsup,
  type CaretScenario,
} from "./fixtures/index.js";

interface ScenarioTree {
  scenarios: CaretScenario[];
  groups: Map<string, ScenarioTree>;
}

/** Nests the scenarios by their groups, keeping their order. */
function nest(scenarios: CaretScenario[]): ScenarioTree {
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
      const config = { beadTypes, options: scenario.options };
      let caret: Caret = scenario.start;
      for (const [i, { key, expected }] of scenario.steps.entries()) {
        caret = moveCaret({ root: scenario.root, caret }, key, config).caret;
        expect(caret, `step ${i + 1}, ${key}`).toEqual(expected);
      }
    });
  }
}

describe("moveCaret", () => {
  run(nest(caretScenarios));

  test("scenarios have unique ids", () => {
    const ids = caretScenarios.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("Up and Down return the contents unchanged", () => {
    const root = [
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
    ];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveCaret(
      { root, caret: { path: [{ bead: 0, slot: "numerator" }], gap: 0 } },
      "ArrowDown",
      { beadTypes },
    );
    expect(result).toEqual({
      root: copy,
      caret: { path: [{ bead: 0, slot: "denominator" }], gap: 0 },
    });
    expect(root).toEqual(copy);
  });

  test("Home and End return the contents unchanged", () => {
    // x a/(b c^(de)) y
    const root = [
      ...chars("x"),
      bead(
        fraction,
        {},
        {
          numerator: chars("a"),
          denominator: [...chars("bc"), bead(subsup, {}, { sup: chars("de") })],
        },
      ),
      ...chars("y"),
    ];
    const sup = [
      { bead: 1, slot: "denominator" },
      { bead: 2, slot: "sup" },
    ];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveCaret({ root, caret: { path: sup, gap: 2 } }, "End", {
      beadTypes,
    });
    expect(result).toEqual({ root: copy, caret: { path: [], gap: 3 } });
    expect(root).toEqual(copy);
  });

  test("returns the contents unchanged", () => {
    const root = [...chars("x"), bead(subsup, {}), ...chars("y")];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveCaret(
      { root, caret: { path: [], gap: 0 } },
      "ArrowRight",
      { beadTypes },
    );
    expect(result).toEqual({ root: copy, caret: { path: [], gap: 1 } });
    expect(root).toEqual(copy);
  });

  test("throws on a bead whose type isn't among the given bead types", () => {
    const root = [
      ...chars("x"),
      { type: "mystery", properties: {}, slots: {} },
    ];
    expect(() =>
      moveCaret({ root, caret: { path: [], gap: 1 } }, "ArrowRight", {
        beadTypes,
      }),
    ).toThrow(/"mystery"/);
    expect(() =>
      moveCaret({ root, caret: { path: [], gap: 1 } }, "ArrowLeft", {
        beadTypes: [subsup],
      }),
    ).toThrow(/"char"/);
  });
});
