import { renderStatic } from "@bamboo-math/input";
import { chars } from "@bamboo-math/strands";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, expect, test } from "vitest";
import { MathStatic } from "../src/index.js";

// Static math (#246): renderStatic's HTML, with no element of the
// component's own around it.

let cleanup: (() => void) | undefined;

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  document.body.replaceChildren();
});

function render(props: Record<string, unknown>) {
  const target = document.createElement("p");
  document.body.append(target);
  const shown = $state(props);
  const component = mount(MathStatic, {
    target,
    props: shown as never,
  });
  cleanup = () => unmount(component);
  return { target, props: shown };
}

test("renders renderStatic's HTML, with no element around it", () => {
  const { target } = render({ value: chars("x+1"), font: "stix-two" });
  const html = target.innerHTML.replaceAll("<!---->", "");
  expect(html).toBe(renderStatic(chars("x+1"), { font: "stix-two" }));
  expect(target.querySelector('[role="math"]')!.ariaLabel).toBe("x plus 1");
});

test("draws again when its props change", () => {
  const { target, props } = render({ value: chars("x") });
  props.value = chars("y");
  props.label = "why";
  flushSync();
  expect(target.querySelector('[role="math"]')!.ariaLabel).toBe("why");
  expect(target.querySelector("[data-root]")!.textContent).toBe("y");
  expect(target.querySelectorAll("[data-bamboo]")).toHaveLength(1);
});
