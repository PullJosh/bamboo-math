import { describe, expect, test } from "vitest";
import * as beads from "../index.js";

// The binding powers the built-in parselets share.

describe("built-in binding powers", () => {
  test("are exported by name, from loosest to tightest as #150 lists them", () => {
    const loosestFirst = [
      "commaBindingPower",
      "relationBindingPower",
      "sumBindingPower",
      "productBindingPower",
      "implicitProductBindingPower",
      "unaryMinusBindingPower",
      "scriptBindingPower",
    ] as const;
    const powers = loosestFirst.map((name) => beads[name]);
    for (const power of powers) expect(power).toBeTypeOf("number");
    powers.slice(1).forEach((power, i) => {
      expect(power).toBeGreaterThan(powers[i]!);
    });
  });
});
