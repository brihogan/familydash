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
const flavorHash = (guide, flavor) => createHash('sha1').update(`${guide}\n${flavor.toLowerCase()}`).digest('hex').slice(0, 20);

/** The flavored remarks for one page, if they have been written. */
export function getFlavored(db, badgeId, text, voice, guide, flavor) {
  const row = db.prepare(`SELECT asides FROM guide_flavor WHERE badge_id = ? AND text_hash = ? AND voice = ? AND flavor_hash = ?`)
    .get(badgeId, textHash(text), voice, flavorHash(guide, flavor));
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

let client = null;
const api = () => (process.env.ANTHROPIC_API_KEY ? (client ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })) : null);

async function writeFlavor({ asides, guide, flavor, level, step }) {
  const a = api();
  if (!a) throw new Error('Guide flavor needs an Anthropic API key on the server.');
  const tier = tierForLevel(level);
  const listing = asides.map((x, i) => `${i + 1}. [${x.pose}] ${x.text}`).join('\n');
  const res = await a.messages.create({
    model: MODEL, max_tokens: 1500, system: SYSTEM,
    tools: [TOOL], tool_choice: { type: 'tool', name: 'remarks' },
    messages: [{ role: 'user', content: `The guide is ${GUIDE_KIND[guide] || 'a friendly character'}.\nReader: ${tier.label} (${tier.ages}).\n`
      + `The page is about this badge step: ${step}\nWhat the family wants the guide to be like: """${flavor}"""\n\nThe remarks:\n${listing}` }],
  });
  const items = res.content.find((c) => c.type === 'tool_use')?.input?.items || [];
  if (items.length !== asides.length) throw new Error('the rewrite did not keep every remark');
  return asides.map((x, i) => ({
    after: x.after,
    pose: POSES.includes(items[i].pose) ? items[i].pose : x.pose,
    text: String(items[i].text || '').replace(/\s+/g, ' ').trim().slice(0, 320) || x.text,
  }));
}

/**
 * Write the flavored remarks a report needs that are not cached yet.
 *   rows  pack rows with learning pages ({ badgeId, level, text })
 *   → { written, failed }
 */
export async function ensureFlavor({ db, rows, tone, guide, flavor, write = writeFlavor, concurrency = 4 }) {
  const out = { written: 0, failed: 0 };
  if (!flavor || !guide || guide === 'none') return out;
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
    if (getFlavored(db, r.badgeId, r.text, voice, guide, flavor) !== undefined) continue;
    todo.push({ r, voice, entry });
  }
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const { r, voice, entry } = todo[next++];
      try {
        const asides = await write({ asides: entry.asides, guide, flavor, level: r.level, step: r.short_text || r.text });
        save.run(r.badgeId, textHash(r.text), voice, flavorHash(guide, flavor), guide, flavor, JSON.stringify(asides));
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
export function withFlavor(db, entry, { badgeId, text, voice, guide, flavor }) {
  if (!entry || !flavor || !guide || guide === 'none' || !entry.asides?.length) return entry;
  const asides = getFlavored(db, badgeId, text, voice, guide, flavor);
  return asides ? { ...entry, asides } : entry;
}
