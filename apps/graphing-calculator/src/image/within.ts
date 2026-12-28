// Stops math that runs on too long on the server, where nothing else would
// until the whole request is given up on.
import { runInThisContext } from "node:vm";

export class TookTooLong extends Error {
  override name = "TookTooLong";
}

/** What `work` gives, unless it takes more than `ms` milliseconds. */
export function within<T>(ms: number, work: () => T): T {
  // Node can only interrupt code it runs as a script, along with whatever that
  // calls, so the script finds the work in a global.
  const place = globalThis as { bambooWork?: () => T };
  place.bambooWork = work;
  try {
    return runInThisContext("bambooWork()", { timeout: ms }) as T;
  } catch (error) {
    const { code } = error as { code?: string };
    if (code === "ERR_SCRIPT_EXECUTION_TIMEOUT") throw new TookTooLong();
    throw error;
  } finally {
    delete place.bambooWork;
  }
}
