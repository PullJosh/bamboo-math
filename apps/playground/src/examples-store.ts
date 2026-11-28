import type { Strand } from "@math-libraries/strands";
import { examples } from "@math-libraries/input/fixtures";
import { persistentAtom } from "@nanostores/persistent";
import type { Choices, SwitchedOption } from "./store.svelte.js";

// What the Examples tab's islands share, whatever the framework: the chosen
// example, the user preferences it has controls for and the input's contents. They're nanostores,
// so islands of any framework can read and set them, and they're kept in
// localStorage, so they survive reloads and switching framework.

/** The user preferences the Examples tab has controls for. */
export type ExamplesEditingOptions = Record<SwitchedOption, boolean> & Choices;

const defaultOptions: ExamplesEditingOptions = {
  upDownToEdges: false,
  arrowMovementStyle: "layout",
  backspaceAndDelete: "move",
};

/** A JSON encoder that falls back to `initial` for anything unreadable. */
function json<T>(initial: T, read: (parsed: unknown) => T = (v) => v as T) {
  return {
    encode: JSON.stringify,
    decode: (raw: string): T => {
      try {
        return read(JSON.parse(raw));
      } catch {
        return initial;
      }
    },
    // Each browser tab keeps its own, as with everything the playground saves.
    listen: false,
  };
}

/** The index of the chosen example in the fixtures' `examples`. */
export const exampleIndex = persistentAtom<number>(
  "caret-playground:example",
  0,
  json(0, (v) => (typeof v === "number" && examples[v] ? v : 0)),
);

/** The user preferences the input uses. */
export const editingOptions = persistentAtom<ExamplesEditingOptions>(
  "caret-playground:editing-options",
  defaultOptions,
  json(defaultOptions, (v) => {
    // Older saves had `leftRightThroughColumns`, which `arrowMovementStyle`
    // replaced.
    const { leftRightThroughColumns: _dropped, ...saved } = v as Record<
      string,
      unknown
    >;
    return { ...defaultOptions, ...saved } as ExamplesEditingOptions;
  }),
);

/** The input's contents, as it last reported them. */
export const contents = persistentAtom<Strand>(
  "caret-playground:contents",
  examples[exampleIndex.get()]!.root,
  json(examples[0]!.root, (v) => {
    if (!Array.isArray(v)) throw new Error("Not a strand.");
    return v as Strand;
  }),
);

/** Chooses an example and loads its contents into the input. */
export function chooseExample(index: number): void {
  exampleIndex.set(index);
  startOver();
}

/** Loads the chosen example's contents into the input again. */
export function startOver(): void {
  contents.set(examples[exampleIndex.get()]!.root);
}
