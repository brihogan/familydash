/**
 * Printing: the badge catalogue, and one person's badges and awards.
 *
 *   GET    /api/print/overview              who can be printed for, and what they have on the go
 *   POST   /api/print/estimate              what a pack with learning pages would need written
 *   POST   /api/print/reports               make a report (catalogue or pack)
 *   GET    /api/print/reports               this family's reports, newest first
 *   GET    /api/print/reports/:id           one report's status and progress
 *   GET    /api/print/reports/:id/html      the finished page, ready to print
 *   DELETE /api/print/reports/:id
 *
 * Anyone in the family can print the catalogue and their own pack; a parent
 * can print anyone's. Learning pages spend the Anthropic key, so they are
 * parent-only AND need the same family-level switch as the AI tutor
 * (`families.ai_tutor_access`, set by a super admin).
 */
import { Router } from 'express';
import { z } from 'zod';
import db from '../db/db.js';
import { authenticate } from '../middleware/auth.js';
import { assertSameFamily } from '../utils/assertions.js';
import { listPrintable } from '../services/badgePrint/packs.js';
import {
  createCatalogReport, createPackReport, createCoverReport, createLevelsReport, estimatePack,
  openComments, reportRefs, rewriteWithComments,
  PAPERS, STYLES, GUIDES, TEACHING_LIMIT, EST_COST_PER_ENTRY, catalogAreas
} from '../services/badgePrint/reports.js';
import { teachingConfigured, TONES, TEACHING_MODEL } from '../services/badgePrint/teaching.js';

const router = Router();
router.use(authenticate);

const fail = (status, message) => Object.assign(new Error(message), { status });

function teachingAllowed(req) {
  if (req.user.role !== 'parent') return { ok: false, why: 'Only a parent can generate learning pages.' };
  const fam = db.prepare('SELECT ai_tutor_access FROM families WHERE id = ?').get(req.user.familyId);
  if (!fam?.ai_tutor_access) return { ok: false, why: 'AI features are not switched on for this family.' };
  if (!teachingConfigured()) return { ok: false, why: 'The server has no Anthropic API key.' };
  return { ok: true, why: '' };
}

// A kid may print their own; a parent may print anyone in the family.
function subject(req, userId) {
  const id = Number(userId);
  if (!Number.isInteger(id)) throw fail(400, 'Choose who this is for.');
  assertSameFamily(id, req.user.familyId);
  if (req.user.role !== 'parent' && req.user.userId !== id) throw fail(403, 'You can only print your own badges.');
  return db.prepare('SELECT id, name, badge_level, avatar_emoji, avatar_color FROM users WHERE id = ?').get(id);
}

const optionsSchema = z.object({
  paper: z.enum([...PAPERS, 'binder']).optional(),   // binder: covers only
  area: z.string().max(60).optional(),
  taskSetIds: z.array(z.number().int()).max(200).optional(),
  includeTeaching: z.boolean().optional(),
  duplex: z.boolean().optional(),
  punch: z.boolean().optional(),
  fold: z.boolean().optional(),
  stepPages: z.boolean().optional(),
  each: z.boolean().optional(),
  style: z.enum(STYLES).optional(),
  guide: z.enum(GUIDES).optional(),
  guideName: z.string().max(30).optional(),
  guideFlavor: z.string().max(200).optional(),
  guideEasy: z.boolean().optional(),
  tone: z.enum(Object.keys(TONES)).optional(),
  lines: z.number().int().min(0).max(5).optional(),
}).strict();

const publicRow = (r) => ({
  id: r.id, kind: r.kind, title: r.title, status: r.status,
  progressDone: r.progress_done, progressTotal: r.progress_total,
  subjectUserId: r.subject_user_id, notes: JSON.parse(r.notes || '[]'), error: r.error || null,
  options: JSON.parse(r.options || '{}'), createdAt: r.created_at, finishedAt: r.finished_at,
});
const reportFor = (req) => {
  const r = db.prepare('SELECT * FROM print_reports WHERE id = ? AND family_id = ?').get(Number(req.params.id), req.user.familyId);
  if (!r) throw fail(404, 'Report not found.');
  if (req.user.role !== 'parent' && r.subject_user_id && r.subject_user_id !== req.user.userId) throw fail(404, 'Report not found.');
  return r;
};

router.get('/overview', (req, res, next) => {
  try {
    const members = db.prepare(
      `SELECT id, name, role, badge_level, avatar_emoji, avatar_color FROM users WHERE family_id = ? AND is_active = 1 ORDER BY role DESC, name ASC`
    ).all(req.user.familyId)
      .filter((m) => req.user.role === 'parent' || m.id === req.user.userId)
      .map((m) => ({ id: m.id, name: m.name, badgeLevel: m.badge_level, avatarEmoji: m.avatar_emoji, avatarColor: m.avatar_color, items: listPrintable(db, m.id) }))
      .filter((m) => m.items.length > 0 || m.badgeLevel);
    const areas = catalogAreas(db);
    const t = teachingAllowed(req);
    res.json({
      members, areas,
      teaching: { allowed: t.ok, reason: t.why, limitPerReport: TEACHING_LIMIT, costPerPage: EST_COST_PER_ENTRY, model: TEACHING_MODEL },
      choices: { papers: PAPERS, styles: STYLES, guides: GUIDES, tones: Object.keys(TONES) },
    });
  } catch (e) { next(e); }
});

router.post('/estimate', (req, res, next) => {
  try {
    const body = z.object({ userId: z.number().int(), options: optionsSchema.default({}) }).parse(req.body);
    const person = subject(req, body.userId);
    res.json(estimatePack(db, person.id, body.options));
  } catch (e) { next(e); }
});

router.post('/reports', (req, res, next) => {
  try {
    const body = z.object({
      kind: z.enum(['catalog', 'pack', 'covers', 'levels']),
      userIds: z.array(z.number().int()).max(50).optional(),
      userId: z.number().int().optional(),
      options: optionsSchema.default({}),
    }).parse(req.body);

    let id;
    if (body.kind === 'levels') {
      id = createLevelsReport(db, { familyId: req.user.familyId, createdBy: req.user.userId, paper: body.options.paper, punch: body.options.punch });
    } else if (body.kind === 'covers') {
      // Binder covers: anyone in the family a parent picks; a kid only their own.
      const ids = [...new Set(body.userIds || [])];
      if (!ids.length) throw fail(400, 'Choose who to print covers for.');
      const people = ids.map((uid) => subject(req, uid))
        .map((p) => db.prepare('SELECT id, name, avatar_emoji, avatar_color, badge_level FROM users WHERE id = ?').get(p.id));
      id = createCoverReport(db, { familyId: req.user.familyId, createdBy: req.user.userId, people, paper: body.options.paper });
    } else if (body.kind === 'catalog') {
      id = createCatalogReport(db, { familyId: req.user.familyId, createdBy: req.user.userId, options: body.options });
    } else {
      const person = subject(req, body.userId);
      if (body.options.includeTeaching) {
        const t = teachingAllowed(req);
        if (!t.ok) throw fail(403, t.why);
        const busy = db.prepare(`SELECT COUNT(*) AS n FROM print_reports WHERE family_id = ? AND status = 'running'`).get(req.user.familyId).n;
        if (busy) throw fail(409, 'A report is already being written. Wait for it to finish, then start the next.');
      }
      ({ id } = createPackReport(db, { familyId: req.user.familyId, createdBy: req.user.userId, person, options: body.options }));
    }
    res.status(201).json(publicRow(db.prepare('SELECT * FROM print_reports WHERE id = ?').get(id)));
  } catch (e) { next(e); }
});

router.get('/reports', (req, res, next) => {
  try {
    const rows = db.prepare(
      `SELECT id, kind, title, status, progress_done, progress_total, subject_user_id, notes, error, options, created_at, finished_at
         FROM print_reports WHERE family_id = ? ORDER BY id DESC LIMIT 40`
    ).all(req.user.familyId)
      .filter((r) => req.user.role === 'parent' || !r.subject_user_id || r.subject_user_id === req.user.userId);
    res.json({ reports: rows.map(publicRow) });
  } catch (e) { next(e); }
});

router.get('/reports/:id', (req, res, next) => {
  try { res.json(publicRow(reportFor(req))); } catch (e) { next(e); }
});

router.get('/reports/:id/html', (req, res, next) => {
  try {
    const r = reportFor(req);
    if (r.status !== 'ready' || !r.html) throw fail(409, 'This report is not ready yet.');
    res.type('html').send(r.html);
  } catch (e) { next(e); }
});

// ── comments on learning pages, and rewriting with them ──
const parentOnly = (req) => { if (req.user.role !== 'parent') throw fail(403, 'Only a parent can comment on learning pages.'); };

router.get('/reports/:id/comments', (req, res, next) => {
  try {
    const r = reportFor(req);
    res.json({ comments: openComments(db, req.user.familyId, reportRefs(r.html)) });
  } catch (e) { next(e); }
});

router.post('/reports/:id/comments', (req, res, next) => {
  try {
    parentOnly(req);
    const r = reportFor(req);
    const body = z.object({
      ref: z.string().max(120), part: z.string().regex(/^(title|check|p\d+|fig\d+|photo\d+|l\d+(i\d+)?|aside\d+)$/),
      quote: z.string().max(600).optional(), comment: z.string().trim().min(1).max(1000),
    }).parse(req.body);
    if (!reportRefs(r.html).includes(body.ref)) throw fail(400, 'That page is not in this report.');
    const id = db.prepare(`INSERT INTO teaching_comments (family_id, ref, part, quote, comment, created_by) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(req.user.familyId, body.ref, body.part, body.quote || null, body.comment, req.user.userId).lastInsertRowid;
    res.status(201).json(db.prepare('SELECT id, ref, part, quote, comment, created_at FROM teaching_comments WHERE id = ?').get(id));
  } catch (e) { next(e); }
});

router.delete('/reports/:id/comments/:cid', (req, res, next) => {
  try {
    parentOnly(req);
    reportFor(req);
    db.prepare('DELETE FROM teaching_comments WHERE id = ? AND family_id = ? AND resolved_at IS NULL').run(Number(req.params.cid), req.user.familyId);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/reports/:id/rewrite', (req, res, next) => {
  try {
    parentOnly(req);
    const r = reportFor(req);
    if (r.kind !== 'pack' || r.status !== 'ready') throw fail(409, 'Only a finished badge report can be rewritten.');
    const t = teachingAllowed(req);
    if (!t.ok) throw fail(403, t.why);
    const busy = db.prepare(`SELECT COUNT(*) AS n FROM print_reports WHERE family_id = ? AND status = 'running'`).get(req.user.familyId).n;
    if (busy) throw fail(409, 'A report is already being written. Wait for it to finish, then rewrite.');
    const all = !!req.body?.all;      // every learning page, not only the commented ones
    const { pages } = rewriteWithComments(db, r, { all });
    res.status(202).json({ ...publicRow(db.prepare('SELECT * FROM print_reports WHERE id = ?').get(r.id)), pages });
  } catch (e) { next(e); }
});

router.delete('/reports/:id', (req, res, next) => {
  try {
    const r = reportFor(req);
    if (r.status === 'running') throw fail(409, 'This report is still being written.');
    db.prepare('DELETE FROM print_reports WHERE id = ?').run(r.id);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
