#!/usr/bin/env node
/**
 * Copy short titles written by generateShortText.mjs (its --out file, a JSON
 * map of requirement text → title) into seed/badge-library.json.
 *
 * The library importer takes short_text from the seed, so titles that exist
 * only in the database are lost on the next library refresh. Only fills rows
 * whose short_text is empty; never overwrites one.
 *
 *   node server/scripts/applyShortTextToSeed.mjs short-text.json            # apply
 *   node server/scripts/applyShortTextToSeed.mjs short-text.json --dry-run  # report only
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const [file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DRY = process.argv.includes('--dry-run');
if (!file) { console.error('usage: applyShortTextToSeed.mjs <titles.json> [--dry-run]'); process.exit(1); }

const SEED = join(dirname(fileURLToPath(import.meta.url)), '../../seed/badge-library.json');
const titles = JSON.parse(readFileSync(file, 'utf8'));
const raw = readFileSync(SEED, 'utf8');
const lib = JSON.parse(raw);

let set = 0, already = 0;
for (const r of [...lib.levelReqs, ...lib.optReqs]) {
  const t = titles[r.text];
  if (!t) continue;
  if (r.short_text) { already++; continue; }
  r.short_text = t; set++;
}
console.log(`${Object.keys(titles).length} titles; set on ${set} seed row(s); ${already} row(s) already had one.`);
if (!DRY && set) {
  // Keep the file's existing indentation so the diff is only the new titles.
  const indent = (raw.match(/^\{\n(\s+)"/) || [])[1] ?? 2;
  writeFileSync(SEED, JSON.stringify(lib, null, indent) + (raw.endsWith('\n') ? '\n' : ''));
  console.log(`Wrote ${SEED}`);
}
