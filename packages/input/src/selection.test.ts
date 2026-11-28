import { testSerializers } from "./fixtures/bead-types.js";
import { describe, expect, test } from "vitest";
import {
  bead,
  defineBeadType,
  grid,
  slot,
  fraction,
  subsup,
  type SlotArrayItem,
  type PathStep,
  type Position,
  type Strand,
} from "@math-libraries/strands";
import { samePosition } from "./strand-helpers.js";
import { rangeOf, sameCoverage } from "./range.js";
import { moveSelection, type Selection } from "./selection.js";
import { chars, examples } from "./fixtures/index.js";
import { at, caret, inCell, inSlot, select } from "./fixtures/scenarios.js";
import { fixtureConfig } from "./fixtures/plugin.js";

const beadTypes = fixtureConfig.beadTypes;

describe("moveSelection", () => {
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

/** Every position in the contents: each gap of each strand. */
function allPositions(strand: Strand, path: PathStep[] = []): Position[] {
  const positions: Position[] = [];
  for (let gap = 0; gap <= strand.length; gap++) positions.push({ path, gap });
  strand.forEach((child, index) => {
    for (const [name, contents] of Object.entries(child.slots)) {
      if (contents === null) continue;
      if (!Array.isArray(contents[0])) {
        if (contents.length === 0 || "type" in contents[0]) {
          const inner = [...path, { bead: index, slot: name }];
          positions.push(...allPositions(contents as Strand, inner));
          continue;
        }
        (contents as SlotArrayItem[]).forEach((item, i) => {
          for (const [slotName, s] of Object.entries(item)) {
            if (!s) continue;
            const inner = [
              ...path,
              { bead: index, array: name, item: i, slot: slotName },
            ];
            positions.push(...allPositions(s, inner));
          }
        });
        continue;
      }
      (contents as SlotArrayItem[][]).forEach((cells, row) =>
        cells.forEach((item, col) => {
          for (const [slotName, s] of Object.entries(item)) {
            if (!s) continue;
            const step = { bead: index, array: name, row, col, slot: slotName };
            positions.push(...allPositions(s, [...path, step]));
          }
        }),
      );
    }
  });
  return positions;
}

describe('arrowMovementStyle "reading-order"', () => {
  test("Right walks every position of a grid read by columns from the bottom right", () => {
    const table = defineBeadType({
      serialize: testSerializers,
      name: "table",
      layout: grid("cells", slot("entry"), {
        readFrom: "bottom-right",
        readBy: "columns",
      }),
    });
    const entry = () => ({ entry: chars("a") });
    const root = [
      bead(
        table,
        {},
        {
          cells: [
            [entry(), entry()],
            [entry(), entry()],
          ],
        },
      ),
    ];
    const config = { beadTypes: [...beadTypes, table] };
    const readingOrder = { arrowMovementStyle: "reading-order" } as const;
    const cell = (r: number, c: number) => inCell(0, "cells", r, c, "entry");
    let state = { root, selection: caret(0) };
    const visited: Selection[] = [];
    for (let i = 0; i < 9; i++) {
      state = moveSelection(state, { key: "ArrowRight" }, config, readingOrder);
      visited.push(state.selection);
    }
    expect(visited).toEqual([
      caret(0, cell(1, 1)),
      caret(1, cell(1, 1)),
      caret(0, cell(0, 1)),
      caret(1, cell(0, 1)),
      caret(0, cell(1, 0)),
      caret(1, cell(1, 0)),
      caret(0, cell(0, 0)),
      caret(1, cell(0, 0)),
      caret(1),
    ]);
    const back = moveSelection(
      { root, selection: caret(1) },
      { key: "ArrowLeft" },
      config,
      readingOrder,
    );
    expect(back.selection).toEqual(caret(1, cell(0, 0)));
  });
});

describe("every Shift press changes the range (ADR 0006)", () => {
  const keys = [
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Home",
    "End",
  ] as const;
  const preferenceSets = [
    {},
    { arrowMovementStyle: "reading-order" as const },
    { upDownToEdges: true },
  ];
  for (const example of examples) {
    test(example.name, () => {
      const { root } = example;
      const atEdge = (p: Position) =>
        p.path.length === 0 && (p.gap === 0 || p.gap === root.length);
      for (const preferences of preferenceSets) {
        const config = { beadTypes };
        for (const anchor of allPositions(root)) {
          // Every selection Shift presses reach from a caret at `anchor`.
          const seen = new Set<string>();
          const queue: Selection[] = [{ anchor, head: anchor }];
          while (queue.length > 0) {
            const selection = queue.pop()!;
            const id = JSON.stringify(selection.head);
            if (seen.has(id)) continue;
            seen.add(id);
            const before = rangeOf(root, selection, config);
            for (const key of keys) {
              const after = moveSelection(
                { root, selection },
                { key, shift: true },
                config,
                preferences,
              ).selection;
              const nowhere =
                atEdge(after.head) ||
                ((key === "ArrowUp" || key === "ArrowDown") &&
                  samePosition(after.head, selection.head));
              if (!nowhere) {
                expect(
                  sameCoverage(before, rangeOf(root, after, config)),
                  `${key} from ${JSON.stringify(selection)} with ${JSON.stringify(preferences)}`,
                ).toBe(false);
              }
              queue.push(after);
            }
          }
        }
      }
    });
  }
});
