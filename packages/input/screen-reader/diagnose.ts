// [DEBUG-nvda7] Throwaway instrumentation for diagnosing the NVDA flakes
// (#136). Only active with NVDA_DIAG set; never merged.

import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { nvda } from "@guidepup/guidepup";
import type { Browser, TestInfo } from "@playwright/test";

export const diagnosing = Boolean(process.env.NVDA_DIAG);

/**
 * [DEBUG-nvda7] Which experiment this shard runs: "keepalive" keeps a second
 * browser window open for the whole worker; "nvda-once" starts NVDA once per
 * worker instead of once per test.
 */
const arm = process.env.DIAG_ARM ?? "control";

const directory = new URL("./diag/", import.meta.url);
const shard = process.env.DIAG_SHARD ?? "0";

/** [DEBUG-nvda7] A timestamped line in this shard's event log. */
export function diag(message: string): void {
  if (!diagnosing) return;
  mkdirSync(directory, { recursive: true });
  appendFileSync(
    new URL(`events-${shard}.log`, directory),
    `[DEBUG-nvda7] ${new Date().toISOString()} ${message}\n`,
  );
}

let browser: Browser | undefined;
const watched = new WeakSet<Browser>();

/** [DEBUG-nvda7] Logs when this browser goes away. */
export async function watchBrowser(next: Browser | null): Promise<void> {
  if (!diagnosing || !next || watched.has(next)) return;
  watched.add(next);
  browser = next;
  diag(`browser watched (${next.version()}), arm ${arm}`);
  next.on("disconnected", () => diag("BROWSER DISCONNECTED"));
  if (arm === "keepalive") {
    await next.newPage();
    diag("keepalive window opened");
  }
}

// [DEBUG-nvda7] Log NVDA starting and stopping, and every command and
// last-phrase read, so the window titles Guidepup's focusBrowser hears show up.
if (diagnosing) {
  const target = nvda as unknown as Record<
    string,
    (...args: unknown[]) => Promise<unknown>
  >;
  let started = false;
  for (const name of ["start", "stop", "perform", "lastSpokenPhrase"]) {
    const original = target[name]!.bind(nvda);
    target[name] = async (...args: unknown[]) => {
      if (arm === "nvda-once" && name === "stop") {
        diag("stop skipped (nvda-once)");
        return;
      }
      if (arm === "nvda-once" && name === "start") {
        if (started) {
          diag("start skipped (nvda-once)");
          return;
        }
        started = true;
      }
      const label =
        name === "perform" ? `perform ${JSON.stringify(args[0])}` : name;
      if (name !== "lastSpokenPhrase") diag(`${label} ...`);
      try {
        const result = await original(...args);
        diag(
          `${label} -> ${name === "lastSpokenPhrase" ? JSON.stringify(result) : "ok"}`,
        );
        return result;
      } catch (error) {
        diag(`${label} THREW ${String(error)}`);
        throw error;
      } finally {
        if (name === "stop") {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          diag(`1.5s after stop: browser connected=${browser?.isConnected()}`);
        }
      }
    };
  }
}

/** [DEBUG-nvda7] Screenshot, windows, processes and recent crash events. */
export function captureDesktop(testInfo: TestInfo): void {
  if (!diagnosing || process.platform !== "win32") return;
  mkdirSync(directory, { recursive: true });
  const name = `${shard}-${testInfo.testId}-repeat${testInfo.repeatEachIndex}-retry${testInfo.retry}`;
  const out = fileURLToPath(new URL(name, directory));
  try {
    execFileSync(
      "pwsh",
      [
        "-NoProfile",
        "-File",
        fileURLToPath(new URL("./diagnose.ps1", import.meta.url)),
        out,
      ],
      { stdio: "ignore", timeout: 30_000 },
    );
    diag(`captured desktop to ${name}`);
  } catch (error) {
    diag(`capture failed: ${String(error)}`);
  }
}
