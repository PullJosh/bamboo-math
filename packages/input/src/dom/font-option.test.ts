import { afterEach, describe, expect, test, vi } from "vitest";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";

// The `font` option (ADR 0033): it only marks the input with
// `data-bamboo-font`, and warns when no font stylesheet for that font is
// loaded, which a stylesheet shows by setting `--bamboo-font` to its name.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.restoreAllMocks();
});

function mount(options: CreateInputOptions = {}) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, options);
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input };
}

describe("the font option", () => {
  test("marks the input with its font", () => {
    const { element } = mount({ font: "stix-two" });
    expect(element.getAttribute("data-bamboo-font")).toBe("stix-two");
  });

  test("leaves an input without a font unmarked", () => {
    const { element } = mount();
    expect(element.hasAttribute("data-bamboo-font")).toBe(false);
  });

  test("changes or removes the mark when the font changes", () => {
    const { element, input } = mount({ font: "stix-two" });
    expect(input.font).toBe("stix-two");
    input.font = "other";
    expect(element.getAttribute("data-bamboo-font")).toBe("other");
    input.font = undefined;
    expect(element.hasAttribute("data-bamboo-font")).toBe(false);
    expect(input.font).toBeUndefined();
  });

  test("is removed when the input is destroyed", () => {
    const { element, input } = mount({ font: "stix-two" });
    input.destroy();
    expect(element.hasAttribute("data-bamboo-font")).toBe(false);
  });
});

/** A font stylesheet for a font named `name`, as far as the input sees. */
function fontStylesheet(name: string) {
  const style = document.createElement("style");
  style.textContent = `[data-bamboo][data-bamboo-font="${name}"] { --bamboo-font: ${name}; }`;
  document.head.append(style);
  cleanups.push(() => style.remove());
}

function watchWarnings() {
  return vi.spyOn(console, "warn").mockImplementation(() => {});
}

describe("the missing stylesheet warning", () => {
  test("warns, with the import to add, when no stylesheet for the font is loaded", () => {
    const warn = watchWarnings();
    mount({ font: "missing-font" });
    expect(warn.mock.calls).toEqual([
      [
        'No stylesheet for the math font "missing-font" is loaded; import "@bamboo-math/input/fonts/missing-font.css", or the stylesheet the math-font command wrote for it',
      ],
    ]);
  });

  test("doesn't warn when the font's stylesheet is loaded", () => {
    fontStylesheet("loaded-font");
    const warn = watchWarnings();
    mount({ font: "loaded-font" });
    expect(warn).not.toHaveBeenCalled();
  });

  test("waits for the page to load, since stylesheets may still be loading", () => {
    vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const warn = watchWarnings();
    mount({ font: "late-font" });
    expect(warn).not.toHaveBeenCalled();
    // The stylesheet arrives before the page has loaded.
    fontStylesheet("late-font");
    window.dispatchEvent(new Event("load"));
    expect(warn).not.toHaveBeenCalled();
  });

  test("warns once the page has loaded, if the stylesheet never came", () => {
    vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const warn = watchWarnings();
    mount({ font: "missing-font" });
    expect(warn).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("load"));
    expect(warn).toHaveBeenCalledOnce();
  });

  test("doesn't warn for an input without a font", () => {
    const warn = watchWarnings();
    mount();
    expect(warn).not.toHaveBeenCalled();
  });

  test("checks the font again when it changes after mounting, warning once for each", () => {
    fontStylesheet("loaded-font");
    const warn = watchWarnings();
    const { input } = mount({ font: "loaded-font" });
    input.font = "missing-font";
    input.font = "loaded-font";
    input.font = "missing-font";
    input.font = "other-missing-font";
    expect(warn.mock.calls.map(([message]) => message)).toEqual([
      'No stylesheet for the math font "missing-font" is loaded; import "@bamboo-math/input/fonts/missing-font.css", or the stylesheet the math-font command wrote for it',
      'No stylesheet for the math font "other-missing-font" is loaded; import "@bamboo-math/input/fonts/other-missing-font.css", or the stylesheet the math-font command wrote for it',
    ]);
  });
});
