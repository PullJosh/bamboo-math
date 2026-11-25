import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { mathFont } from "./command.js";

const fontPath = new URL(
  "../../test-fixtures/stix-two-math/STIXTwoMath-Regular.otf",
  import.meta.url,
).pathname;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "math-font-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("math-font", () => {
  test("writes the stylesheet and an unchanged copy of the font", () => {
    const output = mathFont([fontPath, "--name", "stix-two", "--out", dir]);
    const folder = join(dir, "stix-two");
    expect(readdirSync(folder).sort()).toEqual([
      "STIXTwoMath-Regular.otf",
      "stix-two.css",
    ]);
    expect(
      readFileSync(join(folder, "STIXTwoMath-Regular.otf")).equals(
        readFileSync(fontPath),
      ),
    ).toBe(true);
    const css = readFileSync(join(folder, "stix-two.css"), "utf8");
    expect(css).toContain(
      'src: url("STIXTwoMath-Regular.otf") format("opentype");',
    );
    expect(output).toContain(`Wrote ${join(folder, "stix-two.css")}`);
    expect(output).toContain("Marks left to the input's own drawing: none");
    expect(output).toMatch(/^Marks as wide as their widest size: .* √ /m);
    expect(output).toContain(
      "--math-input-mark-thickness  max(1px, 0.068em), from MathConstants.fractionRuleThickness",
    );
  });

  test("references a web font instead of copying the font", () => {
    const webFont = join(dir, "web", "STIXTwoMath-Regular.woff2");
    mathFont([
      fontPath,
      "--name",
      "stix-two",
      "--out",
      dir,
      "--web-font",
      webFont,
    ]);
    const folder = join(dir, "stix-two");
    expect(readdirSync(folder)).toEqual(["stix-two.css"]);
    expect(readFileSync(join(folder, "stix-two.css"), "utf8")).toContain(
      'src: url("../web/STIXTwoMath-Regular.woff2") format("woff2");',
    );
  });

  test("a font without a MATH table is an error", () => {
    const font = join(dir, "plain.ttf");
    const bytes = new Uint8Array(12);
    new DataView(bytes.buffer).setUint32(0, 0x00010000);
    writeFileSync(font, bytes);
    expect(() => mathFont([font, "--name", "plain", "--out", dir])).toThrow(
      /has no MATH table/,
    );
  });

  test.each([
    [[], /Usage: math-font <font> --name <name>/],
    [[fontPath], /Usage: math-font <font> --name <name>/],
    [[fontPath, "--name"], /Usage/],
    [[fontPath, "--name", "x", "--colour", "red"], /Usage/],
  ])("%j is a usage error", (args, message) => {
    expect(() => mathFont(args)).toThrow(message);
  });
});
