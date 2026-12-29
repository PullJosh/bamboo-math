import { describe, expect, test } from "vitest";
import { latex } from "@bamboo-math/latex";
import { bead, chars, unread, type Strand } from "@bamboo-math/strands";
import {
  createState,
  defaults,
  defineBead,
  definePlugin,
  h,
  handleKeyPress,
  readStrand,
  renderStatic,
  resolvePlugins,
  type InputState,
} from "./index.js";
import { beadsMimeType } from "./clipboard.js";
import { at, select } from "./fixtures/scenarios.js";

// Text a format couldn't read is one bead that every input knows, whatever its
// plugins (input ADR 0043).

const foo = bead(unread, { format: "latex", text: "\\foo" });
const config = resolvePlugins([defaults()]);
const context = { platform: "other" } as const;
const strand: Strand = [...chars("x+"), foo];

describe("an unread bead", () => {
  test("is drawn as its text, marked for styling, with no plugins", () => {
    const html = renderStatic([foo], { plugins: [], grammar: null });
    expect(html).toMatch(
      /<span class="bamboo-unread" data-bamboo-unread(="")?[^>]*>\\foo</,
    );
  });

  test("is read aloud as unread, with its text", () => {
    expect(readStrand(strand)).toBe("x plus unread \\foo");
  });

  test("is deleted with one Backspace", () => {
    const from = createState([...strand]);
    const state: InputState = { ...from, selection: select(at(3), at(3)) };
    const next = handleKeyPress(state, { key: "Backspace" }, config, context);
    expect(next?.state.root).toEqual(chars("x+"));
  });

  test("is copied as its text in its own format, and pastes from the beads", () => {
    const from = createState([...strand]);
    const state = { ...from, selection: select(at(0), at(3)) };
    const copy = { key: "c", ctrl: true, clipboard: {} };
    const clipboard = handleKeyPress(state, copy, config, context)!.clipboard!;
    expect(clipboard).toEqual({
      [beadsMimeType]: JSON.stringify({ beads: strand }),
      "application/x-latex": "x+\\foo",
      "text/plain": "x+",
    });
    const paste = { key: "v", ctrl: true, clipboard };
    const pasted = handleKeyPress(createState([]), paste, config, context);
    expect(pasted?.state.root).toEqual(strand);
  });

  test("a plugin can't have a bead type of the same name", () => {
    const mine = defineBead({
      name: "unread",
      render: () => h("span"),
      read: { name: "mine" },
    });
    const plugin = definePlugin("mine", () => ({ beads: [mine] }));
    expect(() => resolvePlugins([plugin()])).toThrow(/"mine".*"unread"/);
  });
});

test("pasting never makes one", () => {
  const paste = {
    key: "v",
    ctrl: true,
    clipboard: { "application/x-latex": "x+\\foo", "text/plain": "q" },
  };
  expect(latex().read("x+\\foo").result).toBeUndefined();
  expect(
    handleKeyPress(createState([]), paste, config, context)?.state.root,
  ).toEqual(chars("q"));
});
