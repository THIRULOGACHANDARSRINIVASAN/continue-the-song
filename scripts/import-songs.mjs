// Imports songs (JSON) into the app through its API.
// Source can be a URL or a local .json file.
// Target API is chosen with the TARGET_API env var (default: localhost).

// Usage:
//   1. (local) Start local dev:        npm run dev
//      Then:                           node scripts/import-songs.mjs songs.json
//   2. (hosted) Import into your live site:
//      TARGET_API="https://your-site.netlify.app/.netlify/functions/api" node scripts/import-songs.mjs songs.json
//
// Example with a URL source:
//   node scripts/import-songs.mjs "https://your-site.netlify.app/.netlify/functions/api?route=list"
//
// Source JSON format:
//   { "songs": [ { "title","videoId","start","stop","answer" }, ... ] }

import fs from "node:fs";
import path from "node:path";

const [, , source] = process.argv;
const TARGET_API = process.env.TARGET_API || "http://localhost:8888";

if (!source) {
  console.error("Usage: node scripts/import-songs.mjs <url-or-json-file>");
  process.exit(1);
}

async function loadSongs() {
  if (source.startsWith("http")) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`Failed to fetch: ${res.status} ${res.statusText}`);
    const data = await res.json();
    return data.songs || [];
  }
  const p = path.resolve(source);
  if (!fs.existsSync(p)) throw new Error(`File not found: ${p}`);
  const data = JSON.parse(fs.readFileSync(p, "utf8"));
  return data.songs || [];
}

async function main() {
  const songs = await loadSongs();
  console.log(`Loaded ${songs.length} songs. Importing to ${TARGET_API}...`);

  let added = 0, skipped = 0, failed = 0;
  for (const s of songs) {
    const payload = {
      title: s.title || "",
      videoId: s.videoId,
      start: s.start ?? 0,
      stop: s.stop ?? 10,
      answer: s.answer || ""
    };
    try {
      const r = await fetch(`${TARGET_API}/.netlify/functions/api?route=add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const body = await r.json().catch(() => ({}));
      if (r.ok) {
        added++;
        console.log(`  + ${payload.videoId} (${payload.title || "untitled"})`);
      } else if (r.status === 409) {
        skipped++;
        console.log(`  = already exists: ${payload.videoId}`);
      } else {
        failed++;
        console.error(`  ! error: ${body.error || r.status}`);
      }
    } catch (err) {
      failed++;
      console.error(`  ! ${err.message}`);
    }
  }
  console.log(`\nDone. Added: ${added}, skipped (already added): ${skipped}, failed: ${failed}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
