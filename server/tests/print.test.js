import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { seedFamily, db } from './setup.js';
import { createPackReport } from '../src/services/badgePrint/reports.js';
import { sanitizeSvg } from '../src/services/badgePrint/svg.js';
import { sanitizeEntry, textHash, voiceFor } from '../src/services/badgePrint/teaching.js';

// Library tables are not wiped between tests, so every badge gets its own slug.
let n = 0;
function seedBadge({ picks = 2 } = {}) {
  n++;
  const badge = db.prepare(`
    INSERT INTO badges (name, slug, category, level_opt_counts, description)
    VALUES (?, ?, 'Discover the Outdoors', ?, 'All about trees.') RETURNING *
  `).get(`Trees ${n}`, `trees-${n}`, JSON.stringify({ level1: picks }));
  db.prepare(`INSERT INTO badge_level_requirements (badge_id, level, sort_order, text, short_text) VALUES (?, 'level1', 0, ?, ?)`)
    .run(badge.id, 'Be able to name the different parts of a tree.', 'Name the parts of a tree');
  const opt = db.prepare(`INSERT INTO badge_optional_requirements (badge_id, req_number, text, short_text) VALUES (?, ?, ?, ?) RETURNING id`);
  const opts = [
    opt.get(badge.id, 8, 'Visit a tree farm.', null).id,
    opt.get(badge.id, 9, 'Draw the life cycle of a tree.', 'Draw a tree life cycle').id,
  ];
  return { badge, opts };
}
const as = (token) => ({ Authorization: `Bearer ${token}` });
const enroll = (token, kidId, badgeId, selectedOptionalIds) =>
  request(app).post(`/api/users/${kidId}/badges/enroll`).set(as(token)).send({ badgeId, selectedOptionalIds });

let fam, kid, other;
beforeEach(() => {
  db.exec('DELETE FROM print_reports; DELETE FROM badge_teaching; DELETE FROM guide_flavor;');
  fam = seedFamily();
  [kid, other] = fam.kids;
  db.prepare(`UPDATE users SET badge_level = 'level1', max_active_badges = 5 WHERE family_id = ?`).run(fam.family.id);
});

describe('what can be printed', () => {
  it('lists a person\'s badges and says which still need optionals chosen', async () => {
    const full = seedBadge(), short = seedBadge();
    expect((await enroll(fam.parentToken, kid.id, full.badge.id, full.opts)).status).toBe(201);
    expect((await enroll(fam.parentToken, kid.id, short.badge.id, [])).status).toBe(201);

    const res = await request(app).get('/api/print/overview').set(as(fam.parentToken));
    expect(res.status).toBe(200);
    const items = res.body.members.find((m) => m.id === kid.id).items;
    expect(items.map((i) => [i.name, i.unpicked])).toEqual([[full.badge.name, 0], [short.badge.name, 2]]);
    expect(res.body.areas.every((a) => a.area.startsWith('Discover'))).toBe(true);
  });

  it('shows a kid only themselves', async () => {
    const res = await request(app).get('/api/print/overview').set(as(kid.token));
    expect(res.body.members.map((m) => m.id)).toEqual([kid.id]);
    expect(res.body.teaching.allowed).toBe(false);
  });
});

describe('instant reports', () => {
  it('prints the catalogue', async () => {
    seedBadge();
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'catalog' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('ready');
    const html = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(html.status).toBe(200);
    expect(html.text).toContain(`Trees ${n}`);
    expect(html.text).toContain('Contents');
  });

  it('prints a person\'s own steps: title in bold, description beneath, and a warning for unpicked optionals', async () => {
    const { badge, opts } = seedBadge({ picks: 2 });
    await enroll(fam.parentToken, kid.id, badge.id, [opts[1]]);            // one of two picks made
    const res = await request(app).post('/api/print/reports').set(as(fam.parentToken))
      .send({ kind: 'pack', userId: kid.id });
    expect(res.body.status).toBe('ready');
    expect(res.body.notes[0]).toMatch(/1 optional still to choose/);
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(fam.parentToken));
    expect(text).toContain('<p class="ishort">Name the parts of a tree</p>');
    expect(text).toContain('Be able to name the different parts of a tree.');
    expect(text).toContain('<p class="ishort">Draw a tree life cycle</p>');
    expect(text).not.toContain('Visit a tree farm.');                     // not picked, so not on the sheet
    expect(text).toMatch(/1 optional still to choose — pick it in the app/);   // said on the badge's own sheet
  });

  it('prints a short step with no separate title in bold, and leaves a long one as plain text', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const steps = db.prepare(`
      SELECT s.id FROM task_steps s JOIN task_sets ts ON ts.id = s.task_set_id
      WHERE ts.badge_id = ? ORDER BY s.id`).all(badge.id);
    const long = 'Spend an afternoon in the woods with a grown-up and a notebook. '.repeat(3).trim();
    db.prepare(`UPDATE task_steps SET name = 'Plant a tree.', description = '' WHERE id = ?`).run(steps[0].id);
    db.prepare(`UPDATE task_steps SET name = ?, description = '' WHERE id = ?`).run(long, steps[1].id);
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(text).toContain('<p class="ishort own">Plant a tree.</p>');
    expect(text).toContain(`<p class="itxt solo">${long}</p>`);
  });

  it('opens each sheet with the badge itself: no cover title, and a ring in the soft level colour', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const level = db.prepare('SELECT badge_level FROM task_sets WHERE badge_id = ?').get(badge.id).badge_level;
    const ring = { preschool: '#FECACA', level1: '#FEF08A', level2: '#BFDBFE', level3: '#86EFAC', level4: '#D1D5DB', level5: '#D1D5DB' }[level];
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    const body = text.slice(text.indexOf('<body'));
    expect(body).not.toMatch(/flow-title|kicker|FamilyDash/);
    expect(body).not.toContain('<h1');
    expect(body).toContain(`--ring:${ring}`);
    expect(body).toMatch(new RegExp(`<p class="eyebrow">Discover [^<]* · [^<]* · ${kid.name}</p><h2 class="name">${badge.name}</h2>`));
  });

  it('prints a ticked box and what the person typed for a step they have done in the app', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const steps = db.prepare(`
      SELECT s.id, s.task_set_id FROM task_steps s JOIN task_sets ts ON ts.id = s.task_set_id
      WHERE ts.badge_id = ? ORDER BY s.id`).all(badge.id);
    db.prepare(`INSERT INTO task_step_completions (task_step_id, task_set_id, user_id, instance, input_response)
                VALUES (?, ?, ?, 1, ?)`).run(steps[0].id, steps[0].task_set_id, kid.id, 'We drew <the> oak in the garden.');
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id, options: { lines: 2 } });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(text.match(/class="box done"/g)).toHaveLength(1);
    expect(text).toContain('<p class="ans">We drew &lt;the&gt; oak in the garden.</p>');
    expect(text.match(/class="rules filled"/g)).toHaveLength(1);       // the other steps keep blank lines
    expect(text).not.toMatch(/\d+ of \d+ done/);                       // a sheet never shows progress
  });

  it('keeps printing the steps a person was enrolled with after the library changes', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    db.prepare(`UPDATE badge_level_requirements SET text = 'A completely rewritten requirement.' WHERE badge_id = ?`).run(badge.id);
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(text).toContain('Be able to name the different parts of a tree.');
    expect(text).not.toContain('A completely rewritten requirement.');
  });

  it('ticks the steps already completed', async () => {
    const { badge, opts } = seedBadge();
    const { body } = await enroll(fam.parentToken, kid.id, badge.id, opts);
    const step = db.prepare('SELECT id FROM task_steps WHERE task_set_id = ? ORDER BY sort_order LIMIT 1').get(body.taskSetId);
    db.prepare(`INSERT INTO task_step_completions (task_step_id, task_set_id, user_id, instance) VALUES (?, ?, ?, 1)`)
      .run(step.id, body.taskSetId, kid.id);
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect((text.match(/class="box done"/g) || []).length).toBe(1);
  });
});

describe('who may print what', () => {
  it('stops a kid printing a sibling\'s badges or reading their report', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, other.id, badge.id, opts);
    expect((await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: other.id })).status).toBe(403);
    const made = await request(app).post('/api/print/reports').set(as(fam.parentToken)).send({ kind: 'pack', userId: other.id });
    expect((await request(app).get(`/api/print/reports/${made.body.id}/html`).set(as(kid.token))).status).toBe(404);
  });

  it('keeps another family out entirely', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const made = await request(app).post('/api/print/reports').set(as(fam.parentToken)).send({ kind: 'pack', userId: kid.id });
    const strangers = seedFamily({ familyName: 'Others', kidNames: ['Zed'] });
    expect((await request(app).get(`/api/print/reports/${made.body.id}`).set(as(strangers.parentToken))).status).toBe(404);
    expect((await request(app).post('/api/print/reports').set(as(strangers.parentToken)).send({ kind: 'pack', userId: kid.id })).status).toBe(404);
  });

  it('refuses learning pages to a kid, and to a family without AI access', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const ask = (token) => request(app).post('/api/print/reports').set(as(token))
      .send({ kind: 'pack', userId: kid.id, options: { includeTeaching: true } });
    expect((await ask(kid.token)).status).toBe(403);
    db.prepare('UPDATE families SET ai_tutor_access = 0 WHERE id = ?').run(fam.family.id);
    const res = await ask(fam.parentToken);
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/not switched on/);
  });
});

describe('learning pages', () => {
  const entry = (title) => ({
    kind: 'learn', eyebrow: 'Learn about it', title,
    body: ['Hi {{name}}. A tree has roots, a trunk, branches and leaves.'],
    figures: [{ caption: 'Parts of a tree', svg: "<svg viewBox='0 0 10 10'><script>alert(1)</script><circle cx='5' cy='5' r='4' onclick='x()'/></svg>" }],
    asides: [{ after: 0, pose: 'shrug', text: "I'm {{guide}}. Roots are just upside-down branches." }],
  });

  it('writes each requirement once, shows progress, and reuses the cache next time', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const person = { id: kid.id, name: kid.name };
    const calls = [];
    const write = async (req) => { calls.push(req.text); return entry(`About: ${req.text.slice(0, 20)}`); };
    const options = { includeTeaching: true, guide: 'doodle', style: 'textbook', tone: 'dry' };

    const first = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person, options, write });
    expect(db.prepare('SELECT status FROM print_reports WHERE id = ?').get(first.id).status).toBe('running');
    await first.started;
    const row = db.prepare('SELECT * FROM print_reports WHERE id = ?').get(first.id);
    expect(row.status).toBe('ready');
    expect([row.progress_done, row.progress_total]).toEqual([3, 3]);
    expect(calls).toHaveLength(3);
    // with learning pages the badge is a booklet: its sheet is the contents, then a section per step
    expect(row.html).toContain('<article class="sheet bk-cover" data-steps="3"');
    expect(row.html.match(/<header class="bk-sec" data-step-head=/g)).toHaveLength(3);   // each section opens with its step
    expect(row.html).toContain(`Hi ${kid.name}. A tree has roots`);            // {{name}} filled at print time
    expect(row.html).toContain("I'm Gus.");                                    // the guide named itself
    expect(row.html).not.toContain('<script>');                               // the model's SVG was cleaned
    expect(row.html).not.toContain('onclick');
    expect(row.html).toContain("<circle cx='5' cy='5' r='4'/>");

    const second = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person, options, write });
    await second.started;
    expect(calls).toHaveLength(3);                                            // nothing written twice
    expect(db.prepare('SELECT COUNT(*) AS c FROM badge_teaching').get().c).toBe(3);
  });

  it('pins a parent\'s comment to a piece of a page, and rewrites that page with it', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person: { id: kid.id, name: kid.name },
      options: { includeTeaching: true, guide: 'kitten' }, write: async (req) => entry(`About: ${req.text.slice(0, 20)}`) });
    await r.started;
    const html = db.prepare('SELECT html FROM print_reports WHERE id = ?').get(r.id).html;
    const ref = /data-ref="([^"]+)"/.exec(html)[1];
    expect(ref).toMatch(new RegExp(`^${badge.id}:level1:[a-f0-9]{20}:plain$`));
    for (const part of ['title', 'p0', 'fig0', 'aside0']) expect(html).toContain(`data-part="${part}"`);

    const say = (token, body) => request(app).post(`/api/print/reports/${r.id}/comments`).set(as(token)).send(body);
    const comment = { ref, part: 'fig0', quote: 'Parts of a tree', comment: 'The roots are drawn above the ground.' };
    expect((await say(kid.token, comment)).status).toBe(403);                // parents only
    expect((await say(fam.parentToken, { ...comment, ref: '1:level1:abc:plain' })).status).toBe(400);   // not in this report
    expect((await say(fam.parentToken, comment)).status).toBe(201);
    const listed = (await request(app).get(`/api/print/reports/${r.id}/comments`).set(as(fam.parentToken))).body.comments;
    expect(listed).toMatchObject([{ ref, part: 'fig0', comment: 'The roots are drawn above the ground.' }]);

    const asked = [];
    const { rewriteWithComments } = await import('../src/services/badgePrint/reports.js');
    const report = db.prepare('SELECT * FROM print_reports WHERE id = ?').get(r.id);
    const job = rewriteWithComments(db, report, { write: async (req) => { asked.push(req); return entry('Rewritten tree page'); } });
    expect(job.pages).toBe(1);
    await job.started;
    expect(asked).toHaveLength(1);                                            // only the commented page
    expect(asked[0].comments).toEqual([{ part: 'the drawing', quote: 'Parts of a tree', comment: 'The roots are drawn above the ground.' }]);
    expect(asked[0].previous.title).toMatch(/^About: /);                      // with the page as it was
    const after = db.prepare('SELECT status, html, notes FROM print_reports WHERE id = ?').get(r.id);
    expect(after.status).toBe('ready');
    expect(after.html).toContain('Rewritten tree page');                       // laid out again in place
    expect(JSON.parse(after.notes)).toContain('Rewrote 1 page with your comments.');
    expect((await request(app).get(`/api/print/reports/${r.id}/comments`).set(as(fam.parentToken))).body.comments).toEqual([]);
  });

  it('rewrites every learning page in a report from scratch when asked', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person: { id: kid.id, name: kid.name },
      options: { includeTeaching: true }, write: async (req) => entry(`Old: ${req.text.slice(0, 20)}`) });
    await r.started;
    const { rewriteWithComments } = await import('../src/services/badgePrint/reports.js');
    const asked = [];
    const job = rewriteWithComments(db, db.prepare('SELECT * FROM print_reports WHERE id = ?').get(r.id),
      { all: true, write: async (req) => { asked.push(req); return entry(`Fresh: ${req.text.slice(0, 20)}`); } });
    expect(job.pages).toBe(3);
    await job.started;
    expect(asked.every((q) => q.previous === undefined && q.comments.length === 0)).toBe(true);   // written as if new
    const after = db.prepare('SELECT html, notes FROM print_reports WHERE id = ?').get(r.id);
    expect(after.html).not.toContain('Old: ');
    expect(JSON.parse(after.notes)).toContain('Rewrote 3 pages.');
  });

  it('keeps a real picture only from the teaching folder, with its credit, and the sources it was checked against', () => {
    const e = sanitizeEntry({ kind: 'learn', title: 'Maps', body: ['A map.'], sources: ['Orienteering map'],
      photos: [{ src: 'teaching/0123456789abcdef0123.jpg', caption: 'A real map', credit: 'Someone, CC BY-SA 3.0, via Wikimedia Commons' }] });
    expect(e.photos).toEqual([{ src: 'teaching/0123456789abcdef0123.jpg', caption: 'A real map', credit: 'Someone, CC BY-SA 3.0, via Wikimedia Commons' }]);
    expect(e.sources).toEqual(['Orienteering map']);
    expect(sanitizeEntry({ kind: 'learn', title: 'x', body: ['y'], photos: [{ src: '../../etc/passwd' }] }).photos).toBeUndefined();
  });

  it('keys the cache on the requirement text and the reading voice', () => {
    expect(textHash('Visit a tree farm.')).toBe(textHash('visit a  tree farm'));
    expect(textHash('Visit a tree farm.')).not.toBe(textHash('Visit a tree nursery.'));
    expect(voiceFor('level1', 'dry')).toBe('early+dry');
    expect(voiceFor('level5', 'nonsense')).toBe('adult+plain');
  });

  it('reports failure instead of printing an empty pack', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const write = async () => { throw new Error('credit balance is too low'); };
    const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id,
      person: { id: kid.id, name: kid.name }, options: { includeTeaching: true }, write });
    await r.started;
    const row = db.prepare('SELECT status, error FROM print_reports WHERE id = ?').get(r.id);
    expect(row.status).toBe('failed');
    expect(row.error).toMatch(/credit balance is too low/);
  });
});

describe('what the model may put on a page', () => {
  it('reduces SVG to plain drawing', () => {
    expect(sanitizeSvg("<svg viewBox='0 0 4 4' onload='x()'><a href='javascript:1'><text>hi</text></a><image href='http://x/y.png'/><rect x='0' y='0' width='4' height='4' fill='url(#g)' stroke='#000'/></svg>"))
      .toBe("<svg viewBox='0 0 4 4'><rect x='0' y='0' width='4' height='4' stroke='#000'/></svg>");
    expect(sanitizeSvg('<div>not a drawing</div>')).toBe('');
    expect(sanitizeSvg('<svg><circle r="1"/></svg>')).toBe('');              // no viewBox, cannot be laid out
  });
  it('drops an entry with nothing to say', () => {
    expect(sanitizeEntry({ kind: 'learn', title: '', body: [] })).toEqual({ kind: 'none' });
    expect(sanitizeEntry({ kind: 'none' })).toEqual({ kind: 'none' });
    expect(sanitizeEntry({ kind: 'weird', title: 'T', body: ['x'], asides: [{ pose: 'dance', text: 'hi' }] }))
      .toMatchObject({ kind: 'learn', asides: [{ pose: 'point', after: 99, text: 'hi' }] });
  });
});

describe('bulleted sections in a step', () => {
  it('reads inline bullets, bulleted lines and bare short lines as lists', async () => {
    const { stepTextBlocks } = await import('../src/services/badgePrint/stepText.js');
    expect(stepTextBlocks('Practice these cuts with a bar of soap: •        Push Cut – Angle the blade away.  Push. •        Score Line – A clear line. •        Stop Cut – Used when scoring.'))
      .toEqual([
        { type: 'p', text: 'Practice these cuts with a bar of soap:' },
        { type: 'ul', items: ['Push Cut – Angle the blade away.  Push.', 'Score Line – A clear line.', 'Stop Cut – Used when scoring.'] },
      ]);
    expect(stepTextBlocks('Record every day:\n• Temperature\n● Cloud type\nIs this typical weather?'))
      .toEqual([
        { type: 'p', text: 'Record every day:' },
        { type: 'ul', items: ['Temperature', 'Cloud type'] },
        { type: 'p', text: 'Is this typical weather?' },
      ]);
    expect(stepTextBlocks('Practice the following carving cuts:\nPush Cut\nScore Line\nStop Cut'))
      .toEqual([{ type: 'p', text: 'Practice the following carving cuts:' }, { type: 'ul', items: ['Push Cut', 'Score Line', 'Stop Cut'] }]);
  });

  it('leaves a sentence with a hard line break, or one line after a colon, as a sentence', async () => {
    const { stepTextBlocks } = await import('../src/services/badgePrint/stepText.js');
    for (const text of [
      'Understand what 9/11 means. Look at pictures of what\nthe World Trade Center looked like before it was destroyed.',
      'Add your house to the map at:\nhttps://example.org/teal-pumpkin',
      'Learn to groom a horse.',
    ]) expect(stepTextBlocks(text)).toEqual([{ type: 'p', text }]);
    expect(stepTextBlocks('')).toEqual([]);
  });

  it('prints the list under its step on a sheet', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const steps = db.prepare(`
      SELECT s.id FROM task_steps s JOIN task_sets ts ON ts.id = s.task_set_id
      WHERE ts.badge_id = ? ORDER BY s.id`).all(badge.id);
    db.prepare(`UPDATE task_steps SET name = ?, description = '' WHERE id = ?`)
      .run('Practice these cuts: •   Push Cut – away from you. •   Stop Cut – <carefully>.', steps[0].id);
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(text).toContain('<p class="ishort own">Practice these cuts:</p><ul class="sub"><li>Push Cut – away from you.</li><li>Stop Cut – &lt;carefully&gt;.</li></ul>');
  });

  it('puts the sign-off line under the badge description, above the steps', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    const body = text.slice(text.indexOf('<body'));
    const sign = body.indexOf('class="sign"'), head = body.indexOf('class="sheet-head"'), list = body.indexOf('class="req-h"');
    expect(head).toBeGreaterThan(-1);
    expect(sign).toBeGreaterThan(head);
    expect(sign).toBeLessThan(list);
  });
});

describe('Letter, two-up', () => {
  const folios = (html) => [...html.matchAll(/<footer class="folio">(\d*)<\/footer>/g)].map((m) => m[1]);

  it('flows a person\'s sheets down two half-Letter columns on landscape Letter', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const res = await request(app).post('/api/print/reports').set(as(kid.token))
      .send({ kind: 'pack', userId: kid.id, options: { paper: 'letter-2up' } });
    expect(res.status).toBe(201);
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(text).toContain('@page { size: 279.4mm 215.9mm; margin: 13mm 12mm; }');
    expect(text).toContain('<section class="page recto flow twoup" data-page-w="139.7" data-page-h="215.9"');
    expect(text).toMatch(/\.twoup \.sheet, \.twoup \.teach-div, \.twoup \.bk-cover \+ \.bk-step, \.twoup \.bk-step\.newpage \{ break-before: column; \}/);   // a badge starts a new half, not a new sheet of paper
  });

  it('lays the catalogue out to be printed two-sided, cut down the middle and stacked', async () => {
    for (let i = 0; i < 14; i++) seedBadge();
    const make = async (paper) => {
      const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'catalog', options: { paper } });
      return (await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token))).text;
    };
    const plain = folios(await make('half-letter'));          // pages in reading order
    const html = await make('letter-2up');
    const imposed = folios(html);
    expect(plain.length % 4).toBe(0);
    expect(imposed).toHaveLength(plain.length);
    expect(html.match(/<div class="sheet2">/g)).toHaveLength(plain.length / 2);
    expect(html).toContain('@page { size: 279.4mm 215.9mm; margin: 0; }');
    // front of sheet k: page 2k+1 beside the matching page of the second half;
    // its back is mirrored, because turning the paper over swaps the halves.
    const half = plain.length / 2, expected = [];
    for (let k = 0; k < half / 2; k++) expected.push(plain[2 * k], plain[half + 2 * k], plain[half + 2 * k + 1], plain[2 * k + 1]);
    expect(imposed).toEqual(expected);
  });
});

describe('the catalogue as a fold-and-staple booklet', () => {
  const folios = (html) => [...html.matchAll(/<footer class="folio">(\d*)<\/footer>/g)].map((m) => m[1]);
  const make = async (options) => {
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'catalog', options });
    expect(res.status).toBe(201);
    const report = (await request(app).get(`/api/print/reports/${res.body.id}`).set(as(kid.token))).body;
    return { report, html: (await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token))).text };
  };

  it('puts the cover sheet first and the middle of the book last', async () => {
    for (let i = 0; i < 14; i++) seedBadge();
    const plain = folios((await make({ paper: 'half-letter' })).html);     // pages in reading order
    const { report, html } = await make({ paper: 'letter-2up', fold: true });
    expect(report.options.fold).toBe(true);
    // the last page is a blank back cover: pages fill whole sheets with it
    const all = [...plain];
    while ((all.length + 1) % 4) all.push(null);
    all.push(null);
    const n = all.length, expected = [];
    expect(report.notes[0]).toMatch(new RegExp(`\\(${n / 4} sheets of Letter, folded\\)`));
    // sheet k, outside: page n-2k beside page 2k+1; inside: page 2k+2 beside page n-2k-1
    for (let k = 0; k < n / 4; k++) expected.push(all[n - 1 - 2 * k], all[2 * k], all[2 * k + 1], all[n - 2 - 2 * k]);
    expect(folios(html)).toEqual(expected.filter((x) => x !== null));
    expect(html.match(/<div class="sheet2">/g)).toHaveLength(n / 2);
    // the first side of paper is the back cover beside the cover; its other side opens with the contents
    const sides = html.split('<div class="sheet2">').slice(1);
    expect(sides[0]).toMatch(/title-page/);
    expect(sides[0].startsWith('<section class="page blank">')).toBe(true);   // the back cover, beside the cover
    expect(sides[1].indexOf('contents-page')).toBeGreaterThan(-1);
    expect(sides[1].indexOf('contents-page')).toBeLessThan(sides[1].lastIndexOf('<section'));   // on the left half: the inside of the cover

    // folding only means something two-up
    expect((await make({ paper: 'a5', fold: true })).report.options.fold).toBe(false);
  });

  it('opens a one-Area booklet with its list of badges, inside the cover', async () => {
    for (let i = 0; i < 5; i++) seedBadge();
    const area = 'Discover the Outdoors';
    const stacked = (await make({ paper: 'letter-2up', area })).html;
    expect(stacked).not.toContain('<h1 class="sec">Contents</h1>');         // cut-and-stack keeps its index at the back
    const { html } = await make({ paper: 'letter-2up', area, fold: true });
    const sides = html.split('<div class="sheet2">').slice(1);
    expect(sides[1]).toMatch(/^<section class="page verso[^>]*>.*?<h1 class="sec">Contents<\/h1><ul class="index">/s);
    // page 2 holds the list, so the first badges are on page 3
    expect(sides[1]).toMatch(/Trees \d+<span class="dots"><\/span><span>3<\/span>/);
    expect(html).not.toContain('<span>Index</span>');
  });
});

describe('a booklet for each Area, in one report', () => {
  it('lays the Areas out back to back, each a whole booklet starting with its cover sheet', async () => {
    for (let i = 0; i < 6; i++) seedBadge();                                  // Discover the Outdoors
    for (let i = 0; i < 7; i++) {
      const { badge } = seedBadge();
      db.prepare(`UPDATE badges SET category = 'Discover Art' WHERE id = ?`).run(badge.id);
    }
    const res = await request(app).post('/api/print/reports').set(as(kid.token))
      .send({ kind: 'catalog', options: { paper: 'letter-2up', fold: true, each: true } });
    expect(res.status).toBe(201);
    const report = (await request(app).get(`/api/print/reports/${res.body.id}`).set(as(kid.token))).body;
    const html = (await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token))).text;
    expect(report.options.each).toBe(true);
    expect(report.notes[0]).toMatch(/^2 booklets on \d+ sheets of Letter/);
    expect(report.notes.slice(1).map((n) => n.split(':')[0])).toEqual(['Art', 'Outdoors']);
    // one document, and each booklet opens on a fresh sheet with its own cover
    expect(html.match(/<body>/g)).toHaveLength(1);
    const sides = html.split('<div class="sheet2">').slice(1);
    const covers = sides.map((s, i) => (/title-page/.test(s) ? i : -1)).filter((i) => i >= 0);
    expect(covers).toHaveLength(2);
    expect(covers.every((i) => i % 2 === 0)).toBe(true);                      // a cover is always on the outside of a sheet
    expect(sides.length % 2).toBe(0);
    const sheetsNoted = report.notes.slice(1).map((n) => Number(n.match(/: (\d+) sheets/)[1]));
    expect(covers[1]).toBe(sheetsNoted[0] * 2);                               // the second booklet starts where the note says

    // without folding there is nothing to make one each of
    const flat = await request(app).post('/api/print/reports').set(as(kid.token))
      .send({ kind: 'catalog', options: { paper: 'letter-2up', each: true } });
    expect((await request(app).get(`/api/print/reports/${flat.body.id}`).set(as(kid.token))).body.options.each).toBe(false);
  });
});

describe('two-sided, two-up sheets', () => {
  it('remembers the choice only for two-up paper, so the report page knows to rearrange the pages', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const make = (options) => request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id, options });
    const twoUp = await make({ paper: 'letter-2up', duplex: true });
    expect((await request(app).get(`/api/print/reports/${twoUp.body.id}`).set(as(kid.token))).body.options.duplex).toBe(true);
    const a5 = await make({ paper: 'a5', duplex: true });
    expect((await request(app).get(`/api/print/reports/${a5.body.id}`).set(as(kid.token))).body.options.duplex).toBe(false);
  });
});

describe('room for a hole punch', () => {
  it('widens the binding margin of badge sheets, and of each half when two-up', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const make = async (options) => {
      const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id, options });
      expect(res.status).toBe(201);
      const report = (await request(app).get(`/api/print/reports/${res.body.id}`).set(as(kid.token))).body;
      const html = (await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token))).text;
      return { report, html };
    };
    const single = await make({ paper: 'half-letter', punch: true });
    expect(single.report.options.punch).toBe(true);
    expect(single.html).toContain('@page { size: 139.7mm 215.9mm; margin: 13mm 12mm 13mm 20mm; }');

    // two-up: each half keeps 12mm on its outer edge and gets 20mm on its left
    const twoUp = await make({ paper: 'letter-2up', punch: true });
    expect(twoUp.html).toContain('@page { size: 279.4mm 215.9mm; margin: 13mm 12mm 13mm 20mm; }');
    expect(twoUp.html).toContain('column-gap: 32mm;');

    const plain = await make({ paper: 'letter-2up' });
    expect(plain.report.options.punch).toBe(false);
    expect(plain.html).toContain('column-gap: 24mm;');
  });
});

describe('a badge with learning pages, as a booklet', () => {
  const page = (title, extra = {}) => ({ kind: 'learn', eyebrow: 'Learn about it', title, body: ['Roots hold the tree up.'], ...extra });
  const make = async (options, write) => {
    const { badge, opts } = seedBadge();
    db.prepare(`UPDATE badge_level_requirements SET ai_mode = 'know' WHERE badge_id = ?`).run(badge.id);
    db.prepare(`UPDATE badge_optional_requirements SET ai_mode = 'go' WHERE badge_id = ? AND req_number = 8`).run(badge.id);
    db.prepare(`UPDATE badge_optional_requirements SET ai_mode = 'make' WHERE badge_id = ? AND req_number = 9`).run(badge.id);
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id,
      person: { id: kid.id, name: kid.name }, options: { includeTeaching: true, ...options }, write });
    await r.started;
    return { badge, html: db.prepare('SELECT html FROM print_reports WHERE id = ?').get(r.id).html };
  };

  it('opens with every step as a contents list: tick box, number and type, title, page, date and initials', async () => {
    const { badge, html } = await make({}, async (req) => page(`About ${req.text.slice(0, 12)}`, { check: 'What holds a tree up?' }));
    const cover = html.slice(html.indexOf('<article class="sheet bk-cover"'), html.indexOf('<article class="teach bk-step'));
    expect(cover).toContain('Earned on <span class="rule"></span> Approved by');
    expect(cover).toContain('<span class="c-step">Step</span><span class="pg">Page</span><span class="gap wide"></span><span class="d">Date</span><span class="gap"></span><span class="i">Initials</span>');
    expect(cover).not.toContain('<table');                                   // rows, so a long list can break across pages
    // the step's short title, its number in a pill with the type's icon, and where its section is
    expect(cover).toMatch(/<span class="pn">1<\/span><svg viewBox="0 0 16 16" aria-label="Learn">.*<span class="st">Name the parts of a tree<\/span>/);
    expect(cover).toContain(`data-goto="st-${badge.id}-1"`);
    expect(cover).toMatch(/aria-label="Visit">.*<span class="st">Visit a tree farm<\/span>/);     // no short title: its own words, no full stop
    expect(cover).toMatch(/aria-label="Action">.*<span class="st">Draw a tree life cycle<\/span>/);
    // the key shows only the types on this badge
    expect(cover).toContain('<b style="color:#1d4ed8">Learn</b>');
    expect(cover).not.toContain('>Share</b>');
    // each section: its number and type, the page's own title, the step to tick, and the question at the end
    expect(html).toContain(`<article class="teach bk-step" id="st-${badge.id}-1"`);
    expect(html).toMatch(/<span class="ty">Learn<\/span><span>· Everyone does this<\/span>/);
    expect(html).toMatch(/<div class="bk-task"><span class="box"><\/span><div><b>Name the parts of a tree<\/b><div class="full"><p>Be able to name/);
    expect(html.match(/<aside class="bk-check" data-part="check">/g)).toHaveLength(3);
    expect(html).toContain('<p class="q">What holds a tree up?</p>');
    expect(html).not.toContain('<article class="teach-div"');                                   // the contents replaces the old title page
  });

  it('lists a step with nothing to teach without a page, and leaves out the question when there is none', async () => {
    const { html } = await make({}, async (req) => (/farm/.test(req.text) ? { kind: 'none' } : page('A page')));
    expect(html).toMatch(/<span class="st">Visit a tree farm<\/span><\/div><\/div><span class="pg">–<\/span>/);
    expect(html.match(/<header class="bk-sec"/g)).toHaveLength(2);
    expect(html).not.toContain('<aside class="bk-check"');
  });

  it('folds into booklets only on two-up paper', async () => {
    const folded = await make({ paper: 'letter-2up', fold: true, punch: true }, async () => page('A page'));
    expect(folded.html).toMatch(/data-margin-x="19" data-margin-y="13" data-bind="10" data-two-up="1" data-fold="1">/);   // the fold is the binding; no punch margin
    // a folded badge opens with its own front cover: the badge, its name, level, and whose it is with their avatar
    expect(folded.html).toMatch(new RegExp(`<article class="bk-front"[^>]*><p class="eyebrow">Discover the Outdoors</p>.*<h1 class="name">${folded.badge.name}</h1><p class="lvl">Level 1</p>(?:<img class="cu-logo"[^>]*>)?<p class="who"><span class="av" style="background:[^"]+">[^<]+</span><span class="nm">${kid.name}</span></p></article>`));
    expect(folded.html).toMatch(/<article class="bk-front"[^>]*>.*<img class="cu-logo" src="[^"]*curiosity-untamed\.png"/);   // the logo, small, near the bottom
    expect(folded.html.indexOf('<article class="bk-front"')).toBeLessThan(folded.html.indexOf('<article class="sheet bk-cover"'));

    // awards have no learning pages, and still fold: a pack's awards share one booklet
    const res = await request(app).post('/api/print/reports').set(as(kid.token))
      .send({ kind: 'pack', userId: kid.id, options: { paper: 'letter-2up', fold: true } });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(text).toContain('data-fold="1"');
    const other = await request(app).post('/api/print/reports').set(as(kid.token))
      .send({ kind: 'pack', userId: kid.id, options: { paper: 'half-letter', fold: true } });
    const half = await request(app).get(`/api/print/reports/${other.body.id}/html`).set(as(kid.token));
    expect(half.text).not.toContain('data-fold');                              // no fold off two-up paper
    expect(half.text).not.toContain('<article class="bk-front"');              // and no front cover
  });

  it('finds a step\'s type by its short title when the enrolled wording has changed since', async () => {
    const { badge, html } = await make({}, async () => page('A page'));
    expect(html).toContain('aria-label="Learn"');
    db.prepare(`UPDATE task_steps SET description = description || ' Use a field guide.'
      WHERE task_set_id IN (SELECT id FROM task_sets WHERE badge_id = ?) AND name = 'Name the parts of a tree'`).run(badge.id);
    const { buildPacks } = await import('../src/services/badgePrint/packs.js');
    const rows = [...buildPacks(db, kid.id).packs.get(badge.id).must];
    expect(rows[0].ai_mode).toBe('know');
    // reworded by a library refresh since: still found if most of the words match
    db.prepare(`UPDATE task_steps SET name = 'Be able to name the different parts of an oak tree.', description = ''
      WHERE task_set_id IN (SELECT id FROM task_sets WHERE badge_id = ?) AND name = 'Name the parts of a tree'`).run(badge.id);
    expect(buildPacks(db, kid.id).packs.get(badge.id).must[0].ai_mode).toBe('know');
  });

  it('starts each step on a new page when asked, and otherwise lets them follow on', async () => {
    const flowing = await make({}, async () => page('A page'));
    expect(flowing.html).not.toContain('bk-step newpage');
    const paged = await make({ stepPages: true }, async () => page('A page'));
    expect(paged.html.match(/<article class="teach bk-step newpage"/g).length).toBeGreaterThanOrEqual(3);
    expect(paged.html).not.toMatch(/<article class="teach bk-step" /);           // every section, not just some
    // the option goes through the API, and only counts with learning pages
    const res = await request(app).post('/api/print/reports').set(as(kid.token))
      .send({ kind: 'pack', userId: kid.id, options: { stepPages: true } });
    expect(res.status).toBe(201);
    expect((await request(app).get(`/api/print/reports/${res.body.id}`).set(as(kid.token))).body.options.stepPages).toBe(false);
  });

  it('keeps a finished step in the contents, marked done and not printed, with its pill', async () => {
    const { badge, opts } = seedBadge();
    db.prepare(`UPDATE badge_level_requirements SET ai_mode = 'know' WHERE badge_id = ?`).run(badge.id);
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const step = db.prepare(`SELECT s.id, s.task_set_id FROM task_steps s JOIN task_sets t ON t.id = s.task_set_id
      WHERE t.badge_id = ? AND s.name = 'Name the parts of a tree'`).get(badge.id);
    db.prepare(`INSERT INTO task_step_completions (task_step_id, task_set_id, user_id, completed_at) VALUES (?, ?, ?, '2026-11-28 15:00:00')`)
      .run(step.id, step.task_set_id, kid.id);
    const written = [];
    const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person: { id: kid.id, name: kid.name },
      options: { includeTeaching: true }, write: async (req) => { written.push(req.text); return page('A page'); } });
    await r.started;
    const html = db.prepare('SELECT html FROM print_reports WHERE id = ?').get(r.id).html;
    expect(html).toMatch(/<span class="box done"><\/span><span class="ip" [^>]*><span class="pn">1<\/span><svg[^>]*aria-label="Learn">/);
    expect(html).toContain('<span class="doneinfo"><b>✓ Completed Nov 28</b><span>not printed</span></span>');
    expect(html).not.toContain(`id="st-${badge.id}-1"`);                      // no learning section for it
    expect(written).not.toContain('Be able to name the different parts of a tree.');   // nor a page written
  });

  it('gives "earn another badge first" a pill of its own', async () => {
    const { badge, opts } = seedBadge();
    db.prepare(`UPDATE badge_level_requirements SET text = 'Earn the Seeds badge first.', short_text = NULL, ai_mode = 'meta' WHERE badge_id = ?`).run(badge.id);
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person: { id: kid.id, name: kid.name },
      options: { includeTeaching: true }, write: async () => page('A page') });
    await r.started;
    const html = db.prepare('SELECT html FROM print_reports WHERE id = ?').get(r.id).html;
    expect(html).toMatch(/aria-label="Earn">.*<span class="st">Earn the Seeds badge first<\/span>/);
  });

  it('classifies a step the library no longer has words for, once, and remembers it', async () => {
    const { classifyMissing } = await import('../src/services/badgePrint/stepModes.js');
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const { buildPacks } = await import('../src/services/badgePrint/packs.js');
    const rows = [...buildPacks(db, kid.id).packs.get(badge.id).must];
    expect(rows[0].ai_mode).toBe(null);                                       // the library row is unclassified
    const client = { messages: { create: async () => ({ content: [{ type: 'tool_use', input: { items: [{ n: 1, mode: 'do' }] } }] }) } };
    expect(await classifyMissing(db, rows, { client })).toBe(1);
    expect(rows[0].ai_mode).toBe('do');
    expect(buildPacks(db, kid.id).packs.get(badge.id).must[0].ai_mode).toBe('do');   // kept on the step
  });

  it('after the question, keeps track of a counted step, or ticks off a bulleted one', async () => {
    const { badge, opts } = seedBadge();
    db.prepare(`UPDATE badge_optional_requirements SET text = 'Try food from at least three different countries.' WHERE id = ?`).run(opts[0]);
    db.prepare(`UPDATE badge_optional_requirements SET text = ? WHERE id = ?`)
      .run('Practice the following cuts: • Push Cut – away from you. • Stop Cut – straight down.', opts[1]);
    db.prepare(`UPDATE badge_level_requirements SET text = 'Spend at least 30 minutes outside.', short_text = NULL WHERE badge_id = ?`).run(badge.id);
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person: { id: kid.id, name: kid.name },
      options: { includeTeaching: true }, write: async () => page('A page', { check: 'Why?' }) });
    await r.started;
    const html = db.prepare('SELECT html FROM print_reports WHERE id = ?').get(r.id).html;
    // three numbered lines for three countries
    expect(html).toMatch(/<aside class="bk-track"><p class="h">Keep track · <span>at least three different countries<\/span><\/p><ol>(<li>.*?<\/li>){3}<\/ol>/);
    // the bullets, each with a box
    expect(html).toContain('<li><span class="box"></span><span>Push Cut – away from you.</span></li><li><span class="box"></span><span>Stop Cut – straight down.</span></li>');
    // thirty minutes is not thirty things
    expect(html.match(/<aside class="bk-track">/g)).toHaveLength(2);
  });

  it('prints a person\'s badges in the order asked for', async () => {
    const one = seedBadge(), two = seedBadge();
    await enroll(fam.parentToken, kid.id, one.badge.id, one.opts);
    await enroll(fam.parentToken, kid.id, two.badge.id, two.opts);
    const ts = (b) => db.prepare('SELECT id FROM task_sets WHERE badge_id = ?').get(b.id).id;
    const make = async (ids) => {
      const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id, options: { taskSetIds: ids } });
      return (await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token))).text;
    };
    const at = (html, b) => html.indexOf(`<h2 class="name">${b.name}</h2>`);
    const first = (html) => (at(html, one.badge) < at(html, two.badge) ? 'one' : 'two');
    expect(first(await make([ts(one.badge), ts(two.badge)]))).toBe('one');
    expect(first(await make([ts(two.badge), ts(one.badge)]))).toBe('two');
  });

  it('rewrites only the guide\'s remarks in the flavor asked for, once', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const write = async () => page('A page', { asides: [{ after: 0, pose: 'point', text: 'Roots drink water.' }] });
    const flavored = [];
    const flavorWrite = async ({ asides, flavor }) => { flavored.push(flavor); return asides.map((a) => ({ ...a, pose: 'wave', text: `What's up, doc? ${a.text}` })); };
    const make = async (extra) => {
      const r = createPackReport(db, { familyId: fam.family.id, createdBy: fam.parent.id, person: { id: kid.id, name: kid.name },
        options: { includeTeaching: true, guide: 'bunny', ...extra }, write, flavorWrite });
      await r.started;
      return db.prepare('SELECT html, options FROM print_reports WHERE id = ?').get(r.id);
    };
    const plain = await make({});
    expect(plain.html).toContain('<p>Roots drink water.</p>');
    expect(flavored).toHaveLength(0);                                         // no flavor, no rewriting

    const sweet = await make({ guideFlavor: "  says what's up doc  " });
    expect(JSON.parse(sweet.options).guideFlavor).toBe("says what's up doc");
    expect(sweet.html).toContain("<p>What's up, doc? Roots drink water.</p>");
    expect(sweet.html).toContain('<p data-part="p0">Roots hold the tree up.</p>');            // the page itself is as written
    const calls = flavored.length;
    expect(calls).toBeGreaterThan(0);
    await make({ guideFlavor: "says what's up doc" });
    expect(flavored).toHaveLength(calls);                                     // kept: the same flavor costs nothing again

    const none = await make({ guide: 'none', guideFlavor: 'extra sweet' });
    expect(JSON.parse(none.options).guideFlavor).toBe('');                   // no guide, no flavor
  });

  it('names a report after what is in it, so a saved PDF is called that too', async () => {
    const { badge, html } = await make({ paper: 'letter-2up', fold: true }, async () => page('A page'));
    const row = db.prepare('SELECT title FROM print_reports ORDER BY id DESC LIMIT 1').get();
    expect(row.title).toBe(`${badge.name} for ${kid.name}`);
    expect(html).toContain(`<title>${badge.name} for ${kid.name}</title>`);
    const cat = await request(app).post('/api/print/reports').set(as(fam.parentToken)).send({ kind: 'catalog', options: {} });
    expect((await request(app).get(`/api/print/reports/${cat.body.id}`).set(as(fam.parentToken))).body.title).toBe('Catalogue');
  });

  it('keeps the model\'s question, and drops an empty one', () => {
    expect(sanitizeEntry(page('T', { check: '  What   holds a tree up? ' })).check).toBe('What holds a tree up?');
    expect('check' in sanitizeEntry(page('T', { check: '' }))).toBe(false);
  });
});

describe('binder covers', () => {
  it('prints each chosen person\'s avatar, name and level pill, full page or 7 × 8.5 in to cut', async () => {
    db.prepare(`UPDATE users SET avatar_emoji = '🦊', avatar_color = '#f97316' WHERE id = ?`).run(kid.id);
    const make = async (token, userIds, paper) => request(app).post('/api/print/reports').set(as(token)).send({ kind: 'covers', userIds, options: { paper } });
    const one = await make(fam.parentToken, [kid.id, other.id], 'letter');
    expect(one.status).toBe(201);
    expect(one.body.title).toBe('Binder covers');
    const html = (await request(app).get(`/api/print/reports/${one.body.id}/html`).set(as(fam.parentToken))).text;
    expect(html).toContain('@page { size: 215.9mm 279.4mm; margin: 0; }');
    // the logo with the level under it; lower down the avatar (no fill) beside the name
    expect(html).toMatch(/<section class="cv"><div class="top"><img class="logo" src="[^"]*curiosity-untamed\.png"[^>]*><p class="lvl" style="background:#FDE047;border-color:#FBBF24;color:#713F12"><span class="an">🦦<\/span>Level 1 · Otter<\/p><\/div>/);
    expect(html).toContain(`<div class="who"><div class="av"><span class="em">🦊</span></div><h1>${kid.name}</h1></div>`);
    expect(html.match(/<div class="sheet">/g)).toHaveLength(2);

    const two = await make(fam.parentToken, [kid.id, other.id, fam.parent.id], 'binder');
    const html2 = (await request(app).get(`/api/print/reports/${two.body.id}/html`).set(as(fam.parentToken))).text;
    expect(html2).toContain('@page { size: 279.4mm 215.9mm; margin: 0; }');    // landscape Letter
    expect(html2).toContain('width: 177.8mm; height: 215.9mm');               // the cover: 7 × 8.5 in
    expect(html2.match(/<div class="sheet">/g)).toHaveLength(3);            // one to a sheet, one cut each
    expect(html2.match(/<div class="cut">/g)).toHaveLength(3);             // the cover's cut at 7 in
    expect(html2.match(/<section class="sp">/g)).toHaveLength(3);           // and a spine beside each
    expect(html2).toContain('width: 28.575mm; height: 215.9mm');            // 1⅛ × 8½ in
    expect(two.body.notes[0]).toBe('3 covers on 3 sheets of Letter.');

    // a kid prints only their own
    expect((await make(kid.token, [other.id], 'letter')).status).toBe(403);
    expect((await make(kid.token, [kid.id], 'letter')).body.title).toBe(`Binder cover for ${kid.name}`);
  });
});

describe('levels and awards sheet', () => {
  it('makes the sheet from the Print page, at the paper asked for', async () => {
    const r = await request(app).post('/api/print/reports').set(as(fam.parentToken)).send({ kind: 'levels', options: { paper: 'letter-2up', punch: true } });
    expect(r.status).toBe(201);
    expect(r.body.title).toBe('Levels and awards');
    const html = (await request(app).get(`/api/print/reports/${r.body.id}/html`).set(as(fam.parentToken))).text;
    expect(html).toContain('Badge levels');
    expect(html.match(/class="cell"/g)).toHaveLength(4);
  });
});

describe('awards on paper', () => {
  it('ticks the steps of an award already done in the app', async () => {
    n++;
    const award = db.prepare(`INSERT INTO badges (name, slug, category, is_award, award_type, award_config, description)
      VALUES (?, ?, 'Awards', 1, 'task_list', ?, 'Life skills.') RETURNING *`)
      .get(`Skills ${n}`, `skills-${n}`, JSON.stringify({ per_level: { level1: [{ type: 'activity', text: 'Make your bed' }, { type: 'activity', text: 'Fold the laundry' }] } }));
    const ts = db.prepare(`INSERT INTO task_sets (family_id, name, badge_id, badge_level) VALUES (?, ?, ?, 'level1') RETURNING id`).get(fam.family.id, award.name, award.id).id;
    db.prepare('INSERT INTO task_assignments (task_set_id, user_id) VALUES (?, ?)').run(ts, kid.id);
    const step = db.prepare('INSERT INTO task_steps (task_set_id, name, sort_order) VALUES (?, ?, ?) RETURNING id');
    const bed = step.get(ts, 'Make your bed', 0).id;
    step.get(ts, 'Fold the laundry', 1);
    db.prepare('INSERT INTO task_step_completions (task_step_id, task_set_id, user_id) VALUES (?, ?, ?)').run(bed, ts, kid.id);
    const res = await request(app).post('/api/print/reports').set(as(kid.token)).send({ kind: 'pack', userId: kid.id, options: { taskSetIds: [ts] } });
    const { text } = await request(app).get(`/api/print/reports/${res.body.id}/html`).set(as(kid.token));
    expect(text).toContain('<li><span class="box done"></span><span class="t">Make your bed</span>');
    expect(text).toContain('<li><span class="box"></span><span class="t">Fold the laundry</span>');
  });
});


describe('badges to order', () => {
  it('lists earned badges not yet ordered, by kid, and takes them off once ordered', async () => {
    const { badge, opts } = seedBadge();
    await enroll(fam.parentToken, kid.id, badge.id, opts);
    const ts = db.prepare('SELECT ts.id FROM task_sets ts JOIN task_assignments ta ON ta.task_set_id = ts.id WHERE ts.badge_id = ? AND ta.user_id = ?').get(badge.id, kid.id).id;
    const list = async (token = fam.parentToken) => request(app).get('/api/badge-orders').set(as(token));
    const has = (body) => body.kids.some((k) => k.badges.some((b) => b.taskSetId === ts));
    expect(has((await list()).body)).toBe(false);                            // not earned yet

    for (const s of db.prepare('SELECT id, repeat_count FROM task_steps WHERE task_set_id = ? AND is_active = 1').all(ts)) {
      for (let i = 1; i <= (s.repeat_count || 1); i++) {
        db.prepare(`INSERT INTO task_step_completions (task_step_id, task_set_id, user_id, instance) VALUES (?, ?, ?, ?)`).run(s.id, ts, kid.id, i);
      }
    }
    const earned = (await list()).body;
    expect(has(earned)).toBe(true);
    expect(earned.kids.find((k) => k.id === kid.id).badges.find((b) => b.taskSetId === ts)).toMatchObject({ badgeId: badge.id, isAward: false });
    expect((await list(kid.token)).status).toBe(403);                         // parents only

    const mark = (ordered) => request(app).post('/api/badge-orders/mark').set(as(fam.parentToken)).send({ items: [{ userId: kid.id, taskSetId: ts }], ordered });
    expect((await mark(true)).body.changed).toBe(1);
    expect(has((await list()).body)).toBe(false);                            // ordered: off the list
    const shelf = (await request(app).get(`/api/users/${kid.id}/task-assignments?archived=all`).set(as(fam.parentToken))).body;
    expect((shelf.taskSets || shelf).find((x) => x.id === ts).badge_ordered_at).toBeTruthy();   // the shelf knows
    await mark(false);
    expect(has((await list()).body)).toBe(true);                             // undone
  });
});
