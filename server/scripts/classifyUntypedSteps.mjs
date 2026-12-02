#!/usr/bin/env node
/**
 * Give a kind (know, make, go…) to every step in progress that the library can
 * no longer match — usually one a library refresh reworded after it was
 * enrolled. Reports with learning pages do this for their own steps as they
 * are made; this catches up everyone at once. One small model call.
 *
 *   node server/scripts/classifyUntypedSteps.mjs --dry   # list them, write nothing
 *   node server/scripts/classifyUntypedSteps.mjs
 */
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/db/migrations.js';
import { buildPacks } from '../src/services/badgePrint/packs.js';
import { classifyMissing } from '../src/services/badgePrint/stepModes.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = new Database(process.env.DATABASE_PATH || join(__dirname, '../../data/family.db'));
db.pragma('journal_mode = WAL');
runMigrations(db);

const users = db.prepare(`SELECT DISTINCT user_id FROM task_assignments WHERE is_active = 1 AND archived_at IS NULL`).all();
const rows = [];
for (const { user_id: id } of users) {
  for (const p of buildPacks(db, id).packs.values()) rows.push(...p.must, ...p.pool);
}
const todo = rows.filter((r) => !r.ai_mode);
console.log(`${rows.length} steps in progress; ${todo.length} without a kind.`);
for (const r of todo) console.log(`  ${String(r.short_text || r.text).replace(/\s+/g, ' ').slice(0, 90)}`);
if (process.argv.includes('--dry') || !todo.length) process.exit(0);
const n = await classifyMissing(db, todo);
console.log(`Classified ${n}.`);
for (const r of todo) console.log(`  ${String(r.ai_mode).padEnd(7)} ${String(r.short_text || r.text).replace(/\s+/g, ' ').slice(0, 80)}`);
