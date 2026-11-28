import { testSerializers } from "@math-libraries/strands/fixtures";
import { describe, expect, test } from "vitest";
import * as z from "zod";
import * as core from "./index.js";
import * as dom from "./dom/index.js";
import {
  createState,
  defineBead,
  definePlugin,
  defineShorthand,
  h,
  handleKeyPress,
  mark,
  readSlot,
  renderSlot,
  stack,
  type InputState,
} from "./index.js";
import { bead, optional, row, rowArray, slot } from "@math-libraries/strands";
import { chars } from "./fixtures/index.js";
import { caret } from "./fixtures/scenarios.js";
import { defaultsWith } from "./fixtures/plugin.js";

// Bead types defined with `defineBead`, which carry how they're drawn and
// read aloud, through the core entry point.

const star = defineBead({
  serialize: testSerializers,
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
    const config = defaultsWith({
      beads: [star],
      shorthands: [defineShorthand({ match: "star", replace: [bead(star)] })],
    });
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
      serialize: testSerializers,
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
      serialize: testSerializers,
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
      serialize: testSerializers,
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
      serialize: testSerializers,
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
      serialize: testSerializers,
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
      serialize: testSerializers,
      name: "acme/box",
      layout: slot("body"),
      render: () => h("span", renderSlot("body")),
      // @ts-expect-error -- body has no name
      read: { name: "box" },
    });
    defineBead({
      serialize: testSerializers,
      name: "acme/box",
      layout: optional("body"),
      render: () => h("span", renderSlot("body")),
      // @ts-expect-error -- an optional slot needs a name too
      read: { name: "box" },
    });
  });

  test("a slot array's items are named, and its slots", () => {
    defineBead({
      serialize: testSerializers,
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
      serialize: testSerializers,
      name: "acme/list",
      layout: rowArray("items", slot("item")),
      render: () => h("span"),
      // @ts-expect-error -- the items need a name
      read: { name: "list", slots: { item: { name: "item" } } },
    });
  });
});

describe("defineBead inside a plugin's beads types as it does on its own", () => {
  // A plugin's `beads` field gives `defineBead` a contextual type of any
  // bead definition, which must not leak into its layout or properties.
  test("a bead type with no slots needs no read.slots", () => {
    definePlugin("acme/star", () => ({
      beads: [
        defineBead({
          serialize: testSerializers,
          name: "acme/star",
          render: () => h("span", "★"),
          read: { name: "star" },
        }),
      ],
    }));
  });

  test("a misspelled slot name is a type error", () => {
    definePlugin("acme/pair", () => ({
      beads: [
        defineBead({
          serialize: testSerializers,
          name: "acme/pair",
          layout: row(slot("left"), slot("right")),
          // @ts-expect-error -- there's no slot "rigth"
          render: () => h("span", renderSlot("left"), renderSlot("rigth")),
          read: {
            name: "pair",
            // @ts-expect-error -- there's no slot "rigth"
            slots: { left: { name: "left" }, rigth: { name: "right" } },
          },
        }),
      ],
    }));
  });

  test("properties are typed from the schema", () => {
    definePlugin("acme/tally", () => ({
      beads: [
        defineBead({
          serialize: testSerializers,
          name: "acme/tally",
          properties: z.object({ count: z.number() }),
          // @ts-expect-error -- a tally has no property "cuont"
          render: (tally) => h("span", String(tally.properties.cuont)),
          read: { name: "tally" },
        }),
      ],
    }));
  });
});

describe("the bead renderer helpers are in the core entry point", () => {
  // The core entry point's `slot` is the layout's, from beads, so the
  // renderer's is `renderSlot` there, beside `readSlot`.
  test.each([
    "h",
    "renderSlot",
    "stack",
    "beside",
    "cells",
    "mark",
    "barShape",
  ])("%s, and not in /dom", (name) => {
    expect(core).toHaveProperty(name);
    expect(dom).not.toHaveProperty(name);
  });

  test("/dom has no slot of its own", () => {
    expect(dom).not.toHaveProperty("slot");
  });

  test("they return plain data", () => {
    expect(
      stack([h("span", "a"), mark("(")], { baseline: "centered" }),
    ).toMatchObject({ kind: "element" });
  });
});
