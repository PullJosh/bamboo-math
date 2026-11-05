// A math input, mounted with `createInput` from `@math-libraries/input/dom`.
// This only connects props, the ref and attributes to the core input; the
// core does all the editing.
import {
  defaults,
  type BeadReaders,
  type InputConfig,
  type MathPlugin,
  type Overrides,
  type UntypedOverrides,
  type InputState,
  type Platform,
  type PreferenceName,
  type PreferenceOptions,
  type Preferences,
  type PreferenceStore,
  type RunReader,
  type Strand,
} from "@math-libraries/input";
import {
  createInput,
  defaultShowHelp,
  type BeadRenderers,
  type Input,
} from "@math-libraries/input/dom";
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

/** The plugins of an input given none: `[defaults()]`. */
type DefaultPlugins = readonly [ReturnType<typeof defaults>];

/** Made once, so an input given no plugins keeps the same list. */
const defaultPlugins: DefaultPlugins = [defaults()];

/**
 * The `MathInput` component's props. `Plugins` is the plugin list's type,
 * from which the keys of `overrides` are inferred.
 */
export interface MathInputProps<
  Plugins extends readonly MathPlugin[] = readonly MathPlugin[],
> extends Omit<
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
  /**
   * Called with the new state after every edit the user makes to the
   * contents, as React's own inputs call `onChange`.
   */
  onChange?: (state: InputState) => void;
  /**
   * Called with the new state after every edit the user makes that moves
   * the selection, whether or not it changes the contents too.
   */
  onSelectionChange?: (state: InputState) => void;
  /**
   * The plugins the input is made of, the whole list (ADR 0029). Compared
   * by identity, so make the list once, outside the component: a new list
   * resolves the plugins again. By default, `[defaults()]`. Give this or
   * `config`, not both.
   */
  plugins?: Plugins;
  /**
   * Overrides of how the plugins' bead types are drawn or read aloud, keyed
   * by bead type name, as `createInput` takes them. Compared by identity.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /** The input's config, in place of `plugins`. To be removed. */
  config?: InputConfig;
  /** The bead renderers, keyed by bead type name. To be removed. */
  renderers?: BeadRenderers;
  /** The bead readers, keyed by bead type name. To be removed. */
  readers?: BeadReaders;
  /** Run readers, in priority order. To be removed. */
  runReaders?: readonly RunReader[];
  /**
   * User preferences to control, like `value`: the input uses the value
   * given for each one listed, and a change the user makes goes only to
   * `onPreferenceChange`. Preferences left out use their preference store
   * (ADR 0018).
   */
  preferences?: Partial<Preferences>;
  /**
   * Called for each user preference the user changes in the input, whether
   * or not it's controlled.
   */
  onPreferenceChange?: <K extends PreferenceName>(
    name: K,
    value: Preferences[K],
  ) => void;
  /**
   * Each user preference's starting value, allowed values and preference
   * store. A controlled preference's store is ignored.
   */
  preferenceOptions?: PreferenceOptions;
  /**
   * The platform key presses come from, which decides what `Mod` means. By
   * default, detected.
   */
  platform?: Platform;
  /**
   * Takes the text of each announcement in place of the input's own live
   * region, which then isn't created (ADR 0021). Only the latest message of
   * a burst reaches it.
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
  /** Gives the core input. */
  ref?: Ref<Input | null>;
  /** The element the input is mounted in. */
  element?: "span" | "div";
}

export function MathInput<
  const Plugins extends readonly MathPlugin[] = DefaultPlugins,
>({
  value,
  defaultValue,
  onChange,
  onSelectionChange,
  plugins: ownPlugins,
  overrides: ownOverrides,
  config,
  renderers,
  readers,
  runReaders,
  preferences,
  onPreferenceChange,
  preferenceOptions,
  platform,
  announce,
  showHelp,
  helpHint,
  ref,
  element: Element = "span",
  "aria-label": label,
  ...attributes
}: MathInputProps<Plugins>) {
  // With neither plugins nor a config, the input is made of the defaults.
  const plugins: readonly MathPlugin[] | undefined =
    ownPlugins ?? (config ? undefined : defaultPlugins);
  const overrides = ownOverrides as UntypedOverrides | undefined;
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
      ...(plugins && { plugins }),
      ...(overrides && { overrides }),
      ...(config && { config }),
      ...(renderers && { renderers }),
      ...(readers && { readers }),
      ...(runReaders && { runReaders }),
      ...(kept.current
        ? { state: kept.current }
        : { value: value ?? defaultValue }),
      label,
      ...(platform && { platform }),
      preferenceOptions: options,
      // A controlled preference's store reports the change itself.
      onPreferenceChange: (name, chosen) => {
        if (Object.hasOwn(latestPreferences.current ?? {}, name)) return;
        latestOnPreferenceChange.current?.(name, chosen);
      },
      ...(showHelp && { showHelp }),
      ...(helpHint && { helpHint }),
      ...(announcing && {
        announce: (message: string) => latestAnnounce.current?.(message),
      }),
    });
    mounted.on("input", (state) => {
      latestOnChange.current?.(state);
      setEdits((count) => count + 1);
    });
    mounted.on("selectionchange", (state) =>
      latestOnSelectionChange.current?.(state),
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
    if (!plugins) return;
    const newPlugins = input.plugins !== plugins;
    const newOverrides = input.overrides !== overrides;
    if (newPlugins) {
      // The old overrides may name a bead type the new plugins don't have.
      if (newOverrides && input.plugins) input.overrides = undefined;
      input.plugins = plugins;
    }
    if (newOverrides) input.overrides = overrides;
  }, [plugins, overrides]);

  useLayoutEffect(() => {
    if (config && core.current!.config !== config) {
      core.current!.config = config;
    }
  }, [config]);

  useLayoutEffect(() => {
    if (renderers && core.current!.renderers !== renderers) {
      core.current!.renderers = renderers;
    }
  }, [renderers]);

  useLayoutEffect(() => {
    if (readers && core.current!.readers !== readers) {
      core.current!.readers = readers;
    }
  }, [readers]);

  useLayoutEffect(() => {
    if (runReaders && core.current!.runReaders !== runReaders) {
      core.current!.runReaders = runReaders;
    }
  }, [runReaders]);

  useLayoutEffect(() => {
    core.current!.label = label;
  }, [label]);

  useLayoutEffect(() => {
    if (core.current!.preferenceOptions !== options) {
      core.current!.preferenceOptions = options;
    }
  }, [options]);

  useLayoutEffect(() => {
    core.current!.showHelp = showHelp ?? defaultShowHelp;
  }, [showHelp]);

  useLayoutEffect(() => {
    if (helpHint && core.current!.helpHint !== helpHint) {
      core.current!.helpHint = helpHint;
    }
  }, [helpHint]);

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
function useRebuiltListWarning(plugins: readonly MathPlugin[] | undefined) {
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
const namesOf = (plugins: readonly MathPlugin[]) =>
  plugins.map((plugin) => plugin.name).join(", ");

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
