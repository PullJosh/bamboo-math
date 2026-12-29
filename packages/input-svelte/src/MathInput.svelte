<script
  lang="ts"
  generics="const Plugins extends PluginList = readonly [ReturnType<typeof defaults>]"
>
  // A math input, mounted with `createInput` from `@bamboo-math/input/dom`.
  // This only connects props, bindings and attributes to the core input; the
  // core does all the editing. With no plugins, the list's type is that of
  // `[defaults()]`.
  import {
    defaults,
    defaultModes,
    type ClipboardFormats,
    type EditingMode,
    type InputState,
    type MathPlugin,
    type PluginList,
    type Overrides,
    type Platform,
    type PreferenceName,
    type PreferenceOptions,
    type Preferences,
    type PreferenceStore,
  } from "@bamboo-math/input";
  import {
    defaultGrammar,
    type GrammarPiece,
    type Strand,
  } from "@bamboo-math/strands";
  import {
    createInput,
    helpScreen,
    type EditInfo,
    type Input,
  } from "@bamboo-math/input/dom";
  import { untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  interface Props extends Omit<
    HTMLAttributes<HTMLElement>,
    "onchange" | "onselectionchange"
  > {
    /**
     * The contents, as a root strand. Use
     * `bind:value` to keep a variable in step with the input, or pass a value
     * once to set the starting contents.
     *
     * Setting it to the strand the input last reported keeps the selection
     * and the undo history. Setting any other strand replaces the contents,
     * puts the caret at the end and clears the undo history.
     */
    value?: Strand;
    // ADR 0037: named as Svelte names a text field's attribute.
    /**
     * Whether the user is kept from changing the
     * contents, as a read-only `<textarea>` is. They can still focus it,
     * move the selection and copy, and setting `value` or calling
     * `input.act(…)` still changes it. The element is marked with
     * `data-readonly`, for styling. Defaults to `false`.
     */
    readonly?: boolean;
    // ADR 0038.
    /**
     * Whether the input is disabled, as a disabled
     * `<textarea>` is. It can't be focused and leaves the tab order, and
     * nothing the user does changes it or its selection, but setting `value`
     * or calling `input.act(…)` still changes it. The element is marked with
     * `data-disabled`, and the default stylesheet dims it. Defaults to
     * `false`.
     */
    disabled?: boolean;
    // ADR 0029: the list is the whole list of plugins.
    /**
     * Every plugin the input is made of. Defaults
     * to `[defaults()]`. The list is compared by identity, and a new list
     * makes the input set up its plugins again, so create it once rather
     * than inline in the markup.
     */
    plugins?: Plugins;
    /**
     * Changes to how the plugins' bead types are
     * drawn or read aloud, keyed by bead type name. Compared by identity,
     * like `plugins`.
     */
    overrides?: NoInfer<Overrides<Plugins>>;
    // ADR 0031: the grammar is separate from the plugins.
    /**
     * The grammar pieces the contents are parsed
     * with. Defaults to `[defaultGrammar()]`, and `null` turns parsing off.
     * Compared by identity, like `plugins`.
     */
    grammar?: readonly GrammarPiece[] | null;
    /**
     * The formats copied and pasted, keyed by the MIME type each is on the
     * clipboard as. Defaults to plain text and LaTeX. Beads are always copied
     * too. Compared by identity, like `plugins`.
     */
    clipboard?: ClipboardFormats;
    // ADR 0043: editing modes share the contents.
    /**
     * The ways the user can edit the input, such as drawn math and LaTeX, made
     * with `richMode` and `textMode`. The user switches with Alt+Shift+F, and
     * the parent can with the `editingMode` preference. Defaults to
     * `defaultModes`: drawn math, plain text, LaTeX, Nemeth and UEB. Give
     * `[richMode("math")]` for only drawn math. Compared by identity,
     * so make the list once.
     */
    modes?: readonly EditingMode[];
    /**
     * Called with the new state after every edit
     * that changes the contents, whether from a key press or from
     * `input.act(…)`. Not called when setting `value` replaces the contents.
     */
    onchange?: (state: InputState, info: EditInfo) => void;
    /**
     * Called with the new state after every edit
     * that moves the selection, whether or not it changes the contents too.
     * When one edit does both, `onchange` is called first.
     */
    onselectionchange?: (state: InputState, info: EditInfo) => void;
    // ADR 0018 covers preferences and their stores.
    /**
     * User preferences to control from the parent,
     * usually with `bind:preferences`.
     *
     * For each preference listed, the input uses the value given, and when
     * the user changes it, the input writes a new object with the change
     * back to this prop. Preferences not listed are kept in their preference
     * store.
     */
    preferences?: Partial<Preferences>;
    /**
     * Called when the user changes a preference in
     * the input, such as from its help screen, whether or not the preference
     * is listed in `preferences`.
     */
    onpreferencechange?: <K extends PreferenceName>(
      name: K,
      value: Preferences[K],
    ) => void;
    /**
     * Each preference's starting value, allowed
     * values and preference store. The store of a preference listed in
     * `preferences` is ignored.
     */
    preferenceOptions?: PreferenceOptions;
    /**
     * The platform key presses come from, which
     * decides whether `Mod` in a shortcut means Command or Control. Detected
     * from the browser by default.
     */
    platform?: Platform;
    // ADR 0021 covers announcements.
    /**
     * Receives the text of each screen reader
     * announcement, so the app can speak it through its own live region.
     * When set, the input doesn't create a live region of its own. Of
     * several announcements in quick succession, only the last is passed on.
     *
     * Adding or removing this prop mounts the input again, keeping its
     * state.
     */
    announce?: (message: string) => void;
    // ADR 0022 covers the help screen.
    /**
     * Opens the help screen, when the user presses
     * the help key or code calls `input.act((tx) => tx.showHelp())`.
     * Defaults to `helpScreen()` from `@bamboo-math/input/dom`, and
     * `helpScreen(options)` makes a configured one.
     */
    showHelp?: (input: Input) => void;
    /**
     * Writes the hint that tells screen reader
     * users about the help key, given the key as it's spoken, such as
     * "Option Shift H". Return `undefined` for no hint. The default hint is
     * "Option Shift H for math commands".
     */
    helpHint?: (keys: string) => string | undefined;
    // ADR 0033 covers math fonts.
    /**
     * The name of the math font to draw the input
     * in, such as `"stix-two"`. Also import the font's stylesheet, such as
     * `@bamboo-math/input/fonts/stix-two.css`. Without a font, the input
     * uses its built-in drawing.
     */
    font?: string;
    /**
     * The {@link Input} the component mounts, for
     * calling its methods directly, such as `focus()` or `act(…)`. Read it
     * with `bind:input`. Changing `element` or adding or removing `announce`
     * mounts a new one.
     */
    input?: Input;
    /**
     * Which element the input is mounted in.
     * Defaults to `"span"`, which can sit inside a line of text. Changing it
     * mounts the input again, keeping its state.
     */
    element?: "span" | "div";
  }

  let {
    value = $bindable(),
    readonly = false,
    disabled = false,
    plugins: ownPlugins,
    overrides: ownOverrides,
    grammar: ownGrammar,
    clipboard,
    modes: ownModes,
    onchange,
    onselectionchange,
    preferences = $bindable(),
    onpreferencechange,
    preferenceOptions,
    platform,
    announce,
    showHelp,
    helpHint,
    font,
    input = $bindable(),
    element = "span",
    "aria-label": label,
    ...attributes
  }: Props = $props();

  // With no plugins, the input is made of the defaults, made once so the
  // list keeps its identity.
  const defaultPlugins = [defaults()];
  const plugins: PluginList = $derived(ownPlugins ?? defaultPlugins);
  const overrides = $derived(ownOverrides as Input["overrides"]);
  // With no grammar, the default one, made once for the same reason.
  const defaultGrammarPieces: readonly GrammarPiece[] = [defaultGrammar()];
  const grammar = $derived(
    ownGrammar === undefined ? defaultGrammarPieces : ownGrammar,
  );

  const modes = $derived(ownModes ?? defaultModes);

  let mountedIn: HTMLElement | undefined = $state();

  // A store for each bound preference, reading the latest value. The input's
  // changes are written back into `preferences` instead.
  const controlled = new Map<PreferenceName, PreferenceStore<unknown>>();
  function storeFor(name: PreferenceName): PreferenceStore<unknown> {
    let store = controlled.get(name);
    if (!store) {
      store = {
        get: () => untrack(() => preferences?.[name]),
        // A change from outside the input, such as its help screen, is
        // written back too.
        set: (value) => preferenceChanged(name, value as never),
        subscribe: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      };
      controlled.set(name, store);
    }
    return store;
  }
  // The input watches the preference for its editing mode. It reads the others
  // at every key press.
  const listeners = new Set<() => void>();
  $effect(() => {
    void preferences;
    untrack(() => {
      for (const listener of [...listeners]) listener();
    });
  });
  const listed = $derived(
    Object.keys(preferences ?? {})
      .sort()
      .join(","),
  );
  const options = $derived.by(() => {
    const merged: Record<string, object> = { ...preferenceOptions };
    for (const name of listed.split(",").filter(Boolean)) {
      const key = name as PreferenceName;
      merged[key] = { ...preferenceOptions?.[key], store: storeFor(key) };
    }
    return merged as PreferenceOptions;
  });

  function preferenceChanged<K extends PreferenceName>(
    name: K,
    value: Preferences[K],
  ): void {
    if (preferences && Object.hasOwn(preferences, name)) {
      preferences = { ...preferences, [name]: value };
    }
    onpreferencechange?.(name, value);
  }
  let core: Input | undefined = $state.raw();

  // The root strand the input last reported, and what `value` read as just
  // after. Svelte may hand it back wrapped in a `$state` proxy (a prop that
  // isn't bound, or bound to deep state), which is never the root strand
  // itself. Either one coming back as `value` is the same value. The core's
  // own rule can't stand in for this: unwrapping a proxy copies the strand,
  // and an input mounted again in a new element hasn't reported anything.
  let reported: Strand | undefined;
  let reportedAs: Strand | undefined;

  // Whether there's a live region is decided when the input is mounted, so
  // it's mounted again when `announce` comes or goes.
  const announcing = $derived(announce !== undefined);

  // Mounts the input, and mounts it again with the same state if the element
  // is replaced or `announce` comes or goes.
  $effect(() => {
    if (!mountedIn) return;
    const target = mountedIn;
    const withAnnounce = announcing;
    const mounted = untrack(() => {
      if (!core) reported = reportedAs = value;
      return createInput(target, {
        plugins,
        ...(overrides && { overrides }),
        grammar,
        ...(clipboard && { clipboard }),
        ...(ownModes && { modes: ownModes }),
        ...(core ? { state: core.state } : { value: unwrap(value) }),
        label: label ?? undefined,
        readOnly: readonly,
        disabled,
        ...(platform && { platform }),
        preferenceOptions: options,
        // A bound preference's store writes the change back itself.
        onPreferenceChange: (name, value) => {
          if (preferences && Object.hasOwn(preferences, name)) return;
          preferenceChanged(name, value);
        },
        ...(showHelp && { showHelp }),
        ...(helpHint && { helpHint }),
        ...(font !== undefined && { font }),
        // The latest function given is called.
        ...(withAnnounce && {
          announce: (message: string) => announce?.(message),
        }),
      });
    });
    // The latest functions given are called.
    mounted.on("input", (state, info) => {
      reported = state.root;
      value = state.root;
      reportedAs = untrack(() => value);
      onchange?.(state, info);
    });
    mounted.on("selectionchange", (state, info) =>
      onselectionchange?.(state, info),
    );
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
    if (!core) return;
    if (core.plugins !== plugins || core.overrides !== overrides) {
      core.setPlugins(plugins, overrides);
    }
  });

  $effect(() => {
    if (core && core.grammar !== grammar) core.grammar = grammar;
  });

  $effect(() => {
    if (core && core.clipboard !== clipboard) core.clipboard = clipboard;
  });

  $effect(() => {
    if (core && core.modes !== modes) core.modes = modes;
  });

  $effect(() => {
    if (core) core.label = label ?? undefined;
  });

  $effect(() => {
    if (core) core.readOnly = readonly;
  });

  $effect(() => {
    if (core) core.disabled = disabled;
  });

  $effect(() => {
    if (core && core.preferenceOptions !== options) {
      core.preferenceOptions = options;
    }
  });

  // The help screen of an input given none, made once.
  const defaultHelpScreen = helpScreen();
  $effect(() => {
    if (core) core.showHelp = showHelp ?? defaultHelpScreen;
  });

  $effect(() => {
    if (core && helpHint && core.helpHint !== helpHint) {
      core.helpHint = helpHint;
    }
  });

  $effect(() => {
    if (core && core.font !== font) core.font = font;
  });

  $effect(() => {
    if (core && platform && core.platform !== platform) {
      core.platform = platform;
    }
  });
</script>

<!--
@component
A math input as a Svelte component.

Use `bind:value` to keep a variable in step with the contents, and give the
input an accessible name with `aria-label`, as with any form control. To call
the input's methods, use `bind:input`.

```svelte
<script lang="ts">
  import { MathInput } from "@bamboo-math/input-svelte";
  import type { Strand } from "@bamboo-math/strands";

  let value: Strand = $state([]);
</script>

<MathInput aria-label="Answer" bind:value />
```
-->

<svelte:element this={element} bind:this={mountedIn} {...attributes} />
