import { afterEach, describe, expect, expectTypeOf, test } from "vitest";
import { beside, cells, h, mark, renderSlot as slot, stack } from "../index.js";
import { type MarkShape } from "../drawing.js";
import { barShape, type MarkCharacter, type Part } from "../drawing.js";
import { type ElementDescription } from "../renderer.js";
import { bead, char, subsup, type Strand } from "@bamboo-math/strands";
import { bracketShape, parenShape } from "../drawing.js";
import { subsupBead } from "../plugins/scripts/index.js";
import { createInput } from "./index.js";

// The structure the drawing helpers emit (ADR 0025). Where things end up on
// the page is checked through the built-in renderers in renderers.test.ts.

const a = h("span", { class: "a" }, "A");
const b = h("span", { class: "b" }, "B");
const c = h("span", { class: "c" }, "C");

function classes(part: Part): string[] {
  return String(part.attributes.class ?? "").split(" ");
}

function children(element: ElementDescription): Part[] {
  return element.children as Part[];
}

describe("stack", () => {
  test("on a part's baseline, it's blocks with every other part contained", () => {
    const drawn = stack([a, b, c], { baseline: { index: 1, at: "baseline" } });
    expect(classes(drawn)).toContain("bamboo-stack-blocks");
    const [first, second, third] = children(drawn);
    expect(classes(first!)).toContain("bamboo-stack-contained");
    expect(classes(second!)).not.toContain("bamboo-stack-contained");
    expect(second!.attributes["data-baseline-part"]).toBe(true);
    expect(classes(third!)).toContain("bamboo-stack-contained");
  });

  test("below its first part, it's a grid with that part contained and no wrapper", () => {
    const drawn = stack([a, b], { baseline: { index: 0, at: "below" } });
    expect(classes(drawn)).toContain("bamboo-stack-grid");
    expect(children(drawn)).toHaveLength(2);
    expect(classes(children(drawn)[0]!)).toContain("bamboo-stack-contained");
  });

  test("below a later part, the parts down to it are in a contained wrapper", () => {
    const drawn = stack([a, b, c], { baseline: { index: 1, at: "below" } });
    const [edge, rest] = children(drawn);
    expect(classes(edge!)).toEqual(["bamboo-stack-edge"]);
    expect(
      children(edge as ElementDescription).map((part) => classes(part)[0]),
    ).toEqual(["a", "b"]);
    expect(classes(rest!)[0]).toBe("c");
  });

  test("above a part, the parts above it are in the wrapper, which is empty above the first", () => {
    const aboveB = stack([a, b, c], { baseline: { index: 1, at: "above" } });
    expect(
      children(children(aboveB)[0] as ElementDescription).map(
        (part) => classes(part)[0],
      ),
    ).toEqual(["a"]);
    const aboveA = stack([a, b], { baseline: { index: 0, at: "above" } });
    expect(children(children(aboveA)[0] as ElementDescription)).toEqual([]);
    expect(children(aboveA)).toHaveLength(3);
  });

  test("raise is a vertical-align, and centred is middle", () => {
    expect(
      stack([a], {
        baseline: { index: 0, at: "below" },
        raise: "0.5ex",
      }).attributes.style,
    ).toBe("vertical-align: 0.5ex");
    expect(stack([a], { baseline: "centered" }).attributes.style).toBe(
      "vertical-align: middle",
    );
  });

  test("its other options are attributes, with its own classes first", () => {
    const drawn = stack([a], {
      baseline: { index: 0, at: "baseline" },
      align: "start",
      class: "mine",
      title: "t",
    });
    expect(drawn.attributes.class).toBe(
      "bamboo-stack bamboo-stack-blocks bamboo-align-start mine",
    );
    expect(drawn.attributes.title).toBe("t");
  });

  test("a baseline part that isn't there throws", () => {
    expect(() =>
      stack([a, b], { baseline: { index: 2, at: "baseline" } }),
    ).toThrow("A stack of 2 parts has no part 2 to take its baseline from.");
  });

  test("marks in it lie across, turned a quarter turn", () => {
    const drawn = stack([a, mark(parenShape), b], {
      baseline: { index: 0, at: "below" },
    });
    const lying = children(drawn)[1] as ElementDescription;
    expect(classes(lying)).toContain("bamboo-mark-across");
    const svg = lying.children[0] as ElementDescription;
    expect(svg.attributes.viewBox).toBe("0 0 100 10");
    const turn = svg.children[0] as ElementDescription;
    expect(turn.attributes.transform).toBe(
      "translate(100 0) rotate(90) translate(0 0)",
    );
  });
});

describe("beside", () => {
  test("puts a raised or centred helper in a line holder, and leaves others as they are", () => {
    const raised = stack([a], {
      baseline: { index: 0, at: "baseline" },
      raise: "1ex",
    });
    const plain = stack([b], { baseline: { index: 0, at: "baseline" } });
    const centred = cells([c], { columns: 1 });
    const [first, second, third] = children(beside([raised, plain, centred]));
    expect(classes(first!)).toEqual(["bamboo-line-holder"]);
    expect(children(first as ElementDescription)[0]).toMatchObject({
      attributes: raised.attributes,
    });
    expect(classes(second!)).toContain("bamboo-stack");
    expect(classes(third!)).toEqual(["bamboo-line-holder"]);
  });

  test("centred is middle", () => {
    expect(beside([a], { baseline: "centered" }).attributes.style).toBe(
      "vertical-align: middle",
    );
  });

  test("marks in it stand upright", () => {
    const [upright] = children(beside([mark(bracketShape), a]));
    expect(classes(upright!)).not.toContain("bamboo-mark-across");
    const svg = (upright as ElementDescription).children[0] as Part;
    expect(svg.attributes.viewBox).toBe("0 0 10 100");
  });
});

describe("cells", () => {
  test("places each part in its row and column, aligned as asked", () => {
    const drawn = cells([a, b, c], {
      columns: 2,
      align: ["end", "start"],
      baseline: "first-row-baseline",
    });
    expect(drawn.attributes.style).toBe(
      "grid-template-columns: repeat(2, auto)",
    );
    expect(children(drawn).map((part) => part.attributes.style)).toEqual([
      "grid-area: 1 / 1; justify-self: end",
      "grid-area: 1 / 2; justify-self: start",
      "grid-area: 2 / 1; justify-self: end",
    ]);
  });

  test("are centred unless asked to sit on their first row", () => {
    expect(cells([a], { columns: 1 }).attributes.style).toContain(
      "vertical-align: middle",
    );
  });

  test("won't hold a mark, by their types or when drawn", () => {
    // @ts-expect-error: a mark isn't a cell part.
    expect(() => cells([mark(barShape)], { columns: 1 })).toThrow(
      "Cells can't hold a mark: put marks around them.",
    );
  });
});

describe("mark", () => {
  /** A mark's built-in drawing: the one child of its span. */
  function drawing(drawn: ElementDescription): ElementDescription {
    expect(drawn.children).toHaveLength(1);
    return drawn.children[0] as ElementDescription;
  }

  /** The transforms around the path in a mark's SVG: the turn, the mirror. */
  function transforms(svg: ElementDescription): unknown[] {
    const turn = svg.children[0] as ElementDescription;
    const mirror = turn.children[0] as ElementDescription;
    return [turn.attributes.transform, mirror.attributes.transform];
  }

  /** The path in a mark's SVG. */
  function path(svg: ElementDescription): ElementDescription {
    const turn = svg.children[0] as ElementDescription;
    const mirror = turn.children[0] as ElementDescription;
    return mirror.children[0] as ElementDescription;
  }

  const ceilShape: MarkShape = {
    name: "ceil",
    viewBox: "0 0 10 100",
    path: "M9 0 L2 0 L2 100",
    size: "0.25em",
  };

  test("MarkCharacter lists the characters editors offer, and mark takes any other", () => {
    expectTypeOf<MarkCharacter>().toEqualTypeOf<
      | "("
      | ")"
      | "["
      | "]"
      | "{"
      | "}"
      | "⟨"
      | "⟩"
      | "|"
      | "‖"
      | "√"
      | "⌈"
      | "⌉"
      | "⌊"
      | "⌋"
      | "⟦"
      | "⟧"
      | "⏞"
      | "⏟"
      | "⎴"
      | "⎵"
      | "⏜"
      | "⏝"
      | "/"
      | "\\"
      | "↑"
      | "↓"
      | "↕"
    >();
    expectTypeOf(mark).toBeCallableWith("⏞" as MarkCharacter);
    expectTypeOf(mark).toBeCallableWith("⟅");
    expectTypeOf(mark).toBeCallableWith("⟅", { shape: parenShape });
    expectTypeOf(mark).toBeCallableWith(parenShape, { side: "end" });
  });

  test("a character's mark is a span naming its character, around the built-in SVG", () => {
    const drawn = mark("(", { class: "mine" });
    expect(drawn.tag).toBe("span");
    expect(drawn.attributes).toMatchObject({
      class: "bamboo-mark bamboo-mark-paren bamboo-mark-start mine",
      "data-char": "(",
      "aria-hidden": "true",
      style: "--bamboo-mark-size: var(--bamboo-mark-paren-size, 0.3em)",
    });
    const svg = drawing(drawn);
    expect(svg.tag).toBe("svg");
    expect(svg.attributes).toMatchObject({
      class: "bamboo-mark-drawing",
      viewBox: "0 0 10 100",
      preserveAspectRatio: "none",
    });
  });

  test.each([
    ["(", "paren", "start"],
    [")", "paren", "end"],
    ["[", "bracket", "start"],
    ["]", "bracket", "end"],
    ["{", "brace", "start"],
    ["}", "brace", "end"],
    ["⟨", "angle", "start"],
    ["⟩", "angle", "end"],
    ["|", "vertical-bar", "start"],
    ["‖", "double-vertical-bar", "start"],
    ["√", "radical", "start"],
  ])(
    "%s has a built-in shape, the %s, on its %s side",
    (character, name, side) => {
      const drawn = mark(character);
      expect(classes(drawn).slice(0, 3)).toEqual([
        "bamboo-mark",
        `bamboo-mark-${name}`,
        `bamboo-mark-${side}`,
      ]);
      expect(drawn.attributes["data-char"]).toBe(character);
      expect(drawing(drawn).tag).toBe("svg");
    },
  );

  test("a closing character's built-in shape is the opening one mirrored", () => {
    expect(transforms(drawing(mark(")")))).toEqual([
      undefined,
      "translate(10 0) scale(-1 1)",
    ]);
    expect(transforms(drawing(mark("(")))).toEqual([undefined, undefined]);
  });

  test("the built-in shapes name their characters, but the bar doesn't", () => {
    expect(parenShape.char).toBe("(");
    expect(bracketShape.char).toBe("[");
    expect(barShape.char).toBeUndefined();
  });

  test("a character without a built-in shape is drawn with the fallback shape", () => {
    const drawn = mark("⌈", { shape: ceilShape, title: "t" });
    expect(drawn.attributes).toEqual({
      class: "bamboo-mark bamboo-mark-ceil bamboo-mark-start",
      "data-char": "⌈",
      title: "t",
      style: "--bamboo-mark-size: var(--bamboo-mark-ceil-size, 0.25em)",
      "aria-hidden": "true",
    });
    expect(path(drawing(drawn)).attributes.d).toBe("M9 0 L2 0 L2 100");
  });

  test("a built-in shape comes before the fallback shape", () => {
    expect(classes(mark("(", { shape: ceilShape }))).toContain(
      "bamboo-mark-paren",
    );
  });

  test("a character with no shape at all is drawn as its text", () => {
    const drawn = mark("⌈");
    expect(drawn.attributes).toEqual({
      class: "bamboo-mark bamboo-mark-text bamboo-mark-start",
      "data-char": "⌈",
      "aria-hidden": "true",
    });
    expect(drawing(drawn)).toMatchObject({
      tag: "span",
      attributes: { class: "bamboo-mark-drawing" },
      children: ["⌈"],
    });
  });

  test("a shape's mark is a span around its SVG, naming the shape's character if it has one", () => {
    const bar = mark(barShape);
    expect(bar.tag).toBe("span");
    expect(bar.attributes).not.toHaveProperty("data-char");
    expect(drawing(bar).tag).toBe("svg");
    expect(mark(parenShape).attributes["data-char"]).toBe("(");
    expect(mark(parenShape, { side: "end" }).attributes["data-char"]).toBe(")");
  });

  test("its end version is mirrored left to right", () => {
    expect(transforms(drawing(mark(parenShape, { side: "end" })))).toEqual([
      undefined,
      "translate(10 0) scale(-1 1)",
    ]);
  });

  test("a crisp shape is drawn with crisp edges", () => {
    const drawn = mark(barShape);
    expect(classes(drawn)).toContain("bamboo-mark-crisp");
    expect(path(drawing(drawn)).attributes["shape-rendering"]).toBe(
      "crispEdges",
    );
  });

  test("a character's mark lies across a stack: its shape turned, its text as it is", () => {
    const [shaped, text] = children(
      stack([mark("{"), mark("⏞")], { baseline: "centered" }),
    ) as ElementDescription[];
    expect(classes(shaped!)).toContain("bamboo-mark-across");
    expect(shaped!.attributes["data-char"]).toBe("{");
    expect(drawing(shaped!).attributes.viewBox).toBe("0 0 100 10");
    expect(classes(text!)).toContain("bamboo-mark-across");
    expect(text!.attributes["data-char"]).toBe("⏞");
    expect(drawing(text!).children).toEqual(["⏞"]);
  });
});

describe("slot", () => {
  test("size is a data-size attribute, beside its other attributes", () => {
    expect(slot("sup", { size: "script", class: "s" }).attributes).toEqual({
      class: "s",
      "data-size": "script",
    });
  });
});

describe("drawing", () => {
  const cleanups: (() => void)[] = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** Mounts an input whose subsups are drawn by `render`. */
  function mountWith(render: typeof subsupBead.render, value: Strand) {
    const element = document.createElement("span");
    document.body.append(element);
    cleanups.push(() => element.remove());
    const input = createInput(element, {
      overrides: { subsup: { render } },
      value,
    });
    cleanups.push(() => input.destroy());
    return element;
  }

  const onlySub = [bead(subsup, {}, { sub: [bead(char, { value: "1" })] })];

  test("throws when a stack's baseline part is a slot the bead doesn't have", () => {
    expect(() =>
      mountWith(
        () =>
          stack([slot("sup"), slot("sub")], {
            baseline: { index: 0, at: "below" },
          }),
        onlySub,
      ),
    ).toThrow(
      'The bead renderer for "subsup" takes a stack\'s baseline from the slot "sup", which this bead doesn\'t have.',
    );
  });

  test("leaves an absent slot's cell empty", () => {
    const element = mountWith(
      () => cells([slot("sup"), slot("sub")], { columns: 1 }),
      onlySub,
    );
    const sub = element.querySelector('[data-slot="sub"]')!;
    expect(sub.getAttribute("style")).toContain("grid-area: 2 / 1");
    expect(element.querySelector('[data-slot="sup"]')).toBeNull();
  });
});
