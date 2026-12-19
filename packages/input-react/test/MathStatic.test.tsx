import { defaults, renderStatic } from "@bamboo-math/input";
import { chars } from "@bamboo-math/strands";
import { act } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import { MathStatic } from "../src/index.js";

// Static math (#246): renderStatic's HTML, rendered by React on the server
// and on the page alike.

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
});

test("renders renderStatic's HTML, taking no room of its own", () => {
  const container = document.createElement("p");
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<MathStatic value={chars("x+1")} font="stix-two" />));
  const wrapper = container.firstElementChild as HTMLElement;
  expect(wrapper.style.display).toBe("contents");
  expect(wrapper.innerHTML).toBe(
    renderStatic(chars("x+1"), { font: "stix-two" }),
  );
  expect(container.querySelector('[role="math"]')!.ariaLabel).toBe("x plus 1");
});

test("draws again when its props change", () => {
  const container = document.createElement("p");
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<MathStatic value={chars("x")} />));
  act(() => root!.render(<MathStatic value={chars("y")} label="why" />));
  expect(container.querySelector('[role="math"]')!.ariaLabel).toBe("why");
  expect(container.querySelector("[data-root]")!.textContent).toBe("y");
});

test("renders on the server, and hydrates with the same HTML", () => {
  const plugins = [defaults()];
  const math = <MathStatic value={chars("sinx")} plugins={plugins} />;
  const html = renderToString(math);
  expect(html).toContain(renderStatic(chars("sinx"), { plugins }));
  const container = document.createElement("p");
  container.innerHTML = html;
  document.body.append(container);
  const errors = vi.spyOn(console, "error");
  try {
    act(() => {
      root = hydrateRoot(container, math, {
        onRecoverableError: (error) => {
          throw error;
        },
      });
    });
    expect(errors).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe(html);
  } finally {
    errors.mockRestore();
  }
});
