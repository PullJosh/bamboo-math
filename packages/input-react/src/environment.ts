// Whether the app is built for production. Bundlers replace
// `process.env.NODE_ENV` with the mode they build in, as React relies on.

declare const process: { env: { NODE_ENV?: string } };

/**
 * Whether the app is built for production. Where nothing sets
 * `process.env.NODE_ENV`, it's taken to be in development.
 */
export function inProduction(): boolean {
  try {
    return process.env.NODE_ENV === "production";
  } catch {
    return false;
  }
}
