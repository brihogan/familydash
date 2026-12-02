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
});
