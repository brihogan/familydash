#!/usr/bin/env node
/**
 * Move steps that start by telling the child to DO something, but were
 * classified as learning (know) or media, to an action kind.
 *
 * The library classification (classifyBadgeSteps.js) read some steps by their
 * subject rather than their action: Food Around the World's "Try food from at
 * least three different countries" came out as media, so it printed as Learn.
 * A step that opens with a hands-on verb is an Action step: make for the
 * making verbs, do for the rest; and so is a step with a sentence anywhere
 * that asks to try, taste or sample something. Library rows and steps classified on their
 * own (task_steps.ai_mode) both. Writes a JSON list of every change.
 *
 *   node server/scripts/reclassActionSteps.mjs --dry
 *   node server/scripts/reclassActionSteps.mjs --out=/data/reclass-actions.json
 */
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { writeFileSync } from 'fs';
import Database from 'better-sqlite3';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DRY = process.argv.includes('--dry');
const OUT = process.argv.find((a) => a.startsWith('--out='))?.slice(6);
const db = new Database(process.env.DATABASE_PATH || join(__dirname, '../../data/family.db'));

const MAKE = new Set(['make', 'create', 'write', 'draw', 'paint', 'build', 'cook', 'bake', 'sew', 'knit', 'craft', 'construct', 'design', 'prepare']);
const DO = new Set(['try', 'taste', 'demonstrate', 'perform', 'practice', 'practise', 'play', 'plant', 'grow', 'sing', 'dance', 'swim', 'experiment']);
// Drop a leading bullet and a level note ("Levels 3 & Up Only:") before reading the verb.
const strip = (t) => String(t || '').replace(/^\s*(?:[*•-]\s*)?(?:(?:preschool|levels?)\b[^:]{0,30}:\s*)?/i, '').trim();
const verb = (t) => (strip(t).match(/^[A-Za-z]+/) || [''])[0].toLowerCase();
// Not actions, though they start like one: a list made by finding things out,
// showing what you know, or a verb that is the sentence's subject ("Dance has…").
const NOT_ACTION = /^(?:(?:make|create)\s+(?:a\s+|\w+\s+)?lists?\b|demonstrate\s+(?:an?\s+|your\s+)?(?:understanding|knowledge)\b|prepare\s+for\b|\w+\s+(?:has|have|is|are|was|were)\b)/i;
// Asked to try, taste or sample something anywhere in the step, not just in
// its first sentence ("Learn about popular spice combinations… Try foods that
// use at least three of them"): trying is doing. Not "try to / try for / try
// and find", which mean attempt or find out.
const TRY_SENTENCE = /(?:^|[.!?]\s+|\n\s*)(?:[*•-]\s*)?(?:try|taste|sample)\b(?!\s+(?:to|for|and\s+find)\b)/i;
const target = (r) => (NOT_ACTION.test(strip(r.text)) ? null
  : MAKE.has(verb(r.text)) ? 'make' : DO.has(verb(r.text)) ? 'do'
  : TRY_SENTENCE.test(r.text) ? 'do' : null);

const tables = [
  ['badge_level_requirements', db.prepare(`SELECT id, text, ai_mode FROM badge_level_requirements WHERE ai_mode IN ('know','media')`).all()],
  ['badge_optional_requirements', db.prepare(`SELECT id, text, ai_mode FROM badge_optional_requirements WHERE ai_mode IN ('know','media')`).all()],
  ['task_steps', db.prepare(`SELECT id, COALESCE(NULLIF(description,''), name) AS text, ai_mode FROM task_steps WHERE ai_mode IN ('know','media')`).all()],
];
const changes = [];
for (const [table, rows] of tables) {
  for (const r of rows) {
    const to = target(r);
    if (to) changes.push({ table, id: r.id, from: r.ai_mode, to, text: String(r.text).replace(/\s+/g, ' ').slice(0, 110) });
  }
}
const byVerb = {};
for (const c of changes) byVerb[verb(c.text)] = (byVerb[verb(c.text)] || 0) + 1;
console.log(`${changes.length} step(s) to move to an action kind:`, JSON.stringify(byVerb));
for (const c of changes) console.log(`  ${c.from}→${c.to}  ${c.table.padEnd(28)} ${c.text}`);
if (DRY) process.exit(0);
db.transaction(() => {
  for (const c of changes) db.prepare(`UPDATE ${c.table} SET ai_mode = ? WHERE id = ?`).run(c.to, c.id);
})();
if (OUT) writeFileSync(OUT, JSON.stringify(changes, null, 1));
console.log(`Updated ${changes.length}.${OUT ? ` Listed in ${OUT}.` : ''}`);
