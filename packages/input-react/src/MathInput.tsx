// A math input, mounted with `createInput` from `@math-libraries/input/dom`.
// This only connects props, the ref and attributes to the core input; the
// core does all the editing.
import type { InputConfig, InputState, Strand } from "@math-libraries/input";
import {
  createInput,
  type BeadRenderers,
  type Input,
} from "@math-libraries/input/dom";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type Ref,
} from "react";

export interface MathInputProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onChange" | "defaultValue" | "children"
> {
  /**
   * The root strand, for a controlled input. Setting it to the root strand
   * the input last reported does nothing; setting another one replaces the
   * contents, putting the caret at the end and clearing the undo history.
   */
  value?: Strand;
  /** The initial root strand, for an uncontrolled input. */
  defaultValue?: Strand;
  /** Called with the new state after every edit the user makes. */
  onChange?: (state: InputState) => void;
  config: InputConfig;
  renderers: BeadRenderers;
  /** Gives the core input. */
  ref?: Ref<Input | null>;
  /** The element the input is mounted in. */
  element?: "span" | "div";
}

export function MathInput({
  value,
  defaultValue,
  onChange,
  config,
  renderers,
  ref,
  element: Element = "span",
  "aria-label": label,
  ...attributes
}: MathInputProps) {
  // A span or a div; typed as both so it fits either tag.
  const mountedIn = useRef<HTMLSpanElement & HTMLDivElement>(null);
  const core = useRef<Input | null>(null);
  // The state of an input that was destroyed to mount it again, such as in
  // another element.
  const kept = useRef<InputState | null>(null);
  const latestOnChange = useRef(onChange);
  // Counts the edits the user makes, so that each one renders again.
  const [edits, setEdits] = useState(0);

  useLayoutEffect(() => {
    latestOnChange.current = onChange;
  });

  // Mounts the input, and mounts it again with the same state if the element
  // is replaced. The other props are read when it's mounted and kept up to
  // date by the effects below.
  useLayoutEffect(() => {
    const mounted = createInput(mountedIn.current!, {
      config,
      renderers,
      ...(kept.current
        ? { state: kept.current }
        : { value: value ?? defaultValue }),
      label,
      onChange: (state) => {
        latestOnChange.current?.(state);
        setEdits((count) => count + 1);
      },
    });
    core.current = mounted;
    return () => {
      kept.current = mounted.state;
      core.current = null;
      mounted.destroy();
    };
  }, [Element]);

  useImperativeHandle(ref, () => core.current!, [Element]);

  // After every edit, and whenever `value` changes, the input shows `value`, as
  // React's own controlled inputs do. The core ignores the root strand it last
  // reported, so a value fed back from `onChange` keeps the selection and undo
  // history, while an edit the parent didn't accept is reverted.
  useLayoutEffect(() => {
    if (value !== undefined) core.current!.value = value;
  }, [value, edits]);

  useLayoutEffect(() => {
    if (core.current!.config !== config) core.current!.config = config;
  }, [config]);

  useLayoutEffect(() => {
    if (core.current!.renderers !== renderers) {
      core.current!.renderers = renderers;
    }
  }, [renderers]);

  useLayoutEffect(() => {
    core.current!.label = label;
  }, [label]);

  return <Element ref={mountedIn} {...attributes} />;
}
