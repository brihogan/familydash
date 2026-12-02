import db from '../db/db.js';
import { getOrGenerateLogs } from './choreService.js';
import { localDateISO } from '../utils/dateHelpers.js';
import { applyRotations } from './assignmentRotation.js';

// Throttle: push at most once every 5 minutes per family
const lastPushByFamily = new Map();
const THROTTLE_MS = 5 * 60 * 1000;

// How often to push unprompted. TRMNL only learns about new data when we tell
// it, and for a long time the only trigger was a parent opening the Dashboard —
// so a wall panel's freshness depended on somebody loading a web page. The
// device polls roughly every 20 minutes, so pushing every 10 keeps whatever it
// collects no more than one interval stale.
const SCHEDULE_MS = Number(process.env.TRMNL_PUSH_INTERVAL_MS) || 10 * 60 * 1000;

const TOP_TILES = 4;  // in-progress/not-started zone (one row of 4 in the markup)
const DONE_TILES = 4; // completed-badge zone (one row of 4), newest completion first
const CHORE_NAMES = 2; // weekly assignments (two side by side in the markup)
const UNRECEIVED_NAMES = 4; // names the family panel can show before it runs out of room

function formatCents(cents) {
  const n = cents || 0;
  const sign = n < 0 ? '-' : '';
  return `${sign}$${(Math.abs(n) / 100).toFixed(2)}`;
}

function pct(done, total) {
  return total > 0 ? Math.round((done / total) * 100) : 0;
}

// Compact one-line activity string: trim the (sometimes huge) description, then
// append the "+N more..." suffix when there were other recent events. Kept short
// because TRMNL's free-tier webhook rejects payloads over 2KB.
function buildLatest(description, extraCount) {
  if (!description) return '';
  let text = description.trim();
  if (text.length > 38) text = `${text.slice(0, 37).trimEnd()}…`;
  return extraCount > 0 ? `${text} +${extraCount} more...` : text;
}

// Dates are formatted by hand rather than with toLocaleDateString: production is
// node:22-alpine, whose ICU build is not guaranteed to carry the locale data, and
// a date that silently renders differently on the device than in dev is exactly
// the class of bug this dashboard has already had enough of.
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function formatDate(d) {
  return `${DAY_NAMES[d.getDay()]}, ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

function formatTime(d) {
  const ampm = d.getHours() >= 12 ? 'PM' : 'AM';
  const h = d.getHours() % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`;
}

/**
 * Whole days until the next recurring allowance runs, across every active rule
 * in the family. 0 means today. null when nobody has a rule.
 */
function daysToAllowance(familyId, now) {
  const rules = db.prepare(`
    SELECT rr.day_of_week, rr.last_run_date
    FROM recurring_rules rr
    JOIN accounts a ON a.id = rr.account_id
    JOIN users u   ON u.id = a.user_id
    WHERE u.family_id = ? AND rr.is_active = 1 AND u.is_active = 1
  `).all(familyId);
  if (rules.length === 0) return null;

  const todayDow = now.getDay();
  const todayStr = localDateISO(now);
  let best = null;
  for (const r of rules) {
    let d = (r.day_of_week - todayDow + 7) % 7;
    // Already paid out today, so the next one is a full week away.
    if (d === 0 && r.last_run_date === todayStr) d = 7;
    if (best === null || d < best) best = d;
  }
  return best;
}

/**
 * First names of anyone holding money that was handed out but never collected.
 * Every pending_deposit counts, not just type='allowance' -- a manual pending
 * deposit is money owed too, and quietly hiding it would be worse than the
 * label being slightly broad.
 */
function unreceivedNames(familyId) {
  return db.prepare(`
    SELECT DISTINCT u.name, u.sort_order, u.id
    FROM pending_deposits pd
    JOIN accounts a ON a.id = pd.account_id
    JOIN users u    ON u.id = a.user_id
    WHERE u.family_id = ? AND u.is_active = 1
    ORDER BY u.sort_order ASC, u.id ASC
  `).all(familyId).slice(0, UNRECEIVED_NAMES).map((r) => String(r.name).trim().split(' ')[0]);
}

export function buildDashboardPayload(familyId) {
  const family = db.prepare('SELECT name FROM families WHERE id = ?').get(familyId);
  const today = localDateISO();

  // Generate chore logs for all members
  const familyMembers = db.prepare(
    'SELECT id FROM users WHERE family_id = ? AND is_active = 1'
  ).all(familyId);
  for (const m of familyMembers) {
    getOrGenerateLogs(m.id, today);
  }

  // Every active member (parents + kids) gets a square on the TRMNL grid.
  const rows = db.prepare(`
    WITH latest_activity AS (
      SELECT subject_user_id, MAX(created_at) AS latest_at
      FROM activity_feed WHERE family_id = ?
      GROUP BY subject_user_id
    ),
    activity_window AS (
      SELECT
        af.subject_user_id,
        COUNT(*) - 1 AS extra_count,
        (SELECT description FROM activity_feed af2
         WHERE af2.subject_user_id = af.subject_user_id AND af2.family_id = ?
         ORDER BY af2.created_at DESC,
           CASE af2.event_type WHEN 'taskset_completed' THEN 0 WHEN 'chores_all_done' THEN 0 ELSE 1 END ASC
         LIMIT 1) AS latest_description
      FROM activity_feed af
      JOIN latest_activity la ON af.subject_user_id = la.subject_user_id
      WHERE af.family_id = ?
        AND af.created_at >= datetime(la.latest_at, '-30 minutes')
      GROUP BY af.subject_user_id
    )
    SELECT
      u.id, u.name, u.avatar_emoji, u.avatar_color, u.role, u.ticket_balance,
      a.balance_cents AS main_balance_cents,
      COALESCE(ch.total, 0) AS chore_total,
      COALESCE(ch.done, 0)  AS chore_done,
      aw.latest_description,
      aw.extra_count
    FROM users u
    LEFT JOIN accounts a ON a.user_id = u.id AND a.type = 'main' AND a.is_active = 1
    LEFT JOIN activity_window aw ON aw.subject_user_id = u.id
    LEFT JOIN (
      SELECT user_id,
        COUNT(*) AS total,
        COUNT(CASE WHEN completed_at IS NOT NULL THEN 1 END) AS done
      FROM chore_logs WHERE log_date = ?
      GROUP BY user_id
    ) ch ON ch.user_id = u.id
    WHERE u.family_id = ? AND u.is_active = 1
    ORDER BY u.sort_order ASC, u.role DESC, u.name ASC
  `).all(familyId, familyId, familyId, today, familyId);

  const memberIds = rows.map((r) => r.id);
  const tasksByUser = {};

  // Catch up rotations here too: the dashboard pushes on a timer and may well
  // be the only thing that reads a family's assignments all day.
  applyRotations(familyId);

  // Weekly assignments (routes/assignments.js) -- ownership only, so all the
  // markup needs is the name. CHORE_NAMES caps it at what dashboard.liquid can
  // actually show side by side; the rest would be dropped anyway.
  const assignmentsByUser = {};
  if (memberIds.length > 0) {
    const ph = memberIds.map(() => '?').join(',');
    for (const a of db.prepare(`
      SELECT user_id, name FROM assignments
      WHERE user_id IN (${ph}) AND is_active = 1
      ORDER BY sort_order ASC, id ASC
    `).all(...memberIds)) {
      (assignmentsByUser[a.user_id] ||= []).push(a.name);
    }
  }

  if (memberIds.length > 0) {
    const ph = memberIds.map(() => '?').join(',');

    // Active task sets per member (incl. completed — split into in-progress vs done below).
    const taskRows = db.prepare(`
      SELECT user_id, name, emoji, type, badge_id, badge_image_file, step_count, completed_count, earned_at FROM (
        SELECT
          ta.user_id,
          ts.name,
          ts.emoji,
          ts.type,
          ts.badge_id AS badge_id,
          b.image_file AS badge_image_file,
          (SELECT COALESCE(SUM(s.repeat_count), 0) FROM task_steps s WHERE s.task_set_id = ts.id AND s.is_active = 1)
            + CASE WHEN ts.badge_id IS NOT NULL
                THEN MAX(0, COALESCE(CAST(json_extract(b.level_opt_counts, '$.' || ts.badge_level) AS INTEGER), 0)
                          - (SELECT (COUNT(DISTINCT badge_opt_req_id) + COUNT(*) - COUNT(badge_opt_req_id))
                             FROM task_steps WHERE task_set_id = ts.id AND is_active = 1 AND is_optional = 1))
                ELSE 0
              END AS step_count,
          (SELECT COUNT(*) FROM task_step_completions c WHERE c.task_set_id = ts.id AND c.user_id = ta.user_id) AS completed_count,
          (SELECT MAX(completed_at) FROM task_step_completions c WHERE c.task_set_id = ts.id AND c.user_id = ta.user_id) AS earned_at
        FROM task_assignments ta
        JOIN task_sets ts ON ts.id = ta.task_set_id
        LEFT JOIN badges b ON b.id = ts.badge_id
        WHERE ta.user_id IN (${ph}) AND ta.is_active = 1 AND ts.is_active = 1
      )
      ORDER BY user_id, name
    `).all(...memberIds);
    for (const row of taskRows) {
      (tasksByUser[row.user_id] ||= []).push(row);
    }
  }

  const users = rows.map((r) => {
    const latest = buildLatest(r.latest_description, r.extra_count);

    // Tiles are compact arrays to fit under TRMNL's 2KB webhook cap:
    //   badge tile: [badge_id, pct]     -> markup renders /badges/by-id/<id>
    //   emoji tile: [emoji, pct, 1]     -> markup renders the emoji (3rd slot = flag)
    const tileFor = (t) => {
      const p = pct(t.completed_count, t.step_count);
      return t.badge_id && t.badge_image_file
        ? [t.badge_id, p]
        : [t.emoji || (t.type === 'Project' ? '📋' : '⭐'), p, 1];
    };
    const isComplete = (t) => t.step_count > 0 && t.completed_count >= t.step_count;
    const taskList = tasksByUser[r.id] || [];

    // Top zone (up to TOP_TILES): chores + in-progress/not-started, most complete first.
    const tiles = [];
    if (r.chore_total > 0) {
      tiles.push(['🧹', pct(r.chore_done, r.chore_total), 1]);
    }
    taskList
      .filter((t) => !isComplete(t))
      .sort((a, b) => pct(b.completed_count, b.step_count) - pct(a.completed_count, a.step_count))
      .forEach((t) => { if (tiles.length < TOP_TILES) tiles.push(tileFor(t)); });

    // Bottom zone (up to DONE_TILES): completed badges, newest completion first (left).
    const done = taskList
      .filter(isComplete)
      .sort((a, b) => String(b.earned_at || '').localeCompare(String(a.earned_at || '')))
      .slice(0, DONE_TILES)
      .map(tileFor);

    return {
      name: r.name,
      emoji: r.avatar_emoji || '',
      initial: (r.name || '?').trim().charAt(0).toUpperCase(),
      is_parent: r.role === 'parent',
      money: formatCents(r.main_balance_cents),
      money_negative: (r.main_balance_cents || 0) < 0,
      tickets: r.ticket_balance,
      tiles,
      done,
      chores: (assignmentsByUser[r.id] || []).slice(0, CHORE_NAMES),
      latest,
    };
  });

  // The family panel in the bottom-left cell. `updated` is stamped HERE, at push
  // time, not in the markup: TRMNL re-renders on its own schedule, so a
  // render-time clock would report when the IMAGE was drawn rather than when the
  // DATA was fetched -- and telling those apart is the entire point of showing it.
  const now = new Date();
  const payload = {
    family_name: family?.name || 'Family',
    fam: {
      date: formatDate(now),
      updated: formatTime(now),
      allowance_in: daysToAllowance(familyId, now),
      unreceived: unreceivedNames(familyId),
    },
    users,
  };

  // TRMNL's free-tier webhook hard-rejects bodies >2KB (HTTP 422). Degrade
  // gracefully so a push never silently fails: first shorten activity lines
  // (cheap, low-value), then trim tiles from whoever has the most.
  const CAP = 2000;
  const bodyLen = () => JSON.stringify({ merge_variables: payload }).length;
  if (bodyLen() > CAP) {
    for (const u of users) u.latest = (u.latest || '').slice(0, 24);
  }
  const tileCount = (u) => u.tiles.length + u.done.length + u.chores.length;
  while (bodyLen() > CAP) {
    let fullest = null;
    for (const u of users) {
      if (tileCount(u) && (!fullest || tileCount(u) > tileCount(fullest))) fullest = u;
    }
    if (!fullest) break;
    if (fullest.chores.length) fullest.chores.pop();
    else if (fullest.done.length) fullest.done.pop();
    else fullest.tiles.pop();
  }
  return payload;
}

/**
 * Push dashboard data to TRMNL webhook.
 * @param {number} familyId
 * @param {boolean} force - bypass throttle
 */
export async function pushToTrmnl(familyId, force = false) {
  const family = db.prepare('SELECT trmnl_webhook_url FROM families WHERE id = ?').get(familyId);
  const webhookUrl = family?.trmnl_webhook_url;
  if (!webhookUrl) return;

  const now = Date.now();
  if (!force && (now - (lastPushByFamily.get(familyId) || 0)) < THROTTLE_MS) return;
  lastPushByFamily.set(familyId, now);

  try {
    const payload = buildDashboardPayload(familyId);
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ merge_variables: payload }),
    });
    if (!res.ok) {
      console.error(`TRMNL push failed: ${res.status} ${await res.text()}`);
    }
  } catch (err) {
    console.error('TRMNL push error:', err.message);
  }
}

/**
 * Push every family that has a webhook configured, on a timer.
 *
 * Forced on purpose. `pushToTrmnl`'s 5-minute throttle exists to stop repeated
 * Dashboard loads spamming the webhook; a timer is already rate-limited by its
 * own interval. Leaving the throttle in play would make this silently do
 * nothing whenever SCHEDULE_MS was set below it — measured: at a 3s interval
 * only the boot push got through and every tick after it was swallowed. The
 * cadence should be the interval, full stop.
 *
 * Started from server/index.js, not app.js — the tests import app.js and should
 * not spawn a timer.
 */
export function startTrmnlScheduler() {
  const tick = async () => {
    try {
      const families = db.prepare(`
        SELECT id FROM families
        WHERE trmnl_webhook_url IS NOT NULL AND trmnl_webhook_url != ''
      `).all();
      for (const f of families) {
        await pushToTrmnl(f.id, true);
      }
    } catch (err) {
      console.error('[trmnl] scheduled push failed:', err.message);
    }
  };

  tick(); // once at boot, so a deploy or restart refreshes the panel

  const timer = setInterval(tick, SCHEDULE_MS);
  timer.unref?.(); // never hold the process open on shutdown
  const every = SCHEDULE_MS >= 60000
    ? `${Math.round(SCHEDULE_MS / 60000)}m`
    : `${Math.round(SCHEDULE_MS / 1000)}s`;
  console.log(`[trmnl] scheduled push every ${every}`);
  return timer;
}
