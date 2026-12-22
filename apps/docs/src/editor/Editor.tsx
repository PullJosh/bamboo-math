"use client";

// The editor: a struct and code that computes with it, each written beside a
// preview of what it gives, drawn as the reference's examples draw it. Every
// export of structs is in scope in both parts, and compute's in the second,
// without imports. TypeScript checks the code as it's written.

import type { EditorView } from "@codemirror/view";

import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import type { Draft } from "../components/example-code.ts";
import type { Diagnostic } from "./language.worker.ts";
import type { Shown } from "./runner.worker.ts";

import { FigureView, UnwrittenNote } from "../components/Example.tsx";
import { type Display, unwrittenIn } from "../components/example-display.ts";
import { createCodeEditor, showDiagnostics } from "./code-editor.ts";
import {
  draftIn,
  editorHref,
  firstDraft,
  saveDraft,
  savedDraft,
} from "./draft.ts";
import { EditorGrove } from "./EditorGrove.tsx";
import { CheckIcon, JsonView } from "./JsonView.tsx";
import { computePresets, type PresetGroup, structPresets } from "./presets.ts";
import { type Previews, Session } from "./session.ts";

type Part = keyof Draft;

export function Editor() {
  const session = useRef<Session>(undefined);
  const views = useRef<Partial<Record<Part, EditorView>>>({});
  const hosts = {
    compute: useRef<HTMLDivElement>(null),
    struct: useRef<HTMLDivElement>(null),
  };
  /**
   * What Reset goes back to: the draft in the address the page opened with,
   * such as an example's or a shared link's, or else the first draft.
   */
  const origin = useRef<Draft>(firstDraft);
  const [previews, setPreviews] = useState<Previews>({
    problems: [],
    stale: "loading",
  });
  const [diagnostics, setDiagnostics] = useState<Record<Part, Diagnostic[]>>({
    compute: [],
    struct: [],
  });
  const [copied, setCopied] = useState(false);
  /** What's written, for the presets menus to show which one it is. */
  const [written, setWritten] = useState<Draft>();

  // Once, when the page opens: the editors and workers live as long as it.
  useEffect(() => {
    const linked = draftIn(location.search);
    if (linked) origin.current = linked;
    const draft = linked ?? savedDraft() ?? firstDraft;
    setWritten(draft);
    const current = new Session(draft, {
      diagnosed(checked, found) {
        for (const part of parts) {
          const view = views.current[part];
          if (view) showDiagnostics(view, checked[part], found[part]);
        }
        setDiagnostics(found);
      },
      previewed: setPreviews,
    });
    session.current = current;

    const changed = (part: Part, text: string) => {
      const next = { ...current.draft, [part]: text };
      current.write(next);
      setWritten(next);
      history.replaceState(null, "", editorHref(next));
      saveDraft(next);
      setCopied(false);
    };
    for (const part of parts) {
      views.current[part] = createCodeEditor(hosts[part].current!, {
        doc: draft[part],
        label: part === "struct" ? "Struct code" : "Compute code",
        onChange: (text) => changed(part, text),
        part,
        placeholder:
          part === "struct" ? `eq(power("x", 2), 4)` : 'solveSet(input, "x")',
        session: () => session.current,
      });
    }
    history.replaceState(null, "", editorHref(draft));
    return () => {
      current.dispose();
      for (const part of parts) views.current[part]?.destroy();
      views.current = {};
    };
  }, []);

  /** Replaces what's written in some parts. */
  const write = (draft: Partial<Draft>) => {
    for (const part of parts) {
      const view = views.current[part];
      const text = draft[part];
      if (!view || text === undefined) continue;
      view.dispatch({
        changes: { from: 0, insert: text, to: view.state.doc.length },
      });
    }
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
  };
  // "Link copied" says so for a moment, then the button is as it was.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const goTo = (part: Part, diagnostic: Diagnostic) => {
    const view = views.current[part];
    view?.dispatch({
      scrollIntoView: true,
      selection: { anchor: diagnostic.from, head: diagnostic.to },
    });
    view?.focus();
  };

  const problemFor = (part: Part) =>
    previews.problems.find((problem) => problem.part === part)?.message;

  return (
    <>
      <EditorGrove />
      <div className="ml-editor">
        <header className="ml-editor-header">
          <h1>Editor</h1>
          <div className="ml-editor-actions">
            <button
              className="ml-editor-button ml-editor-copy-link"
              data-copied={copied || undefined}
              onClick={() => void copyLink()}
              type="button"
            >
              {copied ? (
                <>
                  <CheckIcon />
                  Link copied
                </>
              ) : (
                "Copy link"
              )}
            </button>
            <button
              className="ml-editor-button"
              onClick={() => write(origin.current)}
              type="button"
            >
              Reset
            </button>
          </div>
        </header>

        <EditorPart
          actions={
            <Presets
              current={written?.struct}
              groups={structPresets}
              onChoose={(code) => write({ struct: code })}
            />
          }
          diagnostics={diagnostics.struct}
          empty="Write a struct to see it drawn here."
          goTo={(diagnostic) => goTo("struct", diagnostic)}
          host={hosts.struct}
          other="the compute code's"
          written={Boolean(written?.struct.trim())}
          problem={problemFor("struct")}
          shown={previews.struct}
          stale={previews.stale}
          title="Struct"
        />
        <EditorPart
          actions={
            <Presets
              current={written?.compute}
              groups={computePresets}
              onChoose={(code) => write({ compute: code })}
            />
          }
          diagnostics={diagnostics.compute}
          empty={
            <>
              Write code that computes with <code>input</code> to see what it
              gives.
            </>
          }
          goTo={(diagnostic) => goTo("compute", diagnostic)}
          host={hosts.compute}
          input={previews.struct?.display}
          other="the struct's"
          written={Boolean(written?.compute.trim())}
          problem={problemFor("compute")}
          shown={previews.compute}
          stale={previews.stale}
          title="Compute"
        />
      </div>
    </>
  );
}

const parts: Part[] = ["struct", "compute"];

/**
 * A menu of code for a part, which replaces what's written there. It shows
 * the preset that's written, until the code is changed.
 */
function Presets({
  current,
  groups,
  onChoose,
}: {
  current: string | undefined;
  groups: PresetGroup[];
  onChoose(code: string): void;
}) {
  // An empty part isn't shown as the preset that clears it.
  const chosen = current
    ? groups.flatMap((group, g) =>
        group.presets.flatMap((preset, i) =>
          preset.code === current ? [`${g}.${i}`] : [],
        ),
      )[0]
    : undefined;
  // Options are named by position, as a preset's code may be empty.
  const options = (group: PresetGroup, g: number) =>
    group.presets.map((preset, i) => (
      <option key={i} value={`${g}.${i}`}>
        {preset.label}
      </option>
    ));
  return (
    <select
      aria-label="Presets"
      className="ml-editor-presets"
      data-chosen={chosen === undefined ? undefined : ""}
      onChange={(event) => {
        const [g, i] = event.target.value.split(".").map(Number);
        const preset = groups[g!]?.presets[i!];
        if (preset) onChoose(preset.code);
      }}
      value={chosen ?? ""}
    >
      <option disabled value="">
        Presets
      </option>
      {groups.map((group, g) =>
        group.label ? (
          <optgroup key={g} label={group.label}>
            {options(group, g)}
          </optgroup>
        ) : (
          options(group, g)
        ),
      )}
    </select>
  );
}

function EditorPart(props: {
  actions?: ReactNode;
  diagnostics: Diagnostic[];
  empty: ReactNode;
  goTo(diagnostic: Diagnostic): void;
  host: RefObject<HTMLDivElement | null>;
  /** The struct's display, which a computation that changed nothing shows. */
  input?: Display;
  /** The other part, as "the struct's", for a syntax error there. */
  other: string;
  problem: string | undefined;
  shown: Shown | undefined;
  stale: Previews["stale"];
  title: string;
  written: boolean;
}) {
  const { diagnostics, goTo, host, problem, shown, stale, title } = props;
  const id = title.toLowerCase();
  const errors = diagnostics.filter((d) => d.severity === "error");
  return (
    <section aria-labelledby={`${id}-title`} className="ml-editor-part">
      <div className="ml-editor-code">
        <div className="ml-editor-code-head">
          <h2 id={`${id}-title`}>{title}</h2>
          {props.actions}
        </div>
        <div className="ml-editor-host" ref={host} />
        {errors.length > 0 ? (
          <ul aria-label="Problems" className="ml-editor-problems">
            {errors.map((diagnostic, i) => (
              <li key={i}>
                <button onClick={() => goTo(diagnostic)} type="button">
                  {diagnostic.message.split("\n")[0]}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Preview
        empty={props.empty}
        input={props.input}
        title={title}
        // What stops the code running, when it has a syntax error: in this
        // part, or in the other, if this one has code to run.
        notRun={
          errors.length > 0
            ? "Fix the syntax to run it."
            : props.written
              ? `Fix ${props.other} syntax to run it.`
              : undefined
        }
        problem={problem}
        shown={shown}
        stale={stale}
      />
    </section>
  );
}

const staleness: Record<NonNullable<Previews["stale"]>, string> = {
  checking: "Checking…",
  loading: "Loading TypeScript…",
  running: "Running…",
  syntax: "Fix the syntax to run it again",
};

type Tab = "math" | "json";

/** The view transition name of a card while it expands or collapses. */
const EXPANDING = "ml-editor-expanding";

/** What a part gave, as an example's card shows it. */
function Preview(props: {
  empty: ReactNode;
  input?: Display;
  notRun: string | undefined;
  problem: string | undefined;
  shown: Shown | undefined;
  stale: Previews["stale"];
  title: string;
}) {
  const { problem, shown, stale } = props;
  const id = useId();
  // A computation that changed nothing shows the struct again, as it is.
  const same = shown?.display.kind === "same" && props.input !== undefined;
  const display = same ? props.input : shown?.display;
  const json = shown?.json;
  // The card shows its math or its JSON, a tab for each. A value too big
  // for the figure opens on its JSON, as the examples' do, since the figure
  // only points to it.
  const [chosen, setChosen] = useState<Tab>();
  const tab: Tab =
    json === undefined
      ? "math"
      : (chosen ?? (display?.kind === "json" ? "json" : "math"));
  const tabs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const choose = (next: Tab) => {
    if (next === "json" && json === undefined) return;
    setChosen(next);
    tabs.current[next]?.focus();
  };
  const card = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  // Whether the card is expanded into a dialog that shows its math and its
  // JSON together, one above the other, to compare them.
  const [expanded, setExpanded] = useState(false);
  const expand = (open: boolean) => {
    const from = open ? card.current : dialog.current;
    const to = open ? dialog.current : card.current;
    if (!from || !to || !dialog.current) return;
    const update = () => {
      flushSync(() => setExpanded(open));
      if (open) dialog.current?.showModal();
      else dialog.current?.close();
    };
    if (!document.startViewTransition) return update();
    // The card grows into the dialog, and the dialog shrinks back into
    // the card: one name, on whichever of them is showing, so the browser
    // morphs the one into the other.
    from.style.viewTransitionName = EXPANDING;
    const transition = document.startViewTransition(() => {
      from.style.viewTransitionName = "";
      to.style.viewTransitionName = EXPANDING;
      update();
    });
    // Closing it while it's still opening skips the rest of the animation,
    // which rejects `ready`; the update itself has still happened.
    transition.ready.catch(() => {});
    void transition.finished.finally(() => {
      to.style.viewTransitionName = "";
    });
  };
  // With nothing to show yet, a syntax error is said in the middle, in
  // place of the prompt to write code, which there is.
  const unparsed = !display && stale === "syntax" && props.notRun !== undefined;
  const status =
    stale && !(stale === "syntax" && !display)
      ? staleness[stale]
      : display && problem
        ? problem
        : "";
  const figure = display ? (
    <>
      <FigureView figure={{ result: display }} />
      {same ? <p className="ml-editor-same">No changes</p> : null}
    </>
  ) : (
    <p className="ml-editor-empty">
      <span>
        {stale === "loading"
          ? ""
          : unparsed
            ? props.notRun
            : (problem ?? props.empty)}
      </span>
    </p>
  );
  const unwritten = (
    <UnwrittenNote kinds={[...new Set(unwrittenIn(display))]} />
  );
  const tabButton = (key: Tab, label: string) => (
    <button
      // There's no JSON panel until there's JSON.
      aria-controls={
        key === "json" && json === undefined ? undefined : `${id}-${key}`
      }
      aria-selected={tab === key}
      disabled={key === "json" && json === undefined}
      id={`${id}-${key}-tab`}
      onClick={() => choose(key)}
      ref={(el) => {
        tabs.current[key] = el;
      }}
      role="tab"
      tabIndex={tab === key ? 0 : -1}
      type="button"
    >
      {label}
    </button>
  );
  return (
    <>
      <section
        aria-busy={stale === "running" || stale === "checking" || undefined}
        aria-live="polite"
        className="ml-example ml-editor-preview"
        data-open-json={tab === "json" || undefined}
        data-stale={stale === "syntax" || stale === "loading" || undefined}
        ref={card}
      >
        {/* Its tabs, and beside them what's happening to the code, which
          says so here rather than below the figure so the figure doesn't
          move as it comes and goes, and the button that expands it. */}
        <div className="ml-editor-preview-head">
          <div
            aria-label={`${props.title} result`}
            className="ml-editor-tabs"
            // Arrow keys move between the tabs, as in any tab list.
            onKeyDown={(event) => {
              const keys: Record<string, Tab> = {
                ArrowLeft: tab === "math" ? "json" : "math",
                ArrowRight: tab === "math" ? "json" : "math",
                End: "json",
                Home: "math",
              };
              const next = keys[event.key];
              if (!next) return;
              event.preventDefault();
              choose(next);
            }}
            role="tablist"
          >
            {tabButton("math", "Math")}
            {tabButton("json", "JSON")}
          </div>
          <div className="ml-editor-preview-tools">
            {status ? <span className="ml-editor-status">{status}</span> : null}
            <button
              aria-label={`Expand the ${props.title.toLowerCase()} result`}
              className="ml-editor-icon-button"
              disabled={!display}
              onClick={() => expand(true)}
              title="Expand"
              type="button"
            >
              <ExpandIcon />
            </button>
          </div>
        </div>
        <div
          aria-labelledby={`${id}-math-tab`}
          className="ml-editor-figure"
          id={`${id}-math`}
          role="tabpanel"
        >
          {figure}
          {unwritten}
        </div>
        {json ? (
          <div
            aria-labelledby={`${id}-json-tab`}
            className="ml-editor-json"
            data-example-part="json"
            id={`${id}-json`}
            role="tabpanel"
          >
            <JsonView text={json} />
          </div>
        ) : null}
      </section>
      {/* The expanded card, beside it rather than in it, so its live region
          doesn't read the dialog out. Esc and a click outside close it as
          the button does, shrinking it back into the card rather than
          snapping shut. */}
      <dialog
        aria-labelledby={`${id}-expanded-title`}
        className="ml-editor-expanded"
        onCancel={(event) => {
          event.preventDefault();
          expand(false);
        }}
        onClose={() => setExpanded(false)}
        ref={dialog}
        {...({ closedby: "any" } as object)}
      >
        {expanded ? (
          <>
            <div className="ml-editor-expanded-head">
              <h2 id={`${id}-expanded-title`}>{props.title} result</h2>
              {status ? (
                <span className="ml-editor-status">{status}</span>
              ) : null}
              <button
                aria-label="Close"
                autoFocus
                className="ml-editor-icon-button"
                onClick={() => expand(false)}
                title="Close"
                type="button"
              >
                <CollapseIcon />
              </button>
            </div>
            <div className="ml-editor-expanded-figure">
              {figure}
              {unwritten}
            </div>
            {json ? (
              <div className="ml-editor-json ml-editor-expanded-json">
                <JsonView text={json} />
              </div>
            ) : null}
          </>
        ) : null}
      </dialog>
    </>
  );
}

/** A corner arrow at the top right and bottom left, pointing out. */
function ExpandIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="16"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="16"
    >
      <path d="M13 4h7v7M11 20H4v-7" />
    </svg>
  );
}

/** The same corners, pointing in. */
function CollapseIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="16"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="16"
    >
      <path d="M15 3v6h6M9 21v-6H3" />
    </svg>
  );
}
