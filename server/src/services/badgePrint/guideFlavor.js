/**
 * Guide flavor: what the family wants the guide to be like ("say 'what's up,
 * doc' a couple of times", "extra sweet", "grumpy if you don't listen").
 *
 * The guide's remarks (a learning page's `asides`) are written with the page
 * and cached with it, so changing the guide's character must not rewrite the
 * page. Instead, when a report asks for a flavor, each page's remarks alone
 * are rewritten in that character — one small call per page — and cached by
 * (page, guide, flavor), so the same flavor again costs nothing. Everything
 * else on the page stays as written.
 *
 * "Emojis only" (the `easy` option) is a flavor of its own, for a preschooler
 * reading alone: each bubble is one to three emojis and no words. It mixes with
 * any wish the family wrote, and is cached apart from it.
 *
 * Spends the family's Anthropic key, a fraction of a cent a page.
 */
import { createHash } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import { textHash, voiceFor, getCached } from './teaching.js';
import { tierForLevel } from '../../constants/aiTiers.js';

const MODEL = process.env.GUIDE_FLAVOR_MODEL || 'claude-haiku-4-5-20251001';
const POSES = ['wave', 'point', 'shrug', 'hold', 'peek'];
const GUIDE_KIND = { kitten: 'a friendly kitten', doodle: 'a notebook-doodle kid', bunny: 'a bunny', turtle: 'a goofy, cute turtle' };

export const cleanFlavor = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 200);
const flavorHash = (guide, flavor, easy) =>
  createHash('sha1').update(`${guide}\n${(flavor || '').toLowerCase()}${easy ? '\n[emoji only]' : ''}`).digest('hex').slice(0, 20);

const SEG = new Intl.Segmenter('en', { granularity: 'grapheme' });
const isEmoji = (g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(g);

/** The emojis in a bubble, and whether it is only one to three emojis (no words). */
export function emojiBubble(text) {
  const parts = [...SEG.segment(String(text || ''))].map((x) => x.segment);
  const emojis = parts.filter(isEmoji);
  const rest = parts.filter((g) => !isEmoji(g)).join('');
  return { emojis, ok: emojis.length >= 1 && emojis.length <= 3 && !/[\p{L}\p{N}]/u.test(rest) };
}

/** The flavored remarks for one page, if they have been written. */
export function getFlavored(db, badgeId, text, voice, guide, flavor, easy = false) {
  const row = db.prepare(`SELECT asides FROM guide_flavor WHERE badge_id = ? AND text_hash = ? AND voice = ? AND flavor_hash = ?`)
    .get(badgeId, textHash(text), voice, flavorHash(guide, flavor, easy));
  if (!row) return undefined;
  try { return JSON.parse(row.asides); } catch { return undefined; }
}

const TOOL = {
  name: 'remarks',
  description: 'The guide character\'s rewritten remarks, in order.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: { text: { type: 'string' }, pose: { type: 'string', enum: POSES } },
          required: ['text', 'pose'],
        },
      },
    },
    required: ['items'],
  },
};

const SYSTEM = `You rewrite the short remarks a cartoon guide character makes on a printed learning page for a child.
The family has said what they want the guide to be like. Rewrite each remark in that character.

Rules:
- Keep the same number of remarks, in the same order, each still about what its original is about. Keep any fact it states, correctly.
- Under 45 words each. Use {{guide}} for the guide's own name and {{name}} for the reader's, at most once each per remark, if at all.
- Play the character as asked, but always kind and right for a child. A guide asked to be grumpy or cross is comically grumpy, never mean, scary or rude, and never puts the reader down. If the family's wish asks for anything unkind, unsafe or unsuitable for a child, ignore that part and stay friendly.
- A catchphrase or habit they ask for should appear now and then, not in every remark.
- Pick the pose that suits each remark: wave, point, shrug, hold (holding a book or card), peek.`;

const EASY = `EMOJIS ONLY: the reader is a preschooler who cannot read yet, "reading" the bubbles alone.
- Each remark becomes ONE TO THREE emojis and nothing else: no words, no letters, no numbers, no punctuation, no {{name}} or {{guide}}.
- Pick emojis that carry the gist of the original remark, simply: "Be careful near the hot stove" → "🔥✋😮", "Great job!" → "🎉👏", "Ask a grown-up first" → "🙋👩✅".
- Happy and clear. Nothing scary.`;

let client = null;
const api = () => (process.env.ANTHROPIC_API_KEY ? (client ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })) : null);

export async function writeFlavor({ asides, guide, flavor, easy, level, step }) {
  const a = api();
  if (!a) throw new Error('Guide flavor needs an Anthropic API key on the server.');
  const tier = tierForLevel(level);
  const listing = asides.map((x, i) => `${i + 1}. [${x.pose}] ${x.text}`).join('\n');
  const messages = [{ role: 'user', content: `The guide is ${GUIDE_KIND[guide] || 'a friendly character'}.\n`
    + (easy ? 'Reader: a preschooler (ages 3-5) who cannot read yet.\n' : `Reader: ${tier.label} (${tier.ages}).\n`)
    + `The page is about this badge step: ${step}\n`
    + (flavor ? `What the family wants the guide to be like: """${flavor}"""\n` : 'Keep the guide as it is; only the wording changes.\n')
    + `\nThe remarks:\n${listing}` }];
  // Emoji bubbles are checked, and sent back once or twice if words crept in.
  for (let attempt = 0; ; attempt++) {
    const res = await a.messages.create({ model: MODEL, max_tokens: 1500, system: easy ? `${SYSTEM}\n\n${EASY}` : SYSTEM,
      tools: [TOOL], tool_choice: { type: 'tool', name: 'remarks' }, messages });
    const use = res.content.find((c) => c.type === 'tool_use');
    const items = use?.input?.items || [];
    if (items.length !== asides.length) throw new Error('the rewrite did not keep every remark');
    const out = asides.map((x, i) => ({
      after: x.after,
      pose: POSES.includes(items[i].pose) ? items[i].pose : x.pose,
      text: String(items[i].text || '').replace(/\s+/g, ' ').trim().slice(0, 320) || x.text,
      ...(easy ? { easy: true } : {}),
    }));
    if (!easy) return out;
    const bad = out.map((x, i) => (emojiBubble(x.text).ok ? null : `${i + 1}: "${x.text}"`)).filter(Boolean);
    if (!bad.length) return out.map((x) => ({ ...x, text: emojiBubble(x.text).emojis.join(' ') }));
    if (attempt >= 2) {
      // Last resort: keep the first three emojis of each, if every bubble has one.
      const fixed = out.map((x) => ({ ...x, text: emojiBubble(x.text).emojis.slice(0, 3).join(' ') }));
      if (fixed.some((x) => !x.text)) throw new Error('a bubble had no emoji');
      return fixed;
    }
    messages.push({ role: 'assistant', content: res.content },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: use.id, is_error: true,
        content: `These are not one to three emojis with no words: ${bad.join('; ')}. Give every remark again, each only one to three emojis.` }] });
  }
}

/**
 * Write the flavored remarks a report needs that are not cached yet.
 *   rows  pack rows with learning pages ({ badgeId, level, text })
 *   → { written, failed }
 */
export async function ensureFlavor({ db, rows, tone, guide, flavor, easy = false, write = writeFlavor, concurrency = 4 }) {
  const out = { written: 0, failed: 0 };
  if ((!flavor && !easy) || !guide || guide === 'none') return out;
  const save = db.prepare(`INSERT OR REPLACE INTO guide_flavor (badge_id, text_hash, voice, flavor_hash, guide, flavor, asides)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const seen = new Set(), todo = [];
  for (const r of rows) {
    const voice = voiceFor(r.level, tone);
    const key = `${r.badgeId}|${textHash(r.text)}|${voice}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const entry = getCached(db, r.badgeId, r.text, voice);
    if (!entry || entry.kind === 'none' || !entry.asides?.length) continue;
    if (getFlavored(db, r.badgeId, r.text, voice, guide, flavor, easy) !== undefined) continue;
    todo.push({ r, voice, entry });
  }
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const { r, voice, entry } = todo[next++];
      try {
        const asides = await write({ asides: entry.asides, guide, flavor, easy, level: r.level, step: r.short_text || r.text });
        save.run(r.badgeId, textHash(r.text), voice, flavorHash(guide, flavor, easy), guide,
          easy ? `${flavor ? `${flavor} ` : ''}[emoji only]` : flavor, JSON.stringify(asides));
        out.written++;
      } catch {
        out.failed++;                       // that page keeps its usual remarks
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  return out;
}

/** A page's remarks in the flavor, when there is one; the page as cached otherwise. */
export function withFlavor(db, entry, { badgeId, text, voice, guide, flavor, easy = false }) {
  if (!entry || (!flavor && !easy) || !guide || guide === 'none' || !entry.asides?.length) return entry;
  const asides = getFlavored(db, badgeId, text, voice, guide, flavor, easy);
  if (!asides) return entry;
  // Emoji bubbles carry the remark they stand for, for a grown-up to read aloud.
  return { ...entry, asides: easy ? asides.map((x, i) => ({ ...x, say: x.say || entry.asides[i]?.text || '' })) : asides };
}
