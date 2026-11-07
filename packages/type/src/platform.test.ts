import { afterEach, expect, test, vi } from "vitest";
import { detectPlatform } from "./config.js";

// The platform decides what `Mod` means, and whether typed characters are
// announced (ADR 0015): Windows screen readers already speak them.

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  [{ userAgentData: { platform: "macOS" } }, "mac"],
  [{ platform: "MacIntel" }, "mac"],
  [{ platform: "iPhone" }, "mac"],
  [{ userAgentData: { platform: "Windows" } }, "windows"],
  [{ platform: "Win32" }, "windows"],
  [{ platform: "Linux x86_64" }, "other"],
  [{ userAgentData: { platform: "Android" } }, "other"],
  [{}, "other"],
])("%o is %s", (navigator, platform) => {
  vi.stubGlobal("navigator", navigator);
  expect(detectPlatform()).toBe(platform);
});

test("with no navigator, the platform is other", () => {
  vi.stubGlobal("navigator", undefined);
  expect(detectPlatform()).toBe("other");
});
