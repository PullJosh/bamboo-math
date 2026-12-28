import { beforeAll } from "vitest";
import { commands } from "vitest/browser";

// Each test file has a frame of its own. Vitest starts a file once its frame
// has loaded, but Playwright may not have heard that yet, and then a file's
// first key press goes to the frame of the file before it and fails with
// "Frame was detached". So each file waits for its own.
beforeAll(() => commands.waitForFrame(location.href));

declare module "vitest/browser" {
  interface BrowserCommands {
    waitForFrame: (url: string) => Promise<void>;
  }
}
