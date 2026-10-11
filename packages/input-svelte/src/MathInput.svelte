<script lang="ts">
  // A math input, mounted with `createInput` from `@math-libraries/input/dom`.
  // This only connects props, bindings and attributes to the core input; the
  // core does all the editing.
  import type { InputConfig, InputState, Strand } from "@math-libraries/input";
  import {
    createInput,
    type BeadRenderers,
    type Input,
  } from "@math-libraries/input/dom";
  import { untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  interface Props extends Omit<HTMLAttributes<HTMLElement>, "onchange"> {
    /**
     * The root strand, for `bind:value`. Setting it to the root strand the
     * input last reported does nothing; setting another one replaces the
     * contents, putting the caret at the end and clearing the undo history.
     */
    value?: Strand;
    config: InputConfig;
    renderers: BeadRenderers;
    /** Called with the new state after every edit the user makes. */
    onchange?: (state: InputState) => void;
    /** The core input, for `bind:input`. */
    input?: Input;
    /** The element the input is mounted in. */
    element?: "span" | "div";
  }

  let {
    value = $bindable(),
    config,
    renderers,
    onchange,
    input = $bindable(),
    element = "span",
    "aria-label": label,
    ...attributes
  }: Props = $props();

  let mountedIn: HTMLElement | undefined = $state();
  let core: Input | undefined = $state.raw();

  // The root strand the input last reported, and what `value` read as just
  // after. Svelte may hand it back wrapped in a `$state` proxy (a prop that
  // isn't bound, or bound to deep state), which is never the root strand
  // itself. Either one coming back as `value` is the same value. The core's
  // own rule can't stand in for this: unwrapping a proxy copies the strand,
  // and an input mounted again in a new element hasn't reported anything.
  let reported: Strand | undefined;
  let reportedAs: Strand | undefined;

  // Mounts the input, and mounts it again with the same state if the element
  // is replaced.
  $effect(() => {
    if (!mountedIn) return;
    const target = mountedIn;
    const mounted = untrack(() => {
      if (!core) reported = reportedAs = value;
      return createInput(target, {
        config,
        renderers,
        ...(core ? { state: core.state } : { value: unwrap(value) }),
        label: label ?? undefined,
        onChange: (state) => {
          reported = state.root;
          value = state.root;
          reportedAs = untrack(() => value);
          onchange?.(state);
        },
      });
    });
    core = mounted;
    input = mounted;
    return () => mounted.destroy();
  });

  // A value bound back to the reported root strand keeps the selection and
  // undo history. A new one, unwrapped from any proxy, replaces the contents.
  $effect(() => {
    if (!core || value === undefined) return;
    if (value === reported || value === reportedAs) return;
    core.value = unwrap(value)!;
  });

  /** The value without any `$state` proxy around it. */
  function unwrap(strand: Strand | undefined): Strand | undefined {
    return strand && ($state.snapshot(strand) as Strand);
  }

  $effect(() => {
    if (core && core.config !== config) core.config = config;
  });

  $effect(() => {
    if (core && core.renderers !== renderers) core.renderers = renderers;
  });

  $effect(() => {
    if (core) core.label = label ?? undefined;
  });
</script>

<svelte:element this={element} bind:this={mountedIn} {...attributes} />
