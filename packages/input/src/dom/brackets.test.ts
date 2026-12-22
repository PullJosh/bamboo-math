import { afterEach, describe, expect, test } from "vitest";
import {
  bead,
  fraction,
  subsup,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import { chars } from "../fixtures/index.js";
import { renderStatic } from "../index.js";
import { createInput } from "./index.js";
import "./defaults.css";

// Brackets the parse pairs up grow to what's between them (ADR 0041), though
// they're chars of their own in a flat strand.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function mount(value: Strand) {
  const element = document.createElement("span");
  element.style.fontSize = "32px";
  document.body.append(element);
  const input = createInput(element, { value });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input };
}

const half = (): Bead =>
  bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") });
const unfinished = () => bead(fraction, {}, { numerator: chars("1") });
const squared = () => bead(subsup, {}, { sup: chars("2") });
const box = (element: Element) => element.getBoundingClientRect();
/** The brackets drawn grown, in the order they're on the page. */
const grown = (element: Element) =>
  [
    ...element.querySelectorAll(
      ".bamboo-brackets > [data-bead] > .bamboo-mark",
    ),
  ].map((drawn) => drawn.getAttribute("data-char"));

describe("brackets", () => {
  test.each<[string, Strand, string[]]>([
    ["(½)", [...chars("("), half(), ...chars(")")], ["(", ")"]],
    ["5−(½)", [...chars("5−("), half(), ...chars(")")], ["(", ")"]],
    ["|½|", [...chars("|"), half(), ...chars("|")], ["|", "|"]],
    ["sin(½)", [...chars("sin("), half(), ...chars(")")], ["(", ")"]],
    ["[0,½)", [...chars("[0,"), half(), ...chars(")")], ["[", ")"]],
    [
      "(1+(½+3))",
      [...chars("(1+("), half(), ...chars("+3))")],
      ["(", "(", ")", ")"],
    ],
    ["(x+1)", chars("(x+1)"), []],
    ["(x²+1)", [...chars("(x"), squared(), ...chars("+1)")], ["(", ")"]],
    ["(½", [...chars("("), half()], []],
    // What's between them doesn't have to parse.
    ["(1/▢)", [...chars("("), unfinished(), ...chars(")")], ["(", ")"]],
    ["|1/▢|", [...chars("|"), unfinished(), ...chars("|")], ["|", "|"]],
    ["sin(1/▢)", [...chars("sin("), unfinished(), ...chars(")")], ["(", ")"]],
    ["[0,1/▢)", [...chars("[0,"), unfinished(), ...chars(")")], ["[", ")"]],
    ["(½+)", [...chars("("), half(), ...chars("+)")], ["(", ")"]],
    ["(½]", [...chars("("), half(), ...chars("]")], ["(", "]"]],
    ["½)", [half(), ...chars(")")], []],
  ])(
    "in %s that can grow are the pairs around anything but chars",
    (_, value, want) => {
      expect(grown(mount(value).element)).toEqual(want);
    },
  );

  test("are as tall as what's between them, on the same baseline", () => {
    const { element } = mount([...chars("x+("), half(), ...chars(")"), half()]);
    const [inside, outside] = [
      ...element.querySelectorAll('[data-bead="fraction"]'),
    ].map(box);
    expect(Math.abs(inside!.top - outside!.top)).toBeLessThan(0.5);
    for (const drawn of element.querySelectorAll(
      ".bamboo-brackets > [data-bead] > .bamboo-mark",
    )) {
      // But for the room a line of text has above and below its brackets.
      expect(box(drawn).top).toBeLessThanOrEqual(inside!.top + 0.18 * 32 + 1);
      expect(box(drawn).bottom).toBeGreaterThanOrEqual(
        inside!.bottom - 0.08 * 32 - 1,
      );
      expect(box(drawn).height).toBeLessThan(inside!.height + 16);
    }
  });

  /** The box of a grown bracket's character, stretched as it's drawn. */
  const glyphs = (element: Element) =>
    [
      ...element.querySelectorAll(
        ".bamboo-paired > .bamboo-mark-drawing > span",
      ),
    ].map(box);

  test.each(["system-ui", "Times", "Courier New"])(
    "around scripts are the text's own, in %s",
    (font) => {
      for (const scripts of [{ sup: chars("2") }, { sub: chars("2") }]) {
        const value = [
          ...chars("()+(x"),
          bead(subsup, {}, scripts),
          ...chars(")"),
        ];
        const { element } = mount(value);
        element.style.fontFamily = font;
        const range = document.createRange();
        // The text's own brackets, a line of text as tall as the grown one's.
        const text = [...element.querySelectorAll("[data-bead=char]")]
          .slice(0, 2)
          .map((b) => {
            range.selectNodeContents(b);
            return range.getBoundingClientRect();
          });
        glyphs(element).forEach((glyph, i) => {
          const own = text[i]!;
          expect(glyph.width).toBeCloseTo(own.width, 0);
          expect(glyph.height).toBeCloseTo(32 * 1.15, 0);
          const middle = (r: DOMRect) => (r.top + r.bottom) / 2;
          expect(Math.abs(middle(glyph) - middle(own))).toBeLessThan(1.5);
        });
      }
    },
  );

  test("grow smoothly with what's between them", () => {
    const nested = () =>
      bead(fraction, {}, { numerator: [half()], denominator: chars("2") });
    const [one, two, three] = [squared, half, nested].map((tall) => {
      const { element } = mount([...chars("(x"), tall(), ...chars(")")]);
      return glyphs(element)[0]!.height;
    });
    expect(two).toBeGreaterThan(one! * 1.5);
    expect(three).toBeGreaterThan(two! * 1.2);
  });

  test("don't grow with the page's line height", () => {
    const { element } = mount([...chars("(x"), squared(), ...chars(")")]);
    const before = glyphs(element)[0]!.height;
    element.style.lineHeight = "3";
    expect(glyphs(element)[0]!.height).toBeCloseTo(before, 1);
  });

  test("grow when the pair is closed, and shrink when it's opened again", () => {
    const { element, input } = mount([...chars("("), half()]);
    const drawnFraction = element.querySelector('[data-bead="fraction"]');
    input.act((tx) => {
      tx.select({ path: [], gap: 2 });
      tx.insert(chars(")"));
    });
    expect(grown(element)).toEqual(["(", ")"]);
    // The beads between them are kept, not drawn again.
    expect(element.querySelector('[data-bead="fraction"]')).toBe(drawnFraction);
    input.value = input.value.slice(0, 2);
    expect(grown(element)).toEqual([]);
    expect(element.querySelector("[data-root]")!.textContent).toBe("(12");
    expect(element.querySelector('[data-bead="fraction"]')).toBe(drawnFraction);
  });

  test("have the caret beside them or between them, moving nothing", () => {
    const value = [...chars("2(("), half(), ...chars("+x))y")];
    const { element, input } = mount(value);
    const beads = [
      ...element.querySelectorAll<HTMLElement>(
        "[data-root] [data-bead]:not([data-slot] *)",
      ),
    ];
    expect(beads).toHaveLength(value.length);
    const places = () =>
      beads.map((b) => [box(b).left, box(b).top].map(Math.round));
    const before = places();
    for (let gap = 0; gap <= value.length; gap++) {
      input.act((tx) => tx.select({ path: [], gap }));
      const { left } = box(element.querySelector("[data-caret]")!);
      if (gap > 0) {
        expect(left).toBeGreaterThanOrEqual(box(beads[gap - 1]!).right - 0.5);
      }
      if (gap < value.length) {
        expect(left).toBeLessThanOrEqual(box(beads[gap]!).left + 0.5);
      }
      expect(places()).toEqual(before);
    }
  });

  test("are drawn the same in static math", () => {
    const value = [
      ...chars("2(("),
      half(),
      ...chars("+x))+|"),
      half(),
      ...chars("|"),
    ];
    const { element } = mount(value);
    element.querySelector("[data-caret]")!.remove();
    const holder = document.createElement("div");
    holder.innerHTML = renderStatic(value);
    const outline = (within: Element) =>
      [...within.querySelectorAll("[data-root] *")].map((e) => [
        e.localName,
        e.getAttribute("class"),
        e.getAttribute("data-char"),
        e.getAttribute("data-bamboo-operator"),
        [...e.childNodes]
          .map((n) => (n instanceof Text ? n.data : ""))
          .join(""),
      ]);
    expect(outline(holder)).toEqual(outline(element));
  });
});
