// Wraps every page. Vocs ships no layout of its own here (its page chrome
// lives in its root and its pages), so this adds to the page without
// replacing anything of Vocs's: the bamboo in the bottom-right corner.

import type { ReactNode } from "react";

import { CornerBamboo } from "../components/CornerBamboo.tsx";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <CornerBamboo />
    </>
  );
}
