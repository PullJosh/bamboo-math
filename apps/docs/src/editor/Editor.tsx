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
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import type { Draft } from "../components/example-code.ts";
import type { Diagnostic } from "./language.worker.ts";
import type { Shown } from "./runner.worker.ts";

import { Chevron, FigureView, UnwrittenNote } from "../components/Example.tsx";
import { unwrittenIn } from "../components/example-display.ts";
import { createCodeEditor, showDiagnostics } from "./code-editor.ts";
import {
  draftIn,
  editorHref,
  firstDraft,
  saveDraft,
  savedDraft,
} from "./draft.ts";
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

  // Once, when the page opens: the editors and workers live as long as it.
  useEffect(() => {
    const linked = draftIn(location.search);
    if (linked) origin.current = linked;
    const draft = linked ?? savedDraft() ?? firstDraft;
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
    <div className="ml-editor">
      <header className="ml-editor-header">
        <h1>Editor</h1>
        <div className="ml-editor-actions">
          <button
            className="ml-editor-button"
            onClick={() => void copyLink()}
            type="button"
          >
            {copied ? "Link copied" : "Copy link"}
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
            groups={structPresets}
            onChoose={(code) => write({ struct: code })}
          />
        }
        diagnostics={diagnostics.struct}
        empty="Write a struct to see it drawn here."
        goTo={(diagnostic) => goTo("struct", diagnostic)}
        host={hosts.struct}
        problem={problemFor("struct")}
        shown={previews.struct}
        stale={previews.stale}
        title="Struct"
      />
      <EditorPart
        actions={
          <Presets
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
        problem={problemFor("compute")}
        shown={previews.compute}
        stale={previews.stale}
        title="Compute"
      />
    </div>
  );
}

const parts: Part[] = ["struct", "compute"];

/** A menu of code for a part, which replaces what's written there. */
function Presets({
  groups,
  onChoose,
}: {
  groups: PresetGroup[];
  onChoose(code: string): void;
}) {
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
      onChange={(event) => {
        const [g, i] = event.target.value.split(".").map(Number);
        const preset = groups[g!]?.presets[i!];
        if (preset) onChoose(preset.code);
        // A menu of actions, not a setting: it goes back to its label.
        event.target.value = "";
      }}
      value=""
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
  problem: string | undefined;
  shown: Shown | undefined;
  stale: Previews["stale"];
  title: string;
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

/** What a part gave, as an example's card shows it. */
function Preview(props: {
  empty: ReactNode;
  problem: string | undefined;
  shown: Shown | undefined;
  stale: Previews["stale"];
}) {
  const { problem, shown, stale } = props;
  const [jsonOpen, setJsonOpen] = useState(false);
  const display = shown?.display;
  const json = shown?.jsonHtml;
  const open = jsonOpen && json !== undefined;
  const figure = useRef<HTMLDivElement>(null);
  // The JSON opens below the math without squeezing it: the math keeps the
  // height it had when the JSON was closed.
  const [figureHeight, setFigureHeight] = useState<number>();
  useLayoutEffect(() => {
    if (!open) setFigureHeight(undefined);
  }, [open]);
  const toggle = () => {
    if (!jsonOpen) setFigureHeight(figure.current?.offsetHeight);
    setJsonOpen(!jsonOpen);
  };
  return (
    <section
      aria-busy={stale === "running" || stale === "checking" || undefined}
      aria-live="polite"
      className="ml-example ml-editor-preview"
      data-open-json={open || undefined}
      data-stale={stale === "syntax" || stale === "loading" || undefined}
    >
      <div
        className="ml-editor-figure"
        ref={figure}
        style={figureHeight ? { minHeight: figureHeight } : undefined}
      >
        {display ? (
          <FigureView figure={{ result: display }} />
        ) : (
          <p className="ml-editor-empty">
            <span>{stale === "loading" ? "" : (problem ?? props.empty)}</span>
          </p>
        )}
        <UnwrittenNote kinds={[...new Set(unwrittenIn(display))]} />
      </div>
      <div className="ml-example-bar">
        <span className="ml-example-call ml-editor-status">
          {stale ? staleness[stale] : display && problem ? problem : ""}
        </span>
        {json ? (
          <div className="ml-example-toggles">
            <button
              aria-expanded={jsonOpen}
              className="ml-example-toggle"
              onClick={toggle}
              type="button"
            >
              <Chevron />
              JSON
            </button>
          </div>
        ) : null}
      </div>
      {json ? (
        <div
          className="ml-editor-json"
          dangerouslySetInnerHTML={{ __html: json }}
          data-example-part="json"
        />
      ) : null}
    </section>
  );
}
