/**
 * Fails if a translation catalog has drifted from the English source.
 *
 * Missing keys are survivable at runtime — `src/i18n/request.ts` deep-merges
 * each catalog over `en.json`, so an untranslated key renders English rather
 * than a raw key. That safety net is exactly why drift is otherwise invisible,
 * which is what this script is for.
 *
 * Orphaned keys FAIL: they are dead weight left behind when an English string
 * was renamed, and they hide the fact that the new key is untranslated.
 * Missing keys only WARN, because translating incrementally is the workflow.
 *
 *   npm run check:i18n
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = "messages";

const flatten = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? flatten(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

const read = (file) => JSON.parse(readFileSync(join(DIR, file), "utf8"));

const en = new Set(flatten(read("en.json")));
let failed = false;

console.log(`en.json: ${en.size} keys (source of truth)\n`);

for (const file of readdirSync(DIR).filter((f) => f.endsWith(".json") && f !== "en.json")) {
  const keys = new Set(flatten(read(file)));
  const missing = [...en].filter((key) => !keys.has(key));
  const orphaned = [...keys].filter((key) => !en.has(key));
  const percent = Math.round(((en.size - missing.length) / en.size) * 100);

  console.log(`${file}: ${keys.size}/${en.size} keys · ${percent}% translated`);

  if (missing.length > 0) {
    const shown = missing.slice(0, 8).join(", ");
    console.log(`  warn — missing ${missing.length}: ${shown}${missing.length > 8 ? " …" : ""}`);
  }
  if (orphaned.length > 0) {
    failed = true;
    console.log(`  FAIL — orphaned ${orphaned.length}: ${orphaned.join(", ")}`);
  }
}

process.exit(failed ? 1 : 0);
