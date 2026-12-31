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
 * The props you can give the React {@link MathInput} component. They're all
 * optional.
 *
 * You can also give it the usual HTML attributes, such as `className` and `id`,
 * which go on the element around the input. `aria-label` names the input for
 * screen readers, which say "math input" after it, so "Answer" is heard as
 * "Answer, math input".
 *
 * @typeParam Plugins - The type of the `plugins` list. TypeScript works it out
 * from the list you pass, and uses it to check the names in `overrides`.
 */
export interface MathInputProps<
  Plugins extends PluginList = readonly MathPlugin[],
> extends Omit<
  HTMLAttributes<HTMLElement>,
  "onChange" | "defaultValue" | "children"
> {
  /**
   * The math in the input, for when you keep it in your own state. Pair it with
   * `onChange`, as you would for React's own `<input>`.
   *
   * The math is a strand: an array of the characters and structures, such as
   * fractions, that were typed. An empty array is an empty input. To start with
   * some math, build a strand with `chars("2x+1")` from `@bamboo-math/strands`,
   * or from LaTeX with `latex().read("\\frac{1}{2}").result` from
   * `@bamboo-math/latex`.
   *
   * When you pass back the strand that `onChange` gave you, the user's
   * selection and undo history are kept. Any other strand replaces the
   * contents, puts the caret at the end and clears the undo history, so don't
   * build a new strand on every render. If you don't pass an edit back, it's
   * undone on the next render, as with React's own controlled inputs.
   */
  value?: Strand;
  /**
   * The math the input starts with, for when you don't need to keep it in your
   * own state. Like `value`, it's a strand: an array of the characters and
   * structures that make up the math. It's only used when the input first
   * appears, so changing it later does nothing.
   */
  defaultValue?: Strand;
  /**
   * Called after every edit that changes the math, whether the user made it or
   * your code did with `ref.current.act(…)`. It isn't called when the `value`
   * prop replaces the contents.
   *
   * The math is in `state.root`, as a strand that you can pass back as `value`
   * or turn into LaTeX. The rest of `state` is the selection and the undo
   * history. `info.held` is `true` while an edit is still in progress, such as
   * during a drag, so code that saves the math can wait until it's `false`.
   */
  onChange?: (state: InputState, info: EditInfo) => void;
  /**
   * Called when the caret moves or what's selected changes, whether or not the
   * math changes too. When both change at once, `onChange` is called first. It
   * isn't called when a new `value` replaces the contents. Most apps don't need
   * this. The new selection is in `state.selection`.
   */
  onSelectionChange?: (state: InputState, info: EditInfo) => void;
  // ADR 0037.
  /**
   * Whether to keep the user from changing the math, as with a read-only
   * `<textarea>`. They can still focus the input, move through it and copy from
   * it. Your code can still change it, by setting `value` or with
   * `ref.current.act(…)`. Defaults to `false`.
   *
   * To style read-only inputs, select on the `data-readonly` attribute. For
   * math that nobody needs to focus or move through, use `MathStatic` instead.
   */
  readOnly?: boolean;
  // ADR 0038.
  /**
   * Whether to turn the input off, as with a disabled `<textarea>`. The user
   * can't focus it, reach it with Tab, or change anything in it. Your code can
   * still change it, by setting `value` or with `ref.current.act(…)`. Defaults
   * to `false`.
   *
   * The default stylesheet dims a disabled input. To style it yourself, select
   * on the `data-disabled` attribute.
   */
  disabled?: boolean;
  // ADR 0029: the list is the whole list of plugins.
  /**
   * The features the input has, such as typing fractions, undo and Greek
   * letters. Each one is a plugin. Defaults to `[defaults()]`, which has all
   * the usual ones, so you only need this to add, remove or configure a
   * feature.
   *
   * The list replaces the default one, so to add a plugin, include the defaults
   * too: `[defaults(), myPlugin()]`. To leave one out, use an option of
   * {@link defaults}, such as `[defaults({ greek: false })]`.
   *
   * Create the list once, outside the component or with `useMemo`. A new list
   * on every render makes the input set itself up again each time. In
   * development, the component logs a warning when that happens several renders
   * in a row.
   */
  plugins?: Plugins;
  /**
   * Changes how certain kinds of math are drawn or read aloud, without writing
   * a plugin. For example, you could have screen readers say "ratio" for a
   * fraction.
   *
   * The keys are the names of bead types, which are the kinds of items math is
   * made of, such as `fraction`. Create the object once, as for `plugins`.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  // ADR 0031: the grammar is separate from the plugins.
  /**
   * The rules for turning what the user types into its mathematical meaning,
   * which you can read from `ref.current.parsed`. Defaults to
   * `[defaultGrammar()]`, which understands all of the built-in notation, so
   * you only need this to change the rules or add notation of your own. With
   * `null`, the math isn't given a meaning at all.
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
   * Without this, only well-known functions such as `sin` are functions. You can
   * change it at any time, such as for the next question, and the user keeps
   * their place and undo history. Keep the object outside the component or in
   * `useMemo`, since a new one makes the input parse and draw the math again.
   * It has no effect when `grammar` is `null`.
   */
  structsContext?: Input["structsContext"];
  /**
   * The text formats that math is copied and pasted as, for moving it to and
   * from other apps. Defaults to plain text and LaTeX. The keys are MIME types,
   * such as `"text/plain"`, and the values are formats, such as `latex()`.
   *
   * Math copied from one Bamboo input pastes into another exactly as it was,
   * whatever formats you choose. Create the object once, as for `plugins`.
   */
  clipboard?: ClipboardFormats;
  // ADR 0043: editing modes share the contents.
  /**
   * The ways the user can choose to edit the math. By default they can edit it
   * as drawn math, plain text, LaTeX, or Nemeth or UEB braille, and switch with
   * Alt+Shift+F (Option+Shift+F on a Mac). To offer only the drawn math, give
   * `[richMode("math")]`.
   *
   * Make each mode with `richMode`, for drawn math, or `textMode`, for a text
   * format. The default list is `defaultModes`. To switch modes from your own
   * code, use the `editingMode` preference in `preferences`. Create the list
   * once, as for `plugins`.
   */
  modes?: readonly EditingMode[];
  // ADR 0018 covers preferences and their stores.
  /**
   * User preferences that you want to control yourself, such as
   * `{ verbosity: "brief" }` for how much screen readers say. Without this, the
   * input looks after them: the user changes them on its help screen, and
   * they're remembered in the browser's `localStorage`, for every input on your
   * site.
   *
   * The input uses the values you give here. When the user changes one, it's
   * only reported to `onPreferenceChange`, and nothing changes until you pass
   * the new value back. Any preference you don't list still works the usual
   * way.
   */
  preferences?: Partial<Preferences>;
  /**
   * Called with a preference's name and new value when the user changes it with
   * a keyboard shortcut, or your code changes it with `ref.current.act(…)`.
   *
   * For the preferences you list in `preferences`, it's also called when the
   * user changes one on the help screen. For the others, a change on the help
   * screen only goes to the preference's store, which you can choose and watch
   * with `preferenceOptions`.
   */
  onPreferenceChange?: <K extends PreferenceName>(
    name: K,
    value: Preferences[K],
  ) => void;
  /**
   * Sets up the user preferences: the value each one starts at, the values the
   * user can choose from, and where their choice is remembered. For example,
   * `{ verbosity: { start: "brief" } }` starts everyone with shorter screen
   * reader announcements, and lets them change it.
   *
   * For a preference that's also in `preferences`, the place to remember it
   * (its `store`) is ignored, since you're keeping the value yourself.
   */
  preferenceOptions?: PreferenceOptions;
  /**
   * The operating system to follow for keyboard shortcuts, such as Command+Z on
   * a Mac and Ctrl+Z elsewhere. It's detected from the browser, so you only
   * need this to try out how the input behaves on another system.
   */
  platform?: Platform;
  // ADR 0021 covers announcements.
  /**
   * Speaks the input's screen reader announcements in your own way. You only
   * need this if your app already has a live region (an element whose changes
   * screen readers read out) that all announcements should go through. Without
   * it, the input makes its own.
   *
   * It's called with the text to speak. When several announcements come in
   * quick succession, you only get the last. Adding or removing this prop
   * creates the input again, keeping its contents, selection and undo history.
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
   * Writes the hint that tells screen reader users how to open help. By default
   * they hear "Option Shift H for math commands" on a Mac. Use this to
   * translate or reword it.
   *
   * It's given the keys as they're spoken, such as "Option Shift H". Return
   * `undefined` for no hint.
   */
  helpHint?: (keys: string) => string | undefined;
  // ADR 0033 covers math fonts.
  /**
   * The math font to draw the input in, such as `"stix-two"`. Import the font's
   * stylesheet too, such as `@bamboo-math/input/fonts/stix-two.css`. Without
   * this, the input uses its built-in look.
   */
  font?: string;
  /**
   * Gives you the {@link Input} object behind the component. Use it to do
   * things that props can't, such as `ref.current.focus()`, inserting math from
   * a button with `ref.current.act(…)`, or finding out what the math means with
   * `ref.current.parsed`.
   *
   * Changing `element`, or adding or removing `announce`, creates a new one.
   */
  ref?: Ref<Input | null>;
  /**
   * The HTML element to put the input in. Defaults to `"span"`, which can sit
   * in a line of text. Changing it creates the input again, keeping its
   * contents, selection and undo history.
   */
  element?: "span" | "div";
}

/**
 * A text field for typing math, as a React component. Typing `/` makes a
 * fraction, `^` makes an exponent, and so on.
 *
 * Import `@bamboo-math/input/dom/defaults.css` once in your app, or the math
 * won't be laid out properly. Give each input an accessible name with
 * `aria-label`, as with any form control.
 *
 * To keep the math in your own state, use `value` and `onChange`, as with
 * React's own `<input>`. Otherwise, set the starting contents with
 * `defaultValue`, or leave both out for an empty input.
 *
 * The value isn't a string. It's a strand: an array of what was typed, in
 * order, where an item can be a character or a structure such as a fraction.
 * It's plain data, so you can save it as JSON. To get something else from it:
 *
 * - **LaTeX:** call `latex().write(value).result`, as in the first example
 *   below. Other formats, such as `plainText()`, work the same way.
 * - **What the math means**, to check an answer or calculate with it: read
 *   `ref.current.parsed.result`, as in the second example. It's a struct, an
 *   object that describes the math, such as "1 plus 2". Packages such as
 *   `@bamboo-math/compute` work with structs.
 *
 * To show math that can't be edited, use {@link MathStatic}.
 *
 * @param props - Everything is optional. See {@link MathInputProps} for what
 * each one does.
 *
 * @example Show the LaTeX for what's typed
 * ```tsx
 * import { MathInput } from "@bamboo-math/input-react";
 * import "@bamboo-math/input/dom/defaults.css";
 * import { latex } from "@bamboo-math/latex";
 * import type { Strand } from "@bamboo-math/strands";
 * import { useState } from "react";
 *
 * const format = latex();
 *
 * function Answer() {
 *   const [value, setValue] = useState<Strand>([]);
 *   return (
 *     <>
 *       <MathInput
 *         aria-label="Answer"
 *         value={value}
 *         onChange={(state) => setValue(state.root)}
 *       />
 *       <p>LaTeX: {format.write(value).result}</p>
 *     </>
 *   );
 * }
 * ```
 *
 * @example Calculate what's typed
 * ```tsx
 * import { evaluateFloat } from "@bamboo-math/compute";
 * import type { Input } from "@bamboo-math/input/dom";
 * import { MathInput } from "@bamboo-math/input-react";
 * import "@bamboo-math/input/dom/defaults.css";
 * import { useRef, useState } from "react";
 *
 * function Calculator() {
 *   const input = useRef<Input>(null);
 *   const [answer, setAnswer] = useState<number>();
 *   const calculate = () => {
 *     // There's no struct while the math is empty or unfinished, as in "1+".
 *     const struct = input.current?.parsed?.result;
 *     setAnswer(struct && evaluateFloat(struct));
 *   };
 *   return (
 *     <>
 *       <MathInput aria-label="Calculation" ref={input} onChange={calculate} />
 *       <p>= {answer}</p>
 *     </>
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
  structsContext,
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
      ...(structsContext && { structsContext }),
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
    core.current!.structsContext = structsContext;
  }, [structsContext]);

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
