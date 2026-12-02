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
 * This spends the family's Anthropic key. Callers gate it (see routes/print.js).
 */
import { createHash } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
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
function putCached(db, badgeId, text, voice, entry) {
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
    asides: (Array.isArray(raw.asides) ? raw.asides : []).slice(0, 2).map((a) => ({
      after: Number.isInteger(a?.after) ? a.after : 99,
      pose: POSES.includes(a?.pose) ? a.pose : 'point',
      text: str(a?.text, 320),
    })).filter((a) => a.text),
    // One question printed at the end of the entry, with lines to answer on.
    check: str(raw.check, 240),
  };
  if (!entry.check) delete entry.check;
  if (!entry.title || (!entry.body.length && !entry.lists.length)) return { kind: 'none' };
  return entry;
}

// ── the prompt ──────────────────────────────────────────────────────────────
const SYSTEM = `You write the "learning pages" printed behind a badge worksheet for a family's home badge programme.

A worksheet lists requirements a learner must complete. For ONE requirement you write a short printed entry that helps them do it: explain the idea it rests on, or give them somewhere to start. It is printed on paper, in black and one accent colour, on an A5 page.

Return ONE JSON object and nothing else:

{
  "kind": "learn" | "ideas" | "none",
  "eyebrow": "2-4 words above the title, e.g. Learn about it / Ideas to get you started / Before you go",
  "title": "a plain, specific heading",
  "body": ["1 to 3 paragraphs"],
  "lists": [{ "head": "list heading", "items": [{ "name": "short label", "note": "one or two sentences" }] }],
  "figures": [{ "caption": "what the picture shows", "svg": "<svg viewBox='0 0 460 200' ...>...</svg>" }],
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

Figures: at most ONE, and only when a diagram genuinely explains something words cannot (a labelled part, a cycle, an arrangement, a comparison). Most entries have none.
- Plain SVG only: svg, g, path, circle, ellipse, rect, line, polyline, polygon, text. No style, script, image, defs, gradients, links or filters.
- Start with <svg viewBox='0 0 460 H' xmlns='http://www.w3.org/2000/svg'> with H between 90 and 260. No width or height on the root.
- Use single quotes for every attribute. Text needs font-size of 9 or more and font-family='ui-sans-serif, system-ui, sans-serif'.
- Dark ink #44403c for lines and text, #78716c for secondary text, pale fills such as #e7e5e4, #d4e6f4, #f3bf52. Keep it under 3000 characters and check labels do not overlap.

Check: one question printed at the end of the entry, with a few lines to write the answer on. It checks the reader understood THIS page: answerable from what you wrote, in a sentence or two. Not yes/no, not a riddle, not the task itself. Pitch it at the reader's age. Use {{name}} at most once, or not at all.

Asides: 1 or 2 short remarks (under 45 words) spoken by a friendly guide character who is drawn beside the text. "after" is the index of the body paragraph it follows, -1 to come first, 99 to come last. Use {{name}} where the learner's name belongs and {{guide}} for the guide's own name; use {{name}} at most once per entry. The asides carry the personality; the body stays straightforward.`;

function userPrompt({ badge, level, text, optional, tone }) {
  const tier = tierForLevel(level);
  return [
    `Badge: ${badge.name}${badge.category ? ` (${badge.category})` : ''}`,
    badge.description ? `About the badge: ${badge.description}` : '',
    `Reader: ${tier.label} (${tier.ages}). ${tier.guidance.replace(/Never more than about \d+ words\.|Around \d+ words\./g, '').trim()}`,
    `Tone: ${TONES[tone] || TONES.plain}`,
    `This is ${optional ? 'an optional requirement the learner chose' : 'a required step'}:`,
    `"""${text}"""`,
  ].filter(Boolean).join('\n');
}

function parseJson(raw) {
  const s = String(raw || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no JSON object in the reply');
  return JSON.parse(s.slice(a, b + 1));
}

async function callModel(api, req) {
  const base = {
    model: TEACHING_MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    system: SYSTEM,
    messages: [{ role: 'user', content: userPrompt(req) }],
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

/** One requirement → one sanitised entry. Throws on API failure; callers decide what that means. */
export async function writeEntry(req) {
  const api = anthropic();
  if (!api) throw Object.assign(new Error('Teaching pages need an Anthropic API key on the server.'), { status: 503 });
  const res = await callModel(api, req);
  if (res.stop_reason === 'refusal') return { kind: 'none' };
  const text = (res.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  try {
    return sanitizeEntry(parseJson(text));
  } catch {
    return { kind: 'none' };                      // unusable reply: print nothing rather than something broken
  }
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
