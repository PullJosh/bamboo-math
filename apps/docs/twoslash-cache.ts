// Vocs caches each Twoslash result under a hash of the code block's text, so a
// sample whose text hasn't changed keeps the hovers and errors it had when it
// was cached, even after the packages' types or doc comments change. This
// cache adds the packages' built declarations to the key: rebuilding a package
// with different declarations misses the cache for every block.

import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import type { Twoslash } from "vocs/config";

/** What Vocs takes as `twoslash.typesCache`. */
type TypesCache = ReturnType<typeof Twoslash.TypesCache.fs>;

const docsRoot = import.meta.dirname;
const packagesDir = path.resolve(docsRoot, "../../packages");
const cacheDir = path.join(docsRoot, "node_modules/.cache/vocs/twoslash");

export function packageTypesCache(): TypesCache {
  return {
    init() {
      mkdirSync(cacheDir, { recursive: true });
      removeUnusedEntries();
    },
    read(code) {
      const file = cacheFile(code);
      if (!existsSync(file)) return null;
      // Marks the entry as used, so removeUnusedEntries keeps it.
      const now = new Date();
      utimesSync(file, now, now);
      return JSON.parse(readFileSync(file, "utf8"));
    },
    write(code, data) {
      writeFileSync(cacheFile(code), JSON.stringify(data));
    },
  };
}

// Each change to the declarations leaves a full set of entries behind, about
// 2 MB, so entries no build has read for a week are removed.
const unusedFor = 7 * 24 * 60 * 60 * 1000;

function removeUnusedEntries() {
  const cutoff = Date.now() - unusedFor;
  for (const name of readdirSync(cacheDir)) {
    const file = path.join(cacheDir, name);
    if (statSync(file).mtimeMs < cutoff) rmSync(file);
  }
}

function cacheFile(code: string): string {
  const hash = createHash("md5")
    .update(declarationsFingerprint())
    .update(code)
    .digest("hex")
    .slice(0, 12);
  return path.join(cacheDir, `${hash}.json`);
}

// Every block reads the fingerprint, so it's worked out at most once a second.
// It uses each declaration file's size and modified time, which a rebuild
// changes, so it needn't read the files.
let fingerprint = "";
let fingerprintTime = 0;

function declarationsFingerprint(): string {
  const now = Date.now();
  if (now - fingerprintTime < 1000) return fingerprint;
  const hash = createHash("md5");
  for (const pkg of readdirSync(packagesDir).sort()) {
    const dist = path.join(packagesDir, pkg, "dist");
    if (!existsSync(dist)) continue;
    const files = readdirSync(dist, { recursive: true })
      .map(String)
      .filter((file) => file.endsWith(".d.ts"))
      .sort();
    for (const file of files) {
      const { mtimeMs, size } = statSync(path.join(dist, file));
      hash.update(`${pkg}/${file}:${size}:${mtimeMs}\n`);
    }
  }
  fingerprint = hash.digest("hex");
  fingerprintTime = now;
  return fingerprint;
}
