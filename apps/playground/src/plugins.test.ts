import { resolvePlugins } from "@math-libraries/input";
import type { BeadDefinition } from "./input-source.js";
import { fixtureOverrides } from "./input-source.js";
import { describe, expect, test } from "vitest";
import { plugins } from "./plugins.js";

function prescriptReading(overrides?: typeof fixtureOverrides) {
  const { beadTypes } = resolvePlugins(plugins, overrides);
  const prescript = beadTypes.find(
    (type): type is BeadDefinition => type.name === "prescript",
  );
  return prescript?.read;
}

describe("plugins", () => {
  test("bring the fixtures' bead types, read in the playground's words", () => {
    expect(prescriptReading()?.slots).toEqual({
      presup: { name: "pre-superscript", short: "presup" },
      presub: { name: "pre-subscript", short: "presub" },
      base: { name: "base" },
    });
  });

  test("read them in the Scenarios' words with the fixtures' overrides, as the screen reader lab does", () => {
    expect(prescriptReading(fixtureOverrides)?.slots).toEqual({
      presup: { name: "presuperscript", short: "presup" },
      presub: { name: "presubscript", short: "presub" },
      base: { name: "base" },
    });
  });
});
