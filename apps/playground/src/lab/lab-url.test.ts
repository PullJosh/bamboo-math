import { expect, test } from "vitest";
import { labSearch, readLabUrl } from "./lab-url.js";

test("reads the platform override, the open check and the textarea switch", () => {
  expect(readLabUrl("?platform=windows&check=Tab+%E2%80%BA+x&show=1")).toEqual({
    platform: "windows",
    check: "Tab › x",
    show: true,
  });
});

test("leaves out what isn't given or isn't known", () => {
  expect(readLabUrl("?platform=amiga&math=x%2B1")).toEqual({ show: false });
});

test("writes only what's set, so the chosen setup is a bare URL", () => {
  expect(labSearch({ show: false })).toBe("");
  expect(labSearch({ platform: "mac", check: "Tab › x", show: true })).toBe(
    "?platform=mac&check=Tab+%E2%80%BA+x&show=1",
  );
});
