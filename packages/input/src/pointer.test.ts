import { describe, expect, test } from "vitest";
import { defaults, resolvePlugins } from "./index.js";
import { bead, fraction } from "@math-libraries/strands";
import { growTo, selectChunk, selectTo } from "./pointer.js";
import { chars } from "./fixtures/index.js";
import { at, inSlot, select } from "./fixtures/scenarios.js";

const config = resolvePlugins([defaults()]);

describe("selectTo", () => {
  test("a head inside a bead off the anchor's path goes to the gap past it", () => {
    // x + |, dragged into the numerator of the fraction after it.
    const anchor = at(2);
    const hit = at(1, inSlot(2, "numerator"));
    expect(selectTo(anchor, hit)).toEqual(select(anchor, at(3)));
  });

  test("dragged leftward into a bead, the head goes to the gap before it", () => {
    // A fraction, then | + x.
    const anchor = at(1);
    const hit = at(0, inSlot(0, "denominator"));
    expect(selectTo(anchor, hit)).toEqual(select(anchor, at(0)));
  });

  test("from inside a bead, the head goes past another bead in an outer strand", () => {
    // Anchor in a fraction's numerator, dragged into a later fraction.
    const anchor = at(1, inSlot(0, "numerator"));
    const hit = at(0, inSlot(2, "denominator"), inSlot(0, "sup"));
    expect(selectTo(anchor, hit)).toEqual(select(anchor, at(3)));
  });

  test("a head in a strand that holds the anchor stays where it hit", () => {
    const anchor = at(1, inSlot(0, "numerator"));
    expect(selectTo(anchor, at(2))).toEqual(select(anchor, at(2)));
    expect(selectTo(anchor, at(0, inSlot(0, "numerator")))).toEqual(
      select(anchor, at(0, inSlot(0, "numerator"))),
    );
  });

  test("a head in another slot of the anchor's bead stays where it hit", () => {
    const anchor = at(1, inSlot(0, "numerator"));
    const hit = at(0, inSlot(0, "denominator"), inSlot(1, "radicand"));
    expect(selectTo(anchor, hit)).toEqual(select(anchor, hit));
  });
});

describe("selectChunk", () => {
  test("selects the chunk holding a bead, such as a whole number", () => {
    const root = chars("x+120");
    expect(selectChunk(root, [], 3, config)).toEqual(select(at(2), at(5)));
  });
});

describe("growTo", () => {
  test("dragging past a double-clicked chunk grows by whole chunks", () => {
    const root = chars("x+120");
    const unit = select(at(0), at(1));
    expect(growTo(root, unit, at(3), config)).toEqual(select(at(0), at(5)));
  });

  test("dragging before it grows backward from its end", () => {
    const root = chars("12+120");
    const unit = select(at(3), at(6));
    expect(growTo(root, unit, at(1), config)).toEqual(select(at(6), at(0)));
  });

  test("within the chunk, the chunk stays selected", () => {
    const root = chars("x+120");
    const unit = select(at(2), at(5));
    expect(growTo(root, unit, at(4), config)).toEqual(unit);
  });

  test("dragging out of a triple-clicked strand covers its bead and grows on", () => {
    const num = inSlot(0, "numerator");
    const root = [
      bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
      ...chars("+12"),
    ];
    const unit = select(at(0, num), at(2, num));
    expect(growTo(root, unit, at(3), config)).toEqual(
      select(at(0, num), at(4)),
    );
  });
});
