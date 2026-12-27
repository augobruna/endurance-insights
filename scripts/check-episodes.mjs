#!/usr/bin/env node
/**
 * Guards `src/content/episodes.json` before it is built and deployed.
 *
 * fetch-episodes derives guest names and slugs from free-text feed titles, and
 * the scheduled sync publishes without a human in the loop. A wrong guest name
 * is hard to take back once live: the name is part of the slug, so fixing it
 * moves the URL. This fails the build instead, so nothing wrong ships and the
 * next run can try again.
 *
 * Checks:
 *   - every episode has a guest that reads like a plain name, unless it is a
 *     known hosts-only episode
 *   - slugs are unique
 *   - no previously committed slug has disappeared without a redirect stub
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const episodesPath = "src/content/episodes.json";

/** Episodes with no guest, on purpose. */
const HOSTS_ONLY = new Set([
  "meet-your-host-fabi",
  "meet-your-host-bruna",
  "the-power-of-cross-training-and-strength-training",
  "navigating-first-marathons-what-to-expect-how-to-train",
]);

/** Honorifics, credentials and role words that belong in the title, not the name. */
const NOT_IN_A_NAME =
  /\b(dr|prof|mr|mrs|ms|phd|ph\.?d|md|msc|bsc|from|founder|co-founder|coach|head|of|at|and|the|with|series|episode)\b/i;

/** Two to four words of letters, apostrophes and hyphens. */
const PLAIN_NAME = /^[\p{Lu}][\p{L}'’-]*(?: [\p{L}][\p{L}'’-]*){1,3}$/u;

const episodes = JSON.parse(readFileSync(join(root, episodesPath), "utf8"));
const problems = [];

for (const ep of episodes) {
  const label = `${ep.slug} ("${ep.title}")`;
  if (!ep.guest) {
    if (!HOSTS_ONLY.has(ep.slug)) problems.push(`${label}: no guest name`);
    continue;
  }
  if (NOT_IN_A_NAME.test(ep.guest) || !PLAIN_NAME.test(ep.guest)) {
    problems.push(`${label}: guest "${ep.guest}" doesn't look like a plain name`);
  }
}

const seen = new Set();
for (const ep of episodes) {
  if (seen.has(ep.slug)) problems.push(`${ep.slug}: duplicate slug`);
  seen.add(ep.slug);
}

// Compare against the committed copy. fetch-episodes overwrites the working
// file, so HEAD still holds the slugs that are live on the site.
let committed = [];
try {
  committed = JSON.parse(
    execFileSync("git", ["show", `HEAD:${episodesPath}`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
  );
} catch {
  console.warn("check-episodes: no committed episodes.json to compare against");
}
for (const { slug } of committed) {
  const stub = join(root, "public/podcast", slug, "index.html");
  if (!seen.has(slug) && !existsSync(stub)) {
    problems.push(
      `${slug}: published URL disappeared; restore it or add a redirect stub at public/podcast/${slug}/index.html`
    );
  }
}

if (problems.length) {
  console.error(`check-episodes: ${problems.length} problem(s)\n`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    "\nFix guest names with GUEST_OVERRIDES or GUEST_BY_SLUG_HINT in scripts/fetch-episodes.mjs."
  );
  process.exit(1);
}
console.log(`check-episodes: ${episodes.length} episodes OK`);
