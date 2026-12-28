"use client";

// One example on an Examples page: its title, its math (the input and what
// the code gave), its note, then its code and the JSON it returned behind two
// toggles, and a link that opens its code in the editor. The reference
// generator (scripts/reference/examples.ts) writes these. The note and the
// two panels arrive as children, Markdown that Vocs has already rendered,
// each in a `div` named by `data-example-part`. The editor's previews
// (src/editor) are drawn with the same parts.

import { type ReactNode, useState } from "react";

import type { Display, Figure } from "./example-display.ts";

import { MathView } from "./MathView.tsx";

export function Example(props: ExampleProps) {
  const {
    call,
    children,
    editor,
    figure,
    id,
    jsonOpen,
    panels,
    title,
    unwritten,
  } = props;
  const [open, setOpen] = useState<Record<Panel, boolean>>({
    code: false,
    json: jsonOpen ?? false,
  });
  const toggle = (panel: Panel) =>
    setOpen((current) => ({ ...current, [panel]: !current[panel] }));

  return (
    <section
      className="ml-example"
      data-open-code={open.code || undefined}
      data-open-json={open.json || undefined}
    >
      <h2 className="ml-example-title" id={id}>
        <a href={`#${id}`}>{title}</a>
      </h2>
      <FigureView figure={figure} />
      <UnwrittenNote kinds={unwritten} />
      {children}
      {call || panels.length > 0 || editor ? (
        <div className="ml-example-bar">
          {call ? (
            <code className="ml-example-call" title={call}>
              {call}
            </code>
          ) : (
            <span />
          )}
          <div className="ml-example-toggles">
            {panels.map((panel) => (
              <button
                aria-controls={`${id}-${panel}`}
                aria-expanded={open[panel]}
                className="ml-example-toggle"
                key={panel}
                onClick={() => toggle(panel)}
                type="button"
              >
                <Chevron />
                {panel === "code" ? "Code" : "JSON"}
              </button>
            ))}
            {editor ? (
              <a className="ml-example-toggle" href={editor}>
                <EditIcon />
                Open in editor
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

type Panel = "code" | "json";

export interface ExampleProps {
  /** The code's last expression, where it's short enough to show whole. */
  call?: string;
  children?: ReactNode;
  /** The editor's address, opened on this example's code. */
  editor?: string;
  figure: Figure;
  id: string;
  /** Opens the JSON at first, for a value too big for the figure. */
  jsonOpen?: boolean;
  panels: Panel[];
  title: string;
  unwritten?: string[];
}

/** Says which kinds a figure shows as `toDebugString` text, if any. */
export function UnwrittenNote({ kinds }: { kinds: string[] | undefined }) {
  if (!kinds || kinds.length === 0) return null;
  return (
    <p className="ml-example-unwritten">
      Shown as <code>toDebugString</code> text: strands can't write{" "}
      {kinds.map((kind, i) => (
        <span key={kind}>
          {i > 0 ? (i === kinds.length - 1 ? " or " : ", ") : ""}
          <code>{kind}</code>
        </span>
      ))}{" "}
      as math yet.
    </p>
  );
}

/** The top of a card: its math, and what its code gave. */
export function FigureView({ figure }: { figure: Figure }) {
  const { input, math, result } = figure;
  if (!math && !input && !result) return null;
  const flowing = (d: Display | undefined) =>
    d === undefined || inline.has(d.kind);
  return (
    <div className="ml-example-figure">
      {math ? (
        <div className="ml-example-math">
          {math.map((written, i) =>
            "strand" in written ? (
              <div className="ml-example-display" key={i}>
                <MathView strand={written.strand} />
              </div>
            ) : (
              <div dangerouslySetInnerHTML={{ __html: written.html }} key={i} />
            ),
          )}
        </div>
      ) : null}
      {input && result && flowing(input) && flowing(result) ? (
        <div className="ml-example-flow">
          <DisplayView display={input} />
          <span aria-label="gives" className="ml-example-arrow">
            ⟶
          </span>
          <DisplayView display={result} />
        </div>
      ) : (
        <>
          {input ? (
            <div className="ml-example-flow">
              <DisplayView display={input} />
            </div>
          ) : null}
          {result ? (
            <div
              className="ml-example-flow"
              data-block={!flowing(result) || undefined}
            >
              {input || math ? (
                <span aria-label="gives" className="ml-example-arrow">
                  {flowing(result) ? "⟶" : "↓"}
                </span>
              ) : null}
              <DisplayView display={result} />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Kinds that sit in a line, between an input and an arrow. */
const inline = new Set<Display["kind"]>([
  "math",
  "text",
  "value",
  "list",
  "same",
]);

function DisplayView({ display }: { display: Display }): ReactNode {
  switch (display.kind) {
    case "math":
      return <MathView strand={display.strand} />;
    case "text":
      return (
        <code
          className="ml-example-text"
          title={
            display.unwritten.length > 0
              ? `toDebugString's text: strands can't write ${display.unwritten.join(", ")} as math yet`
              : "toDebugString's text: strands can't write this tree as math"
          }
        >
          {display.text}
        </code>
      );
    case "value":
      return (
        <code
          className="ml-example-value"
          // A short value, such as -Infinity, never breaks across lines.
          data-short={display.text.length <= 24 ? "" : undefined}
        >
          {display.text}
        </code>
      );
    case "list":
      return (
        <span className="ml-example-list">
          {display.items.map((item, i) => (
            <span key={i}>
              {i > 0 ? <span className="ml-example-comma">,</span> : null}
              <DisplayView display={item} />
            </span>
          ))}
        </span>
      );
    case "record":
      return (
        <dl className="ml-example-record">
          {display.fields.map(({ name, value }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                <DisplayView display={value} />
              </dd>
            </div>
          ))}
        </dl>
      );
    case "table":
      return (
        <div className="ml-example-table">
          <table>
            {display.columns.length > 0 ? (
              <thead>
                <tr>
                  {display.columns.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody>
              {display.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>
                      <DisplayView display={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "image":
      return (
        <figure className="ml-example-image">
          <img
            alt={display.alt}
            height={display.height}
            src={`data:image/svg+xml,${encodeURIComponent(display.svg)}`}
            width={display.width}
          />
          {/* Screen readers have read it as the image's own already. */}
          <figcaption aria-hidden="true">
            <span>Alt text</span> {display.alt}
          </figcaption>
        </figure>
      );
    case "json":
      return (
        <span className="ml-example-muted">
          A larger value: see its JSON below.
        </span>
      );
    case "same":
      return <span className="ml-example-same">No changes</span>;
    case "error":
      return (
        <div className="ml-example-error" role="note">
          <div className="ml-example-error-head">
            <ErrorIcon />
            <span className="ml-example-error-label">
              {display.label ?? "Throws"}
            </span>
            {display.name ? <code>{display.name}</code> : null}
          </div>
          {display.message ? (
            <p className="ml-example-error-message">{display.message}</p>
          ) : null}
        </div>
      );
  }
}

function Chevron() {
  return (
    <svg
      aria-hidden="true"
      className="ml-example-chevron"
      fill="none"
      height="12"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="12"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg
      aria-hidden="true"
      className="ml-example-error-icon"
      fill="none"
      height="14"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="14"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="12"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="12"
    >
      <path d="m16 18 6-6-6-6" />
      <path d="m8 6-6 6 6 6" />
    </svg>
  );
}
