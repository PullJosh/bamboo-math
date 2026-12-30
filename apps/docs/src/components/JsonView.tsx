"use client";

// A value's JSON in a preview, as a tree whose objects and arrays fold. It's
// laid out as the examples' JSON is (formatJson): a value that fits on its
// line is written on it, spaced out, and one that doesn't opens over the
// lines below, where it can fold. It's coloured as the site's JSON code
// blocks are, and a button copies it as formatJson writes it.

import { type ReactNode, useEffect, useState } from "react";

/** How wide a line may be before a value opens over the lines below. */
const width = 72;

type Json = boolean | Json[] | null | number | string | { [key: string]: Json };

export function JsonView({ text }: { text: string }) {
  const value = JSON.parse(text) as Json;
  return (
    <div className="ml-json">
      <CopyButton label="Copy JSON" text={text} />
      <div className="ml-json-scroll">
        <pre className="ml-json-tree">
          <Node depth={0} last value={value} />
        </pre>
      </div>
    </div>
  );
}

/** A value, and the key it's under, folding if it's too long for its line. */
function Node(props: {
  depth: number;
  last: boolean;
  name?: string;
  value: Json;
}) {
  const { depth, last, name, value } = props;
  const [folded, setFolded] = useState(false);
  const indent = "  ".repeat(depth);
  const key =
    name === undefined ? null : (
      <>
        <span className="ml-json-key">{JSON.stringify(name)}</span>
        <span className="ml-json-punctuation">: </span>
      </>
    );
  const comma = last ? null : <span className="ml-json-punctuation">,</span>;
  const inline = spaced(value);
  const prefix = indent.length + (name ? JSON.stringify(name).length + 2 : 0);
  if (
    value === null ||
    typeof value !== "object" ||
    prefix + inline.length <= width
  ) {
    return (
      <div className="ml-json-line">
        {indent}
        {key}
        <Inline value={value} />
        {comma}
      </div>
    );
  }
  const entries: [string | undefined, Json][] = Array.isArray(value)
    ? value.map((item) => [undefined, item])
    : Object.entries(value);
  const [open, close] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  const count = Array.isArray(value)
    ? `${entries.length} ${entries.length === 1 ? "item" : "items"}`
    : `${entries.length} ${entries.length === 1 ? "key" : "keys"}`;
  return (
    <div className="ml-json-node" data-folded={folded || undefined}>
      <div className="ml-json-line">
        {indent}
        {/* Drawn in the space before the line's key, taking none itself. */}
        <button
          aria-expanded={!folded}
          aria-label={folded ? "Unfold" : "Fold"}
          className="ml-json-fold"
          onClick={() => setFolded(!folded)}
          type="button"
        />
        {key}
        <span className="ml-json-punctuation">{open}</span>
        {folded ? (
          <>
            <button
              className="ml-json-folded"
              onClick={() => setFolded(false)}
              type="button"
            >
              {count}
            </button>
            <span className="ml-json-punctuation">{close}</span>
            {comma}
          </>
        ) : null}
      </div>
      {folded ? null : (
        <>
          {entries.map(([childName, item], i) => (
            <Node
              depth={depth + 1}
              key={i}
              last={i === entries.length - 1}
              name={childName}
              value={item}
            />
          ))}
          <div className="ml-json-line">
            {indent}
            <span className="ml-json-punctuation">{close}</span>
            {comma}
          </div>
        </>
      )}
    </div>
  );
}

/** A value on one line as Inline writes it, for its length. */
function spaced(value: Json): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  const parts = Array.isArray(value)
    ? value.map(spaced)
    : Object.entries(value).map(
        ([name, item]) => `${JSON.stringify(name)}: ${spaced(item)}`,
      );
  const [open, close] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  return `${open}${parts.join(", ")}${close}`;
}

/** A value on one line, coloured. */
function Inline({ value }: { value: Json }): ReactNode {
  if (value === null || typeof value === "boolean") {
    return <span className="ml-json-literal">{String(value)}</span>;
  }
  if (typeof value === "number") {
    return <span className="ml-json-literal">{JSON.stringify(value)}</span>;
  }
  if (typeof value === "string") {
    return <span className="ml-json-string">{JSON.stringify(value)}</span>;
  }
  const entries: [string | undefined, Json][] = Array.isArray(value)
    ? value.map((item) => [undefined, item])
    : Object.entries(value);
  const [open, close] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  return (
    <>
      <span className="ml-json-punctuation">{open}</span>
      {entries.map(([name, item], i) => (
        <span key={i}>
          {i > 0 ? <span className="ml-json-punctuation">, </span> : null}
          {name === undefined ? null : (
            <>
              <span className="ml-json-key">{JSON.stringify(name)}</span>
              <span className="ml-json-punctuation">: </span>
            </>
          )}
          <Inline value={item} />
        </span>
      ))}
      <span className="ml-json-punctuation">{close}</span>
    </>
  );
}

/** A button that copies some text, and says so for a moment once it has. */
export function CopyButton({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      aria-label={copied ? "Copied" : label}
      className="ml-copy-button"
      data-copied={copied || undefined}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => setCopied(true));
      }}
      title={copied ? "Copied" : label}
      type="button"
    >
      {copied ? <CheckIcon /> : <ClipboardIcon />}
    </button>
  );
}

function ClipboardIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="14"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="14"
    >
      <rect height="4" rx="1" width="8" x="8" y="2" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="14"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="14"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
