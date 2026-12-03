/**
 * The "learning pages" printed behind a badge worksheet.
 *
 * For each requirement on a sheet the model writes one short entry — what the
 * idea is, a diagram if one genuinely helps, somewhere to start — pitched at
 * the reading level the badge was enrolled at. Entries are cached in
 * badge_teaching by (badge, hash of the requirement text, voice), so a second
 * person printing the same requirement at the same level costs nothing, and a
 * library refresh that rewords a requirement correctly misses the cache.
 *
 * While writing, the model can look things up on Wikipedia and look at freely
 * licensed pictures on Wikimedia Commons (sources.js), so the facts, the
 * techniques and the drawings rest on a source. It prints a real picture when
 * seeing the real thing helps (a map, a plant, a tool) and draws when a picture
 * must show a step, an arrangement or labels.
 *
 * A parent can mark what is wrong on a page (a paragraph, a drawing, a list
 * item) and have it rewritten with those notes (rewriteEntry).
 *
 * This spends the family's Anthropic key. Callers gate it (see routes/print.js).
 */
import { createHash } from 'crypto';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';
import { wikiSearch, wikiRead, commonsSearch, fetchPicture, keepCommonsPicture } from './sources.js';
import { tierForLevel } from '../../constants/aiTiers.js';
import { sanitizeSvg } from './svg.js';

export const TEACHING_MODEL = process.env.TEACHING_MODEL || 'claude-opus-5-5';
// A model that declines on safety grounds can be rescued by another inside the
// same call. It is a beta; if the API or this SDK version rejects it we go on
// without and remember not to ask again.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
let useFallbacks = true;

export const TONES = {
  plain: 'Clear and matter-of-fact. Warm, never cute.',
  funny: 'Friendly and sometimes funny. One light joke at most per entry; the facts stay straight.',
  dry: 'Dry humour with a bit of sarcasm and a lot of innocence, like a clever kid narrating their own notebook. Never mean, never at the reader\'s expense.',
};
const POSES = ['wave', 'point', 'shrug', 'hold', 'peek'];

let client = null;
function anthropic() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}
export const teachingConfigured = () => !!process.env.ANTHROPIC_API_KEY;

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export const textHash = (text) => createHash('sha1').update(norm(text)).digest('hex').slice(0, 20);
export const voiceFor = (level, tone) => `${tierForLevel(level).key}+${TONES[tone] ? tone : 'plain'}`;

// ── cache ───────────────────────────────────────────────────────────────────
export function getCached(db, badgeId, text, voice) {
  const row = db.prepare(
    'SELECT content FROM badge_teaching WHERE badge_id = ? AND text_hash = ? AND voice = ?'
  ).get(badgeId, textHash(text), voice);
  if (!row) return undefined;                     // undefined = never written; null/none = written, nothing to teach
  try { return sanitizeEntry(JSON.parse(row.content)); } catch { return { kind: 'none' }; }
}
export function putCached(db, badgeId, text, voice, entry) {
  db.prepare(`
    INSERT INTO badge_teaching (badge_id, text_hash, voice, requirement, content, model)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(badge_id, text_hash, voice) DO UPDATE SET content = excluded.content, model = excluded.model,
      requirement = excluded.requirement, created_at = datetime('now')
  `).run(badgeId, textHash(text), voice, text, JSON.stringify(entry), TEACHING_MODEL);
}

// ── what we will accept back ────────────────────────────────────────────────
const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
export function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || raw.kind === 'none') return { kind: 'none' };
  const entry = {
    kind: ['learn', 'ideas'].includes(raw.kind) ? raw.kind : 'learn',
    eyebrow: str(raw.eyebrow, 40) || 'Learn about it',
    title: str(raw.title, 120),
    body: (Array.isArray(raw.body) ? raw.body : []).map((p) => str(p, 900)).filter(Boolean).slice(0, 4),
    lists: (Array.isArray(raw.lists) ? raw.lists : []).slice(0, 3).map((l) => ({
      head: str(l?.head, 80),
      items: (Array.isArray(l?.items) ? l.items : []).slice(0, 10)
        .map((i) => ({ name: str(i?.name, 120), note: str(i?.note, 500) })).filter((i) => i.name || i.note),
    })).filter((l) => l.items.length),
    figures: (Array.isArray(raw.figures) ? raw.figures : []).slice(0, 2)
      .map((f) => ({ caption: str(f?.caption, 400), svg: sanitizeSvg(f?.svg) })).filter((f) => f.svg),
    // A real picture from Commons, kept on this server (sources.js).
    photos: (Array.isArray(raw.photos) ? raw.photos : []).slice(0, 1)
      .filter((f) => /^teaching\/[a-f0-9]{20}\.(jpg|png|gif|webp)$/.test(f?.src || ''))
      .map((f) => ({ src: f.src, caption: str(f.caption, 400), credit: str(f.credit, 220) })),
    // The Wikipedia articles it was checked against.
    sources: (Array.isArray(raw.sources) ? raw.sources : []).map((t) => str(t, 120)).filter(Boolean).slice(0, 6),
    asides: (Array.isArray(raw.asides) ? raw.asides : []).slice(0, 2).map((a) => ({
      after: Number.isInteger(a?.after) ? a.after : 99,
      pose: POSES.includes(a?.pose) ? a.pose : 'point',
      text: str(a?.text, 320),
    })).filter((a) => a.text),
    // One question printed at the end of the entry, with lines to answer on.
    check: str(raw.check, 240),
  };
  if (!entry.check) delete entry.check;
  if (!entry.photos.length) delete entry.photos;
  if (!entry.sources.length) delete entry.sources;
  if (!entry.title || (!entry.body.length && !entry.lists.length)) return { kind: 'none' };
  return entry;
}

// ── the prompt ──────────────────────────────────────────────────────────────
const SYSTEM = `You write the "learning pages" printed behind a badge worksheet for a family's home badge programme.

A worksheet lists requirements a learner must complete. For ONE requirement you write a short printed entry that helps them do it: explain the idea it rests on, or give them somewhere to start. It is printed on paper, in black and one accent colour, on an A5 page.

When you are done, return ONE JSON object and nothing else:

{
  "kind": "learn" | "ideas" | "none",
  "eyebrow": "2-4 words above the title, e.g. Learn about it / Ideas to get you started / Before you go",
  "title": "a plain, specific heading",
  "body": ["1 to 3 paragraphs"],
  "lists": [{ "head": "list heading", "items": [{ "name": "short label", "note": "one or two sentences" }] }],
  "figures": [{ "caption": "what the drawing shows", "svg": "<svg viewBox='0 0 460 200' ...>...</svg>" }],
  "photo": { "file": "File:… exactly as commons_search listed it", "caption": "what the picture shows and what to notice" },
  "asides": [{ "after": 0, "pose": "wave|point|shrug|hold|peek", "text": "a short remark" }],
  "check": "one question about this page"
}

Choosing the kind:
- "learn" when there is an idea, vocabulary or technique to teach.
- "ideas" when the learner has to make, choose or do something themselves: offer starting points, questions to ask, what to look for. Never do the task for them.
- "none" when there is honestly nothing useful to add (for example "Earn the Trees badge"). Return {"kind":"none"}.

Hard rules:
- Be correct. If you are not sure of a fact, leave it out. No invented statistics.
- Never name specific local places, businesses, addresses, opening hours or prices. For "visit" or "tour" requirements, say what KIND of place to look for and what to ask or notice there.
- Never present anything as recent news. If the requirement asks for something current, say where to look.
- Book, film or website suggestions must be real, well-known and suitable for the age; if unsure, describe the kind of thing to ask a librarian for.
- Safety first where tools, fire, water, animals, food or going out are involved; say when a grown-up is needed.
- Write in the second person. Do not mention that you are an AI, and do not refer to "the requirement".

Length: body 60-220 words in total depending on the reader; at most 2 lists of up to 7 items; lists are optional.

Sources: before you write, look the subject up. Use wikipedia_search and wikipedia_read to check the facts, words and techniques you will use, and follow what experienced people actually do as the articles describe it, not a rule of thumb. If the articles do not cover something, keep to what you are sure of. Two to four lookups are usually enough.

Pictures: at most one real picture and at most one drawing, and only where they genuinely help.
- Whenever you would include any picture, FIRST run commons_search (try two different searches if the first finds nothing useful) and look at what comes back. A real photo, map or specimen is usually better for a reader than a drawing of the same thing: kinds of rice side by side, a plant, an animal, a tool and its parts, a knot, a map and its colours, a landmark, a dish. Use it when one clearly shows the point.
- Draw only when no real picture shows it well, or when the picture has to show steps, a direction of movement, an arrangement, a cycle or labelled parts. A page can have both: a photo of the real thing and a drawing of how to do it. Use commons_search, LOOK at the candidates, and choose one only if it clearly and correctly shows the point, reads well printed small, and is right for a child. Give its exact file name in "photo". Never choose one you have not been shown.
- A drawing when the picture must show a step, a direction of movement, an arrangement, a cycle or labelled parts. Base it on what you read and on real pictures you looked at, so the shapes, positions and directions are right. For any technique with a tool or a risk, the drawing must show exactly how it is safely done in practice: which hand holds what, where the edge, point or hot part faces, and which way it moves.
- A caption says what to notice.

Drawings:
- Plain SVG only: svg, g, path, circle, ellipse, rect, line, polyline, polygon, text. No style, script, image, defs, gradients, links or filters.
- Start with <svg viewBox='0 0 460 H' xmlns='http://www.w3.org/2000/svg'> with H between 90 and 260. No width or height on the root.
- Use single quotes for every attribute. Text needs font-size of 9 or more and font-family='ui-sans-serif, system-ui, sans-serif'.
- Dark ink #44403c for lines and text, #78716c for secondary text, pale fills such as #e7e5e4, #d4e6f4, #f3bf52. Keep it under 3000 characters and check labels do not overlap.

Check: one question printed at the end of the entry, with a few lines to write the answer on. It checks the reader understood THIS page: answerable from what you wrote, in a sentence or two. Not yes/no, not a riddle, not the task itself. Pitch it at the reader's age. Use {{name}} at most once, or not at all.

Asides: 1 or 2 short remarks (under 45 words) spoken by a friendly guide character who is drawn beside the text. "after" is the index of the body paragraph it follows, -1 to come first, 99 to come last. Use {{name}} where the learner's name belongs and {{guide}} for the guide's own name; use {{name}} at most once per entry. The asides carry the personality; the body stays straightforward.`;

function userPrompt({ badge, level, text, optional, tone, previous, comments }) {
  const tier = tierForLevel(level);
  const redo = previous && comments?.length
    ? [
      '',
      'This page was written before, and a parent has marked what is wrong with it. Rewrite the whole entry so every point is fixed;',
      'check each one against your sources. Keep what was not marked unless it has the same problem.',
      'The parent\'s notes, each on the part of the page it is about:',
      ...comments.map((c) => `- On ${c.part}${c.quote ? ` ("${c.quote.slice(0, 200)}")` : ''}: ${c.comment}`),
      '',
      'The page as it was:',
      JSON.stringify({ ...previous, photos: undefined, figures: (previous.figures || []).map((f) => ({ caption: f.caption, svg: f.svg })),
        photo: previous.photos?.[0] ? { caption: previous.photos[0].caption } : undefined }),
    ]
    : [];
  return [
    `Badge: ${badge.name}${badge.category ? ` (${badge.category})` : ''}`,
    badge.description ? `About the badge: ${badge.description}` : '',
    `Reader: ${tier.label} (${tier.ages}). ${tier.guidance.replace(/Never more than about \d+ words\.|Around \d+ words\./g, '').trim()}`,
    `Tone: ${TONES[tone] || TONES.plain}`,
    `This is ${optional ? 'an optional requirement the learner chose' : 'a required step'}:`,
    `"""${text}"""`,
    ...redo,
  ].filter((x) => x !== undefined && x !== null).join('\n');
}

function parseJson(raw) {
  const s = String(raw || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON object in the reply');
  return JSON.parse(s.slice(a, b + 1));
}

// ── the model's tools ───────────────────────────────────────────────────────
const TOOLS = [
  { name: 'wikipedia_search', description: 'Search English Wikipedia. Returns article titles with a snippet each.',
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'wikipedia_read', description: 'Read a Wikipedia article as plain text (long articles are cut short).',
    input_schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } },
  { name: 'commons_search', description: 'Search Wikimedia Commons for freely licensed pictures. Shows you each candidate picture with its file name, description and licence.',
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
];
const MAX_ROUNDS = 10;
const here = dirname(fileURLToPath(import.meta.url));
export const teachingImagesDir = join(process.env.DATABASE_PATH && process.env.DATABASE_PATH !== ':memory:'
  ? dirname(process.env.DATABASE_PATH) : join(here, '..', '..', '..', '..', 'data'), 'uploads', 'teaching');

/** Run one tool call; records what was read and what was shown. → tool_result content */
export async function runTool(name, input, seen, src = { wikiSearch, wikiRead, commonsSearch, fetchPicture }) {
  try {
    if (name === 'wikipedia_search') {
      const hits = await src.wikiSearch(input.query || '');
      return hits.length ? hits.map((h) => `${h.title}: ${h.snippet}`).join('\n') : 'No articles found.';
    }
    if (name === 'wikipedia_read') {
      const a = await src.wikiRead(input.title || '');
      if (!a) return 'No such article.';
      seen.sources.add(a.title);
      return `${a.title}\n\n${a.text}`;
    }
    if (name === 'commons_search') {
      const found = await src.commonsSearch(input.query || '', 5);
      if (!found.length) return 'No freely licensed pictures found.';
      const pics = await Promise.all(found.map((c) => src.fetchPicture(c.thumb).catch(() => null)));
      const out = [];
      found.forEach((c, i) => {
        if (!pics[i]) return;
        seen.pictures.set(c.file, c);
        out.push({ type: 'text', text: `${c.file} (${c.width}×${c.height}, ${c.license}, by ${c.artist})${c.description ? `: ${c.description}` : ''}` },
          { type: 'image', source: { type: 'base64', media_type: pics[i].type, data: pics[i].bytes.toString('base64') } });
      });
      return out.length ? out : 'No pictures could be loaded.';
    }
    return `Unknown tool ${name}.`;
  } catch (e) {
    return `That lookup failed (${e.message}). Carry on without it.`;
  }
}

async function callModel(api, messages) {
  const base = {
    model: TEACHING_MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    system: SYSTEM,
    tools: TOOLS,
    messages,
  };
  if (useFallbacks) {
    try {
      return await api.beta.messages.create({ ...base, betas: [FALLBACK_BETA], fallbacks: 'default' });
    } catch (e) {
      if (!(e instanceof Anthropic.BadRequestError)) throw e;
      useFallbacks = false;                       // not available here — carry on without it
    }
  }
  return api.messages.create(base);
}

/**
 * One requirement → one sanitised entry, written with Wikipedia and Commons at hand.
 * With `previous` and `comments` it is a rewrite of an existing page.
 * Throws on API failure; callers decide what that means.
 */
const textOf = (res) => (res.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');

export async function writeEntry(req, { tools, keep = keepCommonsPicture, reviewed = false, messages, seen } = {}) {
  const api = anthropic();
  if (!api) throw Object.assign(new Error('Teaching pages need an Anthropic API key on the server.'), { status: 503 });
  seen ||= { sources: new Set(), pictures: new Map() };
  messages ||= [{ role: 'user', content: userPrompt(req) }];
  let res;
  for (let round = 0; ; round++) {
    res = await callModel(api, messages);
    if (res.stop_reason === 'refusal') return { kind: 'none' };
    if (res.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: res.content }); continue; }
    if (res.stop_reason !== 'tool_use') break;
    const uses = res.content.filter((b) => b.type === 'tool_use');
    messages.push({ role: 'assistant', content: res.content });
    const last = round >= MAX_ROUNDS - 1;
    const results = await Promise.all(uses.map(async (u) => ({
      type: 'tool_result', tool_use_id: u.id,
      content: last ? 'No more lookups: write the entry now from what you have.' : await runTool(u.name, u.input || {}, seen, tools),
    })));
    messages.push({ role: 'user', content: results });
    if (round > MAX_ROUNDS) throw new Error('the page took too many lookups');
  }
  let raw;
  try { raw = parseJson(textOf(res)); } catch { return { kind: 'none' }; }   // unusable reply: print nothing rather than something broken
  if (raw.kind !== 'none' && reviewed === false) {
    const problems = await review(api, req, raw).catch(() => []);
    if (problems.length) {
      // Back to the writer, sources and all, to fix them.
      messages.push({ role: 'assistant', content: res.content }, { role: 'user', content:
        'Someone who does this for real checked your page and found these problems. Fix every one (look things up again if it helps), '
        + 'redraw the drawing if it is affected, and return the whole JSON object again.\n'
        + problems.map((p) => `- ${p.part}: ${p.problem} → ${p.fix}`).join('\n') });
      return writeEntry(req, { tools, keep, reviewed: true, messages, seen });
    }
  }
  raw.sources = [...seen.sources];
  // The picture it chose: only one it was shown, copied here with its credit.
  const pick = raw.photo?.file && seen.pictures.get(raw.photo.file);
  raw.photos = [];
  if (pick) {
    try {
      const kept = await keep(pick.file, teachingImagesDir);
      raw.photos = [{ src: kept.src, caption: raw.photo.caption || '', credit: kept.credit }];
    } catch { /* no picture rather than a broken one */ }
  }
  return sanitizeEntry(raw);
}

// ── the second look ─────────────────────────────────────────────────────────
// Lookups catch wrong facts, but not every technique is written up anywhere,
// and a model's habits ("always cut away from you") can survive them. So each
// draft is read once more by someone who does this for real, asking what would
// happen if a child did exactly what the page says and the drawing shows.
const REVIEW = `You check a printed learning page for a children's badge programme before it is printed. Read it as an experienced practitioner of the subject who also teaches children.

Imagine a child doing exactly what the page says and exactly what the drawing shows, step by step. Look for:
- technique that is wrong, or that would not work, or is not how experienced people actually do it (for example a rule of thumb applied where it does not fit);
- anything unsafe: where a hand, the body or another person is relative to a blade, point, flame, heat, water or animal; which way an edge faces and which way it moves;
- a drawing that contradicts the text, shows impossible or wrong positions or directions, or has labels on the wrong things (read the SVG coordinates);
- facts that are wrong.

Ignore style, tone and small wording choices. Only real problems.

Reply with ONE JSON object and nothing else:
{"ok": true}
or
{"ok": false, "problems": [{"part": "which paragraph, list item, the drawing, the photo caption…", "problem": "what is wrong", "fix": "what it should say or show instead"}]}`;

async function review(api, req, draft) {
  const page = JSON.stringify({ title: draft.title, body: draft.body, lists: draft.lists, check: draft.check,
    drawing: draft.figures?.[0] && { caption: draft.figures[0].caption, svg: draft.figures[0].svg },
    photo_caption: draft.photo?.caption });
  const res = await api.messages.create({
    model: TEACHING_MODEL, max_tokens: 8000, thinking: { type: 'adaptive' }, output_config: { effort: 'medium' },
    system: REVIEW,
    messages: [{ role: 'user', content: `Badge: ${req.badge?.name}\nThe step: """${req.text}"""\n\nThe page:\n${page}` }],
  });
  try {
    const v = parseJson((res.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(''));
    return v && v.ok === false && Array.isArray(v.problems) ? v.problems.slice(0, 8) : [];
  } catch { return []; }
}

/** Rewrite one cached page with a parent's notes; keeps the old one if the rewrite fails. */
export async function rewriteEntry(db, { badge, level, text, optional, tone, voice, comments, write = writeEntry }) {
  // With no comments it is written fresh, as if for the first time.
  const previous = comments?.length ? getCached(db, badge.id, text, voice) || {} : undefined;
  const entry = await write({ badge, level, text, optional, tone, previous, comments: comments || [] });
  if (!entry || entry.kind === 'none') throw new Error('the rewrite came back empty');
  putCached(db, badge.id, text, voice, entry);
  // Guide remarks rewritten in a family's flavor were for the old page.
  db.prepare('DELETE FROM guide_flavor WHERE badge_id = ? AND text_hash = ? AND voice = ?').run(badge.id, textHash(text), voice);
  return entry;
}

/**
 * Make sure every row has an entry, writing the missing ones.
 *   rows   [{ badgeId, level, text, optional }]
 *   → { written, failed, skipped }   skipped = left unwritten because of `limit`
 */
export async function ensureTeaching({ db, rows, badgesById, tone, limit = 60, concurrency = 3, onProgress = () => {}, write = writeEntry }) {
  const seen = new Set();
  const todo = [];
  for (const r of rows) {
    const voice = voiceFor(r.level, tone);
    const key = `${r.badgeId}|${textHash(r.text)}|${voice}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (getCached(db, r.badgeId, r.text, voice) === undefined) todo.push({ ...r, voice });
  }
  const batch = todo.slice(0, limit);
  const out = { written: 0, failed: 0, skipped: todo.length - batch.length, total: batch.length };
  onProgress(0, batch.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < batch.length) {
      const r = batch[next++];
      try {
        const entry = await write({ badge: badgesById.get(r.badgeId), level: r.level, text: r.text, optional: r.optional, tone });
        putCached(db, r.badgeId, r.text, r.voice, entry);
        out.written++;
      } catch (e) {
        out.failed++;
        out.lastError = e.message;
        // Out of credit or a bad key will fail every remaining call the same way.
        if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) next = batch.length;
      }
      onProgress(++done, batch.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, batch.length) }, worker));
  return out;
}

/** How much writing a report would need, without doing any. */
export function countMissing(db, rows, tone) {
  const seen = new Set();
  let missing = 0;
  for (const r of rows) {
    const voice = voiceFor(r.level, tone);
    const key = `${r.badgeId}|${textHash(r.text)}|${voice}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (getCached(db, r.badgeId, r.text, voice) === undefined) missing++;
  }
  return { requirements: seen.size, missing };
}
