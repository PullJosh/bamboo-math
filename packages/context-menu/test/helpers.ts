import { afterEach, vi } from "vitest";
import {
  createState,
  defaults,
  memoryPreferenceStore,
  type Selection,
} from "@bamboo-math/input";
import { createInput, type Input } from "@bamboo-math/input/dom";
import { chars, type Strand } from "@bamboo-math/strands";
import { contextMenu, type ContextMenuOptions } from "../src/index.js";
import "../src/context-menu.css";
import "@bamboo-math/input/dom/defaults.css";

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.restoreAllMocks();
});

type InputOptions = NonNullable<Parameters<typeof createInput>[1]>;

export interface Setup {
  text?: string;
  /** The gaps selected in `text`, the anchor's then the head's. */
  selected?: [number, number];
  mode?: string;
  menu?: ContextMenuOptions;
  options?: Partial<InputOptions>;
}

export const gap = (at: number) => ({ path: [], gap: at });

/** An input with the menu, focused, and everything it says. */
export function setUp(setup: Setup = {}) {
  const { text = "12", mode = "math", menu, options } = setup;
  const root: Strand = chars(text);
  const [anchor, head] = setup.selected ?? [root.length, root.length];
  const selection: Selection = { anchor: gap(anchor), head: gap(head) };
  const element = document.createElement("span");
  document.body.append(element);
  const said: string[] = [];
  const input: Input = createInput(element, {
    plugins: [defaults(), contextMenu(menu)],
    platform: "other",
    state: { ...createState(root), selection },
    preferenceOptions: { editingMode: { store: memoryPreferenceStore(mode) } },
    announce: (message) => said.push(message),
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  input.focus({ quiet: true });
  return { element, input, said };
}

export const menuIn = (element: ParentNode = document) =>
  element.querySelector<HTMLElement>("[role=menu]");

export const itemNamed = (name: string) =>
  document.querySelector<HTMLElement>(`[role=menu] [data-item="${name}"]`)!;

export const itemNames = () =>
  [...document.querySelectorAll("[role=menu] [data-item]")].map((item) =>
    item.getAttribute("data-item"),
  );

/** Announcements wait for the end of their burst. */
export const settled = () => new Promise((resolve) => setTimeout(resolve, 30));

export function addButton(text: string, onClick: () => void) {
  const button = document.createElement("button");
  button.textContent = text;
  button.addEventListener("click", onClick);
  document.body.append(button);
  cleanups.push(() => button.remove());
  return button;
}
