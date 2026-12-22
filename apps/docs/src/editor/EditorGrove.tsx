"use client";

// The grove the editor sits in: bamboo in the bottom corners of the screen,
// in the room beside the editor's column (groveStand, in
// ../components/bamboo-stands.ts), fading out as it rises and as it nears
// the editor. It's the corner stand's bamboo, so it sways in the same breeze
// and leans from the pointer the same way, and it's decoration in the same
// way: behind the editor, never in the way of a click, and hidden in print
// (editor.css).

import { type CSSProperties, useEffect, useMemo, useState } from "react";

import { Bamboo } from "../components/Bamboo.tsx";
import { GROVE_REACH, groveStand } from "../components/bamboo-stands.ts";

// The grove is laid out again as the screen changes size, but only once it
// has changed by this much, in CSS pixels, so a resize doesn't restart its
// swaying at every step.
const STEP = 40;
// The most room its tallest stalks grow into.
const TALLEST = 800;

const snap = (n: number) => Math.max(STEP, Math.round(n / STEP) * STEP);

export function EditorGrove() {
  // The screen's width and height, and the room beside the editor's column
  // on each side: none until measured.
  const [size, setSize] = useState<{
    width: number;
    height: number;
    margin: number;
  } | null>(null);

  useEffect(() => {
    const measure = () => {
      const width = document.documentElement.clientWidth;
      const column = document.querySelector(".ml-editor");
      const margin = column
        ? Math.max(0, (width - column.getBoundingClientRect().width) / 2)
        : 0;
      const next = {
        width: snap(width),
        height: snap(Math.min(window.innerHeight, TALLEST)),
        margin: Math.max(0, Math.round(margin / STEP) * STEP),
      };
      setSize((last) =>
        last &&
        last.width === next.width &&
        last.height === next.height &&
        last.margin === next.margin
          ? last
          : next,
      );
    };
    measure();
    const resizes = new ResizeObserver(measure);
    resizes.observe(document.documentElement);
    window.addEventListener("resize", measure);
    return () => {
      resizes.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const stand = useMemo(
    () => size && groveStand(size.width, size.height, size.margin),
    [size],
  );
  if (!stand) return null;
  return (
    <Bamboo
      stand={stand}
      className="ml-editor-grove"
      style={
        {
          "--ml-editor-grove-reach": `${GROVE_REACH * 100}%`,
          aspectRatio: `${stand.width} / ${stand.height}`,
        } as CSSProperties
      }
    />
  );
}
