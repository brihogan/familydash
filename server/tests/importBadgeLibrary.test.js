/**
 * The library importer deletes and re-creates every optional requirement, and
 * task_steps.badge_opt_req_id is ON DELETE SET NULL — so a kid's picks are
 * unlinked the moment the delete runs. These tests pin the restoration: an
 * import must leave each pick on the requirement it was on.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/db/migrations.js';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, '../scripts/importBadgeLibrary.js');

const badgeRow = (over = {}) => ({
  id: 1, name: 'Trees', slug: 'trees-badge', category: 'Discover the Outdoors', author: '', image_file: null,
  is_specific: 0, note: null, source_url: 'https://example.test/badges/trees-badge/',
  level_opt_counts: '{"level1":2}', is_active: 1, created_at: '2026-01-01 00:00:00', description: '',
  emoji: null, is_award: 0, award_type: null, award_config: null, scraped_at: '2026-01-01', ...over,
});

let dir, dbPath, picks;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fd-import-'));
  dbPath = join(dir, 'test.db');
  const db = new Database(dbPath);
  db.exec(readFileSync(join(here, '../src/db/schema.sql'), 'utf8'));
  runMigrations(db);
  db.pragma('foreign_keys = OFF');
  db.prepare(`INSERT INTO families (id, name) VALUES (1, 'Test')`).run();
  db.prepare(`INSERT INTO users (id, family_id, name, role) VALUES (1, 1, 'Kid', 'kid')`).run();
  db.prepare(`INSERT INTO badges (id, name, slug, level_opt_counts) VALUES (1, 'Trees', 'trees-badge', '{"level1":2}')`).run();
  const opt = db.prepare(`INSERT INTO badge_optional_requirements (badge_id, req_number, text, level, short_text) VALUES (1, ?, ?, ?, ?)`);
  const ids = {
    same:     opt.run(3, 'Visit a tree farm.', null, 'Visit a tree farm').lastInsertRowid,
    pooled:   opt.run(4, 'Draw the life cycle of a tree.', 'level1', null).lastInsertRowid,
    reworded: opt.run(5, 'Read a book on forestry.', null, 'Read a forestry book').lastInsertRowid,
    dropped:  opt.run(6, 'Collect twenty leaves.', null, null).lastInsertRowid,
  };
  db.prepare(`UPDATE badge_optional_requirements SET ai_mode = 'go', ai_opener = 'Where could you go?', ai_classified_at = '2026-06-01'`).run();
  db.prepare(`INSERT INTO task_sets (id, family_id, name, badge_id, badge_level) VALUES (1, 1, 'Trees', 1, 'level1')`).run();
  db.prepare(`INSERT INTO task_assignments (task_set_id, user_id, assigned_by) VALUES (1, 1, 1)`).run();
  const step = db.prepare(`INSERT INTO task_steps (task_set_id, name, is_optional, badge_opt_req_id) VALUES (1, ?, 1, ?)`);
  // step names are the short title where there is one — which is exactly what
  // the old name-matching repair could not follow
  picks = {
    same:     step.run('Visit a tree farm', ids.same).lastInsertRowid,
    pooled:   step.run('Draw the life cycle of a tree.', ids.pooled).lastInsertRowid,
    reworded: step.run('Read a forestry book', ids.reworded).lastInsertRowid,
    dropped:  step.run('Collect twenty leaves.', ids.dropped).lastInsertRowid,
  };
  db.close();
});

const snapshot = (over = {}) => {
  const file = join(dir, 'lib.json');
  writeFileSync(file, JSON.stringify({
    metadata: {}, badges: [badgeRow(over)],
    levelReqs: [{ badge_id: 1, level: 'level1', sort_order: 0, text: 'Name the parts of a tree.', short_text: null }],
    optReqs: [
      { badge_id: 1, req_number: 8, text: 'Visit a tree farm.', level: null, short_text: 'Visit a tree farm' },
      { badge_id: 1, req_number: 9, text: 'Draw the life cycle of a tree.', level: null, short_text: null },
      { badge_id: 1, req_number: 10, text: 'Read a book about forestry.', level: null, short_text: 'Read a forestry book', was: 'Read a book on forestry.' },
      { badge_id: 1, req_number: 11, text: 'Learn how a compass works.', level: null, short_text: null },
    ],
  }));
  return file;
};
const runImport = (file, ...flags) => execFileSync(process.execPath, [SCRIPT, `--in=${file}`, ...flags],
  { env: { ...process.env, DATABASE_PATH: dbPath }, encoding: 'utf8' });
const linkedText = (stepId) => {
  const db = new Database(dbPath, { readonly: true });
  const row = db.prepare(`SELECT o.text FROM task_steps s LEFT JOIN badge_optional_requirements o ON o.id = s.badge_opt_req_id WHERE s.id = ?`).get(stepId);
  db.close();
  return row.text;
};

describe('importBadgeLibrary keeps kids\' picks linked', () => {
  it('through unchanged text, a level-pool change, and a rewording', () => {
    const log = runImport(snapshot());
    expect(linkedText(picks.same)).toBe('Visit a tree farm.');
    expect(linkedText(picks.pooled)).toBe('Draw the life cycle of a tree.');
    expect(linkedText(picks.reworded)).toBe('Read a book about forestry.');
    expect(log).toMatch(/2 kept on the same requirement, 1 followed a rewording/);
  });

  it('leaves a pick on a dropped optional unlinked, with its step intact', () => {
    runImport(snapshot());
    expect(linkedText(picks.dropped)).toBeNull();
    const db = new Database(dbPath, { readonly: true });
    expect(db.prepare('SELECT name FROM task_steps WHERE id = ?').get(picks.dropped).name).toBe('Collect twenty leaves.');
    expect(db.prepare('SELECT COUNT(*) AS n FROM task_steps').get().n).toBe(4);
    db.close();
  });

  it('keeps the tutor classification on rows whose text did not change', () => {
    const log = runImport(snapshot());
    const db = new Database(dbPath, { readonly: true });
    const mode = (text) => db.prepare('SELECT ai_mode AS m FROM badge_optional_requirements WHERE text = ?').get(text).m;
    expect(mode('Visit a tree farm.')).toBe('go');
    expect(mode('Draw the life cycle of a tree.')).toBe('go');
    expect(mode('Read a book about forestry.')).toBeNull();        // reworded: classify afresh
    expect(mode('Learn how a compass works.')).toBeNull();         // new
    db.close();
    expect(log).toMatch(/optional requirements\): kept on 2 of 4 rows — 2 need classifyBadgeSteps/);
  });

  it('--dry-run reports the effect on work in progress and changes nothing', () => {
    const log = runImport(snapshot({ level_opt_counts: '{"level1":3}' }), '--dry-run');
    expect(log).toMatch(/Kid — Trees \(level1\): 2 → 3/);
    expect(log).toMatch(/rolled back/);
    expect(linkedText(picks.reworded)).toBe('Read a book on forestry.');     // the old row is still there
    const db = new Database(dbPath, { readonly: true });
    expect(db.prepare('SELECT level_opt_counts AS c FROM badges WHERE id = 1').get().c).toBe('{"level1":2}');
    db.close();
  });
});
