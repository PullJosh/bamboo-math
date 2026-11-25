<script lang="ts" generics="const Plugins extends PluginList = DefaultPlugins">
  // A math input, mounted with `createInput` from `@math-libraries/input/dom`.
  // This only connects props, bindings and attributes to the core input; the
  // core does all the editing.
  import {
    defaultGrammar,
    defaults,
    type GrammarPiece,
    type DefaultPlugins,
    type InputState,
    type MathPlugin,
    type PluginList,
    type Overrides,
    type Platform,
    type PreferenceName,
    type PreferenceOptions,
    type Preferences,
    type PreferenceStore,
    type Strand,
    type UntypedOverrides,
  } from "@math-libraries/input";
  import {
    createInput,
    defaultShowHelp,
    type EditInfo,
    type Input,
  } from "@math-libraries/input/dom";
  import { untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  interface Props extends Omit<
    HTMLAttributes<HTMLElement>,
    "onchange" | "onselectionchange"
  > {
    /**
     * The root strand, for `bind:value`. Setting it to the root strand the
     * input last reported does nothing; setting another one replaces the
     * contents, putting the caret at the end and clearing the undo history.
     */
    value?: Strand;
    /**
     * The plugins the input is made of, the whole list (ADR 0029). Compared
     * by identity: a new list resolves the plugins again. By default,
     * `[defaults()]`.
     */
    plugins?: Plugins;
    /**
     * Overrides of how the plugins' bead types are drawn or read aloud,
     * keyed by bead type name, as `createInput` takes them. Compared by
     * identity.
     */
    overrides?: NoInfer<Overrides<Plugins>>;
    /**
     * The grammar pieces the contents are parsed with, apart from the
     * plugins (ADR 0031), as `createInput` takes them. Compared by identity.
     * By default, `[defaultGrammar()]`; `null` parses nothing.
     */
    grammar?: readonly GrammarPiece[] | null;
    /**
     * Called with the new state after every edit the user makes to the
     * contents.
     */
    onchange?: (state: InputState, info: EditInfo) => void;
    /**
     * Called with the new state after every edit the user makes that moves
     * the selection, whether or not it changes the contents too.
     */
    onselectionchange?: (state: InputState, info: EditInfo) => void;
    /**
     * User preferences to control, for `bind:preferences`: the input uses
     * the value given for each one listed, and writes the user's change back
     * into the object. Preferences left out use their preference store (ADR
     * 0018).
     */
    preferences?: Partial<Preferences>;
    /**
     * Called for each user preference the user changes in the input, whether
     * or not it's bound.
     */
    onpreferencechange?: <K extends PreferenceName>(
      name: K,
      value: Preferences[K],
    ) => void;
    /**
     * Each user preference's starting value, allowed values and preference
     * store. A bound preference's store is ignored.
     */
    preferenceOptions?: PreferenceOptions;
    /**
     * The platform key presses come from, which decides what `Mod` means. By
     * default, detected.
     */
    platform?: Platform;
    /**
     * Takes the text of each announcement in place of the input's own live
     * region, which then isn't created (ADR 0021). Only the latest message
     * of a burst reaches it.
     */
    announce?: (message: string) => void;
    /**
     * Opens the help screen, when the user presses a help key or code calls
     * `input.act((tx) => tx.showHelp())` (ADR 0022). By default,
     * `defaultShowHelp`; make another with `defineShowHelp`.
     */
    showHelp?: (input: Input) => void;
    /**
     * The wording of the hint naming the help key, given the key as spoken,
     * such as "Option Shift H". By default, "… for math commands".
     */
    helpHint?: (keys: string) => string | undefined;
    /**
     * The math font the input is drawn in, by name, such as `"stix-two"`
     * (ADR 0033). Import the font's stylesheet too, such as
     * `@math-libraries/input/fonts/stix-two.css`. By default, none.
     */
    font?: string;
    /** The core input, for `bind:input`. */
    input?: Input;
    /** The element the input is mounted in. */
    element?: "span" | "div";
  }

  let {
    value = $bindable(),
    plugins: ownPlugins,
    overrides: ownOverrides,
    grammar: ownGrammar,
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
  const overrides = $derived(ownOverrides as UntypedOverrides | undefined);
  // With no grammar, the default one, made once for the same reason.
  const defaultGrammarPieces: readonly GrammarPiece[] = [defaultGrammar()];
  const grammar = $derived(
    ownGrammar === undefined ? defaultGrammarPieces : ownGrammar,
  );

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
        // Nothing to tell: the input reads `get` at every key press.
        subscribe: () => () => {},
      };
      controlled.set(name, store);
    }
    return store;
  }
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
        ...(core ? { state: core.state } : { value: unwrap(value) }),
        label: label ?? undefined,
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
    if (core) core.label = label ?? undefined;
  });

  $effect(() => {
    if (core && core.preferenceOptions !== options) {
      core.preferenceOptions = options;
    }
  });

  $effect(() => {
    if (core) core.showHelp = showHelp ?? defaultShowHelp;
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

<svelte:element this={element} bind:this={mountedIn} {...attributes} />
