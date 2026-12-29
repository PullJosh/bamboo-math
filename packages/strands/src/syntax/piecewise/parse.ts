import { defineLeafParselet } from "@bamboo-math/parse";
import {
  isCondition,
  piecewise,
  type Condition,
  type Node,
  type Piecewise,
} from "@bamboo-math/structs";
import { piecewise as piecewiseBead } from "../../bead-types.js";
import { isBead, parseSlot, type StructsParselet } from "../shared.js";

/** Each separator as a style records it. The word "if" is the default. */
const separatorStyles = {
  if: undefined,
  ",": "comma",
  ";": "semicolon",
  space: "space",
} as const satisfies Record<
  string,
  NonNullable<Piecewise["style"]>["separator"]
>;

/**
 * Reads a {@link piecewise} bead as the value its
 * cases give, with what's in its `otherwise` slot as the value where none
 * applies. When a case's condition parses but isn't a condition, such as `2`,
 * the whole bead is reported as a `notACondition` issue.
 */
export const piecewiseParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(piecewiseBead));
    if (taken === undefined) return undefined;
    // Every slot is parsed even when one fails, so each reports its issues.
    const parsed = taken.slots.cases.map((_, item) => ({
      value: parseSlot(reader, taken, { array: "cases", item, slot: "value" }),
      condition: parseSlot(reader, taken, {
        array: "cases",
        item,
        slot: "condition",
      }),
    }));
    const otherwise =
      taken.slots.otherwise === null
        ? undefined
        : parseSlot(reader, taken, { slot: "otherwise" });
    if (taken.slots.otherwise !== null && !otherwise) return undefined;
    const cases: [value: Node, condition: Condition][] = [];
    let allConditions = true;
    for (const { value, condition } of parsed) {
      if (!value || !condition) return undefined;
      if (isCondition(condition)) cases.push([value, condition]);
      else allConditions = false;
    }
    if (!allConditions) return reader.decline("notACondition");
    const separator = separatorStyles[taken.properties.separator];
    return piecewise(cases, otherwise, separator && { separator });
  },
});
