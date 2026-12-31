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
     * The math in the input. Use `bind:value` to keep a variable in step with
     * what the user types, or pass a value once to set the starting contents.
     *
     * The math is a strand: an array of the characters and structures, such as
     * fractions, that were typed. An empty array is an empty input. To start
     * with some math, build a strand with `chars("2x+1")` from
     * `@bamboo-math/strands`, or from LaTeX with
     * `latex().read("\\frac{1}{2}").result` from `@bamboo-math/latex`.
     *
     * Setting it to the strand the input last reported, as `bind:value` does,
     * keeps the user's selection and undo history. Setting any other strand
     * replaces the contents, puts the caret at the end and clears the undo
     * history.
     */
    value?: Strand;
    // ADR 0037: named as Svelte names a text field's attribute.
    /**
     * Whether to keep the user from changing the math, as with a read-only
     * `<textarea>`. They can still focus the input, move through it and copy
     * from it. Your code can still change it, by setting `value` or with
     * `input.act(…)`. Defaults to `false`.
     *
     * To style read-only inputs, select on the `data-readonly` attribute. For
     * math that nobody needs to focus or move through, use `MathStatic`
     * instead.
     */
    readonly?: boolean;
    // ADR 0038.
    /**
     * Whether to turn the input off, as with a disabled `<textarea>`. The user
     * can't focus it, reach it with Tab, or change anything in it. Your code
     * can still change it, by setting `value` or with `input.act(…)`. Defaults
     * to `false`.
     *
     * The default stylesheet dims a disabled input. To style it yourself,
     * select on the `data-disabled` attribute.
     */
    disabled?: boolean;
    // ADR 0029: the list is the whole list of plugins.
    /**
     * The features the input has, such as typing fractions, undo and Greek
     * letters. Each one is a plugin. Defaults to `[defaults()]`, which has all
     * the usual ones, so you only need this to add, remove or configure a
     * feature.
     *
     * The list replaces the default one, so to add a plugin, include the
     * defaults too: `[defaults(), myPlugin()]`. To leave one out, use an option
     * of `defaults`, such as `[defaults({ greek: false })]`.
     *
     * Create the list once, in the component's script, and not inline in the
     * markup. A new list makes the input set itself up again.
     */
    plugins?: Plugins;
    /**
     * Changes how certain kinds of math are drawn or read aloud, without
     * writing a plugin. For example, you could have screen readers say "ratio"
     * for a fraction.
     *
     * The keys are the names of bead types, which are the kinds of items math
     * is made of, such as `fraction`. Create the object once, as for `plugins`.
     */
    overrides?: NoInfer<Overrides<Plugins>>;
    // ADR 0031: the grammar is separate from the plugins.
    /**
     * The rules for turning what the user types into its mathematical meaning,
     * which you can read from `input.parsed`. Defaults to `[defaultGrammar()]`,
     * which understands all of the built-in notation, so you only need this to
     * change the rules or add notation of your own. With `null`, the math isn't
     * given a meaning at all.
     *
     * To say what particular names mean, such as that `f` is a function, use
     * `structsContext` instead. Create the list once, as for `plugins`.
     */
    grammar?: readonly GrammarPiece[] | null;
    /**
     * What the names in the math stand for. For example, `f(x)` normally means
     * `f` times `x`. To make it mean calling a function `f`, pass
     * `{ functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }] }`,
     * with `defaultFunctions` from `@bamboo-math/structs`.
     *
     * Without this, only well-known functions such as `sin` are functions. You
     * can change it at any time, such as for the next question, and the user
     * keeps their place and undo history. Create the object once, as for
     * `plugins`. It has no effect when `grammar` is `null`.
     */
    structsContext?: Input["structsContext"];
    /**
     * The text formats that math is copied and pasted as, for moving it to and
     * from other apps. Defaults to plain text and LaTeX. The keys are MIME
     * types, such as `"text/plain"`, and the values are formats, such as
     * `latex()`.
     *
     * Math copied from one Bamboo input pastes into another exactly as it was,
     * whatever formats you choose. Create the object once, as for `plugins`.
     */
    clipboard?: ClipboardFormats;
    // ADR 0043: editing modes share the contents.
    /**
     * The ways the user can choose to edit the math. By default they can edit
     * it as drawn math, plain text, LaTeX, or Nemeth or UEB braille, and switch
     * with Alt+Shift+F (Option+Shift+F on a Mac). To offer only the drawn math,
     * give `[richMode("math")]`.
     *
     * Make each mode with `richMode`, for drawn math, or `textMode`, for a text
     * format. The default list is `defaultModes`. To switch modes from your own
     * code, use the `editingMode` preference in `preferences`. Create the list
     * once, as for `plugins`.
     */
    modes?: readonly EditingMode[];
    /**
     * Called after every edit that changes the math, whether the user made it
     * or your code did with `input.act(…)`. It isn't called when setting
     * `value` replaces the contents.
     *
     * The math is in `state.root`, as a strand that you can save or turn into
     * LaTeX. The rest of `state` is the selection and the undo history.
     * `info.held` is `true` while an edit is still in progress, such as during
     * a drag, so code that saves the math can wait until it's `false`.
     */
    onchange?: (state: InputState, info: EditInfo) => void;
    /**
     * Called when the caret moves or what's selected changes, whether or not
     * the math changes too. When both change at once, `onchange` is called
     * first. It isn't called when a new `value` replaces the contents. Most
     * apps don't need this. The new selection is in `state.selection`.
     */
    onselectionchange?: (state: InputState, info: EditInfo) => void;
    // ADR 0018 covers preferences and their stores.
    /**
     * User preferences that you want to control yourself, such as
     * `{ verbosity: "brief" }` for how much screen readers say. Usually given
     * with `bind:preferences`. Without this, the input looks after them: the
     * user changes them on its help screen, and they're remembered in the
     * browser's `localStorage`, for every input on your site.
     *
     * The input uses the values you give here. When the user changes one, the
     * input sets this prop to a new object with the change. Any preference you
     * don't list still works the usual way.
     */
    preferences?: Partial<Preferences>;
    /**
     * Called with a preference's name and new value when the user changes it
     * with a keyboard shortcut, or your code changes it with `input.act(…)`.
     *
     * For the preferences you list in `preferences`, it's also called when the
     * user changes one on the help screen. For the others, a change on the help
     * screen only goes to the preference's store, which you can choose and
     * watch with `preferenceOptions`.
     */
    onpreferencechange?: <K extends PreferenceName>(
      name: K,
      value: Preferences[K],
    ) => void;
    /**
     * Sets up the user preferences: the value each one starts at, the values
     * the user can choose from, and where their choice is remembered. For
     * example, `{ verbosity: { start: "brief" } }` starts everyone with shorter
     * screen reader announcements, and lets them change it.
     *
     * For a preference that's also in `preferences`, the place to remember it
     * (its `store`) is ignored, since you're keeping the value yourself.
     */
    preferenceOptions?: PreferenceOptions;
    /**
     * The operating system to follow for keyboard shortcuts, such as Command+Z
     * on a Mac and Ctrl+Z elsewhere. It's detected from the browser, so you
     * only need this to try out how the input behaves on another system.
     */
    platform?: Platform;
    // ADR 0021 covers announcements.
    /**
     * Speaks the input's screen reader announcements in your own way. You only
     * need this if your app already has a live region (an element whose changes
     * screen readers read out) that all announcements should go through.
     * Without it, the input makes its own.
     *
     * It's called with the text to speak. When several announcements come in
     * quick succession, you only get the last. Adding or removing this prop
     * creates the input again, keeping its contents, selection and undo
     * history.
     */
    announce?: (message: string) => void;
    // ADR 0022 covers the help screen.
    /**
     * Opens the help screen, which lists the keyboard shortcuts and the user's
     * preferences. The input calls this when the user presses the help key,
     * Alt+Shift+H (Option+Shift+H on a Mac), or when your code calls
     * `input.act((tx) => tx.showHelp())`.
     *
     * Defaults to `helpScreen()` from `@bamboo-math/input/dom`, a dialog. Pass
     * `helpScreen(options)` to change its wording or sections, or a function of
     * your own to show something else.
     */
    showHelp?: (input: Input) => void;
    /**
     * Writes the hint that tells screen reader users how to open help. By
     * default they hear "Option Shift H for math commands" on a Mac. Use this
     * to translate or reword it.
     *
     * It's given the keys as they're spoken, such as "Option Shift H". Return
     * `undefined` for no hint.
     */
    helpHint?: (keys: string) => string | undefined;
    // ADR 0033 covers math fonts.
    /**
     * The math font to draw the input in, such as `"stix-two"`. Import the
     * font's stylesheet too, such as `@bamboo-math/input/fonts/stix-two.css`.
     * Without this, the input uses its built-in look.
     */
    font?: string;
    /**
     * Gives you the {@link Input} object behind the component, with
     * `bind:input`. Use it to do things that props can't, such as
     * `input.focus()`, inserting math from a button with `input.act(…)`, or
     * finding out what the math means with `input.parsed`.
     *
     * Read it, but don't set it. Changing `element`, or adding or removing
     * `announce`, creates a new one.
     */
    input?: Input;
    /**
     * The HTML element to put the input in. Defaults to `"span"`, which can sit
     * in a line of text. Changing it creates the input again, keeping its
     * contents, selection and undo history.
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
    structsContext,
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
        ...(structsContext && { structsContext }),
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
    // This is the value it has now. What was reported is gone, so setting that
    // again brings it back.
    reported = reportedAs = value;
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
    if (core) core.structsContext = structsContext;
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
A text field for typing math, as a Svelte component. Typing `/` makes a
fraction, `^` makes an exponent, and so on.

Import `@bamboo-math/input/dom/defaults.css` once in your app, or the math won't
be laid out properly. Give each input an accessible name with `aria-label`, as
with any form control.

Use `bind:value` to keep a variable in step with what's typed. The value isn't a
string. It's a strand: an array of what was typed, in order, where an item can be
a character or a structure such as a fraction. It's plain data, so you can save
it as JSON. To get something else from it:

- **LaTeX:** call `latex().write(value).result`, as in the first example below.
  Other formats, such as `plainText()`, work the same way.
- **What the math means**, to check an answer or calculate with it: read
  `input.parsed.result`, as in the second example. It's a struct, an object that
  describes the math, such as "1 plus 2". Packages such as
  `@bamboo-math/compute` work with structs.

To show math that can't be edited, use `MathStatic`.

This example shows the LaTeX for what's typed:

```svelte
<script lang="ts">
  import { MathInput } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/dom/defaults.css";
  import { latex } from "@bamboo-math/latex";
  import type { Strand } from "@bamboo-math/strands";

  const format = latex();
  let value: Strand = $state([]);
</script>

<MathInput aria-label="Answer" bind:value />
<p>LaTeX: {format.write(value).result}</p>
```

This one calculates what's typed. `bind:input` gives it the object behind the
component:

```svelte
<script lang="ts">
  import { evaluateFloat } from "@bamboo-math/compute";
  import type { Input } from "@bamboo-math/input/dom";
  import { MathInput } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/dom/defaults.css";

  let input: Input | undefined = $state.raw();
  let answer: number | undefined = $state();

  function calculate() {
    // There's no struct while the math is empty or unfinished, as in "1+".
    const struct = input?.parsed?.result;
    answer = struct && evaluateFloat(struct);
  }
</script>

<MathInput aria-label="Calculation" bind:input onchange={calculate} />
<p>= {answer}</p>
```
-->

<svelte:element this={element} bind:this={mountedIn} {...attributes} />
