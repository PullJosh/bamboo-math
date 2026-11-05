import { describe, expect, test } from "vitest";
import * as z from "zod";
import * as core from "./index.js";
import * as dom from "./dom/index.js";
import {
  bead,
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineBead,
  defineShorthand,
  h,
  handleKeyPress,
  mark,
  optional,
  parenShape,
  readSlot,
  row,
  renderSlot,
  rowArray,
  slot,
  stack,
  type InputConfig,
  type InputState,
} from "./index.js";
import { caret, chars } from "./fixtures/index.js";

// Bead types defined with `defineBead`, which carry how they're drawn and
// read aloud, through the core entry point.

const star = defineBead({
  name: "acme/star",
  render: () => h("span", { class: "acme-star" }, "★"),
  read: { name: "star" },
});

describe("defineBead", () => {
  test("its result is a bead type that bead() makes beads of", () => {
    expect(bead(star)).toEqual({
      type: "acme/star",
      properties: {},
      slots: {},
    });
  });

  test("its result works in a shorthand", () => {
    const config: InputConfig = {
      beadTypes: [...defaultBeadTypes, star],
      keyHandlers: defaultKeyHandlers,
      shorthands: [defineShorthand({ match: "star", replace: [bead(star)] })],
    };
    let state: InputState = createState([]);
    for (const key of "2star") {
      state = handleKeyPress(state, { key }, config, {
        platform: "other",
      })!.state;
    }
    expect(state).toMatchObject({
      root: [...chars("2"), bead(star)],
      selection: caret(2),
    });
  });

  test("properties are checked against the schema and typed in render and read", () => {
    const tally = defineBead({
      name: "acme/tally",
      properties: z.object({ count: z.number() }),
      render: (tallyBead) => h("span", String(tallyBead.properties.count)),
      read: {
        name: "tally",
        speech: (tallyBead) => [String(tallyBead.properties.count)],
      },
    });
    expect(bead(tally, { count: 3 }).properties).toEqual({ count: 3 });
    // @ts-expect-error -- count is a number
    bead(tally, { count: "3" });
  });
});

describe("defineBead's slot names are checked against the layout", () => {
  test("render and read name every slot", () => {
    defineBead({
      name: "acme/pair",
      layout: row(slot("left"), slot("right")),
      render: () => h("span", renderSlot("left"), renderSlot("right")),
      read: {
        name: "pair",
        slots: { left: { name: "left" }, right: { name: "right" } },
        speech: () => [readSlot("left"), "and", readSlot("right")],
      },
    });
  });

  test("a missing slot name is a type error", () => {
    defineBead({
      name: "acme/pair",
      layout: row(slot("left"), slot("right")),
      render: () => h("span", renderSlot("left"), renderSlot("right")),
      read: {
        name: "pair",
        // @ts-expect-error -- right has no name
        slots: { left: { name: "left" } },
      },
    });
  });

  test("a misspelled slot name is a type error, in read and in render", () => {
    defineBead({
      name: "acme/pair",
      layout: row(slot("left"), slot("right")),
      // @ts-expect-error -- there's no slot "rigth"
      render: () => h("span", renderSlot("left"), renderSlot("rigth")),
      read: {
        name: "pair",
        // @ts-expect-error -- there's no slot "rigth"
        slots: { left: { name: "left" }, rigth: { name: "right" } },
      },
    });
    defineBead({
      name: "acme/pair",
      layout: row(slot("left"), slot("right")),
      render: () => h("span", renderSlot("left"), renderSlot("right")),
      read: {
        name: "pair",
        slots: { left: { name: "left" }, right: { name: "right" } },
        // @ts-expect-error -- there's no slot "rigth"
        speech: () => [readSlot("rigth")],
      },
    });
  });

  test("read.slots is required for a bead type with slots", () => {
    defineBead({
      name: "acme/box",
      layout: slot("body"),
      render: () => h("span", renderSlot("body")),
      // @ts-expect-error -- body has no name
      read: { name: "box" },
    });
    defineBead({
      name: "acme/box",
      layout: optional("body"),
      render: () => h("span", renderSlot("body")),
      // @ts-expect-error -- an optional slot needs a name too
      read: { name: "box" },
    });
  });

  test("a slot array's items are named, and its slots", () => {
    defineBead({
      name: "acme/list",
      layout: rowArray("items", slot("item")),
      render: (list) =>
        h(
          "span",
          ...Array.from({ length: list.slots.items }, (_, index) =>
            renderSlot({ array: "items", item: index, slot: "item" }),
          ),
        ),
      read: {
        name: "list",
        slots: { item: { name: "item" } },
        arrays: { items: { item: "entry" } },
      },
    });
    defineBead({
      name: "acme/list",
      layout: rowArray("items", slot("item")),
      render: () => h("span"),
      // @ts-expect-error -- the items need a name
      read: { name: "list", slots: { item: { name: "item" } } },
    });
  });
});

describe("the bead renderer helpers are in the core entry point", () => {
  test.each(["h", "stack", "beside", "cells", "mark", "parenShape"])(
    "%s, also in /dom",
    (name) => {
      expect(core).toHaveProperty(name);
      expect((dom as Record<string, unknown>)[name]).toBe(
        (core as Record<string, unknown>)[name],
      );
    },
  );

  // The core entry point's `slot` is the layout's, from beads, so the
  // renderer's is `renderSlot` there, beside `readSlot`.
  test("renderSlot is /dom's slot", () => {
    expect(dom.slot).toBe(core.renderSlot);
    expect(dom.renderSlot).toBe(core.renderSlot);
  });

  test("they return plain data", () => {
    expect(
      stack([h("span", "a"), mark(parenShape)], { baseline: "centered" }),
    ).toMatchObject({ kind: "element" });
  });
});
