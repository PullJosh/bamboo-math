import { describe, expect, test, vi } from "vitest";
import { z } from "zod";
import {
  bead,
  char,
  fraction,
  row,
  slot,
  type Strand,
} from "@bamboo-math/strands";
import {
  defaults,
  defineBead,
  definePlugin,
  h,
  readStrand,
  renderStatic,
} from "./index.js";
import { chars, testSerializers } from "./fixtures/index.js";

// Static math (#246): a strand drawn as an input draws it, as an HTML
// string, with no input and no DOM, so a server can render it and the page
// needs no JavaScript to show it. These run without a DOM; the drawing is
// compared with an input's in dom/static.test.ts.

const overX = (): Strand => [
  bead(fraction, {}, { numerator: chars("1"), denominator: chars("x") }),
];

/** The attributes of the root element of some HTML, by name. */
function rootAttributes(html: string): Record<string, string> {
  const open = /^<span((?:\s[^\s=>]+(?:="[^"]*")?)*)>/.exec(html);
  if (!open) throw new Error(`No root span in ${html}`);
  const attributes: Record<string, string> = {};
  for (const [, name, value] of open[1]!.matchAll(
    /\s([^\s=>]+)(?:="([^"]*)")?/g,
  )) {
    attributes[name!] = value ?? "";
  }
  return attributes;
}

const unescape = (text: string) =>
  text
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

describe("renderStatic", () => {
  test("marks its root as static math, labeled with the strand's reading", () => {
    const html = renderStatic(overX());
    expect(rootAttributes(html)).toEqual({
      "data-bamboo": "static",
      role: "math",
      "aria-label": readStrand(overX()),
    });
    expect(html.endsWith("</span>")).toBe(true);
  });

  test("hides the drawing from screen readers, which hear the label", () => {
    const html = renderStatic(chars("x"));
    expect(html).toContain('<span data-root="" aria-hidden="true">');
  });

  test("draws each bead with its renderer, and marks its type", () => {
    const html = renderStatic(overX());
    expect(html).toContain('data-bead="fraction"');
    expect(html).toContain('data-slot="numerator"');
    expect(html).toContain('data-slot="denominator"');
  });

  test("marks an empty strand, as an input does", () => {
    const html = renderStatic([]);
    expect(html).toContain(
      '<span data-root="" aria-hidden="true" data-empty="">',
    );
  });

  test("keeps a plain-text copy, for copying with the text around it", () => {
    const html = renderStatic(overX());
    const copy =
      /<span data-bamboo-copy="" aria-hidden="true">([^<]*)<\/span>/.exec(
        html,
      )?.[1];
    expect(unescape(copy!)).toBe("1/x");
  });

  test("takes the reading's options", () => {
    const strand = chars("sinx");
    expect(rootAttributes(renderStatic(strand)!)["aria-label"]).toBe("sine x");
    expect(
      rootAttributes(renderStatic(strand, { grammar: null }))["aria-label"],
    ).toBe(readStrand(strand, { grammar: null }));
  });

  test("takes a label in place of the reading", () => {
    const html = renderStatic(chars("E=mc"), { label: "mass–energy" });
    expect(rootAttributes(html)["aria-label"]).toBe("mass–energy");
  });

  test("names a math font, as an input's font option does", () => {
    const html = renderStatic(chars("x"), { font: "stix-two" });
    expect(rootAttributes(html)["data-bamboo-font"]).toBe("stix-two");
  });

  test("escapes what the beads hold, in text and in attributes", () => {
    const strand = [...'<a&">'].map((value) => bead(char, { value }));
    const html = renderStatic(strand, { label: '"<b>" & co' });
    expect(html).not.toContain("<a");
    expect(html).not.toContain("<b>");
    expect(rootAttributes(html)["aria-label"]).toBe(
      "&quot;&lt;b&gt;&quot; &amp; co",
    );
    expect(html).toContain("&lt;");
    expect(html).toContain("&amp;");
  });

  test("sets the plugins' semantic styles on the beads", () => {
    const shouting = definePlugin("test/shouting", () => ({
      semanticStyles: () => [
        { at: { path: [], start: 0, end: 1 }, attributes: { loud: true } },
        { at: { path: [], start: 1, end: 2 }, attributes: { size: 3 } },
      ],
    }));
    const html = renderStatic(chars("ab"), {
      plugins: [defaults(), shouting()],
    });
    expect(html).toMatch(/<span [^>]*data-bamboo-loud=""[^>]*>a<\/span>/);
    expect(html).toMatch(/<span [^>]*data-bamboo-size="3"[^>]*>b<\/span>/);
  });

  test("draws even when a styler throws, and reports its error", () => {
    const failing = definePlugin("test/failing", () => ({
      semanticStyles: () => {
        throw new Error("styler failed");
      },
    }));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const html = renderStatic(chars("x"), {
        plugins: [defaults(), failing()],
      });
      expect(html).toContain(">x</span>");
      expect(logged).toHaveBeenCalledWith(new Error("styler failed"));
    } finally {
      logged.mockRestore();
    }
  });

  test("throws for a renderer that leaves out a slot", () => {
    const hollow = defineBead({
      name: "test/hollow",
      properties: z.object({}),
      layout: row(slot("body")),
      serialize: testSerializers,
      render: () => h("span", {}),
      read: {
        name: "hollow",
        slots: { body: { name: "body", short: "body" } },
      },
    });
    const plugin = definePlugin("test/hollow", () => ({ beads: [hollow] }));
    expect(() =>
      renderStatic([bead(hollow, {}, { body: chars("x") })], {
        plugins: [defaults(), plugin()],
      }),
    ).toThrow(
      `The bead renderer for "test/hollow" doesn't place the slot "body".`,
    );
  });

  test("throws for a tag or attribute name it can't write", () => {
    const sly = defineBead({
      name: "test/sly",
      properties: z.object({}),
      layout: row(),
      serialize: testSerializers,
      render: () => h("span", { "x onload": "alert(1)" }),
      read: { name: "sly", slots: {} },
    });
    const plugin = definePlugin("test/sly", () => ({ beads: [sly] }));
    expect(() =>
      renderStatic([bead(sly, {})], { plugins: [defaults(), plugin()] }),
    ).toThrow(
      `The bead renderer for "test/sly" gives an attribute named "x onload"`,
    );
  });
});
