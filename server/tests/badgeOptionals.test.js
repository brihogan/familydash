import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { seedFamily, db } from './setup.js';

// A published badge can list a step twice: an optional worded like a required
// step, or one optional under two numbers. Those are not offered to choose.
let n = 0;
function seedCandles() {
  n++;
  const badge = db.prepare(`
    INSERT INTO badges (name, slug, category, level_opt_counts, description)
    VALUES (?, ?, 'Discover Art', ?, 'Wax and wicks.') RETURNING *
  `).get(`Candles ${n}`, `candles-${n}`, JSON.stringify({ level1: 2, level4: 2 }));
  const req = db.prepare(`INSERT INTO badge_level_requirements (badge_id, level, sort_order, text) VALUES (?, ?, ?, ?)`);
  req.run(badge.id, 'level1', 0, 'Learn what a candle is.');
  req.run(badge.id, 'level4', 0, 'Learn about the different types of wax used in candles.');
  const opt = db.prepare(`INSERT INTO badge_optional_requirements (badge_id, req_number, text) VALUES (?, ?, ?)`);
  opt.run(badge.id, 8, 'Make a rolled beeswax candle.');
  opt.run(badge.id, 9, 'Make an ice candle.');
  opt.run(badge.id, 10, 'Learn  about the different types of wax used in candles.');   // = required at level 4 (extra space and all)
  opt.run(badge.id, 11, 'Make an ice candle.');                                         // = optional #9
  return badge;
}

let fam;
beforeEach(() => { fam = seedFamily(); });
const as = (token) => ({ Authorization: `Bearer ${token}` });
const numbers = (list) => list.map((o) => o.req_number);

describe('optionals that repeat a step', () => {
  it('leaves out an optional already required at the level, and a repeated optional', async () => {
    const badge = seedCandles();
    const at4 = await request(app).get(`/api/badges/${badge.id}/optionals?level=level4`).set(as(fam.parentToken));
    expect(numbers(at4.body.optionals)).toEqual([8, 9]);
    // below level 4 the wax step is not required, so choosing it is fine
    const at1 = await request(app).get(`/api/badges/${badge.id}/optionals?level=level1`).set(as(fam.parentToken));
    expect(numbers(at1.body.optionals)).toEqual([8, 9, 10]);
    // the badge page offers the same
    const detail = await request(app).get(`/api/badges/${badge.id}?level=level4`).set(as(fam.parentToken));
    expect(numbers(detail.body.optionals)).toEqual([8, 9]);
  });

  it('still lists one already picked, so it can be unticked or swapped', async () => {
    const badge = seedCandles();
    const dup = db.prepare('SELECT id FROM badge_optional_requirements WHERE badge_id = ? AND req_number = 10').get(badge.id).id;
    const res = await request(app).get(`/api/badges/${badge.id}/optionals?level=level4&keep=${dup}`).set(as(fam.parentToken));
    expect(numbers(res.body.optionals)).toEqual([8, 9, 10]);
  });

  it('still lists every optional when no level is asked for', async () => {
    const badge = seedCandles();
    const all = await request(app).get(`/api/badges/${badge.id}/optionals`).set(as(fam.parentToken));
    expect(numbers(all.body.optionals)).toEqual([8, 9, 10, 11]);
  });

  it('sends each badge step\'s kind with the badge page, for its pill', async () => {
    const badge = seedCandles();
    db.prepare(`UPDATE badge_level_requirements SET ai_mode = 'know' WHERE badge_id = ?`).run(badge.id);
    db.prepare(`UPDATE badge_optional_requirements SET ai_mode = 'make' WHERE badge_id = ? AND req_number = 8`).run(badge.id);
    const kid = fam.kids[0];
    db.prepare(`UPDATE users SET badge_level = 'level1', max_active_badges = 5 WHERE id = ?`).run(kid.id);
    const opt = db.prepare('SELECT id FROM badge_optional_requirements WHERE badge_id = ? AND req_number = 8').get(badge.id).id;
    const res = await request(app).post(`/api/users/${kid.id}/badges/enroll`).set(as(fam.parentToken)).send({ badgeId: badge.id, selectedOptionalIds: [opt] });
    expect(res.status).toBeLessThan(300);
    const ts = db.prepare('SELECT id FROM task_sets WHERE badge_id = ?').get(badge.id).id;
    const page = await request(app).get(`/api/users/${kid.id}/task-assignments/${ts}`).set(as(fam.parentToken));
    const kinds = Object.fromEntries(page.body.steps.map((st) => [st.description || st.name, st.kind]));
    expect(kinds['Learn what a candle is.']).toBe('know');
    expect(kinds['Make a rolled beeswax candle.']).toBe('make');
    // and the optionals come with theirs
    const opts = await request(app).get(`/api/badges/${badge.id}/optionals?level=level1`).set(as(fam.parentToken));
    expect(opts.body.optionals.find((o) => o.req_number === 8).ai_mode).toBe('make');
  });

  it('lists the Action and Visit steps still to do across the family, one line per shared step', async () => {
    const badge = seedCandles();
    db.prepare(`UPDATE badge_level_requirements SET ai_mode = 'make' WHERE badge_id = ? AND level = 'level1'`).run(badge.id);
    db.prepare(`UPDATE badge_optional_requirements SET ai_mode = 'go' WHERE badge_id = ? AND req_number = 8`).run(badge.id);
    const opt = db.prepare('SELECT id FROM badge_optional_requirements WHERE badge_id = ? AND req_number = 8').get(badge.id).id;
    const [a, b] = fam.kids;
    db.prepare(`UPDATE users SET badge_level = 'level1', max_active_badges = 5 WHERE family_id = ?`).run(fam.family.id);
    for (const k of [a, b]) {
      const r = await request(app).post(`/api/users/${k.id}/badges/enroll`).set(as(fam.parentToken)).send({ badgeId: badge.id, selectedOptionalIds: [opt] });
      expect(r.status).toBeLessThan(300);
    }
    const res = await request(app).get('/api/family/hands-on-steps').set(as(fam.parentToken));
    expect(res.status).toBe(200);
    const mine = res.body.steps.filter((x) => x.badgeId === badge.id);
    const make = mine.find((x) => x.text === 'Learn what a candle is.');
    expect(make.kind).toBe('action');
    expect(make.people.map((p) => p.id).sort()).toEqual([a.id, b.id].sort());   // one line, both kids
    expect(mine.find((x) => x.kind === 'visit').text).toBe('Make a rolled beeswax candle.');
    expect(res.body.steps.findIndex((x) => x.kind === 'visit')).toBeGreaterThan(res.body.steps.findIndex((x) => x.kind === 'action'));
    expect((await request(app).get('/api/family/hands-on-steps').set(as(a.token))).status).toBe(403);   // parents only
  });

  it('counts picks from an earlier edition of a badge, and lets one be removed', async () => {
    const badge = seedCandles();
    const kid = fam.kids[0];
    db.prepare(`UPDATE users SET badge_level = 'level1', max_active_badges = 5 WHERE id = ?`).run(kid.id);
    const opts = db.prepare('SELECT id FROM badge_optional_requirements WHERE badge_id = ? AND req_number IN (8, 9) ORDER BY req_number').all(badge.id).map((o) => o.id);
    await request(app).post(`/api/users/${kid.id}/badges/enroll`).set(as(fam.parentToken)).send({ badgeId: badge.id, selectedOptionalIds: opts });
    const ts = db.prepare('SELECT id FROM task_sets WHERE badge_id = ?').get(badge.id).id;
    // the library is refreshed and the badge rewritten: both picks lose their link
    db.prepare('UPDATE task_steps SET badge_opt_req_id = NULL WHERE task_set_id = ? AND is_optional = 1').run(ts);
    const list = await request(app).get(`/api/users/${kid.id}/task-assignments`).set(as(fam.parentToken));
    const row = (list.body.taskSets || list.body).find?.((t) => t.id === ts);
    if (row && 'unpicked_optionals' in row) expect(row.unpicked_optionals).toBe(0);   // both still count
    const add = await request(app).post(`/api/users/${kid.id}/task-assignments/${ts}/add-optional`).set(as(fam.parentToken)).send({ addOptionalReqId: opts[0] });
    expect(add.status).toBe(400);                                              // already has its 2
    const old = db.prepare('SELECT id FROM task_steps WHERE task_set_id = ? AND is_optional = 1 AND is_active = 1').get(ts).id;
    const rm = await request(app).post(`/api/users/${kid.id}/task-assignments/${ts}/remove-optional`).set(as(fam.parentToken)).send({ removeStepId: old });
    expect(rm.status).toBe(200);
    const again = await request(app).post(`/api/users/${kid.id}/task-assignments/${ts}/add-optional`).set(as(fam.parentToken)).send({ addOptionalReqId: opts[0] });
    expect(again.status).toBe(200);                                            // now one from today's list
  });
});

