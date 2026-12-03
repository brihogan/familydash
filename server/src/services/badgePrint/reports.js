/**
 * Print reports: the badge catalogue, or one person's badges and awards.
 *
 * A report is a row in print_reports holding finished, print-ready HTML.
 * Catalogues and plain packs are rendered on the spot. A pack with teaching
 * pages has to write whatever is not yet cached — one model call per
 * requirement — so it runs in the background and the row carries its progress;
 * the family can close the page and come back.
 */
import { existsSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { renderHandbook } from './render.js';
import { loadLibrary, buildPacks } from './packs.js';
import { ensureTeaching, getCached, voiceFor, countMissing, textHash, rewriteEntry, TONES } from './teaching.js';
import { classifyMissing } from './stepModes.js';
import { cleanFlavor, ensureFlavor, withFlavor } from './guideFlavor.js';
import { renderLevelsSheet, LEVEL_PAPERS, LEVELS } from './levelsSheet.js';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATABASE_PATH && process.env.DATABASE_PATH !== ':memory:'
  ? dirname(process.env.DATABASE_PATH) : join(here, '..', '..', '..', '..', 'data');
const badgeImagesDir = join(dataDir, 'uploads', 'badges');
// Each Area's cover picture: server/assets/area-covers/<area>.jpg, e.g. "Discover the
// World" → world.jpg, "Discover Health & Safety" → health-safety.jpg.
const areaCoversDir = join(here, '..', '..', '..', 'assets', 'area-covers');
export const areaSlug = (area) => String(area || '').replace(/^Discover (the )?/i, '').toLowerCase()
  .replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// The programme's logo, on booklet covers.
const LOGO = existsSync(join(areaCoversDir, 'curiosity-untamed.png')) ? '/api/uploads/areas/curiosity-untamed.png' : null;
const areaCover = (area) => {
  const file = `${areaSlug(area)}.jpg`;
  return area && existsSync(join(areaCoversDir, file)) ? `/api/uploads/areas/${file}` : null;
};

export const PAPERS = ['a5', 'half-letter', 'letter', 'a4', 'letter-2up'];
export const STYLES = ['plain', 'comic', 'textbook', 'scientific'];
export const GUIDES = ['none', 'kitten', 'doodle', 'bunny', 'turtle'];
export const TEACHING_LIMIT = Number(process.env.TEACHING_MAX_PER_REPORT || 60);
// Roughly what one written requirement costs on the default model; shown to the
// parent before they start, never billed from.
export const EST_COST_PER_ENTRY = 0.15;   // with Wikipedia lookups and a second look

function imageResolver() {
  const have = new Set(existsSync(badgeImagesDir) ? readdirSync(badgeImagesDir) : []);
  return (b) => (b.image_file && have.has(b.image_file) ? `/api/uploads/badges/${encodeURIComponent(b.image_file)}` : null);
}

const clean = (o) => ({
  paper: PAPERS.includes(o.paper) ? o.paper : 'a5',
  style: STYLES.includes(o.style) ? o.style : 'plain',
  guide: GUIDES.includes(o.guide) ? o.guide : 'none',
  guideName: String(o.guideName || '').trim().slice(0, 30),
  // What the guide should be like, in the family's words; only with a guide.
  guideFlavor: o.guide && o.guide !== 'none' ? cleanFlavor(o.guideFlavor) : '',
  // The guide talks in tiny words and emojis, for a preschool reader.
  guideEasy: !!(o.guide && o.guide !== 'none' && o.guideEasy),
  tone: TONES[o.tone] ? o.tone : 'plain',
  lines: Math.max(0, Math.min(5, Number.isFinite(+o.lines) ? Math.round(+o.lines) : 2)),
  area: String(o.area || '').trim().slice(0, 60),
  includeTeaching: !!o.includeTeaching,
  // Two-sided only means something two-up: the report page rearranges the half-pages
  // (client/src/utils/paginateSheets.js); the document itself is the same either way.
  duplex: !!o.duplex && o.paper === 'letter-2up',
  // Two-up as fold-and-staple booklets instead of cut-and-stack: the catalogue,
  // or a person's badges with learning pages, each badge its own booklet.
  fold: !!o.fold && o.paper === 'letter-2up',
  // Every Area as its own booklet, one after another in a single report.
  each: !!o.each && !!o.fold && o.paper === 'letter-2up',
  // With learning pages: each step's section starts on a page of its own.
  stepPages: !!o.stepPages && !!o.includeTeaching,
  // Room for a three-hole punch on the binding edge of badge sheets.
  punch: !!o.punch,
  taskSetIds: Array.isArray(o.taskSetIds) ? o.taskSetIds.map(Number).filter(Number.isInteger) : null,
});

export function renderCatalog(db, o) {
  const opts = clean(o);
  return renderHandbook({
    mode: 'catalog', 'per-page': 6, sections: true, index: true, paper: opts.paper, fold: opts.fold,
    area: opts.area || undefined, 'no-type': !!opts.area,
    title: opts.area || 'The Badge Book',
    subtitle: opts.area ? 'Badges in this Area of Discovery' : 'Every badge, by Area of Discovery',
  }, { lib: loadLibrary(db), imgSrc: imageResolver(), areaCover, logo: LOGO });
}

// What a person's report is called: in the reports list, and as the page's
// title, which a browser offers as the file name when printing to PDF.
//   one badge    "Orienteering for Brian"     awards only  "Awards for Brian"
//   anything else "Brian's badges"
function packTitle(person, built) {
  const items = built.items || [];
  const badges = items.filter((i) => !i.isAward), awards = items.filter((i) => i.isAward);
  if (badges.length === 1 && !awards.length) return `${badges[0].name} for ${person.name}`;
  if (!badges.length && awards.length === 1) return `${awards[0].name} for ${person.name}`;
  if (!badges.length && awards.length) return `Awards for ${person.name}`;
  return `${person.name}'s badges`;
}

function renderPack(db, person, o, built) {
  const opts = clean(o);
  const lib = loadLibrary(db);
  const teachLookup = opts.includeTeaching
    ? (b, row) => {
      const voice = voiceFor(built.packs.get(b.id)?.level, opts.tone);
      const entry = getCached(db, b.id, row.text, voice) || null;
      const out = withFlavor(db, entry, { badgeId: b.id, text: row.text, voice, guide: opts.guide, flavor: opts.guideFlavor, easy: opts.guideEasy });
      // Which cached page this is, so a parent's comment on it can find it again.
      const level = built.packs.get(b.id)?.level;
      return out && out.kind !== 'none' ? { ...out, ref: `${b.id}:${level}:${textHash(row.text)}:${opts.tone}` } : out;
    }
    : undefined;
  return renderHandbook({
    mode: 'worksheet', paper: opts.paper, for: person.name, lines: opts.lines, punch: opts.punch,
    avatar: person.avatar_emoji || '', 'avatar-color': person.avatar_color || '',
    // Each badge folded into its own booklet (the report page imposes it); a pack's awards share one.
    fold: opts.fold,
    'step-pages': opts.stepPages,
    title: packTitle(person, built),
    subtitle: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    style: opts.includeTeaching ? opts.style : 'plain',
    guide: opts.includeTeaching && opts.guide !== 'none' ? opts.guide : '',
    'guide-name': opts.guideName || ({ kitten: 'Pip', doodle: 'Gus', bunny: 'Clover', turtle: 'Pebble' }[opts.guide] || ''),
  }, { lib, imgSrc: imageResolver(), packs: built.packs, callouts: built.callouts, teachLookup, logo: LOGO });
}

/** What a pack would involve, before anyone commits to generating it. */
export function estimatePack(db, userId, o) {
  const opts = clean(o);
  const built = buildPacks(db, userId, opts.taskSetIds);
  const { requirements, missing } = countMissing(db, built.rows, opts.tone);
  const toWrite = Math.min(missing, TEACHING_LIMIT);
  return {
    sheets: built.packs.size, requirements, cached: requirements - missing, toWrite,
    overLimit: Math.max(0, missing - TEACHING_LIMIT),
    estimatedCost: +(toWrite * EST_COST_PER_ENTRY).toFixed(2),
    callouts: built.callouts,
  };
}

const insert = (db, r) => Number(db.prepare(`
  INSERT INTO print_reports (family_id, created_by, subject_user_id, kind, title, options, status, progress_total, html, notes, finished_at)
  VALUES (@family_id, @created_by, @subject_user_id, @kind, @title, @options, @status, @progress_total, @html, @notes, @finished_at)
`).run(r).lastInsertRowid);

// The Areas of Discovery with enough badges to make a book of, in the catalogue's order.
export function catalogAreas(db) {
  return db.prepare(`
    SELECT category AS area, COUNT(*) AS badges FROM badges
    WHERE is_active = 1 AND COALESCE(is_award, 0) = 0 AND category LIKE 'Discover %'
    GROUP BY category ORDER BY category`).all().filter((a) => a.badges >= 5);
}

// Every Area as its own fold-and-staple booklet, in one document so it is one
// print job. Each booklet is whole sheets of paper, so they come off the
// printer as separate stacks one after another; the notes say how many sheets
// each one takes.
function renderAreaBooklets(db, opts) {
  const parts = catalogAreas(db).map(({ area }) => ({ area, out: renderCatalog(db, { ...opts, area }) }));
  if (!parts.length) return null;
  const bodyOf = (html) => html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
  const first = parts[0].out.html;
  // The stylesheet is the same for every Area: only the pages differ.
  const html = first.slice(0, first.indexOf('<body>') + 6)
    + parts.map((p) => bodyOf(p.out.html)).join('\n')
    + first.slice(first.lastIndexOf('</body>'));
  const sheets = parts.map((p) => Math.ceil(p.out.pages / 4));
  return {
    html,
    notes: [
      `${parts.length} booklets on ${sheets.reduce((a, b) => a + b, 0)} sheets of Letter, in this order. Count each one off the stack, then fold and staple it.`,
      ...parts.map((p, i) => `${p.area.replace(/^Discover (the )?/, '')}: ${sheets[i]} sheets (${p.out.badgeCount} badges)`),
    ],
  };
}

export function createCatalogReport(db, { familyId, createdBy, options }) {
  const opts = clean(options);
  const booklets = opts.each ? renderAreaBooklets(db, opts) : null;
  if (booklets) {
    return insert(db, {
      family_id: familyId, created_by: createdBy, subject_user_id: null, kind: 'catalog',
      title: 'Catalogue — a booklet for each Area',
      options: JSON.stringify({ ...opts, area: '' }), status: 'ready', progress_total: 0, html: booklets.html,
      notes: JSON.stringify(booklets.notes), finished_at: new Date().toISOString(),
    });
  }
  const out = renderCatalog(db, opts);
  return insert(db, {
    family_id: familyId, created_by: createdBy, subject_user_id: null, kind: 'catalog',
    title: opts.area ? `Catalogue — ${opts.area.replace(/^Discover (the )?/, '')}` : 'Catalogue',
    options: JSON.stringify(opts), status: 'ready', progress_total: 0, html: out.html,
    // A booklet's sheet of Letter carries four pages; otherwise a leaf carries two.
    notes: JSON.stringify([opts.fold
      ? `${out.badgeCount} badges on ${out.pages} pages (${Math.ceil(out.pages / 4)} sheets of Letter, folded).`
      : `${out.badgeCount} badges on ${out.pages} pages (${Math.ceil(out.pages / 2)} sheets, printed both sides).`]),
    finished_at: new Date().toISOString(),
  });
}

/**
 * A person's pack. Returns the report id straight away. With teaching pages
 * the writing carries on after this returns — `started` is its promise, for
 * tests and for nothing else.
 */
export function createPackReport(db, { familyId, createdBy, person, options, write, flavorWrite }) {
  const opts = clean(options);
  const built = buildPacks(db, person.id, opts.taskSetIds);
  if (!built.packs.size) throw Object.assign(new Error('Nothing to print — no badges or awards are selected.'), { status: 400 });
  const title = packTitle(person, built);
  const notes = [...built.callouts];

  if (!opts.includeTeaching) {
    const out = renderPack(db, person, opts, built);
    const id = insert(db, {
      family_id: familyId, created_by: createdBy, subject_user_id: person.id, kind: 'pack', title,
      options: JSON.stringify(opts), status: 'ready', progress_total: 0, html: out.html,
      notes: JSON.stringify(notes), finished_at: new Date().toISOString(),
    });
    return { id, started: Promise.resolve() };
  }

  const id = insert(db, {
    family_id: familyId, created_by: createdBy, subject_user_id: person.id, kind: 'pack', title,
    options: JSON.stringify(opts), status: 'running', progress_total: 0, html: null,
    notes: JSON.stringify(notes), finished_at: null,
  });
  const progress = db.prepare('UPDATE print_reports SET progress_done = ?, progress_total = ? WHERE id = ?');
  const badgesById = new Map(loadLibrary(db).badges.map((b) => [b.id, b]));
  const started = (async () => {
    try {
      // Steps reworded since the library classified them get their kind now (one small call).
      if (!write) await classifyMissing(db, [...built.packs.values()].flatMap((p) => [...p.must, ...p.pool]));
      const res = await ensureTeaching({
        db, rows: built.rows, badgesById, tone: opts.tone, limit: TEACHING_LIMIT,
        onProgress: (done, total) => progress.run(done, total, id), ...(write ? { write } : {}),
      });
      if (res.total > 0 && res.written === 0) {
        throw new Error(`None of the ${res.total} learning pages could be written. ${res.lastError || ''}`.trim());
      }
      if (res.failed) notes.push(`${res.failed} learning page${res.failed === 1 ? '' : 's'} could not be written and ${res.failed === 1 ? 'is' : 'are'} missing. Generate again to retry — the rest are kept.`);
      if ((opts.guideFlavor || opts.guideEasy) && opts.guide !== 'none') {
        const f = await ensureFlavor({ db, rows: built.rows, tone: opts.tone, guide: opts.guide, flavor: opts.guideFlavor, easy: opts.guideEasy,
          ...(flavorWrite ? { write: flavorWrite } : write ? { write: async ({ asides }) => asides } : {}) });
        if (f.failed) notes.push(`The guide's remarks on ${f.failed} page${f.failed === 1 ? '' : 's'} could not be rewritten as asked, so they are as usual there.`);
      }
      if (res.skipped) notes.push(`${res.skipped} requirement${res.skipped === 1 ? ' has' : 's have'} no learning page yet: one report writes at most ${TEACHING_LIMIT} new pages. Generate again to continue.`);
      const out = renderPack(db, person, opts, built);
      db.prepare(`UPDATE print_reports SET status = 'ready', html = ?, notes = ?, finished_at = datetime('now') WHERE id = ?`)
        .run(out.html, JSON.stringify(notes), id);
    } catch (e) {
      db.prepare(`UPDATE print_reports SET status = 'failed', error = ?, finished_at = datetime('now') WHERE id = ?`)
        .run(String(e.message || e).slice(0, 500), id);
    }
  })();
  return { id, started };
}

// ── comments and rewrites ──────────────────────────────────────────────────
// In the report viewer a parent can pin a comment to any piece of a learning
// page. "Rewrite with my comments" rewrites each commented page with them (the
// writer looks things up again and gets a second look), then lays the report
// out again in place.

/** The pages a report shows: their refs, from the data-ref the renderer put on each. */
export const reportRefs = (html) => [...new Set([...String(html || '').matchAll(/data-ref="([^"]+)"/g)].map((m) => m[1]))];

/** A part code in words, for the writer. */
export function partLabel(part) {
  let m;
  if (part === 'title') return 'the title';
  if (part === 'check') return 'the check-yourself question';
  if ((m = /^p(\d+)$/.exec(part))) return `paragraph ${+m[1] + 1}`;
  if ((m = /^fig(\d+)$/.exec(part))) return 'the drawing';
  if ((m = /^photo(\d+)$/.exec(part))) return 'the photo';
  if ((m = /^l(\d+)i(\d+)$/.exec(part))) return `list ${+m[1] + 1}, item ${+m[2] + 1}`;
  if ((m = /^l(\d+)$/.exec(part))) return `the heading of list ${+m[1] + 1}`;
  if ((m = /^aside(\d+)$/.exec(part))) return `the guide's remark ${+m[1] + 1}`;
  return part;
}

export function openComments(db, familyId, refs) {
  if (!refs.length) return [];
  return db.prepare(`SELECT id, ref, part, quote, comment, created_at FROM teaching_comments
    WHERE family_id = ? AND resolved_at IS NULL AND ref IN (${refs.map(() => '?').join(',')}) ORDER BY id`).all(familyId, ...refs);
}

/**
 * Rewrite every commented page in a report (or, with `all`, every learning page
 * in it, fresh where there are no comments), then lay the report out again.
 * → { started, pages }
 */
export function rewriteWithComments(db, report, { write, all = false } = {}) {
  const refs = reportRefs(report.html);
  const comments = openComments(db, report.family_id, refs);
  const byRef = new Map(all ? refs.map((r) => [r, []]) : []);
  for (const c of comments) { if (!byRef.has(c.ref)) byRef.set(c.ref, []); byRef.get(c.ref).push(c); }
  if (!byRef.size) throw Object.assign(new Error(all ? 'This report has no learning pages to rewrite.' : 'There are no comments on this report to rewrite with.'), { status: 400 });
  const opts = clean(JSON.parse(report.options || '{}'));
  const person = db.prepare('SELECT id, name, badge_level, avatar_emoji, avatar_color FROM users WHERE id = ?').get(report.subject_user_id);
  if (!person) throw Object.assign(new Error('Whose report this is could not be found.'), { status: 400 });
  const total = byRef.size;
  db.prepare(`UPDATE print_reports SET status = 'running', progress_done = 0, progress_total = ?, error = NULL WHERE id = ?`).run(total, report.id);
  const badges = new Map(loadLibrary(db).badges.map((b) => [b.id, b]));
  const started = (async () => {
    const notes = JSON.parse(report.notes || '[]').filter((n) => !/^Rewrote |could not be rewritten with your comments/.test(n));
    let done = 0, ok = 0, failed = 0;
    for (const [ref, list] of byRef) {
      const [badgeId, level, hash, tone] = ref.split(':');
      const voice = voiceFor(level, tone);
      const row = db.prepare('SELECT requirement FROM badge_teaching WHERE badge_id = ? AND text_hash = ? AND voice = ?').get(+badgeId, hash, voice);
      const badge = badges.get(+badgeId);
      try {
        if (!row || !badge) throw new Error('page not found');
        await rewriteEntry(db, {
          badge, level, text: row.requirement, optional: false, tone, voice,
          comments: list.map((c) => ({ part: partLabel(c.part), quote: c.quote, comment: c.comment })),
          ...(write ? { write } : {}),
        });
        if (list.length) db.prepare(`UPDATE teaching_comments SET resolved_at = datetime('now') WHERE id IN (${list.map(() => '?').join(',')})`).run(...list.map((c) => c.id));
        ok++;
      } catch { failed++; }
      db.prepare('UPDATE print_reports SET progress_done = ? WHERE id = ?').run(++done, report.id);
    }
    try {
      const built = buildPacks(db, person.id, opts.taskSetIds);
      if ((opts.guideFlavor || opts.guideEasy) && opts.guide !== 'none') {
        await ensureFlavor({ db, rows: built.rows, tone: opts.tone, guide: opts.guide, flavor: opts.guideFlavor, easy: opts.guideEasy,
          ...(write ? { write: async ({ asides }) => asides } : {}) }).catch(() => {});
      }
      if (ok) notes.push(comments.length ? `Rewrote ${ok} page${ok === 1 ? '' : 's'} with your comments.` : `Rewrote ${ok} page${ok === 1 ? '' : 's'}.`);
      if (failed) notes.push(`${failed} page${failed === 1 ? '' : 's'} could not be rewritten with your comments; the comments are kept, so try again.`);
      const out = renderPack(db, person, opts, built);
      db.prepare(`UPDATE print_reports SET status = 'ready', html = ?, notes = ?, finished_at = datetime('now') WHERE id = ?`)
        .run(out.html, JSON.stringify(notes), report.id);
    } catch (e) {
      // The pages are rewritten either way; only this layout failed. Keep the old one.
      db.prepare(`UPDATE print_reports SET status = 'ready', notes = ? WHERE id = ?`)
        .run(JSON.stringify([...notes, `Could not lay the report out again (${e.message}). Make it again from the Print page.`]), report.id);
    }
  })();
  return { started, pages: total };
}

// ── binder covers ───────────────────────────────────────────────────────────
// A cover to slip into the clear front of each person's binder: the logo large
// with their level under it (a pill in the level's colour, with its animal),
// and lower down their avatar (the emoji on a small grey disc) beside their name.
//   binder  7 × 8.5 in, for a half-letter binder: one to a landscape sheet of
//           Letter, at the left edge, so one cut 7 in from the left finishes it.
//           Beside it, a 1⅛ × 8½ in spine insert: a second cut at 8⅛ in.
//   letter  a full sheet of Letter
const coverEsc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LEVEL_BY_KEY = Object.fromEntries(LEVELS.map((l) => [l.key, l]));
export const COVER_PAPERS = ['binder', 'letter'];
export function renderCovers(people, paper, logo = LOGO) {
  const binder = paper !== 'letter';
  const W = binder ? 177.8 : 215.9, H = binder ? 215.9 : 279.4;
  const one = (p) => {
    const initials = String(p.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    const lv = LEVEL_BY_KEY[p.badge_level];
    return `<section class="cv"><div class="top">${logo ? `<img class="logo" src="${coverEsc(logo)}" alt="Curiosity Untamed">` : ''}`
      + (lv ? `<p class="lvl" style="background:${lv.color};border-color:${lv.border};color:${lv.text}"><span class="an">${lv.emoji}</span>${coverEsc(lv.name)} · ${coverEsc(lv.animal)}</p>` : '')
      + `</div><div class="who"><div class="av">`
      + (p.avatar_emoji ? `<span class="em">${coverEsc(p.avatar_emoji)}</span>` : `<span class="ini">${coverEsc(initials)}</span>`)
      + `</div><h1>${coverEsc(p.name)}</h1></div></section>`;
  };
  // the cut: a fine dashed line down the sheet at the cover's right edge
  // The spine: the logo turned to run down it, then the avatar with the name
  // running down right under it (as spines read in the US), the level at the foot.
  const spine = (p) => {
    const lv = LEVEL_BY_KEY[p.badge_level];
    const initials = String(p.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    return `<section class="sp">`
      + (logo ? `<div class="slogo"><img src="${coverEsc(logo)}" alt="Curiosity Untamed"></div>` : '')
      + `<div class="swho"><div class="sav">${p.avatar_emoji ? `<span class="sem">${coverEsc(p.avatar_emoji)}</span>` : `<span class="sini">${coverEsc(initials)}</span>`}</div>`
      + `<p class="snm">${coverEsc(p.name)}</p></div>`
      + (lv ? `<p class="slv" style="background:${lv.color};border-color:${lv.border};color:${lv.text}"><span class="sem2">${lv.emoji}</span><span class="slt">${coverEsc(lv.name)}</span></p>` : '')
      + `</section>`;
  };
  const sheets = people.map((p) => one(p) + (binder ? `<div class="cut"></div>${spine(p)}<div class="cut c2"></div>` : ''));
  const s = binder ? 1 : 1.2;           // a bigger page draws everything larger
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Binder covers</title><style>
  @page { size: ${binder ? '279.4mm 215.9mm' : '215.9mm 279.4mm'}; margin: 0; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; background: #fff; font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  .sheet { display: flex; position: relative; width: ${binder ? 279.4 : 215.9}mm; height: ${H}mm; break-after: page; page-break-after: always; }
  .sheet:last-child { break-after: auto; page-break-after: auto; }
  .cv { position: relative; box-sizing: border-box; width: ${W}mm; height: ${H}mm; }
  .top { position: absolute; left: 0; right: 0; top: ${(30 * s).toFixed(1)}mm; display: flex; flex-direction: column; align-items: center; gap: ${(7 * s).toFixed(1)}mm; }
  .who { position: absolute; left: 14mm; right: 14mm; bottom: ${(42 * s).toFixed(1)}mm; display: flex; align-items: center; justify-content: center; gap: ${(5 * s).toFixed(1)}mm; }
  .cut { position: absolute; left: ${W}mm; top: 0; bottom: 0; border-left: 0.25mm dashed #a8a29e; }
  .cut.c2 { left: ${W + 28.575}mm; }
  /* labelled only outside the spine, which keeps everything printed on it */
  .cut.c2::after { content: "✂ 8⅛ in — spine"; position: absolute; top: 3mm; left: 1mm; font: 7pt ui-sans-serif, system-ui, sans-serif; color: #a8a29e; white-space: nowrap; }
  .sp { position: absolute; left: ${W}mm; top: 0; width: 28.575mm; height: ${H}mm; box-sizing: border-box; padding: 10mm 0 12mm;
    display: flex; flex-direction: column; align-items: center; gap: 6mm; overflow: hidden; }
  .slogo { flex: none; position: relative; width: 24mm; height: 44mm; }
  .slogo img { position: absolute; left: 50%; top: 50%; width: 44mm; transform: translate(-50%, -50%) rotate(90deg); }
  .swho { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.5mm; }
  .sav { flex: none; width: 15mm; height: 15mm; border-radius: 50%; display: grid; place-items: center; background: #e7e5e4; color: #44403c; }
  .sem { font: 24pt/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; }
  .sini { font: 700 16pt/1 ui-sans-serif, system-ui, sans-serif; }
  .snm { min-height: 0; max-height: 100%; margin: 0; writing-mode: vertical-rl; font-size: 30pt; font-weight: 600; line-height: 1; color: #1c1917;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; justify-content: center; }
  .slv { flex: none; margin: 0; writing-mode: vertical-rl; display: inline-flex; align-items: center; gap: 1.6mm; padding: 2.4mm 1.4mm;
    border-radius: 99px; border: 0.6mm solid; font: 700 9pt/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; }
  .slv .sem2 { writing-mode: horizontal-tb; font: 13pt/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; letter-spacing: 0; }
  .av { flex: none; width: ${(15 * s).toFixed(1)}mm; height: ${(15 * s).toFixed(1)}mm; border-radius: 50%; display: grid; place-items: center;
    background: #e7e5e4; color: #44403c; }
  .em { font: ${(25 * s).toFixed(0)}pt/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; }
  .ini { font: 700 ${(12 * s).toFixed(0)}pt/1 ui-sans-serif, system-ui, sans-serif; }
  .logo { width: ${(110 * s).toFixed(1)}mm; }
  .lvl { margin: 0; display: inline-flex; align-items: center; gap: ${(2.6 * s).toFixed(1)}mm; white-space: nowrap;
    padding: ${(1.8 * s).toFixed(1)}mm ${(6 * s).toFixed(1)}mm ${(1.8 * s).toFixed(1)}mm ${(3.6 * s).toFixed(1)}mm; border-radius: 99px; border: ${(0.9 * s).toFixed(2)}mm solid;
    font: 700 ${(9.5 * s).toFixed(1)}pt/1 ui-sans-serif, system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; }
  .lvl .an { font: ${(13.3 * s).toFixed(1)}pt/1 "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif; letter-spacing: 0; }
  h1 { margin: 0; min-width: 0; font-size: ${(34 * s).toFixed(0)}pt; font-weight: 600; line-height: 1.05; color: #1c1917; overflow-wrap: anywhere; }
  @media screen { html, body { background: #e9e6e0; } body { padding: 10mm; display: flex; flex-direction: column; align-items: center; gap: 8mm; }
    .sheet { background: #fff; box-shadow: 0 2mm 6mm rgba(0,0,0,.18); } }
  </style></head><body>${sheets.map((x) => `<div class="sheet">${x}</div>`).join('\n')}</body></html>`;
}

// ── levels and awards ───────────────────────────────────────────────────────
/** The awards for the back of the levels sheet: the Gem Award, the highest, first. */
export function levelsSheetAwards(db, imgSrc = imageResolver()) {
  return db.prepare(`SELECT id, name, description, image_file FROM badges WHERE is_award = 1 AND is_active = 1 ORDER BY id`).all()
    .sort((a, b) => (/^gem award$/i.test(b.name) ? 1 : 0) - (/^gem award$/i.test(a.name) ? 1 : 0))
    .map((a) => ({ name: a.name, description: a.description || '', img: imgSrc(a) }));
}

export function createLevelsReport(db, { familyId, createdBy, paper, punch = false }) {
  const p = LEVEL_PAPERS[paper] ? paper : 'letter';
  const people = db.prepare(`SELECT name, avatar_emoji, avatar_color, badge_level FROM users WHERE family_id = ? AND is_active = 1 ORDER BY name`).all(familyId);
  const html = renderLevelsSheet({ awards: levelsSheetAwards(db), people, logo: LOGO, paper: p, punch: !!punch });
  return insert(db, {
    family_id: familyId, created_by: createdBy, subject_user_id: null, kind: 'levels', title: 'Levels and awards',
    options: JSON.stringify({ paper: p, punch: !!punch }), status: 'ready', progress_total: 0, html,
    notes: JSON.stringify([p === 'letter-2up'
      ? 'Two copies on one sheet of Letter, printed on both sides, to cut in half: the levels on the front, the awards on the back.'
      : 'One sheet, printed on both sides: the levels on the front, the awards on the back.']),
    finished_at: new Date().toISOString(),
  });
}

export function createCoverReport(db, { familyId, createdBy, people, paper }) {
  const p = paper === 'letter' ? 'letter' : 'binder';
  const html = renderCovers(people, p);
  const sheets = people.length;
  return insert(db, {
    family_id: familyId, created_by: createdBy, subject_user_id: people.length === 1 ? people[0].id : null, kind: 'covers',
    title: people.length === 1 ? `Binder cover for ${people[0].name}` : 'Binder covers',
    options: JSON.stringify({ paper: p, userIds: people.map((x) => x.id) }), status: 'ready', progress_total: 0, html,
    notes: JSON.stringify([`${people.length} cover${people.length === 1 ? '' : 's'} on ${sheets} sheet${sheets === 1 ? '' : 's'} of Letter.`]),
    finished_at: new Date().toISOString(),
  });
}
