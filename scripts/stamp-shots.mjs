// Stamps screenshots of the built browser with the build that produced them.
//
// The site says "captured from the running build", and that sentence is only
// worth something if the build is recorded at the moment of capture. This
// script is the only writer of site/assets/shots/manifest.json: it refuses a
// capture with no build, and site/lib/shots.mjs refuses to write a caption
// for an entry that has none.
//
//   node scripts/stamp-shots.mjs --build 153.9.0.1a0 --commit 270ccf8 \
//     --captured-at 2026-12-20 --only home,homephone
//
// --legacy backfills files captured before this existed: their commit is
// unknown and is recorded as null, which a caption is not allowed to use.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith("--")) { const next = all[i + 1]; pairs.push([arg.slice(2), next === undefined || next.startsWith("--") ? true : next]); }
    return pairs;
  }, []),
);
const dir = args.dir ?? "site/assets/shots";
const manifestPath = join(dir, "manifest.json");
const legacy = Boolean(args.legacy);
const build = args.build;
if (!build || typeof build !== "string") {
  console.error("--build is required: the version string the browser reports, e.g. 153.9.0.1a0");
  process.exit(2);
}
const capturedAt = args["captured-at"];
if (!capturedAt || !/^\d{4}-\d{2}-\d{2}$/.test(capturedAt)) {
  console.error("--captured-at is required, as YYYY-MM-DD");
  process.exit(2);
}
let commit = args.commit;
// A capture made from a built binary can be stamped with that binary's own source stamp, which is a better
// identity than the checkout the capture ran in: application.ini records the commit the browser was built from,
// and a site checkout that has moved on since does not change what the picture is of. `--from-binary` reads it,
// and only then does the commit not have to be HEAD (2026-12-21).
let builtAt = null;
if (typeof args["from-binary"] === "string") {
  const ini = readFileSync(join(args["from-binary"], "application.ini"), "utf8");
  const pick = (key) => (new RegExp(`^${key}=(.*)$`, "m").exec(ini) || [])[1]?.trim() ?? null;
  commit = pick("SourceStamp");
  builtAt = pick("BuildID");
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) {
    console.error(`--from-binary: ${args["from-binary"]}/application.ini has no SourceStamp`);
    process.exit(2);
  }
}
if (!legacy && !args["from-binary"]) {
  const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (!commit) {
    console.error(`--commit is required (HEAD is ${head.slice(0, 12)}); a capture is only evidence with the commit that built it`);
    process.exit(2);
  }
  if (!head.startsWith(String(commit))) {
    console.error(`--commit ${commit} is not HEAD (${head}); build the browser from that commit before capturing`);
    process.exit(2);
  }
} else if (!commit || commit === true) {
  commit = null;
}
const only = typeof args.only === "string" ? new Set(args.only.split(",").map((s) => s.trim())) : null;

const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { captures: [] };
const byFile = new Map(manifest.captures.map((c) => [c.file, c]));
let stamped = 0;
for (const file of readdirSync(dir)) {
  const m = /^([a-z]+)-(ar|en)-(light|dark)-(\d+)\.webp$/.exec(file);
  if (!m) continue;
  const [, name, lang, scheme, width] = m;
  if (only && !only.has(name)) continue;
  // A file already stamped keeps its stamp: the manifest records where each
  // capture came from, and a later run must not relabel an older picture.
  if (byFile.has(file) && !args.force) continue;
  byFile.set(file, {
    file,
    name,
    lang,
    scheme,
    width: Number(width),
    build,
    commit: typeof commit === "string" ? commit : null,
    capturedAt,
    ...(builtAt ? { buildId: builtAt } : {}),
    ...(legacy ? { legacy: true } : {}),
  });
  stamped += 1;
}
manifest.captures = [...byFile.values()].sort((a, b) => a.file.localeCompare(b.file));
manifest.note = "Written by scripts/stamp-shots.mjs. One row per file: the build and commit it was captured from. A caption reads the build from here, never from a sentence someone wrote.";
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`stamped ${stamped} file(s) as ${build}${legacy ? " (legacy: commit unknown)" : ` at ${String(commit).slice(0, 12)}`}; ${manifest.captures.length} rows in the manifest`);
