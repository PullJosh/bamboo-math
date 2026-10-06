import { describe, expect, test } from "vitest";
import { bead } from "./bead-type.js";
import { rangeOf } from "./range.js";
import { moveSelection, type Selection } from "./selection.js";
import {
  at,
  beadTypes,
  caret,
  chars,
  fraction,
  inSlot,
  scenarios,
  select,
  subsup,
  type Scenario,
} from "./fixtures/index.js";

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
      const config = { beadTypes, options: scenario.options };
      let selection: Selection = scenario.start;
      for (const [
        i,
        { key, shift, expected, range },
      ] of scenario.steps.entries()) {
        selection = moveSelection(
          { root: scenario.root, selection },
          { key, shift },
          config,
        ).selection;
        const press = `${shift ? "Shift+" : ""}${key}`;
        expect(selection, `step ${i + 1}, ${press}`).toEqual(expected);
        if (range) {
          expect(
            rangeOf(scenario.root, selection, config),
            `range after step ${i + 1}, ${press}`,
          ).toEqual(range);
        }
      }
    });
  }
}

describe("moveSelection", () => {
  run(nest(scenarios));

  test("scenarios have unique ids", () => {
    const ids = scenarios.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("Up and Down return the contents unchanged", () => {
    const root = [
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
    ];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveSelection(
      { root, selection: caret(0, inSlot(0, "numerator")) },
      { key: "ArrowDown" },
      { beadTypes },
    );
    expect(result).toEqual({
      root: copy,
      selection: caret(0, inSlot(0, "denominator")),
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
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveSelection(
      {
        root,
        selection: caret(2, inSlot(1, "denominator"), inSlot(2, "sup")),
      },
      { key: "End" },
      { beadTypes },
    );
    expect(result).toEqual({ root: copy, selection: caret(3) });
    expect(root).toEqual(copy);
  });

  test("returns the contents unchanged", () => {
    const root = [...chars("x"), bead(subsup, {}), ...chars("y")];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveSelection(
      { root, selection: caret(0) },
      { key: "ArrowRight" },
      { beadTypes },
    );
    expect(result).toEqual({ root: copy, selection: caret(1) });
    expect(root).toEqual(copy);
  });

  test("Shift moves return the contents unchanged", () => {
    // x a/b y
    const root = [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
      ...chars("y"),
    ];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveSelection(
      { root, selection: caret(1) },
      { key: "ArrowRight", shift: true },
      { beadTypes },
    );
    expect(result).toEqual({ root: copy, selection: select(at(1), at(2)) });
    expect(root).toEqual(copy);
  });

  test("collapsing moves return the contents unchanged", () => {
    // x a/b y
    const root = [
      ...chars("x"),
      bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
      ...chars("y"),
    ];
    const copy = JSON.parse(JSON.stringify(root));
    const result = moveSelection(
      { root, selection: select(at(1, inSlot(1, "numerator")), at(3)) },
      { key: "ArrowLeft" },
      { beadTypes },
    );
    expect(result).toEqual({ root: copy, selection: caret(1) });
    expect(root).toEqual(copy);
  });

  test("throws on a selection that doesn't point into the contents", () => {
    const root = chars("xy");
    const press = { key: "ArrowRight" } as const;
    for (const selection of [
      select(at(3), at(0)),
      select(at(0), at(-1)),
      select(at(0), at(0, inSlot(0, "numerator"))),
      select(at(0, inSlot(5, "numerator")), at(0)),
    ]) {
      expect(() =>
        moveSelection({ root, selection }, press, { beadTypes }),
      ).toThrow();
    }
  });

  test("throws on a bead whose type isn't among the given bead types", () => {
    const root = [
      ...chars("x"),
      { type: "mystery", properties: {}, slots: {} },
    ];
    expect(() =>
      moveSelection(
        { root, selection: caret(1) },
        { key: "ArrowRight" },
        { beadTypes },
      ),
    ).toThrow(/"mystery"/);
    expect(() =>
      moveSelection(
        { root, selection: caret(1) },
        { key: "ArrowLeft" },
        { beadTypes: [subsup] },
      ),
    ).toThrow(/"char"/);
  });
});
