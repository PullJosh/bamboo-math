// Where the suite writes what the screen reader said: one file per screen
// reader in `spoken-log/`, which CI uploads as an artifact.

import { appendFileSync, mkdirSync, rmSync } from "node:fs";

const directory = new URL("./spoken-log/", import.meta.url);

/** Empties the log, before the suite runs (Playwright's `globalSetup`). */
export default function clearSpokenLog(): void {
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
}

/** Adds to one screen reader's log. */
export function appendSpokenLog(screenReaderName: string, text: string): void {
  mkdirSync(directory, { recursive: true });
  appendFileSync(new URL(`${screenReaderName}.txt`, directory), text);
}
