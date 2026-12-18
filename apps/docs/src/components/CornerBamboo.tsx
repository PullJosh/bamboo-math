"use client";

// The bamboo stand in the bottom-right corner of every page, fitted to the
// room beside the page's text: as the screen narrows it keeps its size and
// slides off the right edge, so it stays out of the text, and once too
// little of it would show, as the text nears the edge of the screen, it
// goes. It reads that room from the page's `article`, the element Vocs
// renders the text in, so it follows Vocs's layout as it changes (with or
// without its sidebar) without knowing its sizes.

import { useEffect, useState } from "react";

import { Bamboo } from "./Bamboo.tsx";
import { cornerStand } from "./bamboo-stands.ts";

// The stand's width on the page, in CSS pixels.
const WIDTH = 400;
// Its stalks and leaves fill about the right 62% of that.
const DRAWN = 0.62 * WIDTH;
// Room kept clear between the text and the nearest leaf.
const CLEARANCE = 24;
// With less than this much of it on the screen, it's too little to read as
// bamboo, so it isn't shown.
const LEAST_SHOWN = 90;

export function CornerBamboo() {
  // The room to the right of the text, in CSS pixels: none until measured.
  const [room, setRoom] = useState(0);

  useEffect(() => {
    const measure = () => {
      const article = document.querySelector("article");
      if (!article) return setRoom(0);
      const right =
        article.getBoundingClientRect().right -
        (parseFloat(getComputedStyle(article).paddingRight) || 0);
      setRoom(Math.max(0, document.documentElement.clientWidth - right));
    };
    measure();
    window.addEventListener("resize", measure);
    // Moving to another page can change the layout without a resize.
    const timer = setInterval(measure, 500);
    return () => {
      window.removeEventListener("resize", measure);
      clearInterval(timer);
    };
  }, []);

  // How much of the drawn part fits beside the text; the rest goes past
  // the right edge.
  const shown = Math.min(DRAWN, room - CLEARANCE);
  if (shown < LEAST_SHOWN) return null;
  return (
    <Bamboo
      stand={cornerStand}
      className="bamboo"
      style={{ width: WIDTH, right: shown - DRAWN }}
    />
  );
}
