// A math input, mounted with `createInput` from `@bamboo-math/input/dom`.
// This only connects props, the ref and attributes to the core input; the
// core does all the editing.
import {
  defaults,
  defaultModes,
  type ClipboardFormats,
  type EditingMode,
  type MathPlugin,
  type PluginList,
  type Overrides,
  type InputState,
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
import {
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type Ref,
} from "react";
import { inProduction } from "./environment.js";

/**
 * The plugin list an input has when it's given none,
 * `[defaults()]`.
 */
type DefaultPlugins = readonly [ReturnType<typeof defaults>];

/**
 * Overrides for any bead type, as the core input
 * holds them.
 */
type UntypedOverrides = NonNullable<Input["overrides"]>;

/** Made once, so an input given no plugins keeps the same list. */
const defaultPlugins: DefaultPlugins = [defaults()];

/**
 * Made once, the help screen of an input given none.
 */
const defaultHelpScreen = helpScreen();

/** Made once, so an input given no grammar keeps the same pieces. */
const defaultGrammarPieces: readonly GrammarPiece[] = [defaultGrammar()];

/**
 * The props of the React {@link MathInput}
 * component.
 *
 * Any other HTML attribute, such as `className`, `id` or `aria-label`, goes
 * on the element the input is mounted in, except `onChange`, `defaultValue`
 * and `children`. `Plugins` is the type of the `plugins` list, which decides
 * the keys `overrides` accepts.
 */
export interface MathInputProps<
  Plugins extends PluginList = readonly MathPlugin[],
> extends Omit<
  HTMLAttributes<HTMLElement>,
  "onChange" | "defaultValue" | "children"
> {
  /**
   * The contents, as a root strand, for a
   * controlled input. Pair it with `onChange`.
   *
   * Passing back the strand the input last reported keeps the selection and
   * the undo history. Passing any other strand replaces the contents, puts
   * the caret at the end and clears the undo history. An edit the parent
   * doesn't pass back is undone on the next render, as with React's own
   * controlled inputs.
   */
  value?: Strand;
  /**
   * The starting contents, as a root strand, for
   * an uncontrolled input. Read only when the input is first mounted.
   */
  defaultValue?: Strand;
  /**
   * Called with the new state after every edit
   * that changes the contents, whether from a key press or from
   * `input.act(…)`. Not called when the `value` prop replaces the contents.
   */
  onChange?: (state: InputState, info: EditInfo) => void;
  /**
   * Called with the new state after every edit
   * that moves the selection, whether or not it changes the contents too.
   * When one edit does both, `onChange` is called first.
   */
  onSelectionChange?: (state: InputState, info: EditInfo) => void;
  // ADR 0037.
  /**
   * Whether the user is kept from changing the
   * contents, as a read-only `<textarea>` is. They can still focus it, move
   * the selection and copy, and `value` and `ref.act(…)` still change it.
   * The element is marked with `data-readonly`, for styling. Defaults to
   * `false`.
   */
  readOnly?: boolean;
  // ADR 0038.
  /**
   * Whether the input is disabled, as a disabled
   * `<textarea>` is. It can't be focused and leaves the tab order, and
   * nothing the user does changes it or its selection, but `value` and
   * `ref.act(…)` still change it. The element is marked with
   * `data-disabled`, and the default stylesheet dims it. Defaults to
   * `false`.
   */
  disabled?: boolean;
  // ADR 0029: the list is the whole list of plugins.
  /**
   * Every plugin the input is made of. Defaults to
   * `[defaults()]`.
   *
   * The list is compared by identity, and a new list makes the input set up
   * its plugins again, so create it once outside the component or with
   * `useMemo`. In development, the component warns when it's given a new
   * list with the same plugins several renders in a row.
   */
  plugins?: Plugins;
  /**
   * Changes to how the plugins' bead types are
   * drawn or read aloud, keyed by bead type name. Compared by identity, like
   * `plugins`.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  // ADR 0031: the grammar is separate from the plugins.
  /**
   * The grammar pieces the contents are parsed
   * with. Defaults to `[defaultGrammar()]`, and `null` turns parsing off.
   * Compared by identity, so create the list once outside the component.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * The formats copied and pasted, keyed by the MIME type each is on the
   * clipboard as. Defaults to plain text and LaTeX. Beads are always copied
   * too. Compared by identity, so create the object once outside the
   * component.
   */
  clipboard?: ClipboardFormats;
  // ADR 0043: editing modes share the contents.
  /**
   * The ways the user can edit the input, such as drawn math and LaTeX, made
   * with `richMode` and `textMode`. The user switches with Alt+Shift+F, and
   * the parent can with the `editingMode` preference. Defaults to
   * `defaultModes`: drawn math, plain text, LaTeX, Nemeth and UEB. Give
   * `[richMode("math")]` for only drawn math. Compared by identity,
   * so create the list once outside the component.
   */
  modes?: readonly EditingMode[];
  // ADR 0018 covers preferences and their stores.
  /**
   * User preferences to control from the parent,
   * the way `value` controls the contents.
   *
   * For each preference listed, the input uses the value given, and a change
   * the user makes is only reported to `onPreferenceChange`. Preferences not
   * listed are kept in their preference store.
   */
  preferences?: Partial<Preferences>;
  /**
   * Called when the user changes a preference in
   * the input, such as from its help screen, whether or not the preference
   * is controlled.
   */
  onPreferenceChange?: <K extends PreferenceName>(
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
   * announcement, so the app can speak it through its own live region. When
   * set, the input doesn't create a live region of its own. Of several
   * announcements in quick succession, only the last is passed on.
   *
   * Adding or removing this prop mounts the input again, keeping its state.
   */
  announce?: (message: string) => void;
  // ADR 0022 covers the help screen.
  /**
   * Opens the help screen, when the user presses
   * the help key or code calls `input.act((tx) => tx.showHelp())`. Defaults
   * to `helpScreen()` from `@bamboo-math/input/dom`, and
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
   * `@bamboo-math/input/fonts/stix-two.css`. Without a font, the input uses
   * its built-in drawing.
   */
  font?: string;
  /**
   * Receives the {@link Input} the component
   * mounts, for calling its methods directly, such as `focus()` or `act(…)`.
   * Changing `element` or adding or removing `announce` gives a new one.
   */
  ref?: Ref<Input | null>;
  /**
   * Which element the input is mounted in.
   * Defaults to `"span"`, which can sit inside a line of text. Changing it
   * mounts the input again, keeping its state.
   */
  element?: "span" | "div";
}

/**
 * A math input as a React component.
 *
 * Use it controlled, with `value` and `onChange`, or uncontrolled, with
 * `defaultValue`. Give it an accessible name with `aria-label`, as with any
 * form control. To call the input's methods, pass a `ref`.
 *
 * @example
 * ```tsx
 * import { MathInput } from "@bamboo-math/input-react";
 * import type { Strand } from "@bamboo-math/strands";
 * import { useState } from "react";
 *
 * function Answer() {
 *   const [value, setValue] = useState<Strand>([]);
 *   return (
 *     <MathInput
 *       aria-label="Answer"
 *       value={value}
 *       onChange={(state) => setValue(state.root)}
 *     />
 *   );
 * }
 * ```
 */
export function MathInput<const Plugins extends PluginList = DefaultPlugins>({
  value,
  defaultValue,
  onChange,
  onSelectionChange,
  readOnly = false,
  disabled = false,
  plugins: ownPlugins,
  overrides: ownOverrides,
  grammar: ownGrammar,
  clipboard,
  modes,
  preferences,
  onPreferenceChange,
  preferenceOptions,
  platform,
  announce,
  showHelp,
  helpHint,
  font,
  ref,
  element: Element = "span",
  "aria-label": label,
  ...attributes
}: MathInputProps<Plugins>) {
  // With no plugins, the input is made of the defaults.
  const plugins: PluginList = ownPlugins ?? defaultPlugins;
  const overrides = ownOverrides as UntypedOverrides | undefined;
  const grammar = ownGrammar === undefined ? defaultGrammarPieces : ownGrammar;
  useRebuiltListWarning(ownPlugins);
  // A span or a div; typed as both so it fits either tag.
  const mountedIn = useRef<HTMLSpanElement & HTMLDivElement>(null);
  const core = useRef<Input | null>(null);
  // The state of an input that was destroyed to mount it again, such as in
  // another element.
  const kept = useRef<InputState | null>(null);
  const latestOnChange = useRef(onChange);
  const latestOnSelectionChange = useRef(onSelectionChange);
  const latestPreferences = useRef(preferences);
  const latestOnPreferenceChange = useRef(onPreferenceChange);
  const latestAnnounce = useRef(announce);
  // Whether there's a live region is decided when the input is mounted, so
  // it's mounted again when `announce` comes or goes.
  const announcing = announce !== undefined;
  // One store for each controlled preference, reading the latest prop. The
  // input's changes only go to `onPreferenceChange`.
  const controlled = useRef(new Map<PreferenceName, ControlledStore>());
  const storeFor = (name: PreferenceName) => {
    let store = controlled.current.get(name);
    if (!store) {
      store = controlledStore(
        () => latestPreferences.current?.[name],
        // A change from outside the input, such as its help screen, goes to
        // the parent too.
        (chosen) => latestOnPreferenceChange.current?.(name, chosen as never),
      );
      controlled.current.set(name, store);
    }
    return store;
  };
  const listed = Object.keys(preferences ?? {})
    .sort()
    .join(",");
  const options = useMemo(() => {
    const merged: Record<string, object> = { ...preferenceOptions };
    for (const name of listed.split(",").filter(Boolean)) {
      const key = name as PreferenceName;
      merged[key] = { ...preferenceOptions?.[key], store: storeFor(key) };
    }
    return merged as PreferenceOptions;
  }, [preferenceOptions, listed]);
  // Counts the edits the user makes, so that each one renders again.
  const [edits, setEdits] = useState(0);

  useLayoutEffect(() => {
    latestOnChange.current = onChange;
    latestOnSelectionChange.current = onSelectionChange;
    latestOnPreferenceChange.current = onPreferenceChange;
    latestAnnounce.current = announce;
    latestPreferences.current = preferences;
    for (const [name, store] of controlled.current) {
      store.changed(preferences?.[name]);
    }
  });

  // Mounts the input, and mounts it again with the same state if the element
  // is replaced. The other props are read when it's mounted and kept up to
  // date by the effects below.
  useLayoutEffect(() => {
    const mounted = createInput(mountedIn.current!, {
      plugins,
      ...(overrides && { overrides }),
      grammar,
      ...(clipboard && { clipboard }),
      ...(modes && { modes }),
      ...(kept.current
        ? { state: kept.current }
        : { value: value ?? defaultValue }),
      label,
      readOnly,
      disabled,
      ...(platform && { platform }),
      preferenceOptions: options,
      // A controlled preference's store reports the change itself.
      onPreferenceChange: (name, chosen) => {
        if (Object.hasOwn(latestPreferences.current ?? {}, name)) return;
        latestOnPreferenceChange.current?.(name, chosen);
      },
      ...(showHelp && { showHelp }),
      ...(helpHint && { helpHint }),
      ...(font !== undefined && { font }),
      ...(announcing && {
        announce: (message: string) => latestAnnounce.current?.(message),
      }),
    });
    mounted.on("input", (state, info) => {
      latestOnChange.current?.(state, info);
      setEdits((count) => count + 1);
    });
    mounted.on("selectionchange", (state, info) =>
      latestOnSelectionChange.current?.(state, info),
    );
    core.current = mounted;
    return () => {
      kept.current = mounted.state;
      core.current = null;
      mounted.destroy();
    };
  }, [Element, announcing]);

  useImperativeHandle(ref, () => core.current!, [Element, announcing]);

  // After every edit, and whenever `value` changes, the input shows `value`, as
  // React's own controlled inputs do. The core ignores the root strand it last
  // reported, so a value fed back from `onChange` keeps the selection and undo
  // history, while an edit the parent didn't accept is reverted.
  useLayoutEffect(() => {
    if (value !== undefined) core.current!.value = value;
  }, [value, edits]);

  useLayoutEffect(() => {
    const input = core.current!;
    if (input.plugins !== plugins || input.overrides !== overrides) {
      input.setPlugins(plugins, overrides);
    }
  }, [plugins, overrides]);

  useLayoutEffect(() => {
    const input = core.current!;
    if (input.grammar !== grammar) input.grammar = grammar;
  }, [grammar]);

  useLayoutEffect(() => {
    if (core.current!.clipboard !== clipboard) {
      core.current!.clipboard = clipboard;
    }
  }, [clipboard]);

  useLayoutEffect(() => {
    const input = core.current!;
    const next = modes ?? defaultModes;
    if (input.modes !== next) input.modes = next;
  }, [modes]);

  useLayoutEffect(() => {
    core.current!.label = label;
  }, [label]);

  useLayoutEffect(() => {
    core.current!.readOnly = readOnly;
  }, [readOnly]);

  useLayoutEffect(() => {
    core.current!.disabled = disabled;
  }, [disabled]);

  useLayoutEffect(() => {
    if (core.current!.preferenceOptions !== options) {
      core.current!.preferenceOptions = options;
    }
  }, [options]);

  useLayoutEffect(() => {
    core.current!.showHelp = showHelp ?? defaultHelpScreen;
  }, [showHelp]);

  useLayoutEffect(() => {
    if (helpHint && core.current!.helpHint !== helpHint) {
      core.current!.helpHint = helpHint;
    }
  }, [helpHint]);

  useLayoutEffect(() => {
    if (core.current!.font !== font) core.current!.font = font;
  }, [font]);

  useLayoutEffect(() => {
    if (platform && core.current!.platform !== platform) {
      core.current!.platform = platform;
    }
  }, [platform]);

  return <Element ref={mountedIn} {...attributes} />;
}

/**
 * How many renders in a row a new plugin list with the same names takes
 * before `MathInput` warns that the list is rebuilt on every render.
 */
const rebuildsBeforeWarning = 3;

/**
 * In development, warns once when `plugins` is a new list with the same
 * names several renders in a row: each new list resolves the plugins again,
 * so it should be made once, outside the component.
 */
function useRebuiltListWarning(plugins: PluginList | undefined) {
  const last = useRef(plugins);
  const rebuilds = useRef(0);
  const warned = useRef(false);
  useLayoutEffect(() => {
    if (warned.current || inProduction()) return;
    const previous = last.current;
    last.current = plugins;
    const rebuilt =
      plugins !== undefined &&
      previous !== undefined &&
      plugins !== previous &&
      namesOf(plugins) === namesOf(previous);
    rebuilds.current = rebuilt ? rebuilds.current + 1 : 0;
    if (rebuilds.current < rebuildsBeforeWarning) return;
    warned.current = true;
    console.warn(
      `MathInput was given a new plugin list with the same plugins ` +
        `(${namesOf(plugins!)}) ${rebuildsBeforeWarning} renders in a row, ` +
        `so it resolves them again on every render. Make the list once, ` +
        `outside the component, or with useMemo.`,
    );
  });
}

/** The names of a plugin list's plugins, as text. */
const namesOf = (plugins: PluginList) =>
  plugins.flatMap((plugin) => (plugin ? [plugin.name] : [])).join(", ");

/** A store for a controlled preference, told when the prop changes. */
interface ControlledStore extends PreferenceStore<unknown> {
  changed(value: unknown): void;
}

function controlledStore(
  read: () => unknown,
  report: (value: unknown) => void,
): ControlledStore {
  const listeners = new Set<() => void>();
  let last: unknown = read();
  return {
    get: read,
    // The parent decides: the change reaches it through onPreferenceChange.
    set: report,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changed(value) {
      if (value === last) return;
      last = value;
      for (const listener of [...listeners]) listener();
    },
  };
}
