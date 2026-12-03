import { generateAwardSteps } from '../services/awardSteps.js';

/**
 * Idempotent migrations for the FamilyDash database.
 * Each migration uses try/catch or IF NOT EXISTS so it's safe to re-run.
 * @param {import('better-sqlite3').Database} db
 */
export function runMigrations(db) {
  // v1: sort_order on users
  try { db.exec(`ALTER TABLE users ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v2: show_on_dashboard — parents hidden by default
  try {
    db.exec(`ALTER TABLE users ADD COLUMN show_on_dashboard INTEGER NOT NULL DEFAULT 1`);
    db.exec(`UPDATE users SET show_on_dashboard = 0 WHERE role = 'parent'`);
  } catch (_) {}

  // v3: show_balance_on_dashboard
  try { db.exec(`ALTER TABLE users ADD COLUMN show_balance_on_dashboard INTEGER NOT NULL DEFAULT 1`); } catch (_) {}

  // v4: avatar_emoji
  try { db.exec(`ALTER TABLE users ADD COLUMN avatar_emoji TEXT`); } catch (_) {}

  // v5: amount_cents on activity_feed
  try { db.exec(`ALTER TABLE activity_feed ADD COLUMN amount_cents INTEGER`); } catch (_) {}

  // v6: days_of_week bitmask on chore_templates
  try { db.exec(`ALTER TABLE chore_templates ADD COLUMN days_of_week INTEGER NOT NULL DEFAULT 127`); } catch (_) {}

  // v7: emoji on rewards
  try { db.exec(`ALTER TABLE rewards ADD COLUMN emoji TEXT`); } catch (_) {}

  // v8: rename account type 'tithing' → 'charity' (requires table recreate)
  const hasTithing = db.prepare(`SELECT COUNT(*) AS n FROM accounts WHERE type = 'tithing'`).get().n;
  if (hasTithing > 0) {
    db.pragma('foreign_keys = OFF');
    db.exec(`DROP TABLE IF EXISTS accounts_v8`);
    db.exec(`
      CREATE TABLE accounts_v8 (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name          TEXT    NOT NULL,
        type          TEXT    NOT NULL CHECK (type IN ('main', 'savings', 'charity', 'custom')),
        balance_cents INTEGER NOT NULL DEFAULT 0,
        is_active     INTEGER NOT NULL DEFAULT 1,
        sort_order    INTEGER NOT NULL DEFAULT 0,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO accounts_v8
        SELECT id, user_id, name,
               CASE WHEN type = 'tithing' THEN 'charity' ELSE type END,
               balance_cents, is_active, sort_order, created_at
        FROM accounts;
      DROP TABLE accounts;
      ALTER TABLE accounts_v8 RENAME TO accounts;
      CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);
    `);
    db.pragma('foreign_keys = ON');
  }

  // v9: tags on task_sets
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'`); } catch (_) {}

  // v10: category on task_sets
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN category TEXT NOT NULL DEFAULT ''`); } catch (_) {}

  // v11: ticket_reward on task_sets
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN ticket_reward INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v12–v14: family-wide feature toggles
  try { db.exec(`ALTER TABLE families ADD COLUMN use_banking INTEGER NOT NULL DEFAULT 1`); } catch (_) {}
  try { db.exec(`ALTER TABLE families ADD COLUMN use_sets INTEGER NOT NULL DEFAULT 1`); } catch (_) {}
  try { db.exec(`ALTER TABLE families ADD COLUMN use_tickets INTEGER NOT NULL DEFAULT 1`); } catch (_) {}

  // v15: require_task_approval on users
  try { db.exec(`ALTER TABLE users ADD COLUMN require_task_approval INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v16: approval_status on chore_logs
  try { db.exec(`ALTER TABLE chore_logs ADD COLUMN approval_status TEXT DEFAULT NULL`); } catch (_) {}

  // v17: approval_status on task_step_completions
  try { db.exec(`ALTER TABLE task_step_completions ADD COLUMN approval_status TEXT DEFAULT NULL`); } catch (_) {}

  // v18: allow_transfers on users
  try { db.exec(`ALTER TABLE users ADD COLUMN allow_transfers INTEGER NOT NULL DEFAULT 1`); } catch (_) {}

  // v19: require_currency_work on users
  try { db.exec(`ALTER TABLE users ADD COLUMN require_currency_work INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v20: remember flag on refresh_tokens
  try { db.exec(`ALTER TABLE refresh_tokens ADD COLUMN remember INTEGER NOT NULL DEFAULT 1`); } catch (_) {}

  // v21: chores_enabled on users — parents opt-in
  try {
    db.exec(`ALTER TABLE users ADD COLUMN chores_enabled INTEGER NOT NULL DEFAULT 1`);
    db.exec(`UPDATE users SET chores_enabled = 0 WHERE role = 'parent'`);
  } catch (_) {}

  // v22: allow_login on users
  try { db.exec(`ALTER TABLE users ADD COLUMN allow_login INTEGER NOT NULL DEFAULT 1`); } catch (_) {}

  // v23: pending_deposits table
  db.exec(`
    CREATE TABLE IF NOT EXISTS pending_deposits (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id    INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      amount_cents  INTEGER NOT NULL,
      description   TEXT    NOT NULL DEFAULT '',
      type          TEXT    NOT NULL DEFAULT 'deposit',
      created_by_user_id INTEGER NOT NULL REFERENCES users(id),
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // v24: allocations on pending_deposits
  try { db.exec(`ALTER TABLE pending_deposits ADD COLUMN allocations TEXT DEFAULT NULL`); } catch (_) {}

  // v25: allocations on recurring_rules
  try { db.exec(`ALTER TABLE recurring_rules ADD COLUMN allocations TEXT DEFAULT NULL`); } catch (_) {}

  // v26: allow_withdraws on users
  try { db.exec(`ALTER TABLE users ADD COLUMN allow_withdraws INTEGER NOT NULL DEFAULT 1`); } catch (_) {}

  // v27: common chore templates + assignments
  db.exec(`
    CREATE TABLE IF NOT EXISTS common_chore_templates (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id     INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      name          TEXT    NOT NULL,
      description   TEXT    NOT NULL DEFAULT '',
      ticket_reward INTEGER NOT NULL DEFAULT 1 CHECK (ticket_reward >= 0),
      days_of_week  INTEGER NOT NULL DEFAULT 127,
      sort_order    INTEGER NOT NULL DEFAULT 0,
      is_active     INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_common_chore_templates_family ON common_chore_templates(family_id)`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS common_chore_assignments (
      id                        INTEGER PRIMARY KEY AUTOINCREMENT,
      common_chore_template_id  INTEGER NOT NULL REFERENCES common_chore_templates(id) ON DELETE CASCADE,
      user_id                   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      chore_template_id         INTEGER NOT NULL REFERENCES chore_templates(id) ON DELETE CASCADE,
      UNIQUE(common_chore_template_id, user_id)
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_common_chore_assignments_common ON common_chore_assignments(common_chore_template_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_common_chore_assignments_user ON common_chore_assignments(user_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_common_chore_assignments_template ON common_chore_assignments(chore_template_id)`);

  // v28: add 'Countdown' to task_sets.type CHECK (requires table recreate)
  const taskSetsSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='task_sets'").get()?.sql || '';
  if (!taskSetsSql.includes('Countdown')) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE task_sets_v28 (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        family_id     INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
        name          TEXT    NOT NULL,
        type          TEXT    NOT NULL DEFAULT 'Project' CHECK (type IN ('Award', 'Project', 'Countdown')),
        emoji         TEXT,
        description   TEXT    NOT NULL DEFAULT '',
        tags          TEXT    NOT NULL DEFAULT '[]',
        category      TEXT    NOT NULL DEFAULT '',
        ticket_reward INTEGER NOT NULL DEFAULT 0 CHECK (ticket_reward >= 0),
        is_active     INTEGER NOT NULL DEFAULT 1,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO task_sets_v28 (id, family_id, name, type, emoji, description, tags, category, ticket_reward, is_active, created_at)
        SELECT id, family_id, name, type, emoji, description, tags, category, ticket_reward, is_active, created_at FROM task_sets;
      DROP TABLE task_sets;
      ALTER TABLE task_sets_v28 RENAME TO task_sets;
      CREATE INDEX IF NOT EXISTS idx_task_sets_family ON task_sets(family_id);
    `);
    db.pragma('foreign_keys = ON');
  }

  // v29: repeat_count + limit_one_per_day on task_steps
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN repeat_count INTEGER NOT NULL DEFAULT 1`); } catch (_) {}
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN limit_one_per_day INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v30: instance column on task_step_completions (requires table recreate)
  const tscSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='task_step_completions'").get()?.sql || '';
  if (!tscSql.includes('instance')) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE task_step_completions_v30 (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        task_step_id    INTEGER NOT NULL REFERENCES task_steps(id) ON DELETE CASCADE,
        task_set_id     INTEGER NOT NULL REFERENCES task_sets(id) ON DELETE CASCADE,
        user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        instance        INTEGER NOT NULL DEFAULT 1,
        completed_at    TEXT    NOT NULL DEFAULT (datetime('now')),
        approval_status TEXT    DEFAULT NULL,
        UNIQUE(task_step_id, user_id, instance)
      );
      INSERT INTO task_step_completions_v30 (id, task_step_id, task_set_id, user_id, instance, completed_at, approval_status)
        SELECT id, task_step_id, task_set_id, user_id, 1, completed_at, approval_status
        FROM task_step_completions;
      DROP TABLE task_step_completions;
      ALTER TABLE task_step_completions_v30 RENAME TO task_step_completions;
      CREATE INDEX IF NOT EXISTS idx_task_step_completions_user ON task_step_completions(user_id, task_set_id);
    `);
    db.pragma('foreign_keys = ON');
  }

  // v31: require_input + input_prompt on task_steps, input_response on completions
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN require_input INTEGER NOT NULL DEFAULT 0`); } catch (_) {}
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN input_prompt TEXT NOT NULL DEFAULT ''`); } catch (_) {}
  try { db.exec(`ALTER TABLE task_step_completions ADD COLUMN input_response TEXT DEFAULT NULL`); } catch (_) {}

  // v32: display_mode on task_sets
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN display_mode TEXT NOT NULL DEFAULT 'list'`); } catch (_) {}

  // v33: image on task_steps
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN image TEXT DEFAULT NULL`); } catch (_) {}

  // v34: require_set_approval on users (text: 'none', 'step', 'set')
  try {
    db.exec(`ALTER TABLE users ADD COLUMN require_set_approval TEXT NOT NULL DEFAULT 'none'`);
  } catch (_) {
    const sample = db.prepare("SELECT typeof(require_set_approval) AS t FROM users LIMIT 1").get();
    if (sample && sample.t === 'integer') {
      db.exec(`UPDATE users SET require_set_approval = 'none' WHERE require_set_approval = 0 OR require_set_approval = ''`);
    }
  }

  // v35: completion_status on task_assignments
  try { db.exec(`ALTER TABLE task_assignments ADD COLUMN completion_status TEXT DEFAULT NULL`); } catch (_) {}

  // v36: bypass_currency_work on recurring_rules
  try { db.exec(`ALTER TABLE recurring_rules ADD COLUMN bypass_currency_work INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v37: trmnl_webhook_url on families
  try { db.exec(`ALTER TABLE families ADD COLUMN trmnl_webhook_url TEXT DEFAULT NULL`); } catch (_) {}

  // v38: is_admin on users (site-wide admin, not family role)
  try { db.exec(`ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v39: login_logs table for tracking login activity
  db.exec(`
    CREATE TABLE IF NOT EXISTS login_logs (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      family_id  INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_login_logs_family ON login_logs(family_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_login_logs_created ON login_logs(created_at)`);

  // v40: turns — named turn-tracking lists
  db.exec(`
    CREATE TABLE IF NOT EXISTS turns (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id  INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      name       TEXT    NOT NULL,
      filter     TEXT    NOT NULL DEFAULT 'all',
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_turns_family ON turns(family_id)`);

  // v41: turn_members — ordered participants in a turn
  db.exec(`
    CREATE TABLE IF NOT EXISTS turn_members (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      turn_id    INTEGER NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      position   INTEGER NOT NULL DEFAULT 0,
      is_current INTEGER NOT NULL DEFAULT 0
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_turn_members_turn ON turn_members(turn_id)`);

  // v42: excluded flag on turn_members
  try { db.exec(`ALTER TABLE turn_members ADD COLUMN excluded INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v43: visibility on turns — who sees it on their dashboard
  try { db.exec(`ALTER TABLE turns ADD COLUMN visibility TEXT NOT NULL DEFAULT 'everyone'`); } catch (_) {}

  // v45: claude_enabled on users (off by default)
  try { db.exec(`ALTER TABLE users ADD COLUMN claude_enabled INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v48: claude_time_limit in minutes (default 60)
  try { db.exec(`ALTER TABLE users ADD COLUMN claude_time_limit INTEGER NOT NULL DEFAULT 60`); } catch (_) {}

  // v49: daily usage tracking for Claude Code time limits
  db.exec(`
    CREATE TABLE IF NOT EXISTS claude_daily_usage (
      user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date      TEXT    NOT NULL,
      seconds_used INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, date)
    )
  `);

  // v52: claude_model per user (sonnet or opus)
  try { db.exec(`ALTER TABLE users ADD COLUMN claude_model TEXT NOT NULL DEFAULT 'sonnet'`); } catch (_) {}

  // v53: public_slug for app URLs (short random word per user)
  try { db.exec(`ALTER TABLE users ADD COLUMN public_slug TEXT`); } catch (_) {}
  try { db.exec(`CREATE UNIQUE INDEX idx_users_public_slug ON users(public_slug) WHERE public_slug IS NOT NULL`); } catch (_) {}

  // Backfill slugs for existing users who have claude_enabled
  {
    const words = [
      'fox','owl','elk','jay','ace','arc','bay','cub','dew','elm',
      'fin','gem','haze','ice','jet','koi','lark','mist','neon','opal',
      'pine','quill','reef','star','tide','vex','wolf','yak','zap','bolt',
      'cove','dart','echo','fern','glow','hawk','iris','jade','kelp','lynx',
      'moth','nova','onyx','puma','rift','sage','tusk','vale','wren','zinc',
    ];
    const needSlug = db.prepare('SELECT id FROM users WHERE public_slug IS NULL AND claude_enabled = 1').all();
    const existing = new Set(db.prepare('SELECT public_slug FROM users WHERE public_slug IS NOT NULL').all().map((r) => r.public_slug));
    for (const user of needSlug) {
      let slug;
      // Try a single word first, then word + number
      for (const w of words) {
        if (!existing.has(w)) { slug = w; break; }
      }
      if (!slug) {
        for (let i = 1; !slug; i++) {
          const candidate = words[Math.floor(Math.random() * words.length)] + i;
          if (!existing.has(candidate)) slug = candidate;
        }
      }
      existing.add(slug);
      db.prepare('UPDATE users SET public_slug = ? WHERE id = ?').run(slug, user.id);
    }
  }

  // v51: family-level Claude Code access gate
  try { db.exec(`ALTER TABLE families ADD COLUMN claude_access INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v50: key-value storage for kid apps
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_storage (
      owner_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      app_name  TEXT    NOT NULL,
      key       TEXT    NOT NULL,
      value     TEXT    NOT NULL DEFAULT '{}',
      updated_at TEXT   NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (owner_id, app_name, key)
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_app_storage_app ON app_storage(owner_id, app_name)`);

  // v46: app_metadata for kid-built apps
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_metadata (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      app_name    TEXT    NOT NULL,
      description TEXT    NOT NULL DEFAULT '',
      icon        TEXT,
      launches    INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, app_name)
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_app_metadata_user ON app_metadata(user_id)`);

  // v47: app_stars — users can star/favorite apps
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_stars (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      app_owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      app_name    TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, app_owner_id, app_name)
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_app_stars_user ON app_stars(user_id)`);

  // v44: turn_logs — history of completed turns
  db.exec(`
    CREATE TABLE IF NOT EXISTS turn_logs (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      turn_id    INTEGER NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_turn_logs_turn ON turn_logs(turn_id)`);

  // v48: chores_label — per-family display label for "Chores" (e.g. "Habits", "Tasks")
  try { db.exec(`ALTER TABLE families ADD COLUMN chores_label TEXT NOT NULL DEFAULT 'Chores'`); } catch (_) {}

  // v49: notify_mode on task_sets — parent inbox notification preference
  //   'off'           → no notifications (default, existing behavior)
  //   'each_step'     → inbox notification on every step completion
  //   'on_completion' → inbox notification when the final step closes the set
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN notify_mode TEXT NOT NULL DEFAULT 'off'`); } catch (_) {}

  // v50: inbox_notifications — read/dismiss-style notifications surfaced in
  // the parent inbox alongside pending approvals. Distinct from activity_feed
  // (audit log, not dismissible) and from pending-approval items (those are
  // a live query of *_status='pending'). A notification has a subject kid,
  // a title/body, and a dismissed_at timestamp that hides it from the inbox.
  db.exec(`
    CREATE TABLE IF NOT EXISTS inbox_notifications (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id       INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      subject_user_id INTEGER NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
      kind            TEXT    NOT NULL,
      title           TEXT    NOT NULL,
      body            TEXT    NOT NULL DEFAULT '',
      reference_type  TEXT,
      reference_id    INTEGER,
      dismissed_at    TEXT,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_inbox_notif_family_active ON inbox_notifications(family_id, dismissed_at)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_inbox_notif_subject ON inbox_notifications(subject_user_id)`);

  // v54: CuriosityUntamed badge library — badge metadata imported from badges.json
  db.exec(`
    CREATE TABLE IF NOT EXISTS badges (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      name             TEXT    NOT NULL,
      slug             TEXT    NOT NULL UNIQUE,
      category         TEXT    NOT NULL DEFAULT '',
      author           TEXT    NOT NULL DEFAULT '',
      image_file       TEXT,
      is_specific      INTEGER NOT NULL DEFAULT 0,
      note             TEXT,
      source_url       TEXT,
      level_opt_counts TEXT    NOT NULL DEFAULT '{}',
      is_active        INTEGER NOT NULL DEFAULT 1,
      created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_badges_category ON badges(category)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_badges_slug ON badges(slug)`);

  // v55: badge required steps per level (pre-stripped, flattened during import)
  db.exec(`
    CREATE TABLE IF NOT EXISTS badge_level_requirements (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      badge_id   INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      level      TEXT    NOT NULL,
      sort_order INTEGER NOT NULL,
      text       TEXT    NOT NULL
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_blr_badge ON badge_level_requirements(badge_id, level)`);

  // v56: badge optional requirements — shared pool per badge, kid picks N of them
  db.exec(`
    CREATE TABLE IF NOT EXISTS badge_optional_requirements (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      badge_id   INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      req_number INTEGER NOT NULL,
      text       TEXT    NOT NULL
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_bor_badge ON badge_optional_requirements(badge_id)`);

  // v57: per-user badge settings
  try { db.exec(`ALTER TABLE users ADD COLUMN badge_level TEXT DEFAULT NULL`); } catch (_) {}
  try { db.exec(`ALTER TABLE users ADD COLUMN max_active_badges INTEGER NOT NULL DEFAULT 3`); } catch (_) {}

  // v58: link task_sets to their source badge (NULL for non-badge sets)
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN badge_id INTEGER REFERENCES badges(id) ON DELETE SET NULL`); } catch (_) {}
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN badge_level TEXT`); } catch (_) {}

  // v59: mark optional steps and link them to their source optional requirement
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN is_optional INTEGER NOT NULL DEFAULT 0`); } catch (_) {}
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN badge_opt_req_id INTEGER REFERENCES badge_optional_requirements(id) ON DELETE SET NULL`); } catch (_) {}

  // v60: family-level "Use Badges" toggle — hides badge UI when disabled
  try { db.exec(`ALTER TABLE families ADD COLUMN use_badges INTEGER NOT NULL DEFAULT 1`); } catch (_) {}

  // v61: per-badge description (AI-generated, surfaced in browser/preview UI)
  try { db.exec(`ALTER TABLE badges ADD COLUMN description TEXT`); } catch (_) {}

  // v62: per-badge fallback emoji for image-less badges (AI-generated)
  try { db.exec(`ALTER TABLE badges ADD COLUMN emoji TEXT`); } catch (_) {}

  // v63: sets_steps_label — per-family display label for "Sets & Steps"
  try { db.exec(`ALTER TABLE families ADD COLUMN sets_steps_label TEXT NOT NULL DEFAULT 'Sets & Steps'`); } catch (_) {}

  // v64: CuriosityUntamed Awards — stored in same badges table with is_award flag.
  //   award_type   discriminates the completion rule (specific_badges, area_coverage,
  //                count_at_level, composite, task_list, manual)
  //   award_config JSON blob with type-specific config (badge name list, area list,
  //                target counts, step definitions, etc.) — read by award-detail UI
  //                and (later) by the auto-complete evaluator.
  try { db.exec(`ALTER TABLE badges ADD COLUMN is_award INTEGER NOT NULL DEFAULT 0`); } catch (_) {}
  try { db.exec(`ALTER TABLE badges ADD COLUMN award_type TEXT`); } catch (_) {}
  try { db.exec(`ALTER TABLE badges ADD COLUMN award_config TEXT`); } catch (_) {}
  try { db.exec(`CREATE INDEX IF NOT EXISTS idx_badges_is_award ON badges(is_award)`); } catch (_) {}

  // v65: per-task_set award_state — stores kid's choices for an enrolled award
  //   (e.g. which assigned badge satisfies each area in Discovery Award when
  //   multiple are enrolled). JSON blob, schema varies by award_type.
  try { db.exec(`ALTER TABLE task_sets ADD COLUMN award_state TEXT`); } catch (_) {}

  // v66: rename the 'Award' type to 'One-Off' so "Award" is free as a tag/category
  //   for CuriosityUntamed awards. Existing user-created Award-type task sets
  //   were always one-offs (single-shot, no daily reset); the new name is
  //   clearer for the parent-facing settings UI.
  //   SQLite doesn't support ALTER for CHECK constraints, so we rebuild the
  //   table (same pattern as v28). Also migrates badge/award enrollments that
  //   used category='Award' / tags=[] to the new convention.
  const taskSetsSqlV66 = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='task_sets'").get()?.sql || '';
  if (!taskSetsSqlV66.includes("'One-Off'")) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE task_sets_v66 (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        family_id     INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
        name          TEXT    NOT NULL,
        type          TEXT    NOT NULL DEFAULT 'Project' CHECK (type IN ('One-Off', 'Project', 'Countdown')),
        emoji         TEXT,
        description   TEXT    NOT NULL DEFAULT '',
        tags          TEXT    NOT NULL DEFAULT '[]',
        category      TEXT    NOT NULL DEFAULT '',
        ticket_reward INTEGER NOT NULL DEFAULT 0 CHECK (ticket_reward >= 0),
        is_active     INTEGER NOT NULL DEFAULT 1,
        created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
        display_mode  TEXT    NOT NULL DEFAULT 'list',
        notify_mode   TEXT    NOT NULL DEFAULT 'off',
        badge_id      INTEGER REFERENCES badges(id) ON DELETE SET NULL,
        badge_level   TEXT,
        award_state   TEXT
      );
      INSERT INTO task_sets_v66
        SELECT id, family_id, name,
               CASE WHEN type = 'Award' THEN 'One-Off' ELSE type END,
               emoji, description, tags, category, ticket_reward,
               is_active, created_at, display_mode, notify_mode, badge_id,
               badge_level, award_state
        FROM task_sets;
      DROP TABLE task_sets;
      ALTER TABLE task_sets_v66 RENAME TO task_sets;
      CREATE INDEX IF NOT EXISTS idx_task_sets_family ON task_sets(family_id);
    `);
    db.pragma('foreign_keys = ON');

    // Backfill: any task_sets that were enrolled CU awards (category='Award',
    // empty tags) now follow the badge convention: category='Curiosity',
    // tags=['Award']. This matches the new enrollment path in routes/badges.js.
    db.exec(`
      UPDATE task_sets
      SET category = 'Curiosity', tags = '["Award"]'
      WHERE category = 'Award' AND tags IN ('[]', '');
    `);
  }

  // v67: link task_steps to badges and badge categories. Lets award enrollments
  //   use the standard step infrastructure (instead of a custom JSON state
  //   blob) so awards render exactly like badges everywhere (kid view, admin
  //   /settings/tasks, completion history, etc.). Also backfills steps for
  //   any existing award enrollments that don't have them yet.
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN linked_badge_id INTEGER REFERENCES badges(id) ON DELETE SET NULL`); } catch (_) {}
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN linked_badge_category TEXT`); } catch (_) {}
  // v69 schema (added here so v67/v68 backfill+regen can populate it):
  //   per-step source level for cumulative award task-lists ('preschool', 'level1', …).
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN level TEXT`); } catch (_) {}

  // Backfill: generate task_steps for every active award task_set that has 0
  // active steps. Idempotent — skips task_sets that already have any steps.
  const awardEnrollmentsNeedingSteps = db.prepare(`
    SELECT ts.id AS task_set_id, ts.badge_level, b.award_type, b.award_config
    FROM task_sets ts
    JOIN badges b ON b.id = ts.badge_id
    WHERE ts.is_active = 1 AND b.is_award = 1
      AND NOT EXISTS (SELECT 1 FROM task_steps WHERE task_set_id = ts.id AND is_active = 1)
  `).all();
  if (awardEnrollmentsNeedingSteps.length > 0) {
    const insertStep = db.prepare(`
      INSERT INTO task_steps (task_set_id, name, description, sort_order, is_optional,
                              badge_opt_req_id, require_input, input_prompt,
                              linked_badge_id, linked_badge_category, level)
      VALUES (?, ?, '', ?, 0, NULL, ?, ?, ?, ?, ?)
    `);
    db.transaction(() => {
      for (const row of awardEnrollmentsNeedingSteps) {
        let cfg = {};
        try { cfg = JSON.parse(row.award_config || '{}'); } catch (_) {}
        const steps = generateAwardSteps(db, row.award_type, cfg, row.badge_level);
        let order = 0;
        for (const step of steps) {
          insertStep.run(row.task_set_id, step.name, order++, step.linked_badge_id, step.linked_badge_category, step.level);
        }
      }
    })();
  }

  // v71: per-user badge bookmarks — surface in the badge browser by sorting
  //   bookmarked badges to the top of the list. Composite primary key
  //   prevents duplicates; rows just hang around until the user un-bookmarks.
  db.exec(`
    CREATE TABLE IF NOT EXISTS badge_bookmarks (
      user_id    INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
      badge_id   INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, badge_id)
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_badge_bookmarks_user ON badge_bookmarks(user_id)`);

  // v72: track when each badge was scraped so the "New" filter in the badge
  //   browser can highlight the most recent batch. Backfilled to the original
  //   scrape date (2026-03-04, from CuriosityUntamed/badges.json metadata) for
  //   the 751 badges we imported pre-tracking. Future runs of importBadges.js
  //   write `datetime('now')` on insert/update. The filter shows badges whose
  //   `scraped_at` equals MAX(scraped_at) across the table — so it's always
  //   "the latest batch," whatever that is.
  try { db.exec(`ALTER TABLE badges ADD COLUMN scraped_at TEXT`); } catch (_) {}
  db.exec(`UPDATE badges SET scraped_at = '2026-03-04' WHERE scraped_at IS NULL AND is_award = 0`);
  // Awards were imported separately on 2026-05-24 via importAwards.js
  db.exec(`UPDATE badges SET scraped_at = '2026-05-24' WHERE scraped_at IS NULL AND is_award = 1`);

  // v73: per-step user-chosen badge link. Award steps with
  //   `linked_badge_category` previously auto-picked the kid's highest-
  //   progress enrolled badge in that category — which goes wrong when (a)
  //   the category is too broad (STEAM's "Man Made Wonders" inside Discover
  //   Knowledge) or (b) two rows in the same category got the same badge
  //   name. This column lets the kid (or a parent) explicitly link a badge
  //   to the step; the server prefers the stored link over the auto-pick
  //   when populating enrichment.
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN linked_task_set_id INTEGER REFERENCES task_sets(id) ON DELETE SET NULL`); } catch (_) {}

  // v74: per-level optional pool. Most CU badges share one Optional
  //   Requirements list — NULL here means "available at any level the kid
  //   reaches." A few (Math, possibly others) embed their non-starred
  //   items inline within each level section, giving each level its own
  //   unique set; the parser tags those rows with the level they came from
  //   so the picker only offers level-appropriate options.
  try { db.exec(`ALTER TABLE badge_optional_requirements ADD COLUMN level TEXT`); } catch (_) {}

  // v70: archive a task assignment without losing its data. Set the timestamp
  //   to hide the assignment from the kid's main list; clear to restore. The
  //   row's is_active stays 1; the existing soft-delete via is_active=0 is
  //   kept for explicit "remove" actions.
  try { db.exec(`ALTER TABLE task_assignments ADD COLUMN archived_at TEXT`); } catch (_) {}

  // v75: per-assignment pin flag. Pinned task sets float to the top of the
  //   kid's lists (main /tasks page for loose sets, group pages for badges/
  //   awards). Independent of archive — a pinned set that gets archived
  //   keeps the pin so unarchiving restores its top-of-list position.
  try { db.exec(`ALTER TABLE task_assignments ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0`); } catch (_) {}

  // v76: per-user mobile-bottom-bar layout. JSON string `{"primary":[key,...]}`
  //   ordered list of item keys (e.g. "dashboard", "inbox", "overview") that
  //   occupy the primary slots in the floating menubar. NULL = use defaults
  //   for the user's role. Self-healing: keys that no longer apply (feature
  //   flag toggled off) just drop out of the primary list at render time.
  try { db.exec(`ALTER TABLE users ADD COLUMN menubar_layout TEXT`); } catch (_) {}

  // v77: per-kid parent-notification mode for Curiosity badges/awards.
  //   'off' | 'each_step' | 'on_completion' — same vocabulary as
  //   task_sets.notify_mode, but applied to every Curiosity badge/award the kid
  //   works on (their enrolled task_sets have badge_id set). Regular task_sets
  //   keep using their own notify_mode.
  try { db.exec(`ALTER TABLE users ADD COLUMN badge_notify_mode TEXT NOT NULL DEFAULT 'off'`); } catch (_) {}

  // v78: optional `detail` blob on inbox notifications — extra context shown
  //   when a parent expands a notification row (e.g. the kid's typed input
  //   response for a step). NULL for notifications with no extra detail.
  try { db.exec(`ALTER TABLE inbox_notifications ADD COLUMN detail TEXT`); } catch (_) {}

  // v79: backfill `detail` for notifications created before v78 shipped. Match
  //   each task_step/task_set notification to the kid's most recent completion
  //   in that task_set whose step name appears in the notification title and
  //   that carries an input_response. Idempotent (only touches NULL detail).
  try {
    db.exec(`
      UPDATE inbox_notifications AS n
      SET detail = (
        SELECT c.input_response
        FROM task_step_completions c
        JOIN task_steps s ON s.id = c.task_step_id
        WHERE c.task_set_id = n.reference_id
          AND c.user_id = n.subject_user_id
          AND c.input_response IS NOT NULL
          AND instr(n.title, s.name) > 0
        ORDER BY c.completed_at DESC
        LIMIT 1
      )
      WHERE n.detail IS NULL
        AND n.reference_type = 'task_set'
        AND n.kind IN ('task_step', 'task_set')
    `);
  } catch (_) {}

  // v80: short_text — an optional one-line summary of a long requirement/optional.
  //   The original `text` stays the source of truth; `short_text` is NULL for
  //   steps short enough to read inline (<=20 words) and is filled by an AI
  //   summarization pass for longer ones. Enrollment uses `short_text || text`
  //   as the task_step name (one-liner) and stores the full `text` as the
  //   task_step description (focus-mode / details view). Reversible: clearing
  //   short_text reverts to showing the full text.
  try { db.exec(`ALTER TABLE badge_level_requirements    ADD COLUMN short_text TEXT`); } catch (_) {}
  try { db.exec(`ALTER TABLE badge_optional_requirements ADD COLUMN short_text TEXT`); } catch (_) {}

  // v68: re-generate award task_steps for any enrollment that hasn't been
  //   started yet. The earlier v67 backfill used cumulative steps (all levels
  //   up through the kid's level); the corrected logic shows only the kid's
  //   own level since each level's data already includes a "Complete all
  //   [prior level] requirements" step. Runs every migration cycle but is a
  //   no-op once a kid has any completion against the task set.
  const awardSetsToRegen = db.prepare(`
    SELECT ts.id AS task_set_id, ts.badge_level, b.award_type, b.award_config,
           (SELECT COUNT(*) FROM task_steps WHERE task_set_id = ts.id AND is_active = 1) AS step_count
    FROM task_sets ts
    JOIN badges b ON b.id = ts.badge_id
    WHERE ts.is_active = 1 AND b.is_award = 1
      AND NOT EXISTS (SELECT 1 FROM task_step_completions WHERE task_set_id = ts.id)
  `).all();
  if (awardSetsToRegen.length > 0) {
    const insertStep = db.prepare(`
      INSERT INTO task_steps (task_set_id, name, description, sort_order, is_optional,
                              badge_opt_req_id, require_input, input_prompt,
                              linked_badge_id, linked_badge_category, level)
      VALUES (?, ?, '', ?, 0, NULL, 0, '', ?, ?, ?)
    `);
    const deleteSteps  = db.prepare(`DELETE FROM task_steps WHERE task_set_id = ?`);
    const fetchExisting = db.prepare(`
      SELECT name, sort_order, linked_badge_id, linked_badge_category, level
      FROM task_steps WHERE task_set_id = ? AND is_active = 1 ORDER BY sort_order ASC, id ASC
    `);
    db.transaction(() => {
      for (const row of awardSetsToRegen) {
        let cfg = {};
        try { cfg = JSON.parse(row.award_config || '{}'); } catch (_) {}
        const newSteps = generateAwardSteps(db, row.award_type, cfg, row.badge_level);
        // Idempotency: skip if existing steps already match (name + level +
        // linkage). Avoids needless delete+reinsert noise on every server start.
        const existing = fetchExisting.all(row.task_set_id);
        const matches = existing.length === newSteps.length &&
          existing.every((e, i) =>
            e.name === newSteps[i].name &&
            (e.level || null) === (newSteps[i].level || null) &&
            (e.linked_badge_id || null) === (newSteps[i].linked_badge_id || null) &&
            (e.linked_badge_category || null) === (newSteps[i].linked_badge_category || null)
          );
        if (matches) continue;
        deleteSteps.run(row.task_set_id);
        let order = 0;
        for (const step of newSteps) {
          // Unlinked steps are real activities and ask for an answer, exactly
          // like badge steps. Linked ones auto-complete, so they don't.
          const isLinked = !!step.linked_badge_id || !!step.linked_badge_category;
          insertStep.run(
            row.task_set_id, step.name, order++,
            isLinked ? 0 : 1,
            isLinked ? '' : 'How did you complete this step?',
            step.linked_badge_id, step.linked_badge_category, step.level,
          );
        }
      }
    })();
  }

  // v81: per-(user, step) working notes — a persistent scratchpad ("general
  //   notes", e.g. research) plus a draft answer, both saved on blur and
  //   independent of completion. The committed answer still lives in
  //   task_step_completions.input_response; this table holds notes/drafts that
  //   exist before (and persist after) completion.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS user_step_notes (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        task_set_id    INTEGER NOT NULL REFERENCES task_sets(id) ON DELETE CASCADE,
        task_step_id   INTEGER NOT NULL REFERENCES task_steps(id) ON DELETE CASCADE,
        general_notes  TEXT NOT NULL DEFAULT '',
        response_draft TEXT NOT NULL DEFAULT '',
        updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(user_id, task_step_id)
      );
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_user_step_notes_set ON user_step_notes(user_id, task_set_id)`);
  } catch (_) {}

  // v82: per-(user, task_set) manual step order. Lets each kid arrange their
  //   badge/award steps in a custom order that follows them across every device
  //   they're signed in on (and that a parent sees when viewing the kid's
  //   badge). `position` is an absolute ordering across the set's steps; the
  //   client only ever reorders within a group (required / each award level /
  //   optional picks), but stores the full ordering so positions stay stable.
  //   Absence of rows = fall back to task_steps.sort_order (the default order).
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS user_task_step_order (
        user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        task_set_id  INTEGER NOT NULL REFERENCES task_sets(id) ON DELETE CASCADE,
        task_step_id INTEGER NOT NULL REFERENCES task_steps(id) ON DELETE CASCADE,
        position     INTEGER NOT NULL,
        PRIMARY KEY (user_id, task_set_id, task_step_id)
      );
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_user_task_step_order_set ON user_task_step_order(user_id, task_set_id)`);
  } catch (_) {}

  // v83: per-step subtasks — a small parent-managed checklist attached to a
  //   step, SHARED across every user who has that step (badges are per-kid, so
  //   the shared identity is a `group_key` = badge:<badge_id>:<r|o><sortOrder|optReqId>
  //   for badge steps, or set:<task_set_id>:<sort_order> for a regular shared
  //   set). The subtask definitions are shared; only WHICH ones a user has
  //   checked off is per-user (step_subtask_completions). Parents add/delete;
  //   anyone can check off.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS step_subtasks (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        group_key  TEXT NOT NULL,
        name       TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_step_subtasks_group ON step_subtasks(group_key)`);
    db.exec(`
      CREATE TABLE IF NOT EXISTS step_subtask_completions (
        subtask_id   INTEGER NOT NULL REFERENCES step_subtasks(id) ON DELETE CASCADE,
        user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        completed_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (subtask_id, user_id)
      );
    `);
  } catch (_) {}

  // v84: per-family pins for the Shared progress view. `kind` is 'badge' (ref_id
  //   = badge_id) or 'set' (ref_id = task_set_id). Pinned items sort to the top
  //   of /tasks/shared as full cards; unpinned ones show in a compact grid.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS shared_task_set_pins (
        family_id  INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
        kind       TEXT NOT NULL,
        ref_id     INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (family_id, kind, ref_id)
      );
    `);
  } catch (_) {}

  // v85: device_tokens — credentials for wearable / embedded read clients (the
  //   Garmin "FamDash" app), separate from the JWT login flow. The token's value
  //   is the credential; only its sha-256 hash is stored. user_id NULL + scope
  //   'read' = family-wide read access (Phase 1). Per-user write tokens
  //   (user_id set, scope 'read,write') are the planned Phase 2 path.
  db.exec(`
    CREATE TABLE IF NOT EXISTS device_tokens (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id    INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      user_id      INTEGER          REFERENCES users(id)    ON DELETE CASCADE,
      token_hash   TEXT    NOT NULL UNIQUE,
      scope        TEXT    NOT NULL DEFAULT 'read',
      label        TEXT    NOT NULL DEFAULT '',
      last_used_at TEXT,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      revoked_at   TEXT
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_device_tokens_family ON device_tokens(family_id)`);

  // v86: AI tutor — one conversation per (user, task_step).
  //
  //   ai_threads     the conversation, keyed on the step the kid is working on.
  //                  Context is never guessed: it's the badge, the step text and
  //                  the badge level (which maps to an age band).
  //   ai_messages    turns. `kind` distinguishes normal chat from an
  //                  answer_review (the kid's own draft, quoted) and a handoff
  //                  (arrived here from another badge's thread). `chips` is the
  //                  JSON array of follow-up questions offered after this turn.
  //   ai_kid_context a rolling summary of what a kid has been curious about,
  //                  injected into every thread's system prompt. This is what
  //                  carries continuity across badges without a floating window.
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_threads (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         INTEGER NOT NULL REFERENCES users(id)      ON DELETE CASCADE,
      task_step_id    INTEGER NOT NULL REFERENCES task_steps(id) ON DELETE CASCADE,
      task_set_id     INTEGER NOT NULL REFERENCES task_sets(id)  ON DELETE CASCADE,
      badge_level     TEXT,
      step_text       TEXT    NOT NULL DEFAULT '',
      mode            TEXT,
      trail           TEXT    NOT NULL DEFAULT '[]',
      created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      last_message_at TEXT    NOT NULL DEFAULT (datetime('now')),
      message_count   INTEGER NOT NULL DEFAULT 0,
      summarized_at   TEXT,
      UNIQUE(user_id, task_step_id)
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_ai_threads_user ON ai_threads(user_id, last_message_at DESC)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_ai_threads_set  ON ai_threads(task_set_id)`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_messages (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id   INTEGER NOT NULL REFERENCES ai_threads(id) ON DELETE CASCADE,
      role        TEXT    NOT NULL CHECK (role IN ('kid', 'ai')),
      kind        TEXT    NOT NULL DEFAULT 'chat' CHECK (kind IN ('chat', 'answer_review', 'handoff')),
      text        TEXT    NOT NULL,
      chips       TEXT    NOT NULL DEFAULT '[]',
      cross_badge TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
    )
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_ai_messages_thread ON ai_messages(thread_id, id)`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_kid_context (
      user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      summary    TEXT NOT NULL DEFAULT '',
      topics     TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // v87: per-requirement AI mode + opening question, filled in by the offline
  //   classification pass (server/scripts/classifyBadgeSteps.js) so the tutor
  //   opens with something specific instead of a generic greeting.
  for (const t of ['badge_level_requirements', 'badge_optional_requirements']) {
    try { db.exec(`ALTER TABLE ${t} ADD COLUMN ai_mode TEXT`); } catch (_) {}
    try { db.exec(`ALTER TABLE ${t} ADD COLUMN ai_opener TEXT`); } catch (_) {}
    try { db.exec(`ALTER TABLE ${t} ADD COLUMN ai_classified_at TEXT`); } catch (_) {}
  }

  // v88: per-user AI tutor switch (off by default — a parent turns it on per
  //   kid, same shape as claude_enabled), and thread flagging so a conversation
  //   that goes somewhere worrying surfaces to a parent instead of the model
  //   quietly trying to counsel a child.
  // v89: did the kid tap a suggested follow-up, or type this themselves? Worth
  //   distinguishing — a thread of nothing but chip taps is the tutor leading,
  //   and a typed question is the kid actually reaching for something. Null on
  //   rows written before this shipped; the read path infers those by matching
  //   the text against the previous message's chips.
  try { db.exec(`ALTER TABLE ai_messages ADD COLUMN source TEXT`); } catch (_) {}

  // v93: phrases in an AI reply the child can tap to have explained. Chosen by
  //   the model as it writes (it knows what it just introduced and what reading
  //   level it was aiming at) rather than guessed client-side, where any
  //   heuristic underlines "Where" and misses "biosignature".
  try { db.exec(`ALTER TABLE ai_messages ADD COLUMN terms TEXT NOT NULL DEFAULT '[]'`); } catch (_) {}

  // v94: who actually typed a turn. A parent sitting WITH their kid can drive
  //   the conversation ("I'm here with them"), and the thread still belongs to
  //   the kid — but the transcript shouldn't quietly present a parent's
  //   question as the child's, and the "N asked" figure is only meaningful if
  //   it counts the kid reaching. NULL means the thread's owner, which is what
  //   every row written before this is.
  try { db.exec(`ALTER TABLE ai_messages ADD COLUMN author_id INTEGER REFERENCES users(id)`); } catch (_) {}

  // Backfill any kid turn still missing a source: walk each thread in order and
  // mark it 'chip' when the text matches a follow-up the tutor had just
  // offered, 'typed' otherwise. Guarded on the data rather than on the ALTER
  // succeeding, so it also repairs a database where the column was added before
  // this backfill existed. Self-limiting — once there are no nulls it no-ops.
  try {
    const pending = db.prepare(
      `SELECT COUNT(*) AS n FROM ai_messages WHERE role = 'kid' AND kind = 'chat' AND source IS NULL`,
    ).get().n;
    if (pending > 0) {
      const rows = db.prepare(
        `SELECT id, thread_id, role, kind, text, chips, source FROM ai_messages ORDER BY thread_id, id`,
      ).all();
      const setSource = db.prepare(`UPDATE ai_messages SET source = ? WHERE id = ?`);
      db.transaction(() => {
        let thread = null;
        let offered = [];
        for (const m of rows) {
          if (m.thread_id !== thread) { thread = m.thread_id; offered = []; }
          if (m.role === 'kid' && m.kind === 'chat' && !m.source) {
            setSource.run(offered.includes(m.text) ? 'chip' : 'typed', m.id);
          }
          if (m.role === 'ai') offered = JSON.parse(m.chips || '[]');
        }
      })();
    }
  } catch (_) {}

  try { db.exec(`ALTER TABLE users ADD COLUMN ai_tutor_enabled INTEGER NOT NULL DEFAULT 0`); } catch (_) {}
  try { db.exec(`ALTER TABLE ai_threads ADD COLUMN flagged_at TEXT`); } catch (_) {}
  try { db.exec(`ALTER TABLE ai_threads ADD COLUMN flag_reason TEXT`); } catch (_) {}
  try { db.exec(`ALTER TABLE ai_threads ADD COLUMN flag_seen_at TEXT`); } catch (_) {}

  // v90: severity on a flag. 'urgent' = a parent should know today (self-harm,
  //   harm to others, abuse, being bullied, anything sexual involving them);
  //   'heads_up' = worth knowing, not an emergency (asked about sex, drugs,
  //   swearing, being unkind to another child). Conflating the two would train
  //   a parent to ignore the alert. Existing flags predate the split and were
  //   raised under the urgent-only definition.
  try { db.exec(`ALTER TABLE ai_threads ADD COLUMN flag_level TEXT`); } catch (_) {}

  // v91: super-admin gates on features that cost money or carry real
  //   responsibility. Registration is open, so anything a self-signed-up family
  //   can switch on for themselves is effectively public.
  //
  //   badges_access   — may this family use Curiosity Untamed at all. Distinct
  //                     from `use_badges`, which stays a parent's own show/hide
  //                     preference; the effective answer is both together.
  //   ai_tutor_access — may this family use the badge-step AI tutor, which
  //                     spends OUR Anthropic key. Per-user `ai_tutor_enabled`
  //                     is still the parent's choice within an allowed family.
  //
  //   Both default 0 for new families. Existing families are backfilled to
  //   whatever they're already doing, so this closes the door going forward
  //   without pulling a working feature out from under anyone.
  // v92: award activity steps ask for a written answer, like badge steps do.
  //   Awards were generated with require_input = 0 across the board, which made
  //   them a checklist you tick rather than work you did. Only UNLINKED steps
  //   change — a linked "Earn the Mathematics badge" step auto-completes and
  //   can't be toggled by hand, so an answer box there would be nonsense.
  //   Self-limiting: once there are none left to fix it no-ops.
  try {
    db.exec(`
      UPDATE task_steps
         SET require_input = 1,
             input_prompt  = 'How did you complete this step?'
       WHERE require_input = 0
         AND linked_badge_id IS NULL
         AND linked_badge_category IS NULL
         AND task_set_id IN (
           SELECT ts.id FROM task_sets ts
             JOIN badges b ON b.id = ts.badge_id
            WHERE b.is_award = 1
         )
    `);
  } catch (_) {}

  try { db.exec(`ALTER TABLE families ADD COLUMN badges_access INTEGER NOT NULL DEFAULT 0`); } catch (_) {}
  try { db.exec(`ALTER TABLE families ADD COLUMN ai_tutor_access INTEGER NOT NULL DEFAULT 0`); } catch (_) {}
  try {
    const needsBackfill = db.prepare(
      `SELECT COUNT(*) AS n FROM families WHERE badges_access = 0 AND use_badges = 1`,
    ).get().n;
    if (needsBackfill > 0) {
      db.exec(`UPDATE families SET badges_access = 1 WHERE use_badges = 1`);
      db.exec(`
        UPDATE families SET ai_tutor_access = 1
         WHERE id IN (SELECT DISTINCT family_id FROM users WHERE ai_tutor_enabled = 1)
      `);
    }
  } catch (_) {}
  try { db.exec(`UPDATE ai_threads SET flag_level = 'urgent' WHERE flagged_at IS NOT NULL AND flag_level IS NULL`); } catch (_) {}

  // A written recap of the conversation, generated once it has gone quiet (or
  // the step was completed) and shown on the Wonders page in place of the raw
  // topic trail. `recap_at` older than `last_message_at` means the conversation
  // carried on afterwards and the recap needs rewriting.
  try { db.exec(`ALTER TABLE ai_threads ADD COLUMN recap TEXT`); } catch (_) {}
  try { db.exec(`ALTER TABLE ai_threads ADD COLUMN recap_at TEXT`); } catch (_) {}

  // v93: guest workshop mode — a temporary Claude Code terminal at /apps/build
  // that visiting kids reach with a passcode, no account. One row per family;
  // `expires_at` is epoch ms and is checked on EVERY request, so letting the
  // window lapse revokes access even for someone holding a valid token.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS guest_access (
        family_id     INTEGER PRIMARY KEY REFERENCES families(id) ON DELETE CASCADE,
        enabled       INTEGER NOT NULL DEFAULT 0,
        passcode_hash TEXT,
        expires_at    INTEGER,
        updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);
  } catch (_) {}

  // One row per guest who has ever signed in, keyed by the slug of their first
  // name — that slug is also their folder inside the shared workspace, so a kid
  // who reconnects (or reloads) lands back in the work they already did.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS guest_sessions (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        family_id  INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
        name       TEXT NOT NULL,
        slug       TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen  TEXT
      )
    `);
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_guest_sessions_family_slug ON guest_sessions(family_id, slug)`);
  } catch (_) {}


  // v95: weekly "assignments" -- a chore a kid is in charge of for the week.
  // Deliberately NOT a daily chore: no chore_logs row, no ticket payout, no
  // days_of_week, no completion state. It is pure ownership, and it stays put
  // until a parent moves it. user_id NULL means the assignment is sitting in
  // the unassigned pool; ON DELETE SET NULL returns it there if a kid is
  // removed, rather than silently deleting the parent's chore definition.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS assignments (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        family_id  INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
        name       TEXT    NOT NULL,
        user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active  INTEGER NOT NULL DEFAULT 1,
        created_at TEXT    NOT NULL DEFAULT (datetime('now'))
      )
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_assignments_family ON assignments(family_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_assignments_user ON assignments(user_id)`);
  } catch (_) {}


  // v96: rotation on an assignment -- 'none' | 'daily' | 'weekly'. Weekly flips
  // at Sunday 00:00. rotation_anchor is the period the current user_id is
  // correct for; services/assignmentRotation.js advances lazily on read, so a
  // server that was off at midnight still lands on the right kid.
  try { db.exec(`ALTER TABLE assignments ADD COLUMN rotation TEXT NOT NULL DEFAULT 'none'`); } catch (_) {}
  try { db.exec(`ALTER TABLE assignments ADD COLUMN rotation_anchor TEXT`); } catch (_) {}


  // v97: who takes part in assignments. NULL means "decide by role" -- kids in,
  // grown-ups out -- so a newly added kid is included automatically and a newly
  // added parent is not, without anyone touching this column. An explicit 0/1
  // overrides that, which is what the People toggle on /settings/assignments
  // writes. Deliberately NOT chores_enabled: a parent who does daily chores was
  // being pulled into assignments by that flag, which is the bug this fixes.
  try { db.exec(`ALTER TABLE users ADD COLUMN assignments_enabled INTEGER`); } catch (_) {}


  // v98: goals accounts. A 'goals' account holds money the kid has earmarked,
  // partitioned into goals rows; the account balance stays the single source of
  // truth for how much money exists, and unassigned = balance - SUM(saved).
  //
  // Two settings the parent fixes at creation and the kid lives with:
  // interest_bp (basis points, 200 = 2%) paid every interest_period on the
  // LOWEST balance the account hit during that period, and cooldown_seconds,
  // the wait before money that leaves a goal EARLY actually lands.
  //
  // interest_anchor names the period interest was last settled for; low_water_cents
  // is the running minimum inside the open period. Both are advanced lazily on
  // read (goalsService), the same way recurring rules and assignment rotation
  // work here -- a box that was off on Sunday still pays the right interest.
  //
  // SQLite cannot ALTER a CHECK constraint, so admitting 'goals' as an account
  // type means rebuilding the table, exactly as v8 did for tithing->charity.
  const accountsDdl = db.prepare(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'accounts'`
  ).get()?.sql || '';
  if (!accountsDdl.includes("'goals'")) {
    db.pragma('foreign_keys = OFF');
    db.exec(`DROP TABLE IF EXISTS accounts_v98`);
    db.exec(`
      CREATE TABLE accounts_v98 (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name             TEXT    NOT NULL,
        type             TEXT    NOT NULL CHECK (type IN ('main', 'savings', 'charity', 'custom', 'goals')),
        balance_cents    INTEGER NOT NULL DEFAULT 0,
        is_active        INTEGER NOT NULL DEFAULT 1,
        sort_order       INTEGER NOT NULL DEFAULT 0,
        created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
        interest_bp      INTEGER NOT NULL DEFAULT 0,
        interest_period  TEXT    NOT NULL DEFAULT 'week' CHECK (interest_period IN ('week', 'month')),
        interest_anchor  TEXT,
        low_water_cents  INTEGER,
        cooldown_seconds INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO accounts_v98
        (id, user_id, name, type, balance_cents, is_active, sort_order, created_at)
        SELECT id, user_id, name, type, balance_cents, is_active, sort_order, created_at
        FROM accounts;
      DROP TABLE accounts;
      ALTER TABLE accounts_v98 RENAME TO accounts;
      CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);
    `);
    db.pragma('foreign_keys = ON');
  }

  // v98b: 'interest' as a transaction type of its own. It could have ridden on
  // 'deposit' with a description, but the whole point of this account is to
  // teach what interest IS -- lumping it in with allowance in the kid's ledger
  // would hide the one line they should notice. Another CHECK, another rebuild.
  const txDdl = db.prepare(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'transactions'`
  ).get()?.sql || '';
  if (!txDdl.includes("'interest'")) {
    db.pragma('foreign_keys = OFF');
    db.exec(`DROP TABLE IF EXISTS transactions_v98`);
    db.exec(`
      CREATE TABLE transactions_v98 (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id         INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        amount_cents       INTEGER NOT NULL,
        type               TEXT    NOT NULL CHECK (type IN (
                             'deposit', 'withdraw', 'transfer_in', 'transfer_out',
                             'allowance', 'manual_adjustment', 'interest'
                           )),
        description        TEXT    NOT NULL DEFAULT '',
        linked_account_id  INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
        created_by_user_id INTEGER NOT NULL REFERENCES users(id),
        created_at         TEXT    NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO transactions_v98
        SELECT id, account_id, amount_cents, type, description,
               linked_account_id, created_by_user_id, created_at
        FROM transactions;
      DROP TABLE transactions;
      ALTER TABLE transactions_v98 RENAME TO transactions;
      CREATE INDEX IF NOT EXISTS idx_transactions_account    ON transactions(account_id);
      CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);
    `);
    db.pragma('foreign_keys = ON');
  }

  // v98c: the goals themselves, and the escrow row for money on its way out.
  //
  // pending_transfers holds money that has ALREADY left from_account (debited
  // at request time, with its transfer_out row in the ledger) and has not yet
  // landed. Debiting up front is what stops the same dollars being spent twice
  // while the cooling-off period runs; cancelling credits them back.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS goals (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id   INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        name         TEXT    NOT NULL,
        target_cents INTEGER NOT NULL,
        saved_cents  INTEGER NOT NULL DEFAULT 0,
        target_date  TEXT,
        status       TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released')),
        sort_order   INTEGER NOT NULL DEFAULT 0,
        reached_at   TEXT,
        released_at  TEXT,
        created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
      )
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_goals_account ON goals(account_id)`);
  } catch (_) {}

  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS pending_transfers (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        from_account_id    INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        to_account_id      INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        from_goal_id       INTEGER REFERENCES goals(id) ON DELETE SET NULL,
        amount_cents       INTEGER NOT NULL,
        description        TEXT    NOT NULL DEFAULT '',
        execute_at         TEXT    NOT NULL,
        created_by_user_id INTEGER NOT NULL REFERENCES users(id),
        created_at         TEXT    NOT NULL DEFAULT (datetime('now'))
      )
    `);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_pending_transfers_from ON pending_transfers(from_account_id)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_pending_transfers_to   ON pending_transfers(to_account_id)`);
  } catch (_) {}


  // v99: a goals account can never hold less than nothing.
  //
  // The routes already refuse every way of getting there, but "goals cannot go
  // negative" is a property of the data, not of anyone remembering to check --
  // and the debit that slipped through was in recurringRuleService, which no
  // route guard covers. A CHECK makes the whole class of bug loud rather than
  // silent: any future path that tries it throws and rolls back, instead of
  // leaving goals on the page claiming money the account no longer has.
  //
  // Other account types are deliberately NOT constrained: a parent is allowed to
  // overdraw those on purpose.
  // v100: remember the weekly figure the kid actually chose.
  //
  // The goal stores a target DATE, and a per-week amount recomputed from it
  // drifts: $10 a week against $39 remaining rounds to 4 weeks, which reads
  // back as $9.75. Close enough for pacing, wrong enough to contradict the
  // slider the kid just dragged. NULL on older goals, which fall back to the
  // derived figure.
  try { db.exec(`ALTER TABLE goals ADD COLUMN weekly_cents INTEGER`); } catch (_) {}

  const accountsCheck = db.prepare(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'accounts'`
  ).get()?.sql || '';
  if (!accountsCheck.includes('goals_never_negative')) {
    // Refuse to add the constraint over data that already violates it -- the
    // rebuild's INSERT would fail and take the database with it. Clamping the
    // balance instead would silently invent or destroy money, which is worse
    // than carrying on unconstrained and saying so.
    const offenders = db.prepare(
      `SELECT COUNT(*) AS n FROM accounts WHERE type = 'goals' AND balance_cents < 0`
    ).get().n;
    if (offenders > 0) {
      console.warn(
        `[migrations] v99 skipped: ${offenders} goals account(s) already hold a negative `
        + 'balance. Fix those balances, then restart to apply the constraint.',
      );
    } else {
      db.pragma('foreign_keys = OFF');
      db.exec(`DROP TABLE IF EXISTS accounts_v99`);
      db.exec(`
        CREATE TABLE accounts_v99 (
          id               INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name             TEXT    NOT NULL,
          type             TEXT    NOT NULL CHECK (type IN ('main', 'savings', 'charity', 'custom', 'goals')),
          balance_cents    INTEGER NOT NULL DEFAULT 0,
          is_active        INTEGER NOT NULL DEFAULT 1,
          sort_order       INTEGER NOT NULL DEFAULT 0,
          created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
          interest_bp      INTEGER NOT NULL DEFAULT 0,
          interest_period  TEXT    NOT NULL DEFAULT 'week' CHECK (interest_period IN ('week', 'month')),
          interest_anchor  TEXT,
          low_water_cents  INTEGER,
          cooldown_seconds INTEGER NOT NULL DEFAULT 0,
          CONSTRAINT goals_never_negative CHECK (type != 'goals' OR balance_cents >= 0)
        );
        INSERT INTO accounts_v99 SELECT * FROM accounts;
        DROP TABLE accounts;
        ALTER TABLE accounts_v99 RENAME TO accounts;
        CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);
      `);
      db.pragma('foreign_keys = ON');
    }
  }

  // v100: bring the Woodworking badge (CU, by Doreen Olson) up to the edition
  //   now published. Our rows came from the 2026-03-04 scrape, when the page
  //   still used CU's old per-level layout: each level restated the one before
  //   ("Do Preschool requirements 1 & 2. Find ten things…", "Do Level 2 #1…",
  //   and at Level 5 "Do Eagle requirements 1 & 2 & 3" — Eagle being Level 4).
  //   stripLevelRef in importBadges.js removes the simple forms of those
  //   references but not these, so once enrollment flattens every level up to
  //   the kid's own, a Level 5 task set came out as 17 steps that point at each
  //   other.
  //
  //   CU has since rewritten the badge into its current layout: one flat list
  //   of 20, where the level decides how many of #1-7 are required and how many
  //   to pick from the rest. This applies that edition — 7 required rows, the
  //   new #6 capstone included, and pick counts 1/2/3/4/5/7.
  //
  //   The optional TEXT did not change between editions, only its numbering,
  //   so those rows are renumbered in place (+4) to keep
  //   badge_optional_requirements.id stable — task_steps FK to it. Required
  //   rows carry no FK (enrollment copies their text), so they are replaced
  //   outright. Existing enrollments keep the steps they were created with;
  //   only new enrollments pick up the current ladder.
  const wood = db.prepare(`SELECT id FROM badges WHERE slug = 'woodworking-badge'`).get();
  if (wood) {
    const isBroken = db.prepare(
      `SELECT COUNT(*) AS n FROM badge_level_requirements
        WHERE badge_id = ? AND text LIKE '%Eagle requirements%'`
    ).get(wood.id).n > 0;
    if (isBroken) {
      const REQUIRED = [
        ['preschool', 0, 'What is woodworking? What are some things that woodworkers would make? Find three pictures of something a woodworker made. These can be anything from bookshelves to jewelry boxes.', 'Learn what woodworking is and find examples'],
        ['preschool', 1, 'Look at three different types of wood i.e: oak, pine, cherry. Be able to identify a knot in a piece of wood.', 'Compare three woods and spot a knot'],
        ['level1', 2, 'Be able to identify the following tools: hand saw, combination square, C-clamp, sawhorse, claw hammer, plane, file, hand drill, nails, screws, and sandpaper. Practice pounding five nails into wood. Leave one sticking up just a little and then remove it using the back of your hammer. When should a person wear safety goggles near woodworking?', 'Identify basic tools and pound five nails'],
        ['level2', 3, 'Be able to identify the following: vise, awl (or punch), nail set, putty knife, mallet, and chisel. If your family doesn’t own all of them, go look at them in a store or online. You also need to be able to identify an electric drill, table or circular saw, and jigsaw.', 'Identify shop tools and power tools'],
        ['level3', 4, 'Practice on scrap lumber the following: drilling at least five holes, pounding in ten nails, screwing in five screws, and chiseling a groove at least three inches in length. Practice cutting a board in half.', 'Practice drilling, nailing, screwing, chiselling'],
        ['level4', 5, 'Plan, build, and finish a woodworking project from your own design. Create a materials list, budget, cutting plan, and timeline before beginning construction.', 'Design, build and finish your own project'],
        ['level5', 6, 'Teach someone how to do a skill from this badge or teach some knowledge about this badge to someone. You can teach kids, your spouse, seniors, anyone, just as long as you are sharing your newfound knowledge.', 'Teach a skill from this badge to someone'],
      ];
      const OPT_SHORT = {
        8: 'Practice measuring and marking wood to cut',
        9: 'Price out two woodworking projects',
        10: 'Sand and finish an unfinished wood item',
        11: "Tour a factory, mill or carpenter's shop",
        12: 'Learn board sizes, clamping and doweling',
        13: 'Visit a craft fair and see carving',
        14: 'Decorate a project two different ways',
        15: 'Visit a tree farm or earn the Trees badge',
        16: 'Visit a wood art museum and use burl',
        17: 'Research woodworking wages and watch framing',
        18: 'Build or repair wood for charity',
        19: 'Study woodworking and house-building history',
        20: 'Assist in a class that uses wood',
      };
      db.transaction(() => {
        db.prepare(`DELETE FROM badge_level_requirements WHERE badge_id = ?`).run(wood.id);
        const ins = db.prepare(
          `INSERT INTO badge_level_requirements (badge_id, level, sort_order, text, short_text)
           VALUES (?, ?, ?, ?, ?)`
        );
        for (const [lvl, so, text, short] of REQUIRED) ins.run(wood.id, lvl, so, text, short);

        // Renumber descending so the +4 shift never collides with a live row.
        const bump = db.prepare(
          `UPDATE badge_optional_requirements SET req_number = req_number + 4 WHERE id = ?`
        );
        const olds = db.prepare(
          `SELECT id FROM badge_optional_requirements WHERE badge_id = ? ORDER BY req_number DESC`
        ).all(wood.id);
        for (const r of olds) bump.run(r.id);

        const setShort = db.prepare(
          `UPDATE badge_optional_requirements SET short_text = ? WHERE badge_id = ? AND req_number = ?`
        );
        for (const [n, short] of Object.entries(OPT_SHORT)) setShort.run(short, wood.id, Number(n));

        db.prepare(`UPDATE badges SET level_opt_counts = ? WHERE id = ?`).run(
          JSON.stringify({ preschool: 1, level1: 2, level2: 3, level3: 4, level4: 5, level5: 7 }),
          wood.id,
        );
      })();
      console.log('[migrations] v100: Woodworking badge repaired (7 required, optionals 8-20).');
    }
  }

  // v101: printing.
  //   print_reports   one row per thing someone asked to print — the badge
  //     catalogue, or one person's badges and awards. Without teaching pages a
  //     report is rendered on the spot; with them it runs in the background
  //     (each uncached requirement is a model call) and the row carries its
  //     progress, so the family can leave and come back to it.
  //   badge_teaching  the AI-written "learning page" for one requirement at one
  //     reading voice. Keyed by a hash of the requirement TEXT, not its position
  //     in the badge: a library refresh renumbers rows freely, and a rewritten
  //     requirement rightly misses the cache and gets written afresh.
  db.exec(`
    CREATE TABLE IF NOT EXISTS print_reports (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id       INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
      subject_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      kind            TEXT    NOT NULL,                 -- 'catalog' | 'pack'
      title           TEXT    NOT NULL,
      options         TEXT    NOT NULL DEFAULT '{}',    -- JSON, as requested
      status          TEXT    NOT NULL DEFAULT 'queued',-- queued | running | ready | failed
      progress_done   INTEGER NOT NULL DEFAULT 0,
      progress_total  INTEGER NOT NULL DEFAULT 0,
      html            TEXT,
      notes           TEXT    NOT NULL DEFAULT '[]',    -- JSON list of things the reader should know
      error           TEXT,
      created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
      finished_at     TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_print_reports_family ON print_reports(family_id, created_at);
    CREATE TABLE IF NOT EXISTS badge_teaching (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      badge_id    INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      text_hash   TEXT    NOT NULL,
      voice       TEXT    NOT NULL,                     -- reading tier + tone, e.g. 'tween+dry'
      requirement TEXT    NOT NULL,                     -- the text it was written for
      content     TEXT    NOT NULL,                     -- JSON entry; {"kind":"none"} = nothing to teach
      model       TEXT,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE (badge_id, text_hash, voice)
    );
  `);
  // A report that was mid-flight when the server stopped will never finish.
  // Say so, rather than leaving a progress bar that never moves. What it had
  // already written is in badge_teaching, so asking again is cheap.
  db.prepare(`
    UPDATE print_reports
       SET status = 'failed', error = 'The server restarted before this finished. Generate it again — pages already written are kept.',
           finished_at = datetime('now')
     WHERE status IN ('queued', 'running')
  `).run();

  // v102: a step's kind (know, make, go…) kept on the step itself. Normally it
  // comes from the library row with the same words, but a library refresh can
  // reword a step after it was enrolled; such a step is classified once
  // (services/badgePrint/stepModes.js) and remembers it here.
  try { db.exec(`ALTER TABLE task_steps ADD COLUMN ai_mode TEXT`); } catch (_) {}

  // v103: guide flavor. A learning page's guide remarks rewritten in the
  // character a family asked for ("extra sweet", "says what's up doc"), cached
  // per page, guide and flavor (services/badgePrint/guideFlavor.js).
  db.exec(`
    CREATE TABLE IF NOT EXISTS guide_flavor (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      badge_id    INTEGER NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
      text_hash   TEXT    NOT NULL,
      voice       TEXT    NOT NULL,
      flavor_hash TEXT    NOT NULL,
      guide       TEXT    NOT NULL,
      flavor      TEXT    NOT NULL,
      asides      TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE (badge_id, text_hash, voice, flavor_hash)
    );
  `);

  // v104: a parent's comments on a learning page, each pinned to one piece of
  // it (a paragraph, the drawing, a list item…), kept until the page is
  // rewritten with them (services/badgePrint/reports.js rewriteWithComments).
  //   ref   badgeId:level:textHash:tone — which cached page
  //   part  p0, fig0, photo0, l0i2, title, check, aside0 (render.js data-part)
  db.exec(`
    CREATE TABLE IF NOT EXISTS teaching_comments (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id   INTEGER NOT NULL,
      ref         TEXT    NOT NULL,
      part        TEXT    NOT NULL,
      quote       TEXT,
      comment     TEXT    NOT NULL,
      created_by  INTEGER,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_teaching_comments_ref ON teaching_comments (family_id, ref);
  `);

  // v105: an earned badge's pin ordered from Curiosity Untamed — when, per
  // kid (routes/badgeOrders.js). NULL = earned but still to order.
  try { db.exec(`ALTER TABLE task_assignments ADD COLUMN badge_ordered_at TEXT`); } catch (_) {}

  // v106: each badge's product page in the Curiosity Untamed shop, matched from
  // the shop's own product list (services/shopLinks.js), and a small key/value
  // table for app-wide settings such as when that was last done.
  try { db.exec(`ALTER TABLE badges ADD COLUMN shop_url TEXT`); } catch (_) {}
  db.exec(`CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT)`);

}
