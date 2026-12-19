import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { defaults, matrixResizing, renderStatic } from "../index.js";
import { examples } from "../fixtures/index.js";
import { fixtureBeads } from "../fixtures/plugin.js";
import { createInput } from "./index.js";

// Static math (#246) draws a strand as an input draws it: the same
// elements, with the same attributes, the same semantic styles, and the
// same CSS, so it looks the same.

const plugins = [defaults(), fixtureBeads(), matrixResizing()];

const stylesheet = document.createElement("link");
beforeAll(async () => {
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL("./defaults.css", import.meta.url).href;
  document.head.append(stylesheet);
  await new Promise((resolve, reject) => {
    stylesheet.onload = resolve;
    stylesheet.onerror = reject;
  });
});
afterAll(() => stylesheet.remove());

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Parses static math's HTML into the page. */
function place(html: string): HTMLElement {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const root = holder.firstElementChild as HTMLElement;
  document.body.append(root);
  cleanups.push(() => root.remove());
  return root;
}

/**
 * An element's children as HTML with each element's attributes sorted, so
 * drawings compare whatever order their attributes were set in.
 */
function canonical(element: Element): string {
  const write = (node: Node): string => {
    if (!(node instanceof Element)) return node.textContent ?? "";
    const attributes = [...node.attributes]
      .map((a) => `${a.name}="${a.value}"`)
      .sort()
      .join(" ");
    const children = [...node.childNodes].map(write).join("");
    return `<${node.localName} ${attributes}>${children}</${node.localName}>`;
  };
  return [...element.childNodes].map(write).join("");
}

describe("static math", () => {
  test.each(examples)("draws $name as a read-only input does", (example) => {
    const element = document.createElement("span");
    document.body.append(element);
    const input = createInput(element, {
      value: example.root,
      plugins,
      readOnly: true,
    });
    cleanups.push(() => {
      input.destroy();
      element.remove();
    });
    const drawn = element.querySelector("[data-root]")!.cloneNode(true);
    (drawn as Element).querySelector("[data-caret]")?.remove();
    drawn.normalize();

    const root = place(renderStatic(example.root, { plugins }));
    expect(canonical(root.querySelector("[data-root]")!)).toBe(
      canonical(drawn as Element),
    );
  });

  test("takes its size and color from the text around it, with no field look", () => {
    const paragraph = document.createElement("p");
    paragraph.style.cssText = "font-size: 30px; color: rgb(200, 0, 0)";
    paragraph.innerHTML = `Area ${renderStatic([])} <span></span>`;
    document.body.append(paragraph);
    const input = createInput(paragraph.lastElementChild as HTMLElement);
    cleanups.push(() => {
      input.destroy();
      paragraph.remove();
    });
    const field = getComputedStyle(input.element);
    expect(field.borderTopStyle).toBe("solid");
    const root = paragraph.querySelector<HTMLElement>(
      '[data-bamboo="static"]',
    )!;
    const style = getComputedStyle(root);
    expect(style.fontSize).toBe("30px");
    expect(style.color).toBe("rgb(200, 0, 0)");
    expect(style.borderTopStyle).toBe("none");
    expect(style.paddingLeft).toBe("0px");
    expect(style.cursor).toBe("auto");
  });

  test("copies as plain text with the text around it", () => {
    const paragraph = document.createElement("p");
    paragraph.innerHTML = `Area ${renderStatic(examples[0]!.root, { plugins })} m²`;
    document.body.append(paragraph);
    cleanups.push(() => paragraph.remove());
    const root = paragraph.querySelector<HTMLElement>("[data-bamboo]")!;
    const drawing = root.querySelector("[data-root]")!;
    const copy = root.querySelector("[data-bamboo-copy]")!;
    expect(getComputedStyle(drawing).userSelect).toBe("none");
    // The copy is in the page, but takes no room and shows nothing.
    const box = copy.getBoundingClientRect();
    expect(box.width * box.height).toBeLessThanOrEqual(1);
    const selection = getSelection()!;
    selection.selectAllChildren(paragraph);
    // Chromium adds a line break where the drawing has stacked parts, as
    // in a fraction, even though it copies none of their text.
    expect(selection.toString().replaceAll(/\s+/g, " ")).toBe(
      `Area ${copy.textContent} m²`,
    );
    selection.removeAllRanges();
  });
});
