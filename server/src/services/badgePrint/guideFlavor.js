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
 * "Easy words" is a flavor of its own, for a preschooler reading alone: every
 * word three letters at most, with emojis standing in for the rest. It mixes
 * with any wish the family wrote, and is cached apart from it.
 *
 * Spends the family's Anthropic key, a fraction of a cent a page.
 */
import { createHash } from 'crypto';
import Anthropic from '@anthropic-ai/sdk';
import { textHash, voiceFor, getCached } from './teaching.js';
import { tierForLevel } from '../../constants/aiTiers.js';

const MODEL = process.env.GUIDE_FLAVOR_MODEL || 'claude-haiku-4-5-20251001';
// Saying something real in three-letter words is hard; a stronger model does it far better, and the remarks are short.
const EASY_MODEL = process.env.GUIDE_EASY_MODEL || 'claude-sonnet-5-5';
const POSES = ['wave', 'point', 'shrug', 'hold', 'peek'];
const GUIDE_KIND = { kitten: 'a friendly kitten', doodle: 'a notebook-doodle kid', bunny: 'a bunny', turtle: 'a goofy, cute turtle' };

export const cleanFlavor = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 200);
const flavorHash = (guide, flavor, easy) =>
  createHash('sha1').update(`${guide}\n${(flavor || '').toLowerCase()}${easy ? '\n[easy words]' : ''}`).digest('hex').slice(0, 20);

/** Words longer than three letters, ignoring emojis, punctuation and the reader's {{name}}. */
export function hardWords(text) {
  return String(text || '').replace(/\{\{name\}\}/g, ' ')
    .split(/[^\p{L}']+/u).map((w) => w.replace(/^'+|'+$/g, ''))
    .filter((w) => w.replace(/'/g, '').length > 3);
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

// The easy-words model cannot be made to call a tool, so it is asked to, with the schema held strict.
const EASY_TOOL = {
  ...TOOL, strict: true,
  input_schema: {
    type: 'object', additionalProperties: false, required: ['items'],
    properties: { items: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['text', 'pose'],
      properties: { text: { type: 'string' }, pose: { type: 'string', enum: POSES } },
    } } },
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

const EASY = `EASY WORDS — the reader is a preschooler just learning to read, reading the bubbles alone:
- EVERY word must be three letters or fewer: "I", "a", "is", "it", "can", "run", "big", "hot", "fun", "yes", "not", "you", "the", "and", "go", "up", "hug", "pal", "mud", "sun", "dig", "wet", "see". Words like "look", "have", "this", "with", "friend" are NOT allowed.
- Put an emoji where a longer word would go: "I 💚 a 🐢!", "Get a 🧽 and 🧼.", "Is the 🔥 hot? Yes!", "Go 🏃 to mom 👩."
- 3 to 8 words a remark, plus emojis. Short, happy, simple. The gist of the original is enough; drop details that cannot be said this way.
- Do not use {{guide}}. You may use {{name}} (the reader knows their own name).
Reply only by calling the remarks tool.`;

let client = null;
const api = () => (process.env.ANTHROPIC_API_KEY ? (client ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })) : null);

export async function writeFlavor({ asides, guide, flavor, easy, level, step }) {
  const a = api();
  if (!a) throw new Error('Guide flavor needs an Anthropic API key on the server.');
  const tier = tierForLevel(level);
  const listing = asides.map((x, i) => `${i + 1}. [${x.pose}] ${x.text}`).join('\n');
  const messages = [{ role: 'user', content: `The guide is ${GUIDE_KIND[guide] || 'a friendly character'}.\n`
    + (easy ? 'Reader: a preschooler (ages 3-5) just learning to read.\n' : `Reader: ${tier.label} (${tier.ages}).\n`)
    + `The page is about this badge step: ${step}\n`
    + (flavor ? `What the family wants the guide to be like: """${flavor}"""\n` : 'Keep the guide as it is; only the wording changes.\n')
    + `\nThe remarks:\n${listing}` }];
  // Easy words are checked, and sent back with the long words named, a couple of times.
  for (let attempt = 0; ; attempt++) {
    const res = await a.messages.create(easy
      ? { model: EASY_MODEL, max_tokens: 4000, system: `${SYSTEM}\n\n${EASY}`, output_config: { effort: 'low' },
        tools: [EASY_TOOL], messages }
      : { model: MODEL, max_tokens: 1500, system: SYSTEM, tools: [TOOL], tool_choice: { type: 'tool', name: 'remarks' }, messages });
    const use = res.content.find((c) => c.type === 'tool_use');
    if (easy && !use && attempt < 3) {
      messages.push({ role: 'assistant', content: res.content }, { role: 'user', content: 'Please give the remarks by calling the remarks tool.' });
      continue;
    }
    const items = use?.input?.items || [];
    if (items.length !== asides.length) throw new Error('the rewrite did not keep every remark');
    const out = asides.map((x, i) => ({
      after: x.after,
      pose: POSES.includes(items[i].pose) ? items[i].pose : x.pose,
      text: String(items[i].text || '').replace(/\s+/g, ' ').trim().slice(0, 320) || x.text,
      ...(easy ? { easy: true } : {}),
    }));
    if (!easy) return out;
    const long = [...new Set(out.flatMap((x) => hardWords(x.text)))];
    if (!long.length) return out;
    if (attempt >= 3) {
      // Last resort: leave out the few long words still there (a "boop" or a "yum").
      const tidy = (t) => t.replace(/[\p{L}']+/gu, (w) => (hardWords(w).length ? '' : w))
        .replace(/\s+([!?.,])/g, '$1').replace(/\s+/g, ' ').trim();
      const fixed = out.map((x) => ({ ...x, text: tidy(x.text) }));
      if (fixed.some((x) => !/[\p{L}\p{Extended_Pictographic}]/u.test(x.text))) throw new Error(`still has long words: ${long.join(', ')}`);
      return fixed;
    }
    messages.push({ role: 'assistant', content: res.content },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: use.id, is_error: true,
        content: `These words are longer than three letters: ${long.join(', ')}. Swap each for a word of three letters or fewer, or an emoji, and give every remark again.` }] });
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
          easy ? `${flavor ? `${flavor} ` : ''}[easy words]` : flavor, JSON.stringify(asides));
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
  return asides ? { ...entry, asides } : entry;
}
