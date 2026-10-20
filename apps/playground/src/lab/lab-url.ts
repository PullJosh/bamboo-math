// What the screen reader lab keeps in its URL, so an issue can link to a
// setup or straight to a check (#109). Typed math is never kept.

import type { Platform } from "@math-libraries/input";

export interface LabUrl {
  /** The platform the input is told it's on. Left out, it's detected. */
  platform?: Platform;
  /** The id of the open check. */
  check?: string;
  /** Whether the hidden textarea's box is shown. */
  show: boolean;
}

const platforms: readonly Platform[] = ["mac", "windows", "other"];

/** The lab's settings in a URL's search part. */
export function readLabUrl(search: string): LabUrl {
  const params = new URLSearchParams(search);
  const platform = params.get("platform") as Platform | null;
  const check = params.get("check");
  return {
    ...(platform && platforms.includes(platform) && { platform }),
    ...(check && { check }),
    show: params.get("show") === "1",
  };
}

/** The search part for the lab's settings: empty for the chosen setup. */
export function labSearch(url: LabUrl): string {
  const params = new URLSearchParams();
  if (url.platform) params.set("platform", url.platform);
  if (url.check) params.set("check", url.check);
  if (url.show) params.set("show", "1");
  return params.size ? `?${params}` : "";
}
