import { afterEach, expect, test, vi } from "vitest";
import { definePlugin } from "../index.js";
import { createInput } from "./index.js";

// In production there's no warning about a missing plugin stylesheet. A
// production build has `process.env.NODE_ENV` replaced with "production";
// the tests' is "test", so production is mocked here.
vi.mock("../development.js", () => ({ development: false }));

afterEach(() => {
  vi.restoreAllMocks();
});

test("in production, a missing plugin stylesheet isn't warned about", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const element = document.createElement("span");
  document.body.append(element);
  const stars = definePlugin("acme/star", () => ({
    stylesheet: "--acme-plugin-star",
  }));
  const input = createInput(element, { plugins: [stars()] });
  expect(warn).not.toHaveBeenCalled();
  input.destroy();
  element.remove();
});
