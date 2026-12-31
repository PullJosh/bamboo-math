// The image shown when a link to a page other than the home page is shared:
// where the page is in the docs, its title, and its description, or if it has
// none, the start of its text, beside the docs' bamboo. It takes the place of
// Vocs's own, at the same URL (`ogImageUrl` in vocs.config.ts).

import type { Config } from "vocs/config";

import { Handler } from "vocs/server";

// The logo and the bamboo, made by scripts/social-image.ts. Inlined, so the
// image is drawn without fetching anything.
import background from "../../../social/background.png?inline";
import { type Block, openingOf, type Run } from "../../../social/opening.ts";

export default async function handler(request: Request) {
  const params = new URL(request.url).searchParams;
  const path = params.get("path") ?? "/";
  const opening = params.get("description") ? [] : await openingOf(path);
  // Long text starts near the top and fades out at the bottom edge. With less
  // than that, the title and text are at the bottom, across from the logo.
  const long = heightOf(opening) > 300;
  return Handler.og(({ config, description, title }) => {
    const section = sectionOf(path, title, config);
    return (
      <div
        style={{
          display: "flex",
          position: "relative",
          width: "100%",
          height: "100%",
          overflow: "hidden",
        }}
      >
        <img
          alt=""
          src={background}
          style={{ position: "absolute", inset: 0, width: 1200, height: 630 }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            position: "absolute",
            ...(long ? { top: 142 } : { bottom: 64 }),
            left: 72,
            width: 850,
          }}
        >
          {section && (
            <div style={{ fontSize: 32, fontWeight: 500, color: "#4f844b" }}>
              {section}
            </div>
          )}
          <div
            style={{
              marginTop: long ? 4 : 12,
              fontSize: Math.min(
                titleSize(title),
                opening.length > 0 ? 80 : 128,
              ),
              fontWeight: 600,
              lineHeight: 1.05,
              letterSpacing: "-0.035em",
              overflowWrap: "anywhere",
              color: "#000",
            }}
          >
            {title}
          </div>
          {description && (
            <div
              style={{
                marginTop: 24,
                fontSize: 34,
                lineHeight: 1.4,
                lineClamp: 4,
                textOverflow: "ellipsis",
                color: "#666",
              }}
            >
              {description}
            </div>
          )}
          {opening.length > 0 && (
            <div
              style={{ display: "flex", flexDirection: "column", marginTop: 8 }}
            >
              {opening.map(renderBlock)}
            </div>
          )}
        </div>
        {long && (
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              width: 940,
              height: 170,
              backgroundImage:
                "linear-gradient(to bottom, rgba(250, 250, 250, 0), rgba(250, 250, 250, 0.75) 55%, rgb(250, 250, 250) 92%)",
            }}
          />
        )}
      </div>
    );
  }).fetch(request);
}

const textStyle = { fontSize: 30, lineHeight: 1.45, color: "#555" } as const;

const wordsStyle = { display: "flex", flexWrap: "wrap" } as const;

function renderBlock({ kind, marker, runs }: Block, i: number) {
  // Each word is a box of its own, as the renderer can't change weight partway
  // through a line.
  const line = wordsOf(runs).map((word, w) => (
    <div key={w} style={{ display: "flex", marginRight: "0.26em" }}>
      {word.map((part, p) => (
        <div
          key={p}
          style={part.bold ? { fontWeight: 600, color: "#222" } : undefined}
        >
          {part.text}
        </div>
      ))}
    </div>
  ));
  if (kind === "item") {
    return (
      <div key={i} style={{ ...textStyle, display: "flex", marginTop: 8 }}>
        <div style={{ width: 40, flexShrink: 0, color: "#4f844b" }}>
          {marker}
        </div>
        <div style={{ ...wordsStyle, flex: 1 }}>{line}</div>
      </div>
    );
  }
  return (
    <div
      key={i}
      style={{
        ...textStyle,
        ...wordsStyle,
        marginTop: 16,
        ...(kind === "heading" && {
          marginTop: 28,
          fontSize: 38,
          fontWeight: 600,
          color: "#000",
        }),
        ...(kind === "code" && {
          padding: "14px 24px",
          border: "1px solid #e4e4e4",
          borderRadius: 14,
          backgroundColor: "#fff",
          color: "#222",
        }),
      }}
    >
      {line}
    </div>
  );
}

/** Runs split at their spaces. A word that's partly bold has several parts. */
function wordsOf(runs: Run[]): Run[][] {
  const split: Run[][] = [[]];
  for (const { bold, text } of runs) {
    text.split(" ").forEach((part, i) => {
      if (i > 0) split.push([]);
      if (part) split.at(-1)!.push({ bold, text: part });
    });
  }
  return split.filter((word) => word.length > 0);
}

/** About how tall blocks are, in pixels, at some 58 letters to a line. */
function heightOf(blocks: Block[]) {
  return blocks.reduce((height, { runs }) => {
    const letters = runs.reduce((sum, run) => sum + run.text.length, 0);
    return height + Math.ceil(letters / 58) * 44 + 14;
  }, 0);
}

/**
 * What a page is part of, shown over its title: for an export in the
 * reference, where it's imported from, and for an overview page, its group in
 * the sidebar, if it has one.
 */
function sectionOf(path: string, title: string, { sidebar }: Config) {
  const [top, ...rest] = path.split("/").filter(Boolean);
  if (top === "reference" && rest.length > 0) {
    // A package's own page has its name for a title.
    if (title.startsWith("@")) return "API reference";
    if (rest[1] === "examples") return `@bamboo-math/${rest[0]} examples`;
    return `@bamboo-math/${rest.slice(0, -1).join("/")}`;
  }
  const groups = sidebar && "/" in sidebar ? sidebar["/"] : [];
  const group = ("items" in groups! ? groups.items : groups)!.find(
    ({ items }) => items?.some(({ link }) => link === path),
  );
  // A group's own page has its name for a title.
  return group?.text && group.text !== title ? group.text : undefined;
}

/** Larger for a short title, which has the image nearly to itself. */
function titleSize(title: string) {
  if (title.length <= 11) return 128;
  if (title.length <= 16) return 96;
  if (title.length <= 22) return 72;
  return 60;
}
