import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { seedFamily, db } from './setup.js';
import { periodKey, postInterest } from '../src/services/goalsService.js';

/** The period key for N periods ago — what an anchor left un-settled looks like. */
const weeksAgo = (n) => periodKey('week', new Date(Date.now() - n * 7 * 86400 * 1000));

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeGoalsAccount(parentToken, kidId, settings = {}) {
  return request(app)
    .post(`/api/users/${kidId}/accounts`)
    .set('Authorization', `Bearer ${parentToken}`)
    .send({ name: 'Goals', type: 'goals', ...settings });
}

function makeGoal(token, kidId, body) {
  return request(app)
    .post(`/api/users/${kidId}/goals`)
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

const checkingFor = (kidId) =>
  db.prepare(`SELECT * FROM accounts WHERE user_id = ? AND type = 'main'`).get(kidId);
const goalsAccountFor = (kidId) =>
  db.prepare(`SELECT * FROM accounts WHERE user_id = ? AND type = 'goals'`).get(kidId);
const balance = (accountId) =>
  db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get(accountId).balance_cents;

/** Give a kid's checking account a starting balance without going through the API. */
function fundChecking(kidId, cents) {
  db.prepare(`UPDATE accounts SET balance_cents = ? WHERE user_id = ? AND type = 'main'`).run(cents, kidId);
}

// ── Creating the account ──────────────────────────────────────────────────────

describe('POST /api/users/:id/accounts (type: goals)', () => {
  it('creates a goals account with interest and cooldown settings', async () => {
    const { parentToken, kids } = seedFamily();
    const res = await makeGoalsAccount(parentToken, kids[0].id, {
      interest_bp: 200,
      interest_period: 'week',
      cooldown_seconds: 172800,
    });

    expect(res.status).toBe(201);
    expect(res.body.type).toBe('goals');
    expect(res.body.interest_bp).toBe(200);
    expect(res.body.interest_period).toBe('week');
    expect(res.body.cooldown_seconds).toBe(172800);
  });

  it('refuses a second goals account for the same kid', async () => {
    const { parentToken, kids } = seedFamily();
    await makeGoalsAccount(parentToken, kids[0].id);
    const res = await makeGoalsAccount(parentToken, kids[0].id);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already has a goals account/i);
  });

  it('does not let a kid create one', async () => {
    const { kids } = seedFamily();
    const res = await request(app)
      .post(`/api/users/${kids[0].id}/accounts`)
      .set('Authorization', `Bearer ${kids[0].token}`)
      .send({ name: 'Goals', type: 'goals' });

    expect(res.status).toBe(403);
  });
});

// ── Goals and funding ─────────────────────────────────────────────────────────

describe('goals', () => {
  it('lets a kid create a goal in their own account', async () => {
    const { parentToken, kids } = seedFamily();
    await makeGoalsAccount(parentToken, kids[0].id);

    const res = await makeGoal(kids[0].token, kids[0].id, {
      name: 'Nintendo Switch game',
      target_cents: 5999,
      target_date: '2026-10-12',
    });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Nintendo Switch game');
    expect(res.body.saved_cents).toBe(0);
    expect(res.body.percent).toBe(0);
    expect(res.body.remaining_cents).toBe(5999);
    expect(res.body.reached).toBe(false);
  });

  it('funds a goal from checking, moving money between accounts', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    expect(res.status).toBe(200);
    expect(res.body.saved_cents).toBe(1000);
    expect(res.body.percent).toBe(40);
    expect(balance(checkingFor(kid.id).id)).toBe(4000);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(1000);
  });

  it('funds a goal from the unassigned pool without moving money between accounts', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    const goals = goalsAccountFor(kid.id);
    db.prepare('UPDATE accounts SET balance_cents = 800 WHERE id = ?').run(goals.id);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Camp money', target_cents: 4000 })).body;

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 800 });

    expect(res.status).toBe(200);
    expect(res.body.saved_cents).toBe(800);
    expect(balance(goals.id)).toBe(800); // unchanged — the goal just claimed it
  });

  it('refuses to fund more than the unassigned pool holds', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Camp money', target_cents: 4000 })).body;

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 500 });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/free to put in a goal/i);
  });

  it('marks a goal reached once it is full', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Lego', target_cents: 2500 })).body;

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 2500, from_account_id: checkingFor(kid.id).id });

    expect(res.body.reached).toBe(true);
    expect(res.body.percent).toBe(100);
    expect(db.prepare('SELECT reached_at FROM goals WHERE id = ?').get(goal.id).reached_at).toBeTruthy();
  });
});

// ── Moving between goals ─────────────────────────────────────────────────────

describe('goal to goal', () => {
  async function twoGoals(cooldown = 172800) {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: cooldown });
    fundChecking(kid.id, 5000);
    const helmet = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    const game = (await makeGoal(kid.token, kid.id, { name: 'Switch game', target_cents: 7900 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${helmet.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 2000, from_account_id: checkingFor(kid.id).id });
    return { kid, helmet, game };
  }

  it('moves money between goals instantly, with no cooling-off period', async () => {
    const { kid, helmet, game } = await twoGoals();

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${game.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1200, from_goal_id: helmet.id });

    expect(res.status).toBe(200);
    expect(res.body.saved_cents).toBe(1200);
    expect(db.prepare('SELECT saved_cents FROM goals WHERE id = ?').get(helmet.id).saved_cents).toBe(800);
    // Still saving — nothing is waiting, and nothing left the account.
    expect(db.prepare('SELECT COUNT(*) AS n FROM pending_transfers').get().n).toBe(0);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(2000);
  });

  it('writes no ledger entry — the money never crossed an account', async () => {
    const { kid, helmet, game } = await twoGoals();
    const before = db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n;

    await request(app)
      .post(`/api/users/${kid.id}/goals/${game.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1200, from_goal_id: helmet.id });

    expect(db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n).toBe(before);
  });

  it('refuses to move more than the source goal holds', async () => {
    const { kid, helmet, game } = await twoGoals();

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${game.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 5000, from_goal_id: helmet.id });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Only \$20\.00 is in Bike helmet/);
  });

  it('refuses a goal moving into itself', async () => {
    const { kid, helmet } = await twoGoals();

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${helmet.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 500, from_goal_id: helmet.id });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/same goal/i);
  });

  it('un-reaches a goal that drops below its target on the way out', async () => {
    const { kid, helmet, game } = await twoGoals();
    // Fill the helmet past its target so it is reached...
    await request(app)
      .post(`/api/users/${kid.id}/goals/${helmet.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 500, from_account_id: checkingFor(kid.id).id });
    expect(db.prepare('SELECT reached_at FROM goals WHERE id = ?').get(helmet.id).reached_at).toBeTruthy();

    // ...then take some of it back out into the other goal.
    await request(app)
      .post(`/api/users/${kid.id}/goals/${game.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_goal_id: helmet.id });

    expect(db.prepare('SELECT reached_at FROM goals WHERE id = ?').get(helmet.id).reached_at).toBeNull();
  });
});

// ── Reaching a goal releases immediately ──────────────────────────────────────

describe('POST /goals/:gid/release', () => {
  it('moves a reached goal straight to checking, with no cooling-off period', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 172800 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Lego', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 2500, from_account_id: checkingFor(kid.id).id });

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/release`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.released_cents).toBe(2500);
    expect(balance(checkingFor(kid.id).id)).toBe(5000); // 2500 back + 2500 kept
    expect(balance(goalsAccountFor(kid.id).id)).toBe(0);
    // Nothing is waiting — reaching the goal IS the reward.
    expect(db.prepare('SELECT COUNT(*) AS n FROM pending_transfers').get().n).toBe(0);
    expect(db.prepare('SELECT status FROM goals WHERE id = ?').get(goal.id).status).toBe('released');
  });

  it('refuses to release a goal that is not finished', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Lego', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/release`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not finished/i);
  });
});

// ── Leaving early goes through the cooling-off period ─────────────────────────

describe('POST /goals/:gid/withdraw', () => {
  it('debits the source immediately and holds the money in escrow', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 172800 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/withdraw`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 550 });

    expect(res.status).toBe(200);
    expect(res.body.pending).toBe(true);
    // Gone from Goals right away, so it cannot be spent twice...
    expect(balance(goalsAccountFor(kid.id).id)).toBe(450);
    expect(db.prepare('SELECT saved_cents FROM goals WHERE id = ?').get(goal.id).saved_cents).toBe(450);
    // ...but not in Checking yet.
    expect(balance(checkingFor(kid.id).id)).toBe(4000);
    expect(db.prepare('SELECT COUNT(*) AS n FROM pending_transfers').get().n).toBe(1);
  });

  it('lands the money immediately when there is no cooldown', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 0 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/withdraw`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000 });

    expect(res.body.pending).toBe(false);
    expect(balance(checkingFor(kid.id).id)).toBe(5000);
    expect(db.prepare('SELECT COUNT(*) AS n FROM pending_transfers').get().n).toBe(0);
  });

  it('refuses to take out more than the goal holds', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;

    const res = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/withdraw`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 100 });

    expect(res.status).toBe(400);
  });
});

// ── Changing your mind ────────────────────────────────────────────────────────

describe('pending transfers', () => {
  it('cancelling puts the money back in the goal it left', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 172800 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });
    const withdrawn = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/withdraw`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 550 });

    const res = await request(app)
      .post(`/api/users/${kid.id}/pending-transfers/${withdrawn.body.pending_transfer.id}/cancel`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(1000);
    expect(db.prepare('SELECT saved_cents FROM goals WHERE id = ?').get(goal.id).saved_cents).toBe(1000);
    expect(balance(checkingFor(kid.id).id)).toBe(4000);
    expect(db.prepare('SELECT COUNT(*) AS n FROM pending_transfers').get().n).toBe(0);
  });

  it('cancelling an abandoned goal reopens it, money and all', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 172800 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    // Give up on it entirely — the goal closes and the money starts waiting.
    await request(app)
      .delete(`/api/users/${kid.id}/goals/${goal.id}`)
      .set('Authorization', `Bearer ${kid.token}`);
    expect(db.prepare('SELECT status FROM goals WHERE id = ?').get(goal.id).status).toBe('released');

    const pt = db.prepare('SELECT id FROM pending_transfers').get();
    const res = await request(app)
      .post(`/api/users/${kid.id}/pending-transfers/${pt.id}/cancel`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({});

    expect(res.status).toBe(200);
    const after = db.prepare('SELECT status, saved_cents, released_at FROM goals WHERE id = ?').get(goal.id);
    expect(after.status).toBe('active');
    expect(after.saved_cents).toBe(1000);
    expect(after.released_at).toBeNull();
    expect(balance(goalsAccountFor(kid.id).id)).toBe(1000);
    expect(balance(checkingFor(kid.id).id)).toBe(4000);
  });

  it('lands the money once the wait is over', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 172800 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/withdraw`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 550 });

    // Wind the clock forward past execute_at.
    db.prepare(`UPDATE pending_transfers SET execute_at = datetime('now', '-1 minute')`).run();

    const res = await request(app)
      .get(`/api/users/${kid.id}/goals`)
      .set('Authorization', `Bearer ${kid.token}`);

    expect(res.status).toBe(200);
    expect(res.body.pending_transfers).toHaveLength(0);
    expect(balance(checkingFor(kid.id).id)).toBe(4550);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(450);
  });
});

// ── The invariant: goals cannot claim more than the account holds ─────────────

describe('goals account invariant', () => {
  it('blocks a plain transfer that would reach into money a goal has claimed', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${goalsAccountFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ type: 'transfer_out', amount_cents: 1000, description: 'sneaky', to_account_id: checkingFor(kid.id).id });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/in a goal/i);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(1000);
  });

  it('allows a plain transfer of the unassigned pool', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    const goals = goalsAccountFor(kid.id);
    db.prepare('UPDATE accounts SET balance_cents = 1000 WHERE id = ?').run(goals.id);

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${goals.id}/transactions`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ type: 'transfer_out', amount_cents: 600, description: 'spare', to_account_id: checkingFor(kid.id).id });

    expect(res.status).toBe(201);
    expect(balance(goals.id)).toBe(400);
  });
});

// ── You cannot move money you do not have ────────────────────────────────────

describe('overdraft', () => {
  it('refuses a kid a transfer bigger than the source balance', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    fundChecking(kid.id, 1000);

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${checkingFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ type: 'transfer_out', amount_cents: 2000, description: 'TEST', to_account_id: goalsAccountFor(kid.id).id });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Only \$10\.00/);
    expect(balance(checkingFor(kid.id).id)).toBe(1000);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(0);
  });

  it('lets a parent overdraw on purpose', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    fundChecking(kid.id, 1000);

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${checkingFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({ type: 'transfer_out', amount_cents: 2000, description: 'TEST', to_account_id: goalsAccountFor(kid.id).id });

    expect(res.status).toBe(201);
    expect(balance(checkingFor(kid.id).id)).toBe(-1000);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(2000);
  });

  it('refuses a kid a withdrawal bigger than the balance', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    fundChecking(kid.id, 500);

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${checkingFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ type: 'withdraw', amount_cents: 600, description: 'sweets' });

    expect(res.status).toBe(400);
    expect(balance(checkingFor(kid.id).id)).toBe(500);
  });

  it('holds the goals invariant even for a parent', async () => {
    // Overdrawing an account is a negative number that still adds up. A goals
    // account below the sum of its goals does not — so this one binds everyone.
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id);
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${goalsAccountFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({ type: 'transfer_out', amount_cents: 1000, description: 'sneaky', to_account_id: checkingFor(kid.id).id });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/in a goal/i);
    expect(balance(goalsAccountFor(kid.id).id)).toBe(1000);
  });

  it('refuses at the database level to let a goals account go negative', () => {
    // The routes already refuse every way of getting here. This is the backstop
    // for the ones nobody has written yet — the debit that slipped through last
    // time was in recurringRuleService, which no route guard covers.
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    const created = db.prepare(`
      INSERT INTO accounts (user_id, name, type, balance_cents) VALUES (?, 'Goals', 'goals', 500) RETURNING id
    `).get(kid.id);

    expect(() => {
      db.prepare('UPDATE accounts SET balance_cents = -1 WHERE id = ?').run(created.id);
    }).toThrow(/constraint/i);

    expect(balance(created.id)).toBe(500);
    expect(parentToken).toBeTruthy();
  });

  it('lets other account types go negative — only goals are constrained', () => {
    const { kids } = seedFamily();
    const checking = checkingFor(kids[0].id);
    db.prepare('UPDATE accounts SET balance_cents = -250 WHERE id = ?').run(checking.id);
    expect(balance(checking.id)).toBe(-250);
  });

  it('leaves manual_adjustment alone — it only ever adds', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    fundChecking(kid.id, 500);

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${checkingFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({ type: 'manual_adjustment', amount_cents: 900, description: 'correction' });

    expect(res.status).toBe(201);
    expect(balance(checkingFor(kid.id).id)).toBe(1400);
  });
});

// ── A parent can cut a wait short, but only deliberately ─────────────────────

describe('POST /pending-transfers/:ptid/release-now', () => {
  it('applies the cooling-off period to a parent too, then lets them skip it', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 172800 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    // A parent taking money out waits like everyone else.
    const withdrawn = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/withdraw`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({ amount_cents: 1000 });
    expect(withdrawn.body.pending).toBe(true);
    expect(balance(checkingFor(kid.id).id)).toBe(4000);

    const res = await request(app)
      .post(`/api/users/${kid.id}/pending-transfers/${withdrawn.body.pending_transfer.id}/release-now`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({});

    expect(res.status).toBe(200);
    expect(balance(checkingFor(kid.id).id)).toBe(5000);
    expect(db.prepare('SELECT COUNT(*) AS n FROM pending_transfers').get().n).toBe(0);
  });

  it('does not let a kid skip their own wait', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { cooldown_seconds: 172800 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 2500 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });
    const withdrawn = await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/withdraw`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000 });

    const res = await request(app)
      .post(`/api/users/${kid.id}/pending-transfers/${withdrawn.body.pending_transfer.id}/release-now`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({});

    expect(res.status).toBe(403);
    expect(balance(checkingFor(kid.id).id)).toBe(4000);
  });
});

// ── Goals are not a fixed split ──────────────────────────────────────────────

describe('sub-account splits', () => {
  it('refuses a parent-set split that targets a goals account', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    db.prepare('UPDATE users SET require_currency_work = 1 WHERE id = ?').run(kid.id);
    await makeGoalsAccount(parentToken, kid.id);
    const goals = goalsAccountFor(kid.id);

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${checkingFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({
        type: 'allowance',
        amount_cents: 1000,
        description: 'Weekly',
        allocations: [{ account_id: goals.id, account_name: 'Goals', type: 'percent', value: 10 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/fixed split/i);
    expect(db.prepare('SELECT COUNT(*) AS n FROM pending_deposits').get().n).toBe(0);
  });

  it('still allows a split to an ordinary sub-account', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    db.prepare('UPDATE users SET require_currency_work = 1 WHERE id = ?').run(kid.id);
    const savings = db.prepare(
      `INSERT INTO accounts (user_id, name, type) VALUES (?, 'Savings', 'savings') RETURNING id`
    ).get(kid.id);

    const res = await request(app)
      .post(`/api/users/${kid.id}/accounts/${checkingFor(kid.id).id}/transactions`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({
        type: 'allowance',
        amount_cents: 1000,
        description: 'Weekly',
        allocations: [{ account_id: savings.id, account_name: 'Savings', type: 'percent', value: 10 }],
      });

    expect(res.status).toBe(201);
    expect(res.body.pending).toBe(true);
  });
});

// ── Interest ──────────────────────────────────────────────────────────────────

describe('interest', () => {
  it('pays on the lowest balance the period saw, not the closing one', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { interest_bp: 200, interest_period: 'week' });
    const goals = goalsAccountFor(kid.id);

    // Balance dipped to $10.00 mid-week, then climbed to $100.00 by Sunday.
    // 2% of the LOW ($10.00) is $0.20 — a closing-balance rule would pay $2.00.
    db.prepare(`
      UPDATE accounts SET balance_cents = 10000, low_water_cents = 1000, interest_anchor = ?
       WHERE id = ?
    `).run(weeksAgo(1), goals.id);

    postInterest(goals.id);

    expect(balance(goals.id)).toBe(10020);
    const paid = db.prepare(
      `SELECT amount_cents FROM transactions WHERE account_id = ? AND type = 'interest' ORDER BY id ASC`
    ).all(goals.id);
    expect(paid).toHaveLength(1);
    expect(paid[0].amount_cents).toBe(20);
  });

  it('catches up every week it slept through, compounding as it goes', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { interest_bp: 1000 }); // 10% a week
    const goals = goalsAccountFor(kid.id);
    db.prepare('UPDATE accounts SET balance_cents = 10000, low_water_cents = 10000, interest_anchor = ? WHERE id = ?')
      .run(weeksAgo(3), goals.id);

    postInterest(goals.id);

    // 10000 -> 11000 -> 12100 -> 13310: three closed weeks, each on the last.
    expect(balance(goals.id)).toBe(13310);
    expect(db.prepare(
      `SELECT COUNT(*) AS n FROM transactions WHERE account_id = ? AND type = 'interest'`
    ).get(goals.id).n).toBe(3);
    expect(db.prepare('SELECT interest_anchor FROM accounts WHERE id = ?').get(goals.id).interest_anchor)
      .toBe(periodKey('week'));
  });

  it('does not back-pay an account it has never seen before', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { interest_bp: 200 });
    const goals = goalsAccountFor(kid.id);
    db.prepare('UPDATE accounts SET balance_cents = 10000 WHERE id = ?').run(goals.id);

    postInterest(goals.id);

    expect(balance(goals.id)).toBe(10000);
    const after = db.prepare('SELECT interest_anchor, low_water_cents FROM accounts WHERE id = ?').get(goals.id);
    expect(after.interest_anchor).toBe(periodKey('week'));
    expect(after.low_water_cents).toBe(10000);
  });

  it('pays nothing inside the same period', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { interest_bp: 200 });
    const goals = goalsAccountFor(kid.id);
    db.prepare('UPDATE accounts SET balance_cents = 10000, low_water_cents = 10000, interest_anchor = ? WHERE id = ?')
      .run(periodKey('week'), goals.id);

    postInterest(goals.id);
    postInterest(goals.id);

    expect(balance(goals.id)).toBe(10000);
  });

  it('interest lands in the unassigned pool, not inside a goal', async () => {
    const { parentToken, kids } = seedFamily();
    const kid = kids[0];
    await makeGoalsAccount(parentToken, kid.id, { interest_bp: 1000 });
    fundChecking(kid.id, 5000);
    const goal = (await makeGoal(kid.token, kid.id, { name: 'Bike helmet', target_cents: 9900 })).body;
    await request(app)
      .post(`/api/users/${kid.id}/goals/${goal.id}/fund`)
      .set('Authorization', `Bearer ${kid.token}`)
      .send({ amount_cents: 1000, from_account_id: checkingFor(kid.id).id });

    const goals = goalsAccountFor(kid.id);
    db.prepare('UPDATE accounts SET low_water_cents = 1000, interest_anchor = ? WHERE id = ?')
      .run(weeksAgo(1), goals.id);
    postInterest(goals.id);

    const res = await request(app)
      .get(`/api/users/${kid.id}/goals`)
      .set('Authorization', `Bearer ${kid.token}`);

    expect(res.body.goals[0].saved_cents).toBe(1000);
    expect(res.body.unassigned_cents).toBeGreaterThan(0);
  });
});
