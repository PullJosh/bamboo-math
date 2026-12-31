// How an overview page starts, for the image shown when a link to it is
// shared (src/pages/_api/api/og.tsx). It's read from the page's Markdown, so
// the image always says what the page does.

/** Some of a line's text, in bold or not. */
export interface Run {
  bold: boolean;
  text: string;
}

export interface Block {
  kind: "code" | "heading" | "item" | "paragraph";
  /** What a list item has before it: a bullet or its number. */
  marker?: string;
  runs: Run[];
}

const pages = import.meta.glob<string>(
  ["../pages/**/*.{md,mdx}", "!../pages/reference/**"],
  { import: "default", query: "?raw" },
);

/** The start of the page at a path: more than fits in the image, if it's long. */
export async function openingOf(path: string): Promise<Block[]> {
  const file = `../pages${path.replace(/\/$/, "")}`;
  const load = [".md", ".mdx", "/index.md", "/index.mdx"]
    .map((end) => pages[file + end])
    .find(Boolean);
  return load ? parseOpening(await load()) : [];
}

/**
 * Reads paragraphs, headings and lists, and one-line code blocks. It stops at
 * what the image can't show, such as longer code, a table or math, as what
 * comes after may be about it.
 */
export function parseOpening(markdown: string): Block[] {
  const blocks: Block[] = [];
  const chunks = markdown
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/^# .*$/m, "")
    // A callout's text is shown as any other, without its box.
    .replace(/^:::.*$/gm, "")
    .split(/\n\s*\n/)
    .map((chunk) => chunk.replace(/^\n+|\s+$/g, ""))
    .filter(Boolean);
  for (const chunk of chunks) {
    // Live examples, and what they import.
    if (/^(import\s|<)/.test(chunk)) {
      dropIntroduction(blocks);
      continue;
    }
    if (chunk.startsWith("```")) {
      const lines = chunk.split("\n").slice(1, -1);
      // Of the tabs in a code group, only the first is shown.
      if (blocks.at(-1)?.kind === "code") continue;
      if (lines.length !== 1) break;
      blocks.push({ kind: "code", runs: [{ bold: false, text: lines[0]! }] });
      continue;
    }
    if (chunk.startsWith("|")) break;
    if (/^\s*([-*]|\d+\.)\s/.test(chunk)) {
      for (const item of chunk.split(/\n(?=\s*(?:[-*]|\d+\.)\s)/)) {
        const [, marker, text] = /^\s*([-*]|\d+\.)\s+([\s\S]*)$/.exec(item)!;
        blocks.push({
          kind: "item",
          marker: /\d/.test(marker!) ? marker! : "•",
          runs: runsOf(text!),
        });
      }
      continue;
    }
    const heading = /^#+\s+(.*)$/.exec(chunk);
    if (heading) {
      blocks.push({ kind: "heading", runs: runsOf(heading[1]!) });
      continue;
    }
    const math = chunk.indexOf("$");
    if (math === -1) {
      blocks.push({ kind: "paragraph", runs: runsOf(chunk) });
      continue;
    }
    // Up to the sentence with the math in it.
    const before = /^[\s\S]*[.!?](?=\s)/.exec(chunk.slice(0, math));
    if (before) blocks.push({ kind: "paragraph", runs: runsOf(before[0]) });
    break;
  }
  dropIntroduction(blocks);
  return blocks;
}

/** Drops headings and lines ending in ":", when what they introduce isn't shown. */
function dropIntroduction(blocks: Block[]) {
  for (let last = blocks.at(-1); last; last = blocks.at(-1)) {
    const introduces =
      last.kind === "heading" ||
      (last.kind === "paragraph" && last.runs.at(-1)?.text.endsWith(":"));
    if (!introduces) return;
    blocks.pop();
  }
}

/** A line's text without its Markdown, in runs of bold and not. */
function runsOf(markdown: string): Run[] {
  return (
    markdown
      .replace(/\s+/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]*)`/g, "$1")
      // Italics: a single mark on each side, as `**` is bold.
      .replace(/(?<![\w*])([_*])(?![_*])([^_*]+)\1(?![\w*])/g, "$2")
      // The image's font has no emoji.
      .replace(/\s*\p{Extended_Pictographic}\uFE0F?/gu, "")
      .trim()
      .split("**")
      .map((text, i) => ({ bold: i % 2 === 1, text }))
      .filter(({ text }) => text)
  );
}
